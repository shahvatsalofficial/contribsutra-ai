// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export const LIMIT = 'Up to eight Up-For-Grabs project files, taken at even gaps from the file list GitHub returned. A file whose site is not a GitHub repository URL is skipped. The contents API stops at 1000 names, so this is not the full directory. goodfirstissue.dev and CodeTriage had no JSON document on the day this snapshot was built, so they are not included. Label names are stored and are not added to the score.';

const DIRECTORY = 'https://api.github.com/repos/up-for-grabs/up-for-grabs.net/contents/_data/projects?ref=gh-pages';
const RAW = 'https://raw.githubusercontent.com/up-for-grabs/up-for-grabs.net/gh-pages/_data/projects/';

export function assertFetchUrl(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || (parsed.host !== 'api.github.com' && parsed.host !== 'raw.githubusercontent.com')) throw new Error('Host is not allowed');
  if (url.includes('..')) throw new Error('Path is not allowed');
}

export function sampleNames(names, count = 8) {
  const sorted = [...names].filter(name => /^[A-Za-z0-9_.-]+\.yml$/.test(name)).sort((a, b) => a.localeCompare(b));
  if (sorted.length === 0) return [];
  const step = Math.max(1, Math.floor(sorted.length / count));
  const picked = [];
  for (let i = 0; i < sorted.length && picked.length < count; i += step) picked.push(sorted[i]);
  return picked;
}

export function githubRepo(site) {
  const match = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/.exec(String(site || '').trim());
  return match ? {owner: match[1], repo: match[2]} : null;
}

function unquote(value) {
  const text = String(value || '').trim();
  if ((text.startsWith("'") && text.endsWith("'")) || (text.startsWith('"') && text.endsWith('"'))) return text.slice(1, -1);
  return text;
}

export function parseProjectYaml(text) {
  const site = /^site:\s*(\S+)/m.exec(text);
  const label = /upforgrabs:\s*\n\s+name:\s*(.+)/.exec(text);
  if (!site) throw new Error('Project file is missing site');
  return {site: unquote(site[1]), label: label ? unquote(label[1]) : ''};
}

async function request(url, doFetch, token, asText) {
  assertFetchUrl(url);
  const headers = {'User-Agent': 'contribsutra-ai', Accept: asText ? 'text/plain' : 'application/vnd.github+json'};
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await doFetch(url, {redirect: 'error', headers});
  if (!response.ok) throw new Error(`Remote answered ${response.status}`);
  return asText ? response.text() : response.json();
}

export async function buildSnapshot({doFetch = fetch, now, token = ''} = {}) {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(now || '')) throw new Error('Snapshot clock is not a date');
  const directory = await request(DIRECTORY, doFetch, token, false);
  if (!Array.isArray(directory)) throw new Error('Project directory was not a list');
  const names = sampleNames(directory.map(item => item?.name).filter(Boolean));
  const projects = [];
  const skipped = [];
  for (const file of names) {
    try {
      const yaml = await request(RAW + file, doFetch, token, true);
      const parsed = parseProjectYaml(yaml);
      const repo = githubRepo(parsed.site);
      if (!repo) { skipped.push({file, reason: 'site is not a GitHub repository URL'}); continue; }
      const body = await request(`https://api.github.com/repos/${repo.owner}/${repo.repo}`, doFetch, token, false);
      if (body.private === true) { skipped.push({file, reason: 'repository is private'}); continue; }
      const name = `${repo.owner}/${repo.repo}`;
      projects.push({
        name,
        url: `https://github.com/${name}`,
        archived: body.archived === true,
        pushedAt: typeof body.pushed_at === 'string' ? body.pushed_at : null,
        license: typeof body.license?.spdx_id === 'string' && body.license.spdx_id !== 'NOASSERTION' ? body.license.spdx_id : null,
        openIssues: Number.isInteger(body.open_issues_count) ? body.open_issues_count : null,
        stars: Number.isInteger(body.stargazers_count) ? body.stargazers_count : null,
        sources: ['up-for-grabs'],
        labels: parsed.label ? [parsed.label] : []
      });
    } catch (error) {
      skipped.push({file, reason: error.message});
    }
  }
  if (projects.length < 1) throw new Error('No public project could be read');
  return {
    kind: 'contribsutra.project-snapshot',
    retrievedAt: now,
    limit: LIMIT,
    sources: [{name: 'up-for-grabs', url: 'https://github.com/up-for-grabs/up-for-grabs.net'}],
    absent: ['goodfirstissue.dev', 'codetriage.com'],
    directoryCount: directory.length,
    projects,
    skipped
  };
}
