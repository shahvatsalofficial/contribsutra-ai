// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Prepares a release: bumps every version field, regenerates generated files and runs the checks.
// It never commits, tags, pushes or publishes. Usage: npm run release:prep -- X.Y.Z
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const fail = msg => { console.error(`release:prep: ${msg}`); process.exit(2); };

const next = process.argv[2];
const current = JSON.parse(read('package.json')).version;
if (!/^\d+\.\d+\.\d+$/.test(next ?? '')) fail('give the new version as X.Y.Z');
const num = v => v.split('.').map(Number);
const [a, b] = [num(next), num(current)];
const i = a.findIndex((n, k) => n !== b[k]);
if (i < 0 || a[i] < b[i]) fail(`${next} is not newer than ${current}`);
if (!read('CHANGELOG.md').includes(`## ${next} `)) fail(`add a "## ${next} — YYYY-MM-DD" section to CHANGELOG.md first`);

const today = new Date().toISOString().slice(0, 10);
const edits = [
  ['package.json', /"version": "[^"]+"/, `"version": "${next}"`],
  ['.claude-plugin/plugin.json', /"version": "[^"]+"/, `"version": "${next}"`],
  ['CITATION.cff', /^version: .+$/m, `version: ${next}`],
  ['CITATION.cff', /^date-released: .+$/m, `date-released: ${today}`],
  ['docs/STATUS.md', /^# Implementation status — ContribSutra AI .+$/m, `# Implementation status — ContribSutra AI ${next}`]
];
// Check every target before writing any of them.
for (const [file, re] of edits) if (!re.test(read(file))) fail(`version field not found in ${file}`);
for (const [file, re, to] of edits) fs.writeFileSync(path.join(root, file), read(file).replace(re, to));

const steps = [
  ['proof', ['scripts/proof.mjs']],
  ['demo', ['scripts/demo.mjs']],
  ['audit sample', ['packages/cli/index.mjs', 'audit', '--out', 'examples/reports/audit', '--force', '--quiet']],
  ['documentation site', ['documents/build.mjs']],
  ['tests', ['scripts/run-tests.mjs']]
];
for (const [name, args] of steps) {
  console.log(`\n== ${name}`);
  const r = spawnSync(process.execPath, args, {cwd: root, stdio: 'inherit'});
  if (r.status !== 0) { console.error(`release:prep: "${name}" failed. Version fields are already ${next}; fix the cause and run the remaining steps.`); process.exit(1); }
}
console.log(`\nPrepared ${next}. Nothing was committed, tagged, pushed or published. Continue with docs/RELEASE_CHECKLIST.md.`);
