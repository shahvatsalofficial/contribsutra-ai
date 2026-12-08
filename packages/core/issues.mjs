// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {assertSnapshot} from './schema.mjs';
import {sha256, parsedJSON, safeText, reportSeal} from './util.mjs';
import {looksLikeInstruction} from './untrusted.mjs';

const SNAPSHOT_MAX = 8 * 1024 * 1024;
const BODY_CAP = 4096;

function capBody(issue) {
  if (!issue || typeof issue !== 'object' || typeof issue.body !== 'string' || issue.body.length <= BODY_CAP) return issue;
  return {...issue, body: issue.body.slice(0, BODY_CAP), bodyTruncated: true, bodyBytes: issue.body.length, bodySha256: sha256(issue.body)};
}

export async function loadIssueSnapshot(file) {
  const original = await readFile(file);
  if (original.length > SNAPSHOT_MAX) throw new Error('Issue snapshot too large');
  let b = original;
  if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b, {maxOutputLength: SNAPSHOT_MAX + 1});
  if (b.length > SNAPSHOT_MAX) throw new Error('Issue snapshot too large');
  const text = b.toString('utf8').trim();
  const base = path.basename(file).toLowerCase();
  const asLines = base.endsWith('.ndjson') || base.endsWith('.ndjson.gz') || (text.includes('\n') && !text.startsWith('[') && !text.startsWith('{'));
  const raw = asLines
    ? text.split(/\r?\n/).filter(Boolean).map((line, i) => { try { return JSON.parse(line); } catch { throw new Error(`Issue snapshot line ${i + 1} must contain valid JSON`); } })
    : parsedJSON(text, 'Issue snapshot');
  if (!Array.isArray(raw) || raw.length > 2000) throw new Error('Issue snapshot must be an array of at most 2000 issues');
  assertSnapshot(raw);
  return {issues: raw.map(capBody), sourceHash: sha256(original)};
}
const BEGINNER = new Set(['good first issue', 'good first bug', 'beginner', 'e easy', 'newbie', 'up for grabs', 'first timers only']);
function normLabel(name) {
  return name.toLowerCase().replace(/^(?:status|kind|type|priority)\s*[:/]\s*/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function labelsOf(issue) {
  return Array.isArray(issue.labels) ? issue.labels.slice(0, 30).map(x => typeof x === 'string' ? x : x?.name).filter(x => typeof x === 'string').map(normLabel) : [];
}
const SECURITY_TITLE = /\b(?:vulnerabilit\w*|cve-\d{4}-\d+|exploit\w*|secret exposure|leak(?:ed|s)? (?:key|token|secret|password))\b/i;
const LARGE_TITLE = /\b(?:entire|rewrite|overhaul|migrat\w+ (?:the )?(?:whole|entire|all)|re-?architect\w*|from scratch)\b/i;
const LARGE_LABEL = /^(?:epic|large|major|breaking|breaking[- ]change|refactor|needs[- ]design|rfc)$/;
const normTitle = t => t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function rankIssues(items, {skills = [], sourceHash = 'unspecified', asOf = null, staleDays = 180} = {}) {
  if (!Array.isArray(items)) throw new Error('issues must be an array');
  const seen = new Set();
  const normalizedSkills = new Set(skills.map(s => s.toLowerCase().trim()).filter(Boolean));
  const clock = asOf || new Date().toISOString();
  const asOfMs = Date.parse(clock);
  if (Number.isNaN(asOfMs)) throw new Error('asOf must be an ISO date');
  const titleOwners = new Map();
  for (const issue of items) {
    if (issue && Number.isSafeInteger(issue.number) && String(issue.state || 'open').toLowerCase() === 'open' && !issue.pull_request) {
      const k = normTitle(String(issue.title ?? '')); if (k) titleOwners.set(k, [...(titleOwners.get(k) || []), issue.number]);
    }
  }
  const ranked = items.map(issue => {
    if (!issue || !Number.isSafeInteger(issue.number) || issue.number <= 0 || seen.has(issue.number)) throw new Error('Issue number must be a unique positive integer');
    seen.add(issue.number);
    const title = safeText(issue.title, 160), labels = labelsOf(issue), reasons = [], warnings = [];
    const rawTitle = String(issue.title ?? ''), rawBody = typeof issue.body === 'string' ? issue.body.slice(0, 20000) : '';
    let score = 0, eligible = true, freshness = 'unknown';
    const status = String(issue.state || 'open').toLowerCase();
    if (status !== 'open' || issue.pull_request) { eligible = false; warnings.push('Not an open issue'); }
    if (issue.assignee || (Array.isArray(issue.assignees) && issue.assignees.length)) { eligible = false; warnings.push('Issue appears assigned; check with maintainer before work'); }
    if (issue.locked) { eligible = false; warnings.push('Issue is locked; discussion is closed to contributors'); }
    else if (issue.locked == null) warnings.push('Locked state is not in the snapshot; a locked issue can look open');
    if (labels.some(l => /^(security|private|blocked|wontfix|invalid|needs[- ]triage|duplicate)$/.test(l))) { eligible = false; warnings.push('Issue labels indicate restricted or non-actionable work'); }
    if (SECURITY_TITLE.test(rawTitle)) { eligible = false; warnings.push('Possible security-sensitive issue: follow the project SECURITY policy and report privately, not through a public PR'); }
    const bodyForScan = rawBody.slice(0, 4096);
    if (looksLikeInstruction(rawTitle) || looksLikeInstruction(bodyForScan)) { eligible = false; warnings.push('Issue text contains instruction-like content; it is treated as data and not recommended until a human reviews it'); }
    if (labels.some(l => BEGINNER.has(l))) { score += 50; reasons.push('Maintainer-provided good first issue label'); }
    if (labels.includes('help wanted')) { score += 20; reasons.push('Maintainer-provided help wanted label'); }
    if (labels.includes('documentation') || labels.includes('docs')) { score += 8; reasons.push('Documentation contribution scope'); }
    const skillMatches = labels.filter(l => normalizedSkills.has(l));
    if (skillMatches.length) { score += 12; reasons.push(`Declared skill matches labels: ${skillMatches.join(', ')}`); }
    else { const t = normTitle(rawTitle).split(' '); const hit = [...normalizedSkills].filter(s => t.includes(s)); if (hit.length) { score += 6; reasons.push(`Declared skill appears in title: ${hit.join(', ')}`); } }
    if (!labels.some(l => BEGINNER.has(l) || l === 'help wanted')) warnings.push('Maintainer invitation is not evidenced by recognized labels; seek permission before proposing work');
    if (labels.some(l => LARGE_LABEL.test(l)) || LARGE_TITLE.test(rawTitle)) { score = Math.max(0, score - 25); warnings.push('Likely large scope for a first contribution; ask a maintainer to narrow it'); }
    if (!rawBody) warnings.push('Issue body is not in the snapshot; read the full issue before starting');
    else if (rawBody.trim().length < 40 && !/acceptance|expected/i.test(rawBody)) warnings.push('Little detail or acceptance criteria detected; clarify the expected outcome first');
    const dupes = (titleOwners.get(normTitle(rawTitle)) || []).filter(n => n !== issue.number);
    if (dupes.length) warnings.push(`Possible duplicate of #${dupes.slice(0, 3).join(', #')}`);
    const stamp = issue.updated_at || issue.updatedAt;
    if (stamp && !Number.isNaN(asOfMs)) {
      const days = Math.floor((asOfMs - Date.parse(stamp)) / 86400000);
      if (Number.isFinite(days)) { freshness = days > staleDays ? 'stale' : 'recent'; if (days > staleDays) { score = Math.max(0, score - 10); warnings.push(`No activity for ${days} days; confirm the issue is still wanted`); } }
    }
    if (!title) warnings.push('Issue lacks a usable title');
    const ok = eligible && !!title;
    return {number: issue.number, title, labels, score: ok ? score : 0, eligible: ok, reasons, warnings, freshness, source: `issue-snapshot:#${issue.number}`, verification: 'metadata_only_not_live_verified'};
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || a.number - b.number);
  return reportSeal({
    schemaVersion: '1.0', kind: 'contribsutra.issue-shortlist', issueSnapshotSha256: sourceHash,
    filters: {declaredSkills: [...normalizedSkills], asOf: clock, staleDays},
    summary: {total: ranked.length, eligible: ranked.filter(x => x.eligible).length, declined: ranked.filter(x => !x.eligible).length},
    ranked,
    limitations: ['Offline snapshot only; issue state/assignment can change', 'Scores are explainable heuristics, not predictions of acceptance', 'No issue comments, PRs or other GitHub mutations performed', 'Issue bodies are scanned for risk but never copied into reports']
  });
}
