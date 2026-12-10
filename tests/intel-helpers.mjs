// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

export const AS_OF = '2026-12-10T00:00:00Z';

export async function makeRepo(files, {git = false} = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-intel-'));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  if (git) {
    const run = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], {encoding: 'utf8'});
    run('init', '-q');
    run('add', '-A');
    run('commit', '-q', '-m', 'init');
  }
  return dir;
}
export const gitIn = (dir, ...args) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...args], {encoding: 'utf8'});

// Token shapes are assembled at run time so no source file holds a complete credential.
export const fake = {
  github: () => 'ghp_' + 'a1B2'.repeat(9),
  stripe: () => 'sk_live_' + 'a1B2c3D4e5F6g7H8',
  password: () => ['Zq8', 'Xv2', 'Lm9', 'Rt4'].join('') + '!',
  aws: () => 'AKIA' + 'ABCDEFGHIJKLMNOP'
};

export const lock = packages => ({name: 'x', lockfileVersion: 3, packages: {'': {name: 'x'}, ...Object.fromEntries(Object.entries(packages).map(([n, v]) => [`node_modules/${n}`, typeof v === 'string' ? {version: v} : v]))}});
