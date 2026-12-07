// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Cross-platform test runner: cmd.exe does not expand shell globs on Node 20.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.mjs') || f.endsWith('.test.js')).sort().map(f => path.join('tests', f));
const r = spawnSync(process.execPath, ['--test', ...process.argv.slice(2), ...files], {cwd: root, stdio: 'inherit'});
process.exit(r.status ?? 1);
