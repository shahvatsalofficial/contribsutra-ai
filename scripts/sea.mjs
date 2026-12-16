// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {spawnSync} from 'node:child_process';
import {mkdir, writeFile, copyFile, readFile, cp} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

function run(args, cwd = root) {
  const result = spawnSync(process.execPath, args, {cwd, encoding: 'utf8', windowsHide: true});
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `command failed: ${args.join(' ')}`);
  return result.stdout;
}

export async function buildSea(outDir) {
  const dest = path.resolve(outDir);
  await mkdir(dest, {recursive: true});
  const esbuild = path.join(root, 'node_modules', 'esbuild', 'bin', 'esbuild');
  const postject = path.join(root, 'node_modules', 'postject', 'dist', 'cli.js');
  if (!existsSync(esbuild) || !existsSync(postject)) throw new Error('esbuild and postject must be installed');
  const bundle = path.join(dest, 'contribsutra.cjs');
  run([esbuild, 'packages/cli/index.mjs', '--bundle', '--platform=node', '--format=cjs', `--outfile=${bundle}`]);
  const bundled = await readFile(bundle, 'utf8');
  const prelude = 'var __seaUrl = require("url").pathToFileURL(require("path").join(require("path").dirname(process.execPath), "payload", "packages", "core", "schema.mjs")).href;\n';
  const withoutShebang = bundled.replace(/^#!.*\n/, '');
  await writeFile(bundle, prelude + withoutShebang.replace(/var (import_meta\d*) = \{\};/g, 'var $1 = {url: __seaUrl};'));
  const payload = path.join(dest, 'payload');
  for (const rel of ['assets', 'schemas', 'policies', 'skills', 'packages/intel/data']) {
    await cp(path.join(root, rel), path.join(payload, rel), {recursive: true});
  }
  await cp(path.join(root, 'packages/intel/data'), path.join(payload, 'packages/core/data'), {recursive: true});
  await copyFile(path.join(root, 'package.json'), path.join(payload, 'package.json'));
  const config = path.join(dest, 'sea-config.json');
  await writeFile(config, JSON.stringify({main: bundle, output: path.join(dest, 'sea-prep.blob'), disableExperimentalSEAWarning: true}, null, 2));
  run(['--experimental-sea-config', config]);
  const exe = path.join(dest, process.platform === 'win32' ? 'contribsutra.exe' : 'contribsutra');
  await copyFile(process.execPath, exe);
  const inject = [postject, exe, 'NODE_SEA_BLOB', path.join(dest, 'sea-prep.blob'), '--sentinel-fuse', FUSE];
  if (process.platform === 'darwin') inject.push('--macho-segment-name', 'NODE_SEA');
  run(inject);
  const bytes = await readFile(exe);
  return {exe, sha256: createHash('sha256').update(bytes).digest('hex')};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[3];
  if (process.argv[2] !== '--out' || !out) {
    process.stderr.write('Usage: node scripts/sea.mjs --out DIR\n');
    process.exitCode = 2;
  } else {
    buildSea(out).then(result => process.stdout.write(`${result.exe}\n${result.sha256}\n`)).catch(error => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 2;
    });
  }
}
