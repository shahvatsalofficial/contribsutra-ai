// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readdir, readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {sha256} from '../packages/core/util.mjs';

const root = process.argv[2];
const dest = process.argv[3];
if (!root || !dest) {
  process.stderr.write('Usage: node scripts/airgap.mjs ROOT DEST\n');
  process.exitCode = 2;
} else {
  const names = (await readdir(root)).filter(name => name === 'package.json' || name.endsWith('.md')).sort();
  await mkdir(dest, {recursive: true});
  const lines = [];
  for (const name of names) {
    const bytes = await readFile(path.join(root, name));
    lines.push(`${sha256(bytes)}  ${name}`);
  }
  await writeFile(path.join(dest, 'SHA256SUMS.txt'), lines.join('\n') + '\n');
  process.stdout.write(`Wrote ${lines.length} checksums\n`);
}
