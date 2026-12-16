// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  MAX_COMMENT_CHARS,
  STICKY_MARKER,
  redactSecrets,
  renderStickyComment,
  shouldPostSticky,
  upsertStickyComment
} from '../packages/unique/sticky.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = 'ghp_testtokenvalue123';

function report(findings) {
  return {findings};
}

test('posting stays off unless the workflow opts in and the token can write', () => {
  assert.deepEqual(shouldPostSticky({comment: 'false', prNumber: 4, token}), {post: false, reason: 'opt-out'});
  assert.deepEqual(shouldPostSticky({comment: true, isFork: 'true', prNumber: 4, token}), {post: false, reason: 'fork'});
  assert.deepEqual(shouldPostSticky({comment: 'true', prNumber: '0', token}), {post: false, reason: 'no-pull-request'});
  assert.deepEqual(shouldPostSticky({comment: 'true', prNumber: 4, token: 'short'}), {post: false, reason: 'no-token'});
  assert.deepEqual(shouldPostSticky({comment: 'true', prNumber: '12', token}), {post: true, prNumber: 12});
});

test('the comment is plain language, capped, and free of secrets', () => {
  const empty = renderStickyComment(report([]), {reportUrl: 'http://evil.example/x'});
  assert.match(empty, /No findings matched/);
  assert.equal(empty.includes('evil.example'), false);
  assert.match(empty, new RegExp(STICKY_MARKER));
  const linked = renderStickyComment(report([]), {reportUrl: 'https://github.com/acme/app/actions/runs/1'});
  assert.match(linked, /https:\/\/github.com\/acme\/app\/actions\/runs\/1/);
  const leaked = renderStickyComment(report([{
    severity: 'low',
    title: `token ${token} in the title`,
    path: 'src/app.js',
    line: 3
  }]));
  assert.equal(leaked.includes(token), false);
  assert.match(leaked, /\[redacted\]/);
  assert.match(redactSecrets(`Bearer ${token}`), /\[redacted\]/);
  const many = Array.from({length: 30}, (_, index) => ({severity: 'info', title: `finding ${index} ${'x'.repeat(180)}`, path: 'a.js', line: index + 1}));
  const capped = renderStickyComment(report(many), {maxChars: 900});
  assert.ok(capped.length <= 900);
  assert.match(capped, /size cap|Comment truncated/);
  assert.throws(() => renderStickyComment(null), TypeError);
  const wide = renderStickyComment(report([{title: 'y'.repeat(5000), severity: 'high'}]), {maxChars: MAX_COMMENT_CHARS});
  assert.ok(wide.length <= MAX_COMMENT_CHARS);
});

test('a second run updates the same comment and a read-only token does not create one', async () => {
  const store = [];
  let id = 1;
  const request = async (url, options) => {
    const method = options.method || 'GET';
    if (method === 'GET') return {ok: true, status: 200, json: async () => store.map(item => ({id: item.id, body: item.body}))};
    const payload = JSON.parse(options.body);
    if (method === 'POST') {
      const item = {id: id++, body: payload.body};
      store.push(item);
      return {ok: true, status: 201, json: async () => ({id: item.id})};
    }
    const commentId = Number(url.split('/').pop());
    const item = store.find(entry => entry.id === commentId);
    item.body = payload.body;
    return {ok: true, status: 200, json: async () => ({id: item.id})};
  };
  const first = renderStickyComment(report([{severity: 'low', title: 'First', path: 'a.js', line: 1}]));
  const created = await upsertStickyComment({request, repository: 'acme/app', prNumber: 7, token, body: first});
  assert.equal(created.posted, true);
  assert.equal(created.updated, false);
  assert.equal(store.length, 1);
  const second = renderStickyComment(report([{severity: 'medium', title: 'Second', path: 'b.js', line: 2}]));
  const updated = await upsertStickyComment({request, repository: 'acme/app', prNumber: 7, token, body: second});
  assert.equal(updated.updated, true);
  assert.equal(updated.id, created.id);
  assert.equal(store.length, 1);
  assert.match(store[0].body, /Second/);
});

test('refuses a bad host, a bad target, and a write that the token cannot perform', async () => {
  let calls = 0;
  const request = async () => {
    calls += 1;
    return {ok: false, status: 403, json: async () => ({})};
  };
  const body = renderStickyComment(report([]));
  const blocked = await upsertStickyComment({request, apiBase: 'https://example.com', repository: 'acme/app', prNumber: 1, token, body});
  assert.equal(blocked.reason, 'host-not-allowed');
  assert.equal(calls, 0);
  const odd = await upsertStickyComment({request, repository: 'acme/../app', prNumber: 1, token, body});
  assert.equal(odd.reason, 'bad-target');
  const denied = await upsertStickyComment({request, repository: 'acme/app', prNumber: 1, token, body});
  assert.equal(denied.reason, 'read-only');
  const writeDenied = await upsertStickyComment({
    request: async (url, options) => options.method === 'GET'
      ? {ok: true, status: 200, json: async () => []}
      : {ok: false, status: 403, json: async () => ({})},
    repository: 'acme/app',
    prNumber: 1,
    token,
    body
  });
  assert.equal(writeDenied.reason, 'read-only');
  const blown = await upsertStickyComment({
    request: async () => {
      throw new Error(`network down ${token}`);
    },
    repository: 'acme/app',
    prNumber: 1,
    token,
    body
  });
  assert.equal(blown.reason, 'request-failed');
  assert.equal(JSON.stringify(blown).includes(token), false);
  assert.equal((await upsertStickyComment({request, repository: 'acme/app', prNumber: 1, token, body: 'no marker'})).reason, 'bad-body');
  await assert.rejects(() => upsertStickyComment({repository: 'acme/app', prNumber: 1, token, body}), TypeError);
});

test('the audit script stays quiet when comment is false', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-sticky-'));
  const summary = path.join(dir, 'summary.md');
  const sarif = path.join(dir, 'out.sarif');
  const run = spawnSync(process.execPath, ['scripts/action-audit.mjs'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      CS_ROOT: 'fixtures/demo-repo',
      CS_SARIF_FILE: sarif,
      CS_FAIL_ON: 'none',
      CS_COMMENT: 'false',
      CS_PR_NUMBER: '9',
      CS_REPOSITORY: 'acme/app',
      CS_IS_FORK: 'false',
      GITHUB_TOKEN: token,
      GITHUB_STEP_SUMMARY: summary
    }
  });
  assert.equal(run.status, 0, run.stderr);
  const text = await readFile(summary, 'utf8');
  assert.match(text, /opt-out/);
  assert.equal(text.includes(token), false);
  assert.equal((await readFile(sarif, 'utf8')).includes('"version": "2.1.0"'), true);
});

test('the workflow and the example stay opt-in and do not use pull_request_target', async () => {
  for (const file of ['.github/workflows/sticky.yml', 'examples/sticky-comment.yml', '.github/actions/audit/action.yml']) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.doesNotMatch(text, /pull_request_target/, file);
    assert.match(text, /CONTRIBSUTRA_STICKY|default: 'false'/, file);
  }
  const workflow = await readFile(path.join(root, '.github/workflows/sticky.yml'), 'utf8');
  assert.match(workflow, /^permissions:\n  contents: read\n/m);
  assert.match(workflow, /issues: write/);
  assert.match(workflow, /pull-requests: write/);
  assert.match(workflow, /fork != true/);
  assert.match(workflow, /timeout-minutes: 15/);
  assert.match(workflow, /node scripts\/action-audit\.mjs/);
  const example = await readFile(path.join(root, 'examples/sticky-comment.yml'), 'utf8');
  assert.match(example, /uses: \.\/\.github\/actions\/audit/);
  assert.match(example, /comment:/);
});
