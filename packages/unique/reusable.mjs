// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export const FAIL_LEVELS = Object.freeze(['none', 'info', 'review', 'important']);
const RANK = {info: 1, review: 2, important: 3};
const SECRET = /\b(?:ghp_|github_pat_|ghs_|gho_|ghu_|glpat-)[A-Za-z0-9_]{8,}\b|Bearer\s+[A-Za-z0-9._-]{8,}/g;

export function redactSecrets(value) {
  return String(value ?? '').replace(SECRET, '[redacted]');
}

export function summarizeScan(report, {failOn = 'none'} = {}) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.findings)) {
    throw new TypeError('scan report is required');
  }
  if (!FAIL_LEVELS.includes(failOn)) throw new Error('fail-on must be none, info, review, or important');
  const findings = report.findings.filter(item => item && typeof item === 'object');
  const partial = findings.some(item => item.id === 'SCAN_PARTIAL');
  let highest = 0;
  for (const finding of findings) highest = Math.max(highest, RANK[finding.severity] || 0);
  const names = ['none', 'info', 'review', 'important'];
  const verdict = partial ? 'partial' : findings.length === 0 ? 'clear' : 'gaps';
  const ids = findings.slice(0, 5).map(item => redactSecrets(item.id || 'finding').replace(/[^\w.-]/g, '').slice(0, 40));
  const summary = redactSecrets(`${verdict}; ${findings.length} findings; highest ${names[highest]}; ${ids.join(', ') || 'none'}`)
    .replace(/[\r\n%]/g, ' ')
    .slice(0, 400);
  const threshold = RANK[failOn] || 0;
  const failed = failOn !== 'none' && findings.some(item => (RANK[item.severity] || 0) >= threshold);
  return {verdict, findingCount: String(findings.length), summary, ok: !failed};
}
