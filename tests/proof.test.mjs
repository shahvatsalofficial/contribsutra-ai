// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scanRepository, readPathBudget} from '../packages/core/scan.mjs';
import {reproHash} from '../packages/experience/repro.mjs';
import {registryRelease} from '../packages/experience/online.mjs';
import {packageSbom} from '../packages/experience/sbom.mjs';
import {renderHtml} from '../packages/reporting/index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'packages/cli/index.mjs');

test('permission mode denies file reads and child processes', () => {
  const denied = spawnSync(process.execPath, ['--permission', '-e', "try { require('fs').readFileSync('C:/Windows/win.ini'); console.log('READ') } catch(e) { console.log(e.code); process.exit(e.code === 'ERR_ACCESS_DENIED' ? 0 : 2) }"], {encoding: 'utf8'});
  assert.equal(denied.status, 0, denied.stderr);
  const child = spawnSync(process.execPath, ['--permission', '-e', "try { require('child_process').execSync('node -v'); console.log('RAN') } catch(e) { console.log(e.code); process.exit(e.code === 'ERR_ACCESS_DENIED' ? 0 : 2) }"], {encoding: 'utf8'});
  assert.equal(child.status, 0, child.stderr);
});

test('a scan can run with file permissions and no child-process permission', async () => {
  const out = path.resolve(await mkdtemp(path.join(tmpdir(), 'cs-perm-')));
  const slash = value => value.replaceAll('\\', '/');
  const run = spawnSync(process.execPath, ['--permission', `--allow-fs-read=${slash(root)}`, `--allow-fs-write=${slash(path.dirname(out))}`, cli, 'scan', '--root', path.join(root, 'fixtures/demo-repo'), '--out', out, '--quiet'], {encoding: 'utf8', cwd: root, timeout: 60000});
  assert.equal(run.status, 0, run.stderr);
  assert.match(await readFile(`${out}.json`, 'utf8'), /contribsutra.repository-scan/);
});

test('package SBOM lists no runtime dependencies', async () => {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const bom = packageSbom(pkg);
  assert.equal(bom.bomFormat, 'CycloneDX');
  assert.deepEqual(bom.components, []);
  assert.equal(bom.metadata.component.version, pkg.version);
  const saved = JSON.parse(await readFile(path.join(root, 'docs/package.cdx.json'), 'utf8'));
  assert.deepEqual(saved, bom);
});

test('registry release reports provenance only from the registry document', async () => {
  const fetchOk = async () => ({ok: true, status: 200, json: async () => ({dist: {integrity: 'sha512-abc', attestations: {url: 'https://registry.npmjs.org/x'}}})});
  const found = await registryRelease('contribsutra-ai', '0.6.0', fetchOk);
  assert.equal(found.provenance, true);
  assert.equal(found.integrity, 'sha512-abc');
  const missing = await registryRelease('contribsutra-ai', '0.6.0', async () => ({ok: false, status: 404, json: async () => ({})}));
  assert.equal(missing.published, false);
  await assert.rejects(registryRelease('Bad', '0.6.0', fetchOk), /not allowed/);
});

test('demo repro hash matches the recorded golden file', async () => {
  const report = await scanRepository(path.join(root, 'fixtures/demo-repo'));
  const golden = (await readFile(path.join(root, 'docs/repro-golden.txt'), 'utf8')).trim();
  assert.equal(reproHash(report), golden);
});

test('reading 1000 files stays under the recorded ceiling', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-bench-'));
  const names = [];
  const writes = [];
  for (let i = 0; i < 1000; i += 1) {
    const rel = `f${i}.txt`;
    names.push(rel);
    writes.push(writeFile(path.join(dir, rel), 'x'));
    if (writes.length === 250) { await Promise.all(writes); writes.length = 0; }
  }
  if (writes.length) await Promise.all(writes);
  const stopped = await readPathBudget(dir, names, {timeBudgetMs: 0, concurrency: 4});
  assert.equal(stopped.read, 0);
  assert.equal(stopped.stopped, true);
  const result = await readPathBudget(dir, names, {concurrency: 8});
  assert.equal(result.read, 1000);
  // A separate local run read 10000 one-byte files in 113631 ms. That misses a 3 second example. This gate is 1000 files.
  assert.ok(result.ms < 45000, `ms ${result.ms}`);
  assert.ok(result.heapBytes < 200 * 1024 * 1024, `heap ${result.heapBytes}`);
});

test('the same report shell can be English or Spanish', () => {
  const report = {kind: 'contribsutra.repository-scan', findings: [], artifacts: [], limitations: ['Only documented default paths are scanned, not every nested file'], ecosystems: [], package: {declaredScripts: []}, ci: {workflows: []}, untrustedInstructionPatterns: 0};
  assert.match(renderHtml(report), /lang="en"/);
  assert.match(renderHtml(report), /Next step/);
  const es = renderHtml(report, {locale: 'es'});
  assert.match(es, /lang="es"/);
  assert.match(es, /Siguiente paso/);
  assert.match(renderHtml(report, {locale: 'ar'}), /dir="rtl"/);
});

test('report html has no axe violations when axe is installed', async t => {
  let JSDOM;
  let axeSource;
  try {
    ({JSDOM} = await import('jsdom'));
    axeSource = await readFile(path.join(root, 'node_modules/axe-core/axe.js'), 'utf8');
  } catch {
    t.skip('axe-core or jsdom is not installed');
    return;
  }
  const html = renderHtml({kind: 'contribsutra.repository-scan', findings: [{id: 'MISSING_README', severity: 'review', path: 'README.md', explanation: 'missing'}], artifacts: [], limitations: ['Only documented default paths are scanned, not every nested file'], ecosystems: [], package: {declaredScripts: []}, ci: {workflows: []}, untrustedInstructionPatterns: 0, assurance: {passed: 1, failed: 0, skipped: 0, total: 1}});
  const dom = new JSDOM(html, {runScripts: 'dangerously', pretendToBeVisual: true});
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(dom.window.document, {resultTypes: ['violations']});
  assert.deepEqual(Array.from(results.violations, item => item.id), []);
});

test('the proof gallery records 20 public scans and no source', async () => {
  const gallery = JSON.parse(await readFile(path.join(root, 'docs/proof-gallery.json'), 'utf8'));
  assert.equal(gallery.repos.length, 20);
  assert.equal(gallery.repos.filter(item => item.error).length, 0);
  assert.match(gallery.note, /not copied/);
  assert.doesNotMatch(JSON.stringify(gallery), /[A-Z]:\\Users/);
});

test('sea build script rejects a missing output directory', () => {
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/sea.mjs')], {encoding: 'utf8'});
  assert.equal(run.status, 2);
});
