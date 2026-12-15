// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {writeFile, stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scanRepository} from '../packages/core/scan.mjs';
import {VERSION} from '../packages/core/version.mjs';

const REPOS = [
  ['octocat/Hello-World', 'octocat-Hello-World'],
  ['sindresorhus/is', 'sindresorhus-is'],
  ['expressjs/express', 'expressjs-express'],
  ['tj/commander.js', 'tj-commander.js'],
  ['chalk/chalk', 'chalk-chalk'],
  ['debug-js/debug', 'debug-js-debug'],
  ['mochajs/mocha', 'mochajs-mocha'],
  ['fastify/fastify', 'fastify-fastify'],
  ['axios/axios', 'axios-axios'],
  ['jquery/jquery', 'jquery-jquery'],
  ['eslint/eslint', 'eslint-eslint'],
  ['prettier/prettier', 'prettier-prettier'],
  ['npm/node-semver', 'npm-node-semver'],
  ['minimistjs/minimist', 'minimistjs-minimist'],
  ['qunitjs/qunit', 'qunitjs-qunit'],
  ['hapijs/hapi', 'hapijs-hapi'],
  ['koajs/koa', 'koajs-koa'],
  ['socketio/socket.io', 'socketio-socket.io'],
  ['lodash/lodash', 'lodash-lodash'],
  ['mrdoob/three.js', 'mrdoob-three.js']
];

export async function scanGallery(dir) {
  const repos = [];
  for (const [slug, folder] of REPOS) {
    const full = path.join(dir, folder);
    let error = null;
    let report = null;
    const started = Date.now();
    try {
      if (!(await stat(full)).isDirectory()) throw new Error('missing clone');
      report = await scanRepository(full);
    } catch (cause) { error = cause.message; }
    const commit = spawnSync('git', ['-C', full, 'rev-parse', 'HEAD'], {encoding: 'utf8', windowsHide: true}).stdout.trim();
    const ids = report ? [...new Set(report.findings.map(item => item.id))].sort() : [];
    repos.push({
      slug,
      commit: /^[0-9a-f]{40}$/.test(commit) ? commit : '',
      ms: Date.now() - started,
      findingCount: report ? report.findings.length : 0,
      ids,
      partial: ids.includes('SCAN_PARTIAL'),
      error
    });
  }
  return {
    toolVersion: VERSION,
    note: 'Shallow public clones. Source was not copied into this repository. A MISSING_* id means the file was not at a supported default path. It is not proof the project lacks that file. Issues, plans, and audits were not run.',
    repos
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  const dest = process.argv[3];
  if (!dir || !dest) {
    process.stderr.write('Usage: node scripts/gallery.mjs CLONE_DIR OUT.json\n');
    process.exitCode = 2;
  } else {
    scanGallery(dir).then(async body => {
      await writeFile(dest, JSON.stringify(body, null, 2) + '\n');
      const failed = body.repos.filter(item => item.error);
      process.stdout.write(`scanned ${body.repos.length}, failed ${failed.length}\n`);
      if (failed.length) process.exitCode = 2;
    }).catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 2; });
  }
}
