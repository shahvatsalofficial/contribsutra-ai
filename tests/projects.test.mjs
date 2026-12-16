// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadSnapshot} from '../packages/grabs/load.mjs';
import {rankProjects, renderProjects, snapshotAgeDays} from '../packages/grabs/rank.mjs';
import {assertFetchUrl, buildSnapshot, githubRepo, parseProjectYaml, sampleNames} from '../packages/grabs/fetch.mjs';
import {projectsCommand} from '../packages/grabs/cli.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = 'https://api.github.com/repos/up-for-grabs/up-for-grabs.net/contents/_data/projects?ref=gh-pages';
const raw = 'https://raw.githubusercontent.com/up-for-grabs/up-for-grabs.net/gh-pages/_data/projects/a.yml';
const repoUrl = 'https://api.github.com/repos/acme/tool';
const now = '2026-12-16T00:00:00.000Z';

function project(overrides = {}) {
  return {
    name: 'acme/tool', url: 'https://github.com/acme/tool', archived: false,
    pushedAt: '2026-12-01T00:00:00Z', license: 'MIT', openIssues: 3, stars: 4,
    sources: ['up-for-grabs'], labels: ['good first issue'], ...overrides
  };
}

test('snapshot age and rank ignore label count', () => {
  assert.equal(snapshotAgeDays('2026-12-01T00:00:00Z', '2026-12-16T00:00:00Z'), 15);
  assert.throws(() => snapshotAgeDays('nope', now), /not a date/);
  const snapshot = {retrievedAt: now, limit: 'A saved cap that is long enough.', projects: [
    project(),
    project({name: 'acme/many', url: 'https://github.com/acme/many', labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']})
  ]};
  const ranked = rankProjects(snapshot, now);
  assert.equal(ranked.ranked[0].score, ranked.ranked[1].score);
  assert.equal(ranked.ageDays, 0);
  assert.match(renderProjects(ranked), /0 days old/);
});

test('health signals change the score and an archived repository is declined', () => {
  const snapshot = {retrievedAt: '2020-01-01T00:00:00Z', limit: 'A saved cap that is long enough.', projects: [
    project({archived: true, name: 'acme/old', url: 'https://github.com/acme/old'}),
    project({pushedAt: null, name: 'acme/none', url: 'https://github.com/acme/none'}),
    project({pushedAt: '2026-05-01T00:00:00Z', name: 'acme/mid', url: 'https://github.com/acme/mid'}),
    project({pushedAt: '2020-01-01T00:00:00Z', name: 'acme/stale', url: 'https://github.com/acme/stale'}),
    project({license: null, name: 'acme/nolicense', url: 'https://github.com/acme/nolicense'}),
    project({openIssues: 0, name: 'acme/zero', url: 'https://github.com/acme/zero'}),
    project({openIssues: 150, name: 'acme/manyissues', url: 'https://github.com/acme/manyissues'}),
    project({openIssues: null, name: 'acme/unknown', url: 'https://github.com/acme/unknown'})
  ]};
  const byName = Object.fromEntries(rankProjects(snapshot, now).ranked.map(row => [row.name, row]));
  assert.equal(byName['acme/old'].eligible, false);
  assert.equal(byName['acme/old'].score, 0);
  assert.match(byName['acme/none'].warnings.join(' '), /Last push time/);
  assert.match(byName['acme/mid'].reasons.join(' '), /365 days/);
  assert.match(byName['acme/stale'].warnings.join(' '), /older than 365/);
  assert.match(byName['acme/nolicense'].warnings.join(' '), /No SPDX/);
  assert.match(byName['acme/zero'].warnings.join(' '), /count is 0/);
  assert.match(byName['acme/manyissues'].warnings.join(' '), /above 100/);
  assert.match(byName['acme/unknown'].warnings.join(' '), /not in the snapshot/);
  assert.match(renderProjects(rankProjects(snapshot, now)), /Warning:/);
});

test('loader rejects a snapshot that is the wrong shape', () => {
  assert.throws(() => loadSnapshot('{"kind":"no"}'), /kind/);
  const ok = project();
  const body = {kind: 'contribsutra.project-snapshot', retrievedAt: now, limit: 'A saved cap that is long enough.', sources: [{name: 'up-for-grabs'}], projects: [ok]};
  assert.equal(loadSnapshot(JSON.stringify(body)).projects[0].name, 'acme/tool');
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: []})), /1 to 8/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, name: 'nope'}]})), /owner\/repo/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, archived: 'yes'}]})), /archived/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, pushedAt: 'yesterday'}]})), /pushedAt/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, license: 1}]})), /license/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, openIssues: 1.5}]})), /openIssues/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, stars: 1.2}]})), /stars/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, sources: []}]})), /sources/);
  assert.throws(() => loadSnapshot(JSON.stringify({...body, projects: [{...ok, labels: 'x'}]})), /labels/);
});

test('fetch helpers stay on the two allowlisted hosts', async () => {
  assert.throws(() => assertFetchUrl('http://api.github.com/x'), /not allowed/);
  assert.throws(() => assertFetchUrl('https://example.com/x'), /not allowed/);
  assert.throws(() => assertFetchUrl('https://api.github.com/../secret'), /not allowed/);
  assert.deepEqual(sampleNames([]), []);
  assert.deepEqual(sampleNames(['b.yml', 'not-yaml', 'a.yml']), ['a.yml', 'b.yml']);
  assert.equal(githubRepo('https://example.com/acme/tool'), null);
  assert.deepEqual(githubRepo('https://github.com/acme/tool'), {owner: 'acme', repo: 'tool'});
  assert.throws(() => parseProjectYaml('name: x\n'), /missing site/);
  assert.equal(parseProjectYaml("site: 'https://github.com/acme/tool'\nupforgrabs:\n  name: help wanted\n").label, 'help wanted');
  const calls = [];
  const yaml = "site: https://github.com/acme/tool\nupforgrabs:\n  name: good first issue\n";
  const payload = {
    [directory]: {json: [{name: 'a.yml'}]},
    [raw]: {text: yaml},
    [repoUrl]: {json: {private: false, archived: false, pushed_at: '2026-12-01T00:00:00Z', license: {spdx_id: 'MIT'}, open_issues_count: 3, stargazers_count: 9}}
  };
  const doFetch = async (url, options) => {
    calls.push(url);
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    const hit = payload[url];
    if (!hit) return {ok: false, status: 404};
    return {ok: true, status: 200, text: async () => hit.text || '', json: async () => hit.json};
  };
  const built = await buildSnapshot({doFetch, now, token: 'test-token'});
  assert.equal(built.projects[0].name, 'acme/tool');
  assert.equal(built.projects[0].license, 'MIT');
  assert.deepEqual(calls, [directory, raw, repoUrl]);
  const loose = await buildSnapshot({
    doFetch: async url => {
      if (url === directory) return {ok: true, json: async () => [{name: 'a.yml'}]};
      if (url === raw) return {ok: true, text: async () => yaml};
      return {ok: true, json: async () => ({private: false, archived: false, pushed_at: null, license: {spdx_id: 'NOASSERTION'}, open_issues_count: null, stargazers_count: null})};
    },
    now
  });
  assert.equal(loose.projects[0].license, null);
  assert.equal(loose.projects[0].stars, null);
  await assert.rejects(buildSnapshot({doFetch: async () => ({ok: true, json: async () => ({message: 'no'})}), now}), /not a list/);
  await assert.rejects(buildSnapshot({doFetch, now: 'today'}), /not a date/);
  const privateFetch = async url => {
    if (url === directory) return {ok: true, json: async () => [{name: 'a.yml'}]};
    if (url === raw) return {ok: true, text: async () => yaml};
    if (url === repoUrl) return {ok: true, json: async () => ({private: true, license: {spdx_id: 'NOASSERTION'}, pushed_at: 1, open_issues_count: 'x', stargazers_count: 'y'})};
    return {ok: false, status: 404};
  };
  await assert.rejects(buildSnapshot({doFetch: privateFetch, now}), /No public project/);
  await assert.rejects(buildSnapshot({
    doFetch: async url => url === directory ? {ok: true, json: async () => [{name: 'a.yml'}]} : {ok: true, text: async () => 'site: https://example.com/nope\n'},
    now
  }), /No public project/);
});

test('the saved snapshot ranks offline and the manual workflow does not run on pull requests', async () => {
  const saved = loadSnapshot(await readFile(path.join(root, 'packages/grabs/data/snapshot.json'), 'utf8'));
  const lines = [];
  await projectsCommand({'as-of': saved.retrievedAt}, {root, out: line => lines.push(line)});
  assert.match(lines[0], /0 days old/);
  assert.match(lines[0], /Offline copy/);
  const fetched = [];
  await projectsCommand({online: true, 'as-of': now, json: true}, {
    root,
    out: line => fetched.push(line),
    doFetch: async url => {
      if (url === directory) return {ok: true, json: async () => [{name: 'a.yml'}]};
      if (url === raw) return {ok: true, text: async () => "site: https://github.com/acme/tool\n"};
      return {ok: true, json: async () => ({private: false, archived: false, pushed_at: null, license: null, open_issues_count: null, stargazers_count: null})};
    }
  });
  assert.match(fetched[0], /acme\/tool/);
  const run = spawnSync(process.execPath, ['packages/cli/index.mjs', 'projects', '--as-of', saved.retrievedAt, '--json'], {cwd: root, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).ageDays, 0);
  const usage = spawnSync(process.execPath, ['scripts/projects-snapshot.mjs'], {cwd: root, encoding: 'utf8'});
  assert.equal(usage.status, 2);
  for (const file of ['.github/workflows/projects.yml', 'examples/projects-snapshot.yml']) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.match(text, /workflow_dispatch:/);
    assert.match(text, /scripts\/projects-snapshot\.mjs/);
    assert.doesNotMatch(text, /pull_request/);
  }
});
