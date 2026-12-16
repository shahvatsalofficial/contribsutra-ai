// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export const STICKY_MARKER = '<!-- contribsutra-sticky -->';
export const MAX_COMMENT_CHARS = 4000;
export const MAX_LISTED_FINDINGS = 5;
export const MAX_COMMENT_PAGES = 2;

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];
const NAME = /^[A-Za-z0-9_.-]+$/;
const SECRET = /\b(?:ghp_|github_pat_|ghs_|gho_|ghu_|glpat-)[A-Za-z0-9_]{8,}\b|Bearer\s+[A-Za-z0-9._-]{8,}/g;

function assertReport(report) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.findings)) {
    throw new TypeError('intelReport must be an object with a findings array');
  }
}

export function redactSecrets(value) {
  return String(value ?? '').replace(SECRET, '[redacted]');
}

function cell(value) {
  return redactSecrets(value).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim().slice(0, 180);
}

function reportLink(reportUrl) {
  if (typeof reportUrl !== 'string' || reportUrl.length === 0) return null;
  let url;
  try {
    url = new URL(reportUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password) return null;
  if (url.href.length > 300) return null;
  return url.href;
}

export function shouldPostSticky({comment, isFork, prNumber, token} = {}) {
  if (comment !== true && comment !== 'true') return {post: false, reason: 'opt-out'};
  if (isFork === true || isFork === 'true') return {post: false, reason: 'fork'};
  const number = Number(prNumber);
  if (!Number.isInteger(number) || number < 1) return {post: false, reason: 'no-pull-request'};
  if (typeof token !== 'string' || token.length < 8) return {post: false, reason: 'no-token'};
  return {post: true, prNumber: number};
}

export function renderStickyComment(report, {reportUrl = '', maxChars = MAX_COMMENT_CHARS} = {}) {
  assertReport(report);
  const findings = report.findings.filter(item => item && typeof item === 'object');
  const counts = Object.fromEntries(SEVERITY_ORDER.map(name => [name, 0]));
  for (const finding of findings) {
    const severity = SEVERITY_ORDER.includes(finding.severity) ? finding.severity : 'info';
    counts[severity] += 1;
  }
  const highest = SEVERITY_ORDER.find(name => counts[name] > 0) || 'none';
  const link = reportLink(reportUrl);
  const reportCell = link ? `[Actions run](${link})` : 'the SARIF file on this job';
  const head = [
    STICKY_MARKER,
    'ContribSutra AI read this repository on the runner. It did not change files and it did not open a pull request.',
    '',
    '| What | Result |',
    '| --- | --- |',
    `| Findings | ${findings.length} |`,
    `| Highest severity | ${highest} |`,
    `| Full report | ${reportCell} |`,
    ''
  ];
  const rows = findings.slice(0, MAX_LISTED_FINDINGS).map((finding, index) => {
    const where = finding.path
      ? `${cell(finding.path)}${Number.isInteger(finding.line) && finding.line > 0 ? `:${finding.line}` : ''}`
      : 'no file';
    const title = cell(finding.title || finding.id || 'Finding');
    return `${index + 1}. ${title} (${where}).`;
  });
  const tail = [
    '',
    'This comment is updated on the next run. Set comment to false, or set the repository variable CONTRIBSUTRA_STICKY to false, to stop. The command line never posts.',
    ''
  ];
  let omitted = findings.length > rows.length;
  let body = `${head.join('\n')}${rows.length ? `Top findings:\n\n${rows.join('\n')}\n` : 'No findings matched this offline scan.\n'}${tail.join('\n')}`;
  while (body.length > maxChars && rows.length > 0) {
    rows.pop();
    omitted = true;
    body = `${head.join('\n')}${rows.length ? `Top findings:\n\n${rows.join('\n')}\n` : ''}${omitted ? 'Some findings were left out because this comment has a size cap.\n' : ''}${tail.join('\n')}`;
  }
  if (body.length > maxChars) {
    body = `${body.slice(0, Math.max(0, maxChars - 48)).trimEnd()}\n\n_Comment truncated._\n`;
  }
  if (!body.includes(STICKY_MARKER)) body = `${STICKY_MARKER}\n${body}`;
  return body;
}

function quiet(token, error) {
  const message = error instanceof Error ? error.message : '';
  if (token && message.includes(token)) return {posted: false, reason: 'request-failed'};
  return {posted: false, reason: 'request-failed'};
}

function repositoryParts(repository) {
  const parts = String(repository || '').split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!NAME.test(owner) || !NAME.test(repo) || owner.includes('..') || repo.includes('..')) return null;
  return {owner, repo};
}

export async function upsertStickyComment({
  request,
  apiBase = 'https://api.github.com',
  repository,
  prNumber,
  token,
  body,
  marker = STICKY_MARKER
} = {}) {
  if (typeof request !== 'function') throw new TypeError('request is required');
  if (typeof body !== 'string' || !body.includes(marker)) return {posted: false, reason: 'bad-body'};
  if (body.length > MAX_COMMENT_CHARS) return {posted: false, reason: 'too-long'};
  const names = repositoryParts(repository);
  const number = Number(prNumber);
  if (!names || !Number.isInteger(number) || number < 1) return {posted: false, reason: 'bad-target'};
  if (typeof token !== 'string' || token.length < 8) return {posted: false, reason: 'no-token'};
  let base;
  try {
    base = new URL(apiBase);
  } catch {
    return {posted: false, reason: 'host-not-allowed'};
  }
  if (base.protocol !== 'https:' || base.hostname !== 'api.github.com' || base.username || base.password) {
    return {posted: false, reason: 'host-not-allowed'};
  }
  const headers = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
    'user-agent': 'contribsutra-ai',
    'x-github-api-version': '2022-11-28'
  };
  try {
    const seen = [];
    for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
      const listUrl = `${base.origin}/repos/${names.owner}/${names.repo}/issues/${number}/comments?per_page=100&page=${page}`;
      const listed = await request(listUrl, {method: 'GET', headers, redirect: 'error'});
      if (listed.status === 401 || listed.status === 403 || listed.status === 404) {
        return {posted: false, reason: 'read-only', status: listed.status};
      }
      if (!listed.ok) return {posted: false, reason: 'list-failed', status: listed.status};
      const batch = await listed.json();
      if (!Array.isArray(batch)) return {posted: false, reason: 'list-failed'};
      seen.push(...batch);
      if (batch.length < 100) break;
    }
    const existing = seen.find(item => item && Number.isInteger(item.id) && typeof item.body === 'string' && item.body.includes(marker));
    const url = existing
      ? `${base.origin}/repos/${names.owner}/${names.repo}/issues/comments/${existing.id}`
      : `${base.origin}/repos/${names.owner}/${names.repo}/issues/${number}/comments`;
    const written = await request(url, {
      method: existing ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({body}),
      redirect: 'error'
    });
    if (written.status === 401 || written.status === 403) {
      return {posted: false, reason: 'read-only', status: written.status};
    }
    if (!written.ok) return {posted: false, reason: 'write-failed', status: written.status};
    const payload = await written.json();
    const id = existing ? existing.id : payload.id;
    return {posted: true, updated: Boolean(existing), id: Number.isInteger(id) ? id : null};
  } catch (error) {
    return quiet(token, error);
  }
}
