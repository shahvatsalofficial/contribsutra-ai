// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarizeScan} from '../packages/unique/reusable.mjs';
import {renderWeeklyIssue, shouldTrackWeekly, upsertWeeklyIssue, WEEKLY_MARKER, WEEKLY_TITLE} from '../packages/unique/weekly.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = 'github_pat_abcdefghijklmnopqrstuvwxyz';

test('the scan summary names the result and can fail on a chosen severity', () => {
  const clear = summarizeScan({findings: []});
  assert.equal(clear.verdict, 'clear');
  assert.equal(clear.ok, true);
  const gaps = summarizeScan({findings: [{id: 'MISSING_LICENSE', severity: 'info'}, {id: 'SCAN_PARTIAL', severity: 'review'}]}, {failOn: 'important'});
  assert.equal(gaps.verdict, 'partial');
  assert.equal(gaps.ok, true);
  assert.match(gaps.summary, /MISSING_LICENSE/);
  const failed = summarizeScan({findings: [{id: 'MISSING_SECURITY', severity: 'important', title: `see ${token}`}]}, {failOn: 'important'});
  assert.equal(failed.ok, false);
  assert.equal(failed.summary.includes(token), false);
  assert.throws(() => summarizeScan({findings: []}, {failOn: 'high'}), /fail-on/);
  assert.throws(() => summarizeScan(null), TypeError);
});

test('one weekly issue is created, then edited, and a token is not echoed', async () => {
  assert.deepEqual(shouldTrackWeekly({}), {track: false, reason: 'opt-out'});
  assert.equal(shouldTrackWeekly({track: 'true', isFork: 'true', token}).reason, 'fork');
  const body = renderWeeklyIssue({summary: `token ${token}`, verdict: 'gaps', findingCount: '2'});
  assert.match(body, new RegExp(WEEKLY_MARKER));
  assert.equal(body.includes(token), false);
  assert.match(body, /does not open a second one/);
  const calls = [];
  const request = async (url, options) => {
    calls.push({url, method: options.method, body: options.body});
    if (options.method === 'GET') return {ok: true, status: 200, json: async () => [{number: 4, pull_request: {}, body: 'pr'}, {number: 9, title: 'old', body: `note\n${WEEKLY_MARKER}`}]};
    return {ok: true, status: 200, json: async () => ({number: 9})};
  };
  const updated = await upsertWeeklyIssue({request, repository: 'owner/repo', token, title: WEEKLY_TITLE, body});
  assert.equal(updated.updated, true);
  assert.equal(updated.number, 9);
  assert.equal(calls[1].method, 'PATCH');
  assert.match(calls[1].url, /\/issues\/9$/);
  const created = await upsertWeeklyIssue({
    request: async (url, options) => {
      if (options.method === 'GET') return {ok: true, status: 200, json: async () => []};
      return {ok: true, status: 201, json: async () => ({number: 15})};
    },
    repository: 'owner/repo',
    token,
    title: WEEKLY_TITLE,
    body
  });
  assert.equal(created.updated, false);
  assert.equal(created.number, 15);
  const denied = await upsertWeeklyIssue({
    request: async () => ({ok: false, status: 403, json: async () => ({})}),
    repository: 'owner/repo',
    token,
    title: WEEKLY_TITLE,
    body
  });
  assert.equal(denied.reason, 'read-only');
  const leaked = await upsertWeeklyIssue({
    request: async () => { throw new Error(`nope ${token}`); },
    repository: 'owner/repo',
    token,
    title: WEEKLY_TITLE,
    body
  });
  assert.equal(JSON.stringify(leaked).includes(token), false);
  assert.equal((await upsertWeeklyIssue({request: async () => ({ok: true, status: 200, json: async () => []}), apiBase: 'http://evil.example', repository: 'owner/repo', token, title: WEEKLY_TITLE, body})).reason, 'host-not-allowed');
  await assert.rejects(() => upsertWeeklyIssue({}), TypeError);
});

test('the reusable workflow and the weekly example stay least privilege', async () => {
  const reusable = await readFile(path.join(root, '.github/workflows/reusable-contribsutra.yml'), 'utf8');
  assert.match(reusable, /workflow_call:/);
  assert.match(reusable, /type: string/);
  assert.doesNotMatch(reusable, /type: choice/);
  assert.match(reusable, /verdict:/);
  assert.match(reusable, /finding-count:/);
  assert.match(reusable, /^permissions:\n  contents: read\n/m);
  assert.doesNotMatch(reusable, /pull_request_target/);
  assert.match(reusable, /timeout-minutes: 10/);
  const copy = await readFile(path.join(root, 'examples/reusable-scan.yml'), 'utf8');
  assert.equal(copy.trim().split(/\r?\n/).length, 5);
  assert.match(copy, /@v0\.6\.4/);
  assert.doesNotMatch(copy, /@latest|@main/);
  const weekly = await readFile(path.join(root, 'examples/weekly-track.yml'), 'utf8');
  assert.match(weekly, /cron: '0 9 \* \* 1'/);
  assert.match(weekly, /^permissions:\n  contents: read\n/m);
  assert.match(weekly, /issues: write/);
  assert.match(weekly, /node scripts\/weekly-track\.mjs/);
  assert.doesNotMatch(weekly, /pull_request_target|@latest/);
  const quiet = spawnSync(process.execPath, ['scripts/weekly-track.mjs'], {cwd: root, encoding: 'utf8'});
  assert.equal(quiet.status, 0);
  assert.match(quiet.stdout, /opt-out/);
  const scan = spawnSync(process.execPath, ['scripts/reusable-scan.mjs'], {cwd: root, encoding: 'utf8', env: {...process.env, CS_ROOT: 'fixtures/demo-repo', CS_FAIL_ON: 'none'}});
  assert.equal(scan.status, 0, scan.stderr);
  assert.match(scan.stdout, /verdict=/);
  assert.match(scan.stdout, /finding-count=/);
});
