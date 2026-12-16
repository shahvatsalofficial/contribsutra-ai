// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import {markdownSafe, escapeHtml as esc, checkSeal} from '../core/util.mjs';
import {VERSION} from '../core/version.mjs';
import {LOCALES, direction, phrase} from '../experience/messages.mjs';

function brandMark(file, prefix) {
  return readFileSync(new URL(`../../assets/${file}`, import.meta.url), 'utf8')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`)
    .replace(/aria-labelledby="([^"]+)"/g, (_, id) => `aria-labelledby="${prefix}${id}"`);
}
const MARK = brandMark('logo.svg', 'c');
const MONO = brandMark('logo-mark-mono.svg', 'm');

// One neutral block list feeds both renderers, so Markdown and HTML always say the same thing.
const TITLES = {
  'contribsutra.repository-scan': 'Repository Onboarding Scan', 'contribsutra.environment-doctor': 'Setup Doctor',
  'contribsutra.issue-shortlist': 'First-Win Issue Shortlist', 'contribsutra.learning-plan': 'Learning Plan',
  'contribsutra.pr-readiness': 'PR Readiness (ProofDesk)', 'contribsutra.audit-report': 'Independent Audit Report', 'contribsutra.intel': 'Intel Report'
};
const list = a => (a && a.length ? a.join('; ') : 'none');

function blocks(r) {
  const b = [];
  const sealOk = checkSeal(r);
  b.push({t: 'meta', rows: [['Schema', r.schemaVersion ?? 'n/a'], ['Integrity', r.seal ? (sealOk ? `SHA-256 seal verified (${r.seal.hash.slice(0, 16)}…)` : 'SEAL MISMATCH') : 'no seal'], ['Trust boundary', 'Imported content is untrusted. No GitHub writes, network calls or repository scripts were executed.']]});
  switch (r.kind) {
    case 'contribsutra.repository-scan':
      b.push({t: 'meta', rows: [['Repository', r.sourceDirectory], ['License (heuristic)', r.license?.detected ?? 'unknown'], ['Ecosystems', list(r.ecosystems)], ['CI workflows', String(r.ci?.workflows?.length ?? 0)], ['Instruction-like text found', String(r.untrustedInstructionPatterns ?? 0)]]});
      b.push({t: 'h', x: 'Repository evidence'}, {t: 'table', head: ['Path', 'Source', 'SHA-256'], rows: r.artifacts.map(a => [a.path, a.source, a.sha256])});
      b.push({t: 'h', x: 'Setup and policy gaps'}, {t: 'table', head: ['Finding', 'Severity', 'Path', 'Evidence summary'], rows: r.findings.map(f => [f.id, f.severity, f.path, f.explanation])});
      if (r.policySignals?.length) b.push({t: 'h', x: 'Policy signals (inferred from text)'}, {t: 'table', head: ['Signal', 'Source', 'Excerpt'], rows: r.policySignals.map(s => [s.id, s.source, s.excerpt])});
      if (r.runtimeRequirements?.length) b.push({t: 'h', x: 'Declared runtime requirements'}, {t: 'table', head: ['Tool', 'Declared', 'Source'], rows: r.runtimeRequirements.map(x => [x.tool, x.declared, x.source])});
      b.push({t: 'p', x: `Declared scripts (not run): ${list(r.package?.declaredScripts)}`});
      if (r.documentedCommands?.length) b.push({t: 'h', x: 'Documented commands (quoted, not run)'}, {t: 'table', head: ['Command', 'Source', 'Status'], rows: r.documentedCommands.map(c => [c.command, c.source, c.status])});
      b.push({t: 'h', x: 'Limitations'}, {t: 'list', items: r.limitations});
      break;
    case 'contribsutra.environment-doctor':
      b.push({t: 'meta', rows: [['Platform', `${r.host.platform}/${r.host.arch}`], ['Node.js', r.host.node], ['CPU count', String(r.host.cpuCount)], ['Status', r.status]]});
      b.push({t: 'h', x: 'Tools found'}, {t: 'table', head: ['Tool', 'Observed version'], rows: Object.entries(r.tools)});
      if (r.requirementChecks?.length) b.push({t: 'h', x: 'Repository requirements vs installed'}, {t: 'table', head: ['Tool', 'Declared', 'Installed', 'Verdict', 'Source'], rows: r.requirementChecks.map(c => [c.tool, c.declared, c.installed ?? 'not found', c.verdict, c.source])});
      b.push({t: 'h', x: 'Recommendations'}, {t: 'list', items: r.recommendations.length ? r.recommendations : ['None: no gaps detected by the bounded probes.']});
      b.push({t: 'h', x: 'Restrictions'}, {t: 'list', items: r.restrictions});
      break;
    case 'contribsutra.issue-shortlist':
      b.push({t: 'meta', rows: [['Issues', String(r.summary?.total ?? r.ranked.length)], ['Eligible', String(r.summary?.eligible ?? 'n/a')], ['Declined', String(r.summary?.declined ?? 'n/a')], ['Declared skills', list(r.filters?.declaredSkills)], ['Snapshot SHA-256', r.issueSnapshotSha256]]});
      b.push({t: 'h', x: 'Shortlist'}, {t: 'table', head: ['#', 'Title', 'Score', 'Eligible', 'Why', 'Cautions'], rows: r.ranked.map(x => [x.number, x.title, x.score, x.eligible ? 'yes' : 'no', x.reasons.join('; '), x.warnings.join('; ')])});
      b.push({t: 'note', x: 'Issue state is from an offline snapshot, not live GitHub verification. A label is not consent: ask before starting.'});
      b.push({t: 'h', x: 'Limitations'}, {t: 'list', items: r.limitations});
      break;
    case 'contribsutra.learning-plan':
      b.push({t: 'meta', rows: [['Issue', `#${r.issue.number} ${r.issue.title}`], ['Mode', r.mode ?? 'guided'], ['Status', r.status], ['Lifecycle position', r.lifecycle?.current ?? 'n/a'], ['Maintainer approval recommended', String(r.maintainerApprovalRecommended)]]});
      if (r.blocked) b.push({t: 'note', x: `Blocked: ${r.blockedReasons.join(' | ')}`});
      if (r.policyReminders?.length) b.push({t: 'h', x: 'Policy reminders'}, {t: 'list', items: r.policyReminders});
      b.push({t: 'h', x: 'Steps'}, {t: 'table', head: ['Step', 'What to do', 'Done when', 'Evidence status'], rows: r.steps.map(s => [s.title, s.instructions + (s.hint ? ` Hint: ${s.hint}` : '') + (s.discussion ? ` ${s.discussion}` : ''), s.acceptance ?? '', s.verification])});
      b.push({t: 'h', x: 'Limitations'}, {t: 'list', items: r.limitations});
      break;
    case 'contribsutra.pr-readiness':
      b.push({t: 'verdict', v: r.reviewGate, note: 'A person must review the diff and decide to submit. Nothing was submitted.'});
      b.push({t: 'meta', rows: [['Issue', r.issueNumber ? `#${r.issueNumber}` : 'not supplied'], ['AI assistance', r.aiAssistance ?? 'undeclared'], ['External writes', String(r.externalWrites)]]});
      b.push({t: 'h', x: 'Statements'}, {t: 'table', head: ['Status', 'Message'], rows: r.statements.map(s => [s.status, s.message])});
      b.push({t: 'h', x: 'Test claims'}, {t: 'table', head: ['Test', 'Author claim', 'Independent verification'], rows: r.tests.length ? r.tests.map(t => [t.name, t.userReportedStatus, t.verification]) : [['none supplied', 'not_run', 'not_run']]});
      if (r.channels) b.push({t: 'h', x: 'Evidence channels'}, {t: 'table', head: ['Channel', 'Items'], rows: [['Verified by this tool', list(r.channels.verified)], ['User-reported', list(r.channels.userReported)], ['Inferred / recommended', list(r.channels.inferredOrRecommended)], ['Not run / unknown', list(r.channels.notRunOrUnknown)]]});
      b.push({t: 'h', x: 'Checklist'}, {t: 'checks', items: r.checklist});
      if (r.description) b.push({t: 'h', x: 'Draft PR description (edit in your own words)'}, {t: 'code', x: r.description});
      break;
    case 'contribsutra.audit-report':
      b.push({t: 'verdict', v: r.verdict, note: r.verdictRule});
      b.push({t: 'meta', rows: [['Tool', `ContribSutra AI ${r.toolVersion}`], ['Audited repository', r.subject.repository], ['Recorded', r.recordedAt], ['Environment', `Node ${r.environment.node} · ${r.environment.platform}/${r.environment.arch}`], ['Assurance checks', `${r.assurance.passed} passed · ${r.assurance.failed} failed · ${r.assurance.skipped} skipped of ${r.assurance.total}`]]});
      b.push({t: 'h', x: 'Findings about the audited repository'}, {t: 'table', head: ['ID', 'Severity', 'Path', 'Detail'], rows: r.findings.length ? r.findings.map(f => [f.id, f.severity, f.path, f.detail]) : [['none', '', '', 'No gaps at supported default paths']]});
      b.push({t: 'h', x: 'Assurance checks (proof the safety gates work)'}, {t: 'table', head: ['ID', 'Check', 'Expected', 'Observed', 'Result'], rows: r.assurance.checks.map(c => [c.id, c.title, c.expected, c.observed, c.result])});
      b.push({t: 'h', x: 'Sample outputs'}, {t: 'table', head: ['Capability', 'Result'], rows: r.samples.map(s => [s.capability, s.result])});
      b.push({t: 'h', x: 'Evidence tiers'}, {t: 'table', head: ['Artifact', 'Tier', 'Proves', 'Does not prove'], rows: r.evidence.map(e => [e.artifact, e.tier, e.proves, e.doesNotProve])});
      b.push({t: 'h', x: 'Not tested / not claimed'}, {t: 'list', items: r.notTested});
      if (r.artifacts) b.push({t: 'h', x: 'Artifact hashes'}, {t: 'table', head: ['File', 'SHA-256'], rows: Object.entries(r.artifacts)});
      b.push({t: 'note', x: 'No tool can approve a contribution. A SHA-256 seal detects accidental change; it is not a signature and does not prove origin.'});
      break;
    case 'contribsutra.intel': {
      const i = r.intel, s = r.summary;
      b.push({t: 'meta', rows: [['Mode', r.mode], ['Repository', r.sourceDirectory ?? 'n/a'], ['As of', r.asOf ?? 'n/a'], ['Intel date', `${i.generatedAt} (${i.ageDays} days old, limit ${i.staleAfterDays}, coverage ${i.coverage ?? 'n/a'})`], ['Findings', `${s.total} (critical ${s.bySeverity.critical}, high ${s.bySeverity.high}, medium ${s.bySeverity.medium}, low ${s.bySeverity.low}, info ${s.bySeverity.info})`], ['Suppressed by ignore file', String(s.suppressed ?? 0)]]});
      if (i.stale) b.push({t: 'note', x: `STALE INTEL: this bundle is ${i.ageDays} days old. Results can miss newer issues. Run: contribsutra intel update.`});
      if (i.coverage === 'seed') b.push({t: 'note', x: 'This intel is the small bundled seed. A clean result is not a clean bill of health. Refresh it with intel update or intel build.'});
      if (r.brief) {
        b.push({t: 'h', x: 'What is new'}, {t: 'p', x: r.brief.headline});
        if (r.brief.new.length) b.push({t: 'table', head: ['Severity', 'Area', 'Finding', 'Where'], rows: r.brief.new.map(f => [f.severity, f.area, f.title, f.path])});
        if (r.brief.resolved.length) b.push({t: 'h', x: 'Resolved since last time'}, {t: 'table', head: ['Severity', 'Area', 'Finding', 'Where'], rows: r.brief.resolved.map(f => [f.severity, f.area, f.title, f.path])});
        if (r.brief.worse.length) b.push({t: 'h', x: 'Got worse'}, {t: 'table', head: ['Was', 'Now', 'Finding'], rows: r.brief.worse.map(f => [f.was, f.severity, f.title])});
      }
      b.push({t: 'h', x: 'Findings'}, {t: 'table', head: ['Severity', 'Area', 'Finding', 'Where', 'Evidence', 'What to do', 'Fingerprint'], rows: r.findings.length ? r.findings.map(f => [f.severity, f.area, f.title, f.line ? `${f.path}:${f.line}` : f.path, f.evidence, f.remediation, f.fingerprint]) : [['none', '', 'Nothing in this intel matched', '', '', '', '']]});
      if (r.suppressed.length) b.push({t: 'h', x: 'Suppressed (kept visible on purpose)'}, {t: 'table', head: ['Severity', 'Finding', 'Where', 'Reason', 'Expires'], rows: r.suppressed.map(f => [f.severity, f.title, f.path, f.suppressedBy.reason, f.suppressedBy.expires])});
      if (r.stack?.products?.length) b.push({t: 'h', x: 'Stack and end of life'}, {t: 'table', head: ['Product', 'Version', 'State', 'End of life', 'Seen in'], rows: r.stack.products.map(p => [p.product, p.version, p.state, p.eol ?? 'n/a', p.source])});
      if (r.dependencies) b.push({t: 'h', x: 'Dependencies'}, {t: 'meta', rows: [['Locked components', String(r.dependencies.count)], ['Ecosystems', list(r.dependencies.ecosystems)], ['Lockfiles', list(r.dependencies.lockfiles)], ['Versions not understood', String(r.dependencies.unparsableVersions)]]});
      b.push({t: 'h', x: 'Intel sources'}, {t: 'table', head: ['Source', 'Retrieved'], rows: i.sources.map(x => [x.name, x.retrievedAt])});
      b.push({t: 'h', x: 'Limits you should know about'}, {t: 'list', items: r.limitations});
      break;
    }    default:
      b.push({t: 'code', x: JSON.stringify(r, null, 2)});
  }
  return b;
}
const title = r => `ContribSutra AI — ${TITLES[r.kind] ?? r.kind ?? 'Evidence Report'}`;
const cell = v => markdownSafe(v);

export function renderMarkdown(r) {
  const out = [`# ${title(r)}`, ''];
  for (const x of blocks(r)) {
    if (x.t === 'meta') out.push(...x.rows.map(([k, v]) => `**${k}:** ${markdownSafe(v)}  `), '');
    else if (x.t === 'verdict') out.push(`> **Verdict: ${markdownSafe(x.v)}** — ${markdownSafe(x.note)}`, '');
    else if (x.t === 'h') out.push(`## ${x.x}`, '');
    else if (x.t === 'p') out.push(markdownSafe(x.x), '');
    else if (x.t === 'table') out.push(`| ${x.head.join(' | ')} |`, `|${x.head.map(() => '---').join('|')}|`, ...x.rows.map(row => `| ${row.map(cell).join(' | ')} |`), '');
    else if (x.t === 'list') out.push(...x.items.map(i => `- ${markdownSafe(i)}`), '');
    else if (x.t === 'checks') out.push(...x.items.map(i => `- [ ] ${markdownSafe(i)}`), '');
    else if (x.t === 'note') out.push(`_${markdownSafe(x.x)}_`, '');
    else out.push('```json'.replace('json', x.x.startsWith('{') ? 'json' : 'markdown'), x.x.replaceAll('```', "'''"), '```', '');
  }
  out.push('---', `ContribSutra AI ${VERSION} · created by Vatsal Shah · Apache-2.0`, '');
  return out.join('\n');
}

const CSS = `:root{--bg:#F6F8FA;--card:#fff;--ink:#11161D;--mute:#3B4A5E;--line:#D5DDE6;--brand:#3F6212;--ok:#13795b;--warn:#a15c00;--bad:#b3261e}@media(prefers-color-scheme:dark){:root{--bg:#0B0F14;--card:#141B24;--ink:#E9EEF3;--mute:#9FB0C0;--line:#26323F;--brand:#C6F55A;--ok:#4cd6a3;--warn:#f0b254;--bad:#ff8a80}}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:1040px;margin:0 auto;padding:2rem 1rem 4rem}.brandbar{display:flex;align-items:center;margin:0 0 .6rem}.brandbar svg{width:40px;height:40px;display:block}.logo-mono{display:none}h1{font-size:1.6rem;margin:.2rem 0 1rem}h2{font-size:1.15rem;margin:2rem 0 .6rem;border-bottom:1px solid var(--line);padding-bottom:.3rem}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1rem 1.25rem;margin:1rem 0}dl{display:grid;grid-template-columns:max-content 1fr;gap:.25rem 1rem;margin:0}dt{color:var(--mute)}dd{margin:0;overflow-wrap:anywhere}.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--card)}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{text-align:left;padding:.5rem .65rem;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}th{color:var(--mute);font-weight:600}tr:last-child td{border-bottom:0}.verdict{border-left:6px solid var(--warn);font-size:1.05rem}.verdict.bad{border-color:var(--bad)}.verdict.good{border-color:var(--ok)}.verdict b{font-size:1.3rem}.pill{display:inline-block;padding:.02rem .55rem;border-radius:99px;font-size:.78rem;border:1px solid currentColor;white-space:nowrap}.pill.ok{color:var(--ok)}.pill.warn{color:var(--warn)}.pill.bad{color:var(--bad)}.note{color:var(--mute);font-style:italic}pre{overflow:auto;background:var(--card);border:1px solid var(--line);padding:1rem;border-radius:8px;white-space:pre-wrap}footer{color:var(--mute);font-size:.85rem;margin-top:2rem}a{color:var(--brand)}.sticky{position:sticky;top:0;z-index:2}.gauge{display:flex;align-items:center;gap:1rem;margin:.6rem 0}.gauge svg{width:4.5rem;height:4.5rem}.filters{display:flex;flex-wrap:wrap;gap:.35rem .7rem;margin:.4rem 0;padding:.4rem 0;position:sticky;top:0;background:var(--bg)}.filters label{font-size:.85rem}details.sec{margin:.4rem 0}details.sec summary{cursor:pointer}details.sec summary h2{display:inline;border:0;margin:0}.gh-copy{width:100%;min-height:6rem;font:13px/1.45 ui-monospace,monospace;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:.7rem}@media(max-width:640px){.scroll{overflow:visible;border:0;background:transparent}.scroll table,.scroll tbody,.scroll tr,.scroll td{display:block;width:auto}.scroll thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.scroll tr{border:1px solid var(--line);border-radius:12px;margin:.75rem 0;padding:.35rem .75rem;background:var(--card)}.scroll td{border:0;padding:.35rem 0}.scroll td::before{content:attr(data-h);display:block;font-size:.72rem;color:var(--mute);font-weight:650}}body:has(#f-critical:not(:checked)) tr.sev-critical,body:has(#f-high:not(:checked)) tr.sev-high,body:has(#f-important:not(:checked)) tr.sev-important,body:has(#f-fail:not(:checked)) tr.sev-fail,body:has(#f-medium:not(:checked)) tr.sev-medium,body:has(#f-low:not(:checked)) tr.sev-low,body:has(#f-other:not(:checked)) tr.sev-other{display:none}@media print{.filters,.gh-copy{display:none!important}details.sec summary{display:block}body{background:#fff;color:#000}.logo-color{display:none}.logo-mono{display:block;color:#111}.scroll{overflow:visible}}`;
const OK = new Set(['pass', 'MATCH', 'satisfied', 'yes', 'READY_FOR_HUMAN_REVIEW', 'info']);
const BAD = new Set(['fail', 'MISMATCH', 'not_satisfied', 'important', 'tool_missing', 'ASSURANCE_FAILED', 'STALE_OR_MISSING', 'critical', 'high', 'eol']);
const WARN = new Set(['review', 'advisory', 'skipped', 'no', 'GAP', 'NOT_RUN', 'REVIEW', 'cannot_determine', 'GAPS_FOUND', 'HUMAN_REVIEW_REQUIRED', 'not_run', 'unverified_external_claim', 'medium', 'low', 'eol-soon']);
const pill = v => { const s = String(v); const c = OK.has(s) ? 'ok' : BAD.has(s) ? 'bad' : WARN.has(s) ? 'warn' : null; return c ? `<span class="pill ${c}">${esc(s)}</span>` : esc(s); };
const SEV_RANK = ['critical', 'high', 'important', 'fail', 'medium', 'low'];
const rowSev = row => {
  let best = 'other';
  for (const cell of row) {
    const name = String(cell);
    const rank = SEV_RANK.indexOf(name);
    if (rank >= 0 && (best === 'other' || rank < SEV_RANK.indexOf(best))) best = name;
  }
  return best;
};
const gauge = (passed, total) => {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round(100 * passed / total))) : 0;
  const turn = (pct / 100 * 100.53).toFixed(2);
  return `<div class="gauge" role="img" aria-label="${esc(String(passed))} of ${esc(String(total))} checks passed"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="none" stroke="var(--line)" stroke-width="3"/><circle cx="18" cy="18" r="16" fill="none" stroke="var(--ok)" stroke-width="3" stroke-dasharray="${turn} 100.53" stroke-linecap="round" transform="rotate(-90 18 18)"/></svg><b>${pct}%</b></div>`;
};
const commentBox = r => {
  const lines = [`## ${title(r)}`, '', `Verdict: ${r.verdict ?? r.reviewGate ?? 'n/a'}`];
  if (r.assurance) lines.push(`Checks: ${r.assurance.passed} passed, ${r.assurance.failed} failed, ${r.assurance.skipped} skipped of ${r.assurance.total}`);
  lines.push('', 'Self-assessment, not a certification. Select this text and copy it.');
  return `<h2 id="gh-copy-label">Copy as a GitHub comment</h2><textarea class="gh-copy" readonly aria-labelledby="gh-copy-label">${esc(lines.join('\n'))}</textarea>`;
};
const one = x => {
  if (x.t === 'meta') return `<section class="card"><dl>${x.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>`;
  if (x.t === 'verdict') { const cls = OK.has(x.v) ? 'good' : BAD.has(x.v) ? 'bad' : ''; return `<section class="card verdict sticky ${cls}" role="status"><b>Verdict: ${esc(x.v)}</b><br>${esc(x.note)}</section>`; }
  if (x.t === 'h') return `<details class="sec" open><summary><h2>${esc(x.x)}</h2></summary><div>`;
  if (x.t === 'p') return `<p>${esc(x.x)}</p>`;
  if (x.t === 'table') return `<div class="scroll"><table><thead><tr>${x.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${x.rows.map(row => `<tr class="sev-${rowSev(row)}">${row.map((c, i) => `<td data-h="${esc(x.head[i] || '')}">${pill(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (x.t === 'list') return `<ul>${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  if (x.t === 'checks') return `<ul style="list-style:none;padding-left:0">${x.items.map(i => `<li>☐ ${esc(i)}</li>`).join('')}</ul>`;
  if (x.t === 'note') return `<p class="note">${esc(x.x)}</p>`;
  return `<pre>${esc(x.x)}</pre>`;
};

export function renderHtml(r, options = {}) {
  const locale = LOCALES.includes(options.locale) ? options.locale : 'en';
  const parts = [];
  let open = false;
  const close = () => { if (open) { parts.push('</div></details>'); open = false; } };
  for (const block of blocks(r)) {
    if (block.t === 'h') { close(); parts.push(one(block)); open = true; continue; }
    parts.push(one(block));
  }
  close();
  const passed = r.assurance?.passed;
  const total = r.assurance?.total;
  const meter = Number.isInteger(passed) && Number.isInteger(total) ? gauge(passed, total) : '';
  const filters = `<fieldset class="filters"><legend>Show rows</legend>${[...SEV_RANK, 'other'].map(name => `<label><input id="f-${name}" type="checkbox" checked> ${esc(name)}</label>`).join('')}</fieldset>`;
  return `<!doctype html><html lang="${locale}" dir="${direction(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${esc(title(r))}</title><style>${CSS}</style></head><body><main><header class="brandbar"><span class="logo-color">${MARK}</span><span class="logo-mono">${MONO}</span></header><h1>${esc(title(r))}</h1><p>${esc(phrase(locale, 'next'))}: contribsutra explain ID</p>${meter}${filters}\n${parts.join('\n')}\n${commentBox(r)}\n<footer>ContribSutra AI ${esc(VERSION)} · Understand the code. Find your first win. Contribute with confidence. · created by Vatsal Shah · Apache-2.0 · no external resources</footer></main></body></html>`;
}
export function asFileFormats(report) { return {json: JSON.stringify(report, null, 2) + '\n', md: renderMarkdown(report), html: renderHtml(report)}; }
