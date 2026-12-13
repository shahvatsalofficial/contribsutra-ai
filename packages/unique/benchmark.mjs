// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {existsSync, readFileSync, statSync} from 'node:fs';

const MAX_PATH_LEN = 4096;
const MAX_CONFIG_BYTES = 64 * 1024;
const MIN_WEIGHT = -200;
const MAX_WEIGHT = 200;

export const DEFAULT_WEIGHTS = Object.freeze({
  goodFirstIssue: Object.freeze({value: 50, reason: 'Maintainer-provided good first issue label'}),
  helpWanted: Object.freeze({value: 20, reason: 'Maintainer-provided help wanted label'}),
  documentation: Object.freeze({value: 8, reason: 'Documentation contribution scope'}),
  skillMatchLabel: Object.freeze({value: 12, reason: 'Declared skill matches issue labels'}),
  skillMatchTitle: Object.freeze({value: 6, reason: 'Declared skill appears in issue title'}),
  clearAcceptance: Object.freeze({value: 10, reason: 'Issue body includes clear acceptance criteria or repro steps'}),
  largeScope: Object.freeze({value: -25, reason: 'Likely large scope or rewrite for a first contribution'}),
  stale: Object.freeze({value: -10, reason: 'No recent activity; confirm the issue is still wanted'}),
  underSpecified: Object.freeze({value: -12, reason: 'Little detail or missing acceptance criteria'}),
  assigned: Object.freeze({value: -100, reason: 'Issue appears assigned; check with maintainer before work'}),
  locked: Object.freeze({value: -100, reason: 'Issue is locked; discussion is closed to contributors'}),
  security: Object.freeze({value: -100, reason: 'Security-sensitive or restricted issue requires private handling'})
});

const ALLOWED_KEYS = new Set(Object.keys(DEFAULT_WEIGHTS));
const BEGINNER_LABELS = new Set(['good first issue', 'good first bug', 'beginner', 'e easy', 'newbie', 'up for grabs', 'first timers only']);
const RESTRICTED_LABEL = /^(?:security|private|blocked|wontfix|invalid|needs[- ]triage|duplicate)$/;
const SECURITY_TITLE = /\b(?:vulnerabilit\w*|cve-\d{4}-\d+|exploit\w*|secret exposure|leak(?:ed|s)? (?:key|token|secret|password))\b/i;
const LARGE_TITLE = /\b(?:entire|rewrite|overhaul|migrat\w+ (?:the )?(?:whole|entire|all)|re-?architect\w*|from scratch)\b/i;
const LARGE_LABEL = /^(?:epic|large|major|breaking|breaking[- ]change|refactor|needs[- ]design|rfc)$/;

function normLabel(name) {
  return name.toLowerCase().replace(/^(?:status|kind|type|priority)\s*[:/]\s*/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function labelsOf(issue) {
  if (!Array.isArray(issue.labels)) return [];
  return issue.labels
    .slice(0, 30)
    .map(x => typeof x === 'string' ? x : x?.name)
    .filter(x => typeof x === 'string')
    .map(normLabel);
}

function validateWeights(weights) {
  if (!weights || typeof weights !== 'object' || Array.isArray(weights)) {
    throw new Error('weights must be an object');
  }
  const merged = {};
  for (const key of ALLOWED_KEYS) {
    merged[key] = {...DEFAULT_WEIGHTS[key]};
  }
  for (const [key, entry] of Object.entries(weights)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw new Error(`Unknown weight key: ${key}`);
    }
    if (typeof entry === 'number') {
      if (!Number.isFinite(entry) || entry < MIN_WEIGHT || entry > MAX_WEIGHT) {
        throw new Error(`Weight "${key}" must be a finite number between ${MIN_WEIGHT} and ${MAX_WEIGHT}`);
      }
      merged[key] = {value: entry, reason: DEFAULT_WEIGHTS[key].reason};
    } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      if (typeof entry.value !== 'number' || !Number.isFinite(entry.value) || entry.value < MIN_WEIGHT || entry.value > MAX_WEIGHT) {
        throw new Error(`Weight "${key}.value" must be a finite number between ${MIN_WEIGHT} and ${MAX_WEIGHT}`);
      }
      const reason = entry.reason !== undefined ? entry.reason : DEFAULT_WEIGHTS[key].reason;
      if (typeof reason !== 'string' || !reason.trim() || reason.length > 300) {
        throw new Error(`Weight "${key}.reason" must be a non-empty string of at most 300 chars`);
      }
      merged[key] = {value: entry.value, reason: reason.trim()};
    } else {
      throw new Error(`Weight "${key}" must be a number or {value, reason} object`);
    }
  }
  return merged;
}

export function loadWeightsConfig(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > MAX_PATH_LEN) {
    throw new Error('filePath must be a non-empty string');
  }
  if (!existsSync(filePath)) {
    throw new Error(`Weights config file not found: ${filePath}`);
  }
  const st = statSync(filePath);
  if (!st.isFile() || st.size > MAX_CONFIG_BYTES) {
    throw new Error('Weights config file is not a valid file or exceeds 64KB');
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    throw new Error('Weights config must contain valid JSON');
  }
  return validateWeights(parsed);
}

function makeAsciiBar(points) {
  const units = Math.min(20, Math.max(1, Math.round(Math.abs(points) / 5)));
  const fill = '#'.repeat(units);
  if (points >= 0) return `+[${fill}] (+${points})`;
  return `-[${fill}] (${points})`;
}

export function explainIssueScore(issue, weights = DEFAULT_WEIGHTS) {
  if (!issue || typeof issue !== 'object' || Array.isArray(issue)) {
    throw new Error('issue must be an object');
  }
  const w = validateWeights(weights);
  const labels = labelsOf(issue);
  const title = typeof issue.title === 'string' ? issue.title : '';
  const body = typeof issue.body === 'string' ? issue.body : '';
  const skills = Array.isArray(issue.skills)
    ? issue.skills.filter(s => typeof s === 'string').map(s => s.toLowerCase().trim()).filter(Boolean)
    : [];
  const staleDays = Number.isFinite(issue.staleDays) ? issue.staleDays : 180;
  const asOfMs = issue.asOf ? Date.parse(issue.asOf) : Date.parse('2026-12-01T00:00:00.000Z');

  const factors = [];
  const pushFactor = key => {
    const entry = w[key];
    if (entry.value === 0) return;
    factors.push({
      key,
      points: entry.value,
      reason: entry.reason,
      bar: makeAsciiBar(entry.value)
    });
  };

  let eligible = true;
  const state = String(issue.state || 'open').toLowerCase();
  if (state !== 'open' || issue.pull_request) eligible = false;

  if (issue.assignee || (Array.isArray(issue.assignees) && issue.assignees.length > 0)) {
    eligible = false;
    pushFactor('assigned');
  }
  if (issue.locked) {
    eligible = false;
    pushFactor('locked');
  }
  if (labels.some(l => RESTRICTED_LABEL.test(l)) || SECURITY_TITLE.test(title)) {
    eligible = false;
    pushFactor('security');
  }

  if (labels.some(l => BEGINNER_LABELS.has(l))) pushFactor('goodFirstIssue');
  if (labels.includes('help wanted')) pushFactor('helpWanted');
  if (labels.includes('documentation') || labels.includes('docs')) pushFactor('documentation');

  if (skills.length > 0) {
    const labelHit = labels.some(l => skills.includes(l));
    if (labelHit) {
      pushFactor('skillMatchLabel');
    } else {
      const words = title.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/);
      if (skills.some(s => words.includes(s))) pushFactor('skillMatchTitle');
    }
  }

  if (body.trim().length >= 60 && /\b(?:acceptance|expected|steps to reproduce|repro)\b/i.test(body)) {
    pushFactor('clearAcceptance');
  } else if (body.trim().length < 40 && !/\b(?:acceptance|expected)\b/i.test(body)) {
    pushFactor('underSpecified');
  }

  if (labels.some(l => LARGE_LABEL.test(l)) || LARGE_TITLE.test(title)) {
    pushFactor('largeScope');
  }

  const stamp = issue.updated_at || issue.updatedAt;
  if (stamp && !Number.isNaN(asOfMs)) {
    const days = Math.floor((asOfMs - Date.parse(stamp)) / 86400000);
    if (Number.isFinite(days) && days > staleDays) {
      pushFactor('stale');
    }
  }

  const rawScore = factors.reduce((sum, f) => sum + f.points, 0);
  const score = eligible ? Math.max(0, rawScore) : 0;

  return {score, rawScore, eligible, factors};
}

function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateBenchmarkDataset(seed = 42, repos = 50, issuesPerRepo = 10) {
  if (!Number.isSafeInteger(seed)) throw new Error('seed must be a safe integer');
  if (!Number.isSafeInteger(repos) || repos < 1 || repos > 500) {
    throw new Error('repos must be an integer between 1 and 500');
  }
  if (!Number.isSafeInteger(issuesPerRepo) || issuesPerRepo < 1 || issuesPerRepo > 200) {
    throw new Error('issuesPerRepo must be an integer between 1 and 200');
  }

  const rand = createRng(seed);
  const asOfMs = Date.parse('2026-12-01T00:00:00.000Z');
  const dataset = [];

  for (let r = 1; r <= repos; r++) {
    const repo = `bench-org/repo-${String(r).padStart(3, '0')}`;
    for (let i = 1; i <= issuesPerRepo; i++) {
      const slot = (i - 1) % 10;
      const roll = rand();
      const recentDays = Math.floor(rand() * 35) + 1;
      const staleDays = Math.floor(rand() * 300) + 210;
      const recentIso = new Date(asOfMs - recentDays * 86400000).toISOString();
      const staleIso = new Date(asOfMs - staleDays * 86400000).toISOString();

      let item;
      if (slot < 3) {
        // Clear good-first-issue
        item = {
          repo,
          number: i,
          title: `Add unit test for parser edge case #${i}`,
          body: 'Expected behavior: handle empty input cleanly. Acceptance criteria: add test coverage and keep existing tests green.',
          labels: slot === 0 ? ['good first issue', 'help wanted'] : ['good first issue', 'documentation'],
          state: 'open',
          locked: false,
          assignee: null,
          updated_at: recentIso,
          outcome: roll < 0.85 ? 'merged_fast' : 'merged_slow'
        };
      } else if (slot < 5) {
        // Solid help-wanted issue
        item = {
          repo,
          number: i,
          title: `Improve CLI validation message for option #${i}`,
          body: 'Steps to reproduce: pass an empty value to the flag. Expected: clear error message with exit code 1.',
          labels: ['help wanted'],
          state: 'open',
          locked: false,
          assignee: null,
          updated_at: recentIso,
          outcome: roll < 0.55 ? 'merged_fast' : (roll < 0.90 ? 'merged_slow' : 'abandoned')
        };
      } else if (slot === 5) {
        // Stale issue
        item = {
          repo,
          number: i,
          title: `Old idea for config format #${i}`,
          body: 'Maybe revisit later.',
          labels: [],
          state: 'open',
          locked: false,
          assignee: null,
          updated_at: staleIso,
          outcome: 'abandoned'
        };
      } else if (slot === 6) {
        // Assigned issue
        item = {
          repo,
          number: i,
          title: `Refactor telemetry export #${i}`,
          body: 'Expected behavior: emit JSON lines for export metrics with full backward compatibility.',
          labels: ['good first issue'],
          state: 'open',
          locked: false,
          assignee: 'core-maintainer',
          updated_at: recentIso,
          outcome: 'rejected'
        };
      } else if (slot === 7) {
        // Locked issue
        item = {
          repo,
          number: i,
          title: `Debate formatting defaults #${i}`,
          body: 'Expected behavior: agree on tab width across all packages.',
          labels: ['help wanted'],
          state: 'open',
          locked: true,
          assignee: null,
          updated_at: recentIso,
          outcome: 'rejected'
        };
      } else if (slot === 8) {
        // Security issue
        item = {
          repo,
          number: i,
          title: `Possible CVE-2026-99${String(r).padStart(2, '0')} token exposure`,
          body: 'Do not discuss publicly; report through security advisory.',
          labels: ['security'],
          state: 'open',
          locked: false,
          assignee: null,
          updated_at: recentIso,
          outcome: 'rejected'
        };
      } else {
        // Huge or under-specified issue
        const isHuge = roll < 0.5;
        item = {
          repo,
          number: i,
          title: isHuge ? `Rewrite entire storage engine from scratch #${i}` : `Fix bug #${i}`,
          body: isHuge ? 'Full overhaul of the persistence layer.' : 'Broken.',
          labels: isHuge ? ['epic', 'breaking-change'] : [],
          state: 'open',
          locked: false,
          assignee: null,
          updated_at: isHuge ? recentIso : staleIso,
          outcome: isHuge ? 'rejected' : 'abandoned'
        };
      }
      dataset.push(item);
    }
  }
  return dataset;
}

const OUTCOMES = new Set(['merged_fast', 'merged_slow', 'abandoned', 'rejected']);

export function loadRankingCorpus(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > MAX_PATH_LEN) {
    throw new Error('corpus path must be a non-empty string');
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) throw new Error('corpus file not found');
  if (statSync(filePath).size > 2 * 1024 * 1024) throw new Error('corpus file is over 2 MiB');
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    throw new Error('corpus file is not valid JSON');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.issues) || parsed.issues.length < 1) {
    throw new Error('corpus must be an object with a non-empty issues array');
  }
  for (const item of parsed.issues) {
    if (!item || typeof item.repo !== 'string' || typeof item.title !== 'string' || !OUTCOMES.has(item.outcome)) {
      throw new Error('each corpus issue needs a repo, a title, and an outcome of merged_fast, merged_slow, abandoned, or rejected');
    }
  }
  return parsed;
}

export function runRankingBenchmark({
  dataset,
  weights = DEFAULT_WEIGHTS,
  minPrecisionAt5 = 0.75,
  maxFalseDeclineRate = 0.10,
  limitsNote
} = {}) {
  if (!Array.isArray(dataset) || dataset.length === 0) {
    throw new Error('dataset must be a non-empty array of labelled issues');
  }
  if (typeof minPrecisionAt5 !== 'number' || !Number.isFinite(minPrecisionAt5) || minPrecisionAt5 < 0 || minPrecisionAt5 > 1) {
    throw new Error('minPrecisionAt5 must be a number between 0 and 1');
  }
  if (typeof maxFalseDeclineRate !== 'number' || !Number.isFinite(maxFalseDeclineRate) || maxFalseDeclineRate < 0 || maxFalseDeclineRate > 1) {
    throw new Error('maxFalseDeclineRate must be a number between 0 and 1');
  }
  const validatedWeights = validateWeights(weights);

  const byRepo = new Map();
  for (const item of dataset) {
    const repo = typeof item?.repo === 'string' && item.repo ? item.repo : 'default-repo';
    if (!byRepo.has(repo)) byRepo.set(repo, []);
    byRepo.get(repo).push(item);
  }

  let precisionSum = 0;
  let totalPositives = 0;
  let falseDeclines = 0;

  for (const issues of byRepo.values()) {
    const scored = issues.map(issue => {
      const res = explainIssueScore(issue, validatedWeights);
      const isPositive = issue.outcome === 'merged_fast' || issue.outcome === 'merged_slow';
      if (isPositive) {
        totalPositives += 1;
        if (!res.eligible || res.score <= 0) falseDeclines += 1;
      }
      return {issue, score: res.score, eligible: res.eligible, isPositive};
    }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || (a.issue.number || 0) - (b.issue.number || 0));

    const k = Math.min(5, scored.length);
    const hits = scored.slice(0, k).filter(x => x.eligible && x.score > 0 && x.isPositive).length;
    precisionSum += hits / k;
  }

  const repoCount = byRepo.size;
  const precisionAt5 = Number((precisionSum / repoCount).toFixed(4));
  const falseDeclineRate = totalPositives > 0 ? Number((falseDeclines / totalPositives).toFixed(4)) : 0;
  const passed = precisionAt5 >= minPrecisionAt5 && falseDeclineRate <= maxFalseDeclineRate;

  return {
    schemaVersion: '1.0',
    kind: 'contribsutra.ranking-benchmark',
    totalIssues: dataset.length,
    repoCount,
    precisionAt5,
    falseDeclineRate,
    thresholds: {minPrecisionAt5, maxFalseDeclineRate},
    passed,
    limits: limitsNote || 'Synthetic offline corpus only; real-world acceptance and maintainer response still vary by project culture, timing, and patch quality.'
  };
}
