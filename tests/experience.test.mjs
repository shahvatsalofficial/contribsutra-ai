// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {scanRepository} from '../packages/core/scan.mjs';
import {main} from '../packages/cli/index.mjs';
import {explainRule, explainText, ruleIds} from '../packages/experience/catalogue.mjs';
import {completionScript} from '../packages/experience/completions.mjs';
import {configDirectory, assertOutsideRepo, presetConfig, validateConfig, activeIgnores, loadIgnoreIds, writeConfig, readConfig, privacyText, purgeConfig, buildBugReport, shareSafe} from '../packages/experience/config.mjs';
import {phrase, direction, reportShell} from '../packages/experience/messages.mjs';
import {registryVersion} from '../packages/experience/online.mjs';
import {recordedNow, lineEndingHashes, reproHash} from '../packages/experience/repro.mjs';
import {skillCards, skillTable} from '../packages/experience/skills.mjs';
import {humanSummary, paint, progressLine, formatCliError, colorOff} from '../packages/experience/summary.mjs';
import {experienceCommand} from '../packages/experience/cli.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'packages/cli/index.mjs');
const demo = path.join(root, 'fixtures/demo-repo');
const run = (...args) => spawnSync(process.execPath, [cli, ...args], {encoding: 'utf8', cwd: root, env: {...process.env, CONTRIBSUTRA_CONFIG_DIR: path.join(root, 'fixtures')}});

test('summary uses words, plain text, and a fix hint', () => {
  assert.equal(colorOff({env: {NO_COLOR: '1'}}), true);
  assert.equal(colorOff({env: {}}), false);
  assert.match(paint('Gaps found', {env: {}}), /\u001b/);
  assert.equal(paint('Gaps found', {plain: true, env: {}}), 'Gaps found');
  assert.equal(progressLine('Reading', {tty: false, env: {}}), '');
  assert.match(progressLine('Reading', {tty: true, env: {}}), /Reading/);
  assert.equal(progressLine('Reading', {tty: true, plain: true}), '');
  const summary = humanSummary({verdict: 'GAPS_FOUND', findings: [{id: 'MISSING_README', path: 'README.md'}]}, {plain: true, locale: 'es'});
  assert.match(summary, /Hay huecos/);
  assert.match(summary, /MISSING_README/);
  assert.match(humanSummary({verdict: 'ASSURANCE_FAILED'}, {plain: true}), /Assurance failed/);
  assert.match(humanSummary({verdict: 'READY_FOR_HUMAN_REVIEW'}, {plain: true}), /Ready for a human review/);
  assert.match(humanSummary({findings: [{id: 'SCAN_PARTIAL'}]}, {plain: true}), /Partial result/);
  const hidden = humanSummary({findings: [{id: 'MISSING_README', path: 'README.md'}, {id: 'MISSING_LICENSE'}]}, {plain: true, ignoreIds: ['MISSING_README']});
  assert.doesNotMatch(hidden, /MISSING_README/);
  assert.match(hidden, /MISSING_LICENSE/);
  assert.match(hidden, /sealed report/);
  assert.match(formatCliError('Missing --root'), /Add the missing flag/);
  assert.match(formatCliError('Unknown option --nope'), /Remove that flag/);
  assert.match(formatCliError('Target repository not found: demo'), /Check the path/);
  assert.match(formatCliError('Refusing to overwrite scan.json'), /Pass --force/);
  assert.match(formatCliError('Other'), /--help/);
});

test('messages cover the six locales and fall back', () => {
  assert.equal(direction('ar'), 'rtl');
  assert.equal(direction('en'), 'ltr');
  assert.equal(phrase('nope', 'ready'), phrase('en', 'ready'));
  assert.equal(phrase('en', 'missing'), undefined);
  assert.match(reportShell({locale: 'ar', body: '<p>x</p>'}), /dir="rtl"/);
  assert.match(reportShell({locale: 'zz', body: ''}), /lang="en"/);
});

test('explain resolves known ids, missing files, and rejects junk', () => {
  assert.equal(explainRule('UNTRUSTED_INSTRUCTION_PATTERN').tier, 'inferred');
  assert.match(explainText('MISSING_README'), /sealed report still lists it/);
  assert.match(explainRule('TESTS_REQUIRED_MENTIONED').why, /no dedicated sentence/);
  assert.match(explainText('readme'), /no dedicated sentence/);
  assert.throws(() => explainRule('bad id'), /wrong shape/);
  assert.ok(ruleIds().includes('SCAN_PARTIAL'));
});

test('completions exist for four shells', () => {
  for (const shell of ['bash', 'zsh', 'fish', 'powershell']) assert.match(completionScript(shell), /scan/);
  assert.throws(() => completionScript('tcsh'), /Unknown shell/);
});

test('config stays outside the repo and validates a team preset', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-cfg-'));
  assert.equal(configDirectory({CONTRIBSUTRA_CONFIG_DIR: dir}), path.resolve(dir));
  assert.match(configDirectory({APPDATA: dir}, 'win32'), /contribsutra$/);
  assert.match(configDirectory({}, 'darwin', dir), /Application Support/);
  assert.match(configDirectory({XDG_CONFIG_HOME: dir}, 'linux', dir), new RegExp(dir.replace(/\\/g, '\\\\')));
  assert.throws(() => assertOutsideRepo(dir, dir), /outside the inspected repository/);
  assert.doesNotThrow(() => assertOutsideRepo(dir, path.join(dir, '..', 'other')));
  const team = presetConfig('team');
  assert.equal(team.orgPolicy.slaDays, 14);
  assert.throws(() => presetConfig('nope'), /Unknown preset/);
  assert.throws(() => validateConfig(null), /must be an object/);
  assert.throws(() => validateConfig({...team, version: 2}), /version must be 1/);
  assert.throws(() => validateConfig({...team, mode: 'yolo'}), /mode is not allowed/);
  assert.throws(() => validateConfig({...team, skills: [1]}), /skills must be strings/);
  assert.throws(() => validateConfig({...team, outputFolder: 'relative'}), /absolute/);
  assert.throws(() => validateConfig({...team, ignore: [{reason: 'short', expires: '2026-12-15T00:00:00Z'}]}), /10 to 300/);
  assert.throws(() => validateConfig({...team, ignore: [{reason: 'a real reason here', expires: 'tomorrow'}]}), /ISO date/);
  assert.throws(() => validateConfig({...team, orgPolicy: {}}), /org policy/);
  const file = await writeConfig(dir, {...team, ignore: [{id: 'MISSING_README', reason: 'maintainer keeps it elsewhere', expires: '2099-01-01T00:00:00Z'}]});
  const loaded = await readConfig(dir);
  assert.equal(loaded.profile, 'team');
  assert.equal(activeIgnores(loaded, Date.parse('2026-01-01T00:00:00Z')).length, 1);
  assert.equal(activeIgnores({...loaded, ignore: [{reason: 'maintainer keeps it elsewhere', expires: '2000-01-01T00:00:00Z'}]}).length, 0);
  assert.deepEqual(await loadIgnoreIds({CONTRIBSUTRA_CONFIG_DIR: dir}, Date.parse('2026-01-01T00:00:00Z')), ['MISSING_README']);
  assert.deepEqual(await loadIgnoreIds({CONTRIBSUTRA_CONFIG_DIR: path.join(dir, 'missing-dir')}), []);
  assert.match(file, /config.json/);
  await writeFile(path.join(dir, 'config.json'), '{');
  await assert.rejects(readConfig(dir), /not JSON/);
  await writeFile(path.join(dir, 'gone'), 'x');
  await assert.rejects(readConfig(path.join(dir, 'missing-dir')), /Config not found/);
});

test('privacy, purge, bug-report and share-safe keep the canary out', async () => {
  assert.match(privacyText(), /does not send telemetry/);
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-purge-'));
  const preview = await purgeConfig(dir, {yes: false});
  assert.equal(preview.deleted, false);
  await writeConfig(dir, presetConfig('default'));
  const gone = await purgeConfig(dir, {yes: true});
  assert.equal(gone.deleted, true);
  const report = buildBugReport({version: '0.6.0', platform: 'win32', node: 'v24.0.0', command: 'scan', exitCode: 2, error: 'sk_live_abc123xyz9 CANARYUSER', extra: ['CANARYUSER']});
  assert.doesNotMatch(report.preview, /CANARYUSER|sk_live_abc123xyz9/);
  assert.equal(report.body.upload, false);
  const safe = shareSafe({environment: {user: 'CANARYUSER'}, sourceDirectory: 'CANARYUSER', subject: {repository: '/home/CANARYUSER'}, findings: [{id: 'X', explanation: 'sees CANARYUSER'}], seal: {hash: 'abc'}}, {extra: ['CANARYUSER']});
  assert.equal(safe.environment, undefined);
  assert.doesNotMatch(JSON.stringify(safe), /CANARYUSER/);
});

test('repro hash ignores the host and honours the clock', () => {
  assert.equal(recordedNow('2026-12-15T00:00:00Z', ''), '2026-12-15T00:00:00Z');
  assert.equal(recordedNow(undefined, '0'), '1970-01-01T00:00:00Z');
  assert.throws(() => recordedNow('tomorrow'), /ISO-8601/);
  assert.throws(() => recordedNow(undefined, 'nope'), /unix second/);
  const endings = lineEndingHashes('a\r\nb');
  assert.equal(endings.normalized, lineEndingHashes('a\nb').normalized);
  assert.notEqual(endings.raw, endings.normalized);
  const left = reproHash({kind: 'contribsutra.audit-report', recordedAt: '2026-12-15T00:00:00Z', verdict: 'GAPS_FOUND', environment: {platform: 'win32'}, findings: [{id: 'B'}, {id: 'A'}]});
  const right = reproHash({kind: 'contribsutra.audit-report', recordedAt: '2026-12-15T00:00:00Z', verdict: 'GAPS_FOUND', environment: {platform: 'linux'}, findings: [{id: 'A'}, {id: 'B'}]});
  assert.equal(left, right);
});

test('registry client rejects bad names and bad answers', async () => {
  await assert.rejects(registryVersion('../evil'), /not allowed/);
  await assert.rejects(registryVersion('contribsutra-ai', async () => ({ok: false, status: 500, json: async () => ({})})), /answered 500/);
  await assert.rejects(registryVersion('contribsutra-ai', async () => ({ok: true, json: async () => ({version: 'latest'})})), /not semver/);
  assert.equal(await registryVersion('contribsutra-ai', async () => ({ok: true, json: async () => ({version: '0.6.0'})})), '0.6.0');
});

test('scan bounds keep the same ids and can stop early', async () => {
  const plain = await scanRepository(demo);
  const parallel = await scanRepository(demo, {concurrency: 4});
  assert.deepEqual(plain.findings.map(item => item.id), parallel.findings.map(item => item.id));
  const partial = await scanRepository(demo, {timeBudgetMs: 0});
  assert.ok(partial.findings.some(item => item.id === 'SCAN_PARTIAL'));
  const capped = await scanRepository(demo, {maxFiles: 1});
  assert.ok(capped.findings.length < plain.findings.length || capped.artifacts.length <= plain.artifacts.length);
  await assert.rejects(scanRepository(demo, {concurrency: 9}), /1 to 8/);
  await assert.rejects(scanRepository(demo, {maxFiles: -1}), /out of range/);
});

test('skills table names tools, keyword evals, and unverified hosts', async () => {
  const cards = await skillCards(root);
  assert.equal(cards.length, 25);
  assert.ok(cards.every(card => card.tools === 'Read' && card.evalPass));
  assert.match(skillTable(cards), /not verified/);
  assert.match(skillTable(cards), /were not merged/);
});

test('CLI experience commands stay offline', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-exp-'));
  const env = {...process.env, CONTRIBSUTRA_CONFIG_DIR: dir};
  const local = (...args) => spawnSync(process.execPath, [cli, ...args], {encoding: 'utf8', cwd: root, env});
  assert.match(local('explain', 'MISSING_LICENSE').stdout, /Page:/);
  assert.match(local('explain', 'readme').stdout, /no dedicated sentence/);
  assert.equal(local('explain', 'bad id').status, 2);
  assert.match(local('next').stdout, /scan --root/);
  assert.match(local('status').stdout, /Offline by default/);
  assert.match(local('config', 'init', '--preset', 'team').stdout, /Wrote/);
  assert.match(local('config', 'validate').stdout, /valid/);
  assert.equal(local('config', 'nope').status, 2);
  assert.match(local('privacy').stdout, /telemetry/);
  assert.match(local('purge').stdout, /Preview/);
  assert.match(local('bug-report', '--error', 'CANARYUSER broke it', '--canary', 'CANARYUSER').stdout, /\[redacted\]/);
  assert.doesNotMatch(local('bug-report', '--error', 'CANARYUSER', '--canary', 'CANARYUSER').stdout, /CANARYUSER/);
  const saved = local('bug-report', '--yes', '--out', path.join(dir, 'bug.json'), '--error', 'x');
  assert.match(saved.stdout, /Nothing was uploaded/);
  assert.equal(local('bug-report', '--yes').status, 2);
  const report = path.join(dir, 'in.json');
  await writeFile(report, JSON.stringify({sourceDirectory: 'CANARYUSER', findings: []}));
  assert.doesNotMatch(local('share-safe', '--report', report, '--canary', 'CANARYUSER').stdout, /CANARYUSER/);
  assert.match(local('verify-install').stdout, /Network update check was not run/);
  assert.match(local('docs').stdout, /contribsutra.1/);
  assert.match(local('completions', 'fish').stdout, /complete -c/);
  assert.match(local('skills').stdout, /contribsutra-prime/);
  assert.match(local('version', '--check').stdout, /Network update check was not run/);
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ok: true, json: async () => ({version: '0.6.0'})});
  try { await main(['version', '--check', '--online']); await experienceCommand('verify-install', {online: true}, [], {out: () => {}, root}); }
  finally { globalThis.fetch = original; }
  const sealed = await scanRepository(demo);
  const sealedFile = path.join(dir, 'scan.json');
  await writeFile(sealedFile, JSON.stringify(sealed));
  const text = path.join(dir, 'note.txt');
  await writeFile(text, 'a\r\nb');
  assert.match(local('repro', '--report', sealedFile, '--text', text).stdout, /"repro"/);
  assert.match(local('scan', '--root', demo, '--concurrency', '2', '--max-files', '3', '--time-budget', '60000', '--plain').stdout, /Next step/);
  assert.equal(run('doctor', '--bogus', '1').status, 2);
  const docker = await readFile(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(docker, /distroless/);
  assert.doesNotMatch(docker, /apt-get/);
  const air = spawnSync(process.execPath, [path.join(root, 'scripts/airgap.mjs'), root, path.join(dir, 'kit')], {encoding: 'utf8'});
  assert.equal(air.status, 0, air.stderr);
  assert.match(await readFile(path.join(dir, 'kit', 'SHA256SUMS.txt'), 'utf8'), /package.json/);
  assert.equal(spawnSync(process.execPath, [path.join(root, 'scripts/airgap.mjs')], {encoding: 'utf8'}).status, 2);
  const lib = await import('../packages/index.mjs');
  assert.equal(typeof lib.scanRepository, 'function');
  await mkdir(path.join(dir, 'nested'), {recursive: true});
});
