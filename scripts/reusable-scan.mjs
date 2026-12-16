// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {appendFileSync} from 'node:fs';
import path from 'node:path';
import {scanRepository} from '../packages/core/scan.mjs';
import {FAIL_LEVELS, summarizeScan} from '../packages/unique/reusable.mjs';

const requested = process.env.CS_ROOT || '.';
const root = path.resolve(process.cwd(), requested);
const relative = path.relative(process.cwd(), root);
if (relative.startsWith('..') || path.isAbsolute(relative)) {
  console.error('root is not allowed');
  process.exit(2);
}
const failOn = process.env.CS_FAIL_ON || 'none';
if (!FAIL_LEVELS.includes(failOn)) {
  console.error('fail-on must be none, info, review, or important');
  process.exit(2);
}
const report = await scanRepository(root);
const result = summarizeScan(report, {failOn});
const lines = `verdict=${result.verdict}\nfinding-count=${result.findingCount}\nsummary=${result.summary}\n`;
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
else process.stdout.write(lines);
process.exit(result.ok ? 0 : 1);
