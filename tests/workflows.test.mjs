// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, '.github/workflows');
const workflows = async () => Promise.all((await readdir(dir)).filter(f => /\.ya?ml$/.test(f)).map(async f => [f, (await readFile(path.join(dir, f), 'utf8')).replace(/\r/g, '')]));

test('the expected security and quality workflows exist', async () => {
  const names = (await workflows()).map(([f]) => f);
  for (const f of ['ci.yml', 'codeql.yml', 'dependency-review.yml', 'pages.yml', 'quality.yml', 'release.yml', 'scorecard.yml']) assert.ok(names.includes(f), f);
});
test('every action is pinned to a commit SHA with its version noted', async () => {
  for (const [f, text] of await workflows()) {
    for (const line of text.split('\n').filter(l => /^\s*(- )?uses:/.test(l))) assert.match(line, /uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+/, `${f}: ${line.trim()}`);
  }
});
test('workflows start read-only and never use pull_request_target', async () => {
  for (const [f, text] of await workflows()) {
    const top = /^permissions:\n((?:  .*\n)+)/m.exec(text);
    assert.ok(top, `${f} declares top-level permissions`);
    assert.doesNotMatch(top[1], /write/, `${f} grants write only inside a job`);
    assert.doesNotMatch(text, /pull_request_target/, f);
    assert.doesNotMatch(text, /@latest\b/, `${f} runs a floating version`);
  }
});
test('every job has a time limit', async () => {
  for (const [f, text] of await workflows()) {
    const count = re => (text.match(re) || []).length;
    assert.equal(count(/^    timeout-minutes:/gm), count(/^    runs-on:/gm), f);
  }
});
test('Dependabot watches the pinned actions', async () => {
  assert.match(await readFile(path.join(root, '.github/dependabot.yml'), 'utf8'), /package-ecosystem: github-actions/);
});
test('the release job installs nothing before publishing and uses a Node line with trusted publishing', async () => {
  const text = (await workflows()).find(([f]) => f === 'release.yml')[1];
  assert.doesNotMatch(text, /npm (install|i) /);
  assert.match(text, /node-version: '24'/);
  assert.match(text, /npm publish --provenance --access public/);
});
test('macOS never blocks a push or pull request', async () => {
  for (const [f, text] of await workflows()) {
    if (f === 'macos.yml') assert.match(text, /^on:\n  workflow_dispatch:\npermissions:/m);
    else assert.doesNotMatch(text, /macos-/, f);
  }
});
test('source files carry the copyright and SPDX lines', () => {
  const run = spawnSync(process.execPath, ['scripts/style-check.mjs'], {cwd: root, encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
});
