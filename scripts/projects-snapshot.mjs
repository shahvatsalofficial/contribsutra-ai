// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildSnapshot} from '../packages/grabs/fetch.mjs';

export async function writeSnapshot(outFile, env = process.env) {
  const snapshot = await buildSnapshot({now: new Date().toISOString(), token: env.GITHUB_TOKEN || ''});
  await mkdir(path.dirname(outFile), {recursive: true});
  await writeFile(outFile, JSON.stringify(snapshot, null, 2) + '\n');
  return snapshot.projects.length;
}

const calledDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (calledDirectly) {
  const flag = process.argv.indexOf('--out');
  const outFile = flag >= 0 ? process.argv[flag + 1] : '';
  if (!outFile) {
    process.stderr.write('Usage: node scripts/projects-snapshot.mjs --out FILE\n');
    process.exitCode = 2;
  } else {
    writeSnapshot(outFile).then(count => process.stdout.write(`Wrote ${count} projects\n`)).catch(error => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    });
  }
}
