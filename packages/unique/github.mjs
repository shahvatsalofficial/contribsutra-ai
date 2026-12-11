// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const REPO_SLUG_RE = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const DEFAULT_API_BASE = 'https://api.github.com';
const MAX_PAGES_LIMIT = 20;
const MAX_RETRIES = 2;
const MAX_BACKOFF_MS = 5000;
const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

export function parseRepoSlug(repo) {
  if (typeof repo !== 'string') {
    throw new Error('Repository slug must be a string in "owner/repo" format.');
  }
  const trimmed = repo.trim();
  if (!trimmed || trimmed.length > 200 || !REPO_SLUG_RE.test(trimmed)) {
    throw new Error(`Invalid repository slug "${trimmed}". Expected "owner/repo" using only letters, digits, ".", "_", or "-".`);
  }
  const [owner, name] = trimmed.split('/');
  if (owner === '.' || owner === '..' || name === '.' || name === '..') {
    throw new Error(`Invalid repository slug "${trimmed}". Path traversal segments are not allowed.`);
  }
  return {owner, name, slug: `${owner}/${name}`};
}

function validateApiBase(apiBase) {
  if (typeof apiBase !== 'string' || !apiBase.trim() || apiBase.length > 512) {
    throw new Error('apiBase must be a valid non-empty URL string.');
  }
  let parsed;
  try {
    parsed = new URL(apiBase.trim());
  } catch {
    throw new Error(`Invalid apiBase URL: "${apiBase}".`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('apiBase URL must not contain embedded credentials.');
  }
  const isHttps = parsed.protocol === 'https:';
  const isLocalHttp = parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (!isHttps && !isLocalHttp) {
    throw new Error(`Refusing insecure apiBase "${apiBase}". Use https:// (or http://127.0.0.1 / http://localhost for local tests).`);
  }
  return parsed.toString().replace(/\/+$/, '');
}

function validateToken(token) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error(
      'A fine-grained read-only GitHub token is required for live GitHub fetches. ' +
      'Offline issue snapshots remain the default; pass a non-empty read-only token to opt in.'
    );
  }
  const trimmed = token.trim();
  if (trimmed.length > 512 || /[\r\n]/.test(trimmed)) {
    throw new Error('Invalid GitHub token format.');
  }
  return trimmed;
}

function parseRateLimit(headers) {
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');
  const limitRaw = headers.get('x-ratelimit-limit');
  const retryAfterRaw = headers.get('retry-after');
  return {
    limit: limitRaw !== null && Number.isFinite(Number(limitRaw)) ? Number(limitRaw) : null,
    remaining: remainingRaw !== null && Number.isFinite(Number(remainingRaw)) ? Number(remainingRaw) : null,
    resetAt: resetRaw !== null && Number.isFinite(Number(resetRaw)) ? new Date(Number(resetRaw) * 1000).toISOString() : null,
    retryAfterSeconds: retryAfterRaw !== null && Number.isFinite(Number(retryAfterRaw)) ? Number(retryAfterRaw) : null
  };
}

function cacheFilePath(cacheDir, url) {
  const hash = createHash('sha256').update(url).digest('hex');
  return path.join(cacheDir, `${hash}.json`);
}

async function readCache(cacheDir, url) {
  if (!cacheDir) return null;
  try {
    const raw = await readFile(cacheFilePath(cacheDir, url), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.etag === 'string' && 'body' in parsed) {
      return parsed;
    }
  } catch {
    // Cache miss or unreadable cache entry; proceed with fresh fetch.
  }
  return null;
}

async function writeCache(cacheDir, url, etag, body) {
  if (!cacheDir || !etag) return;
  await mkdir(cacheDir, {recursive: true});
  await writeFile(cacheFilePath(cacheDir, url), JSON.stringify({etag, body}), 'utf8');
}

function defaultSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function computeBackoffMs(rateLimit, attempt) {
  if (rateLimit.retryAfterSeconds !== null && rateLimit.retryAfterSeconds >= 0) {
    return Math.min(rateLimit.retryAfterSeconds * 1000, MAX_BACKOFF_MS);
  }
  return Math.min(250 * (2 ** attempt), MAX_BACKOFF_MS);
}

function normalizeIssue(raw) {
  const labels = Array.isArray(raw.labels)
    ? raw.labels.map(l => (typeof l === 'string' ? l : l?.name)).filter(x => typeof x === 'string')
    : [];
  const assignees = Array.isArray(raw.assignees)
    ? raw.assignees.map(a => (typeof a === 'string' ? a : a?.login)).filter(x => typeof x === 'string')
    : [];
  const assignee = typeof raw.assignee === 'string'
    ? raw.assignee
    : (raw.assignee?.login ?? (assignees[0] ?? null));
  return {
    number: raw.number,
    title: typeof raw.title === 'string' ? raw.title : '',
    body: typeof raw.body === 'string' ? raw.body : '',
    state: typeof raw.state === 'string' ? raw.state : 'open',
    locked: Boolean(raw.locked),
    pull_request: raw.pull_request ? {url: raw.pull_request.url || null} : undefined,
    assignee,
    assignees,
    labels,
    created_at: raw.created_at ?? null,
    updated_at: raw.updated_at ?? null,
    user: typeof raw.user === 'string' ? raw.user : (raw.user?.login ?? null),
    html_url: raw.html_url ?? null
  };
}

function normalizePr(raw) {
  return {
    number: raw.number,
    title: typeof raw.title === 'string' ? raw.title : '',
    body: typeof raw.body === 'string' ? raw.body : '',
    state: typeof raw.state === 'string' ? raw.state : 'open',
    draft: Boolean(raw.draft),
    user: typeof raw.user === 'string' ? raw.user : (raw.user?.login ?? null),
    created_at: raw.created_at ?? null,
    updated_at: raw.updated_at ?? null,
    html_url: raw.html_url ?? null
  };
}

export async function fetchGitHubIssues({
  repo,
  token,
  cacheDir = null,
  apiBase = DEFAULT_API_BASE,
  maxPages = 3,
  includeDetails = false,
  sleep = defaultSleep,
  fetchImpl = fetch
} = {}) {
  const {owner, name, slug} = parseRepoSlug(repo);
  const cleanToken = validateToken(token);
  const baseUrl = validateApiBase(apiBase);

  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > MAX_PAGES_LIMIT) {
    throw new Error(`maxPages must be an integer between 1 and ${MAX_PAGES_LIMIT}.`);
  }
  if (cacheDir !== null && (typeof cacheDir !== 'string' || !cacheDir.trim())) {
    throw new Error('cacheDir must be a non-empty string path or null.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetchImpl must be a function.');
  }
  if (typeof sleep !== 'function') {
    throw new Error('sleep must be a function.');
  }

  let anyCached = false;
  let lastRateLimit = {limit: null, remaining: null, resetAt: null, retryAfterSeconds: null};

  async function githubGet(endpoint, {allowNotFound = false} = {}) {
    const url = `${baseUrl}${endpoint}`;
    const cachedEntry = await readCache(cacheDir, url);

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${cleanToken}`,
        'User-Agent': 'ContribSutra-AI/0.4 (read-only)'
      };
      if (cachedEntry?.etag) {
        headers['If-None-Match'] = cachedEntry.etag;
      }

      const res = await fetchImpl(url, {method: 'GET', headers});
      lastRateLimit = parseRateLimit(res.headers);

      if (res.status === 304 && cachedEntry) {
        anyCached = true;
        return cachedEntry.body;
      }
      if (res.status === 404 && allowNotFound) {
        return null;
      }
      if (res.status === 401) {
        throw new Error(
          'GitHub rejected the token (401 Unauthorized). ' +
          'Check that your fine-grained read-only token is valid and has not expired or been revoked.'
        );
      }

      const isRateLimited = res.status === 429 || (
        res.status === 403 && (
          lastRateLimit.remaining === 0 ||
          lastRateLimit.retryAfterSeconds !== null
        )
      );

      if (isRateLimited) {
        if (attempt < MAX_RETRIES) {
          await sleep(computeBackoffMs(lastRateLimit, attempt));
          continue;
        }
        const resetHint = lastRateLimit.resetAt ? ` Rate limit resets at ${lastRateLimit.resetAt}.` : '';
        throw new Error(
          `GitHub API rate limit exhausted (${res.status}) after ${MAX_RETRIES + 1} attempts.${resetHint} ` +
          'Retry later or use an offline issue snapshot.'
        );
      }

      if (!res.ok) {
        throw new Error(`GitHub API request failed with status ${res.status} for ${endpoint}.`);
      }

      const body = await res.json();
      const etag = res.headers.get('etag');
      if (etag) {
        await writeCache(cacheDir, url, etag, body);
      }
      return body;
    }

    /* c8 ignore next */
    throw new Error(`GitHub API request failed for ${endpoint}.`);
  }

  const rawIssues = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const pageItems = await githubGet(`/repos/${owner}/${name}/issues?state=open&per_page=100&page=${page}`);
    if (!Array.isArray(pageItems) || pageItems.length === 0) break;
    rawIssues.push(...pageItems);
    if (pageItems.length < 100) break;
  }

  const issues = rawIssues.map(normalizeIssue);

  const rawPrs = await githubGet(`/repos/${owner}/${name}/pulls?state=open&per_page=100&page=1`, {allowNotFound: true});
  const openPullRequests = Array.isArray(rawPrs) ? rawPrs.map(normalizePr) : [];

  const rawLabels = await githubGet(`/repos/${owner}/${name}/labels?per_page=100`, {allowNotFound: true});
  const labels = Array.isArray(rawLabels)
    ? rawLabels.map(l => ({name: l.name, description: l.description ?? '', color: l.color ?? ''}))
    : [];

  let codeowners = null;
  for (const candidate of CODEOWNERS_PATHS) {
    const fileRes = await githubGet(`/repos/${owner}/${name}/contents/${candidate}`, {allowNotFound: true});
    if (fileRes && typeof fileRes.content === 'string') {
      codeowners = {
        path: candidate,
        content: Buffer.from(fileRes.content, 'base64').toString('utf8')
      };
      break;
    }
  }

  if (includeDetails) {
    for (const issue of issues) {
      if (issue.pull_request) continue;
      const [commentsData, timelineData] = await Promise.all([
        githubGet(`/repos/${owner}/${name}/issues/${issue.number}/comments?per_page=100`, {allowNotFound: true}),
        githubGet(`/repos/${owner}/${name}/issues/${issue.number}/timeline?per_page=100`, {allowNotFound: true})
      ]);
      issue.commentsData = Array.isArray(commentsData) ? commentsData : [];
      issue.timeline = Array.isArray(timelineData) ? timelineData : [];
    }
  }

  return {
    repo: slug,
    fetchedAt: new Date().toISOString(),
    network: 'github.com read-only',
    cached: anyCached,
    rateLimit: lastRateLimit,
    issues,
    openPullRequests,
    codeowners,
    labels
  };
}
