// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderHtml} from '../packages/reporting/index.mjs';
import {compareReports, renderCompareMarkdown} from '../packages/reporting/compare.mjs';
import {findingsToSarif, findingsToJunit, findingsToCycloneDx} from '../packages/reporting/formats.mjs';
import {main} from '../packages/cli/index.mjs';
import {reportSeal} from '../packages/core/util.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('HTML report has a gauge, phone labels, filters, and no script', () => {
  const html = renderHtml({
    schemaVersion: '1.0',
    kind: 'contribsutra.audit-report',
    verdict: 'GAPS_FOUND',
    verdictRule: 'gaps',
    toolVersion: '0.0.0',
    subject: {repository: 'example'},
    recordedAt: '2026-12-13T00:00:00.000Z',
    environment: {node: '22', platform: 'test', arch: 'x64'},
    assurance: {passed: 1, failed: 1, skipped: 0, total: 2, checks: []},
    findings: [{id: 'GAP', severity: 'high', path: 'README.md', detail: '<script>alert(1)</script>'}],
    samples: [],
    evidence: [],
    notTested: ['native IDE activation']
  });
  assert.match(html, /class="gauge"/);
  assert.match(html, /id="f-high"/);
  assert.match(html, /data-h="Severity"/);
  assert.match(html, /sev-high/);
  assert.match(html, /Copy as a GitHub comment/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script/i);
});

test('compareReports lists added and removed ids and refuses a bad report', () => {
  const diff = compareReports(
    {verdict: 'GAPS_FOUND', findings: [{id: 'A'}, {id: 'B'}], assurance: {passed: 1, failed: 1, skipped: 0, total: 2}},
    {verdict: 'READY_FOR_HUMAN_REVIEW', findings: [{id: 'B'}, {id: 'C'}]}
  );
  assert.deepEqual(diff.added, ['C']);
  assert.deepEqual(diff.removed, ['A']);
  assert.equal(diff.verdictChanged, true);
  assert.match(renderCompareMarkdown(diff), /Added finding ids/);
  assert.throws(() => compareReports(null, {}), TypeError);
  assert.throws(() => compareReports({findings: Array.from({length: 5001}, (_, i) => ({id: String(i)}))}, {}), RangeError);
});

test('SARIF, JUnit, and CycloneDX describe findings and are not a dependency SBOM', () => {
  const report = {toolVersion: '0.4.1', findings: [{id: 'GAP', severity: 'high', path: 'a.md', detail: 'missing'}], assurance: {checks: [{id: 'A1', title: 'one', result: 'pass'}]}};
  const sarif = findingsToSarif(report);
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].results[0].ruleId, 'GAP');
  assert.match(findingsToJunit(report), /<testcase name="one"/);
  const bom = findingsToCycloneDx(report);
  assert.equal(bom.bomFormat, 'CycloneDX');
  assert.equal(bom.properties.find(item => item.name === 'contribsutra:not').value, 'dependency-sbom');
  assert.equal(bom.vulnerabilities[0].id, 'GAP');
});

test('audit --compare writes the diff beside the pack', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cs-compare-'));
  const older = path.join(dir, 'old.json');
  const {writeFile} = await import('node:fs/promises');
  await writeFile(older, JSON.stringify({verdict: 'GAPS_FOUND', findings: [{id: 'ONLY_OLD'}]}));
  const out = [];
  const previous = process.exitCode;
  await main(['audit', '--out', path.join(dir, 'pack'), '--compare', older, '--quiet'], {out});
  process.exitCode = previous;
  const diff = JSON.parse(await readFile(path.join(dir, 'pack', 'audit-compare.json'), 'utf8'));
  assert.ok(diff.removed.includes('ONLY_OLD'));
  assert.ok((await readFile(path.join(dir, 'pack', 'audit-findings.sarif.json'), 'utf8')).includes('"version": "2.1.0"'));
  assert.match(await readFile(path.join(dir, 'pack', 'audit-findings.cdx.json'), 'utf8'), /dependency-sbom/);
  await rm(dir, {recursive: true, force: true});
});

test('render --format sarif refuses a bad seal and writes SARIF for a sealed report', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cs-render-'));
  const source = JSON.parse(await readFile(path.join(root, 'examples/reports/audit/audit-report.json'), 'utf8'));
  const sealed = reportSeal({...source, seal: undefined});
  const report = path.join(dir, 'report.json');
  const target = path.join(dir, 'out.sarif.json');
  const {writeFile} = await import('node:fs/promises');
  await writeFile(report, JSON.stringify(sealed));
  const out = [];
  await main(['render', '--report', report, '--format', 'sarif', '--out', target, '--quiet'], {out});
  assert.match(await readFile(target, 'utf8'), /"version": "2.1.0"/);
  const bad = path.join(dir, 'bad.json');
  await writeFile(bad, JSON.stringify({...sealed, seal: {method: 'RFC8785-JCS-SHA-256', hash: '00'}}));
  await assert.rejects(() => main(['render', '--report', bad, '--format', 'sarif', '--out', path.join(dir, 'nope.json'), '--quiet']));
  await rm(dir, {recursive: true, force: true});
});

test('format and compare cover empty, hostile, and over-long input', () => {
  assert.throws(() => findingsToSarif(null), TypeError);
  assert.throws(() => findingsToSarif({findings: Array.from({length: 5001}, () => ({}))}), RangeError);
  const levels = findingsToSarif({findings: [{severity: 'critical'}, {severity: 'medium'}, {severity: 1}]}).runs[0].results.map(item => item.level);
  assert.deepEqual(levels, ['error', 'warning', 'note']);
  assert.match(findingsToJunit({findings: [{id: 'X', severity: 'fail', detail: 'a<b'}]}), /&lt;/);
  assert.match(findingsToJunit({}), /<skipped\/>/);
  assert.throws(() => compareReports({findings: [{id: 'x'.repeat(121)}]}, {}), RangeError);
  const same = compareReports({findings: [null, {id: '  '}, {id: 'A'}]}, {verdict: 'READY', findings: [{id: 'A'}]});
  assert.deepEqual(same.unchanged, ['A']);
  assert.match(renderCompareMarkdown(same), /not recorded/);
  assert.equal(findingsToCycloneDx({findings: []}).vulnerabilities.length, 0);
});
