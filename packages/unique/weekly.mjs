// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {redactSecrets} from './reusable.mjs';

export const WEEKLY_MARKER = '<!-- contribsutra-weekly -->';
export const WEEKLY_TITLE = 'ContribSutra weekly scan';
export const MAX_ISSUE_CHARS = 4000;
export const MAX_ISSUE_PAGES = 2;

const NAME = /^[A-Za-z0-9_.-]+$/;

function cell(value) {
  return redactSecrets(value).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim().slice(0, 240);
}

export function shouldTrackWeekly({track, isFork, token} = {}) {
  if (track !== true && track !== 'true') return {track: false, reason: 'opt-out'};
  if (isFork === true || isFork === 'true') return {track: false, reason: 'fork'};
  if (typeof token !== 'string' || token.length < 8) return {track: false, reason: 'no-token'};
  return {track: true};
}

export function renderWeeklyIssue({summary = '', verdict = 'unknown', findingCount = '0'} = {}) {
  const body = [
    WEEKLY_MARKER,
    'This is the one weekly tracking issue. The next run edits this issue. It does not open a second one.',
    '',
    '| What | Result |',
    '| --- | --- |',
    `| Verdict | ${cell(verdict)} |`,
    `| Findings | ${cell(findingCount)} |`,
    `| Summary | ${cell(summary || 'No summary was provided.')} |`,
    '',
    'The command line does not open issues. Remove the workflow to stop.'
  ].join('\n');
  return body.length > MAX_ISSUE_CHARS ? `${body.slice(0, MAX_ISSUE_CHARS - 20).trimEnd()}\n\n_Truncated._\n` : body;
}

function repositoryParts(repository) {
  const parts = String(repository || '').split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!NAME.test(owner) || !NAME.test(repo) || owner.includes('..') || repo.includes('..')) return null;
  return {owner, repo};
}

function quiet(token) {
  return {opened: false, reason: 'request-failed', tokenSeen: Boolean(token)};
}

export async function upsertWeeklyIssue({
  request,
  apiBase = 'https://api.github.com',
  repository,
  token,
  title = WEEKLY_TITLE,
  body
} = {}) {
  if (typeof request !== 'function') throw new TypeError('request is required');
  if (typeof body !== 'string' || !body.includes(WEEKLY_MARKER)) return {opened: false, reason: 'bad-body'};
  if (body.length > MAX_ISSUE_CHARS) return {opened: false, reason: 'too-long'};
  if (typeof title !== 'string' || title.length < 3 || title.length > 120) return {opened: false, reason: 'bad-title'};
  const names = repositoryParts(repository);
  if (!names) return {opened: false, reason: 'bad-target'};
  if (typeof token !== 'string' || token.length < 8) return {opened: false, reason: 'no-token'};
  let base;
  try {
    base = new URL(apiBase);
  } catch {
    return {opened: false, reason: 'host-not-allowed'};
  }
  if (base.protocol !== 'https:' || base.hostname !== 'api.github.com' || base.username || base.password) {
    return {opened: false, reason: 'host-not-allowed'};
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
    for (let page = 1; page <= MAX_ISSUE_PAGES; page += 1) {
      const listUrl = `${base.origin}/repos/${names.owner}/${names.repo}/issues?state=open&per_page=100&page=${page}`;
      const listed = await request(listUrl, {method: 'GET', headers, redirect: 'error'});
      if (listed.status === 401 || listed.status === 403 || listed.status === 404) {
        return {opened: false, reason: 'read-only', status: listed.status};
      }
      if (!listed.ok) return {opened: false, reason: 'list-failed', status: listed.status};
      const batch = await listed.json();
      if (!Array.isArray(batch)) return {opened: false, reason: 'list-failed'};
      seen.push(...batch.filter(item => item && !item.pull_request));
      if (batch.length < 100) break;
    }
    const existing = seen.find(item => Number.isInteger(item.number) && typeof item.body === 'string' && item.body.includes(WEEKLY_MARKER));
    const url = existing
      ? `${base.origin}/repos/${names.owner}/${names.repo}/issues/${existing.number}`
      : `${base.origin}/repos/${names.owner}/${names.repo}/issues`;
    const written = await request(url, {
      method: existing ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({title, body}),
      redirect: 'error'
    });
    if (written.status === 401 || written.status === 403) return {opened: false, reason: 'read-only', status: written.status};
    if (!written.ok) return {opened: false, reason: 'write-failed', status: written.status};
    const payload = await written.json();
    const number = existing ? existing.number : payload.number;
    return {opened: true, updated: Boolean(existing), number: Number.isInteger(number) ? number : null};
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (token && message.includes(token)) return quiet(token);
    return {opened: false, reason: 'request-failed'};
  }
}
