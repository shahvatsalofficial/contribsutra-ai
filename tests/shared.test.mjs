// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFile(path.join(root, f), 'utf8');
const version = async () => JSON.parse(await read('package.json')).version;

test('every tool entry file points to the shared rules and context', async () => {
  for (const f of ['CLAUDE.md', 'GEMINI.md', '.cursor/rules/contribsutra.mdc', '.agents/rules/contribsutra.md', '.github/instructions/contribsutra.instructions.md']) {
    const t = await read(f);
    assert.match(t, /AGENTS\.md/, f);
    assert.match(t, /steering\//, f);
  }
});
test('local session notes stay out of git and npm', async () => {
  assert.match(await read('.gitignore'), /^\/?steering\/\r?$/m);
  assert.match(await read('CONTEXT.md'), /steering/);
  assert.ok(!JSON.parse(await read('package.json')).files.includes('steering'));
});
test('every version field agrees with package.json', async () => {
  const v = await version();
  assert.equal(JSON.parse(await read('.claude-plugin/plugin.json')).version, v);
  assert.ok((await read('CITATION.cff')).includes(`version: ${v}`));
  assert.ok((await read('docs/STATUS.md')).startsWith(`# Implementation status — ContribSutra AI ${v}`));
  assert.ok((await read('CHANGELOG.md')).includes(`## ${v} `));
});
test('release:prep refuses bad input without changing anything', async () => {
  const before = await read('package.json');
  for (const arg of [[], ['next'], ['0.0.1'], [await version()], ['999.0.0']]) {
    const r = spawnSync(process.execPath, ['scripts/release-prep.mjs', ...arg], {cwd: root, encoding: 'utf8'});
    assert.equal(r.status, 2, arg.join(' ') || 'no argument');
  }
  assert.equal(await read('package.json'), before);
});
