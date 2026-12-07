// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOTICE = 'Copyright the ContribSutra AI contributors.';
const SPDX = 'SPDX-License-Identifier: Apache-2.0';

async function files(dir, out) {
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await files(full, out);
    else if (entry.name.endsWith('.mjs')) out.push(full);
  }
}

const found = [];
for (const rel of ['packages', 'scripts', 'tests', 'documents']) await files(path.join(root, rel), found);
const missing = [];
for (const file of found) {
  const head = (await readFile(file, 'utf8')).split(/\n/).slice(0, 12).join('\n');
  if (!head.includes(NOTICE) || !head.includes(SPDX)) missing.push(path.relative(root, file));
}
if (missing.length) {
  console.error('Missing copyright or SPDX line:\n' + missing.join('\n'));
  process.exit(1);
}
console.log(`${found.length} source files include the copyright and SPDX lines`);
