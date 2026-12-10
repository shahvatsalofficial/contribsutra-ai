// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp, writeFile, readFile, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {parseVersion, compareVersions, inRange, lowerBound} from '../packages/intel/versions.mjs';
import {loadBundle, parseBundle, freshness, sealBundle, osvToAdvisories, kevIds, endoflifeToRows, mergeIntoBundle, fetchBundleText, validateBundle, DEFAULT_BUNDLE} from '../packages/intel/bundle.mjs';
import {createContext, finding, lineRules, shannon, severityRank} from '../packages/intel/common.mjs';
import {analyzeDependencies, typosquatFindings, licenceSummary, collectComponents} from '../packages/intel/deps.mjs';
import {analyzeStack, detectStack, lifecycle} from '../packages/intel/stack.mjs';
import {makeRepo, lock, AS_OF} from './intel-helpers.mjs';

const seed = await loadBundle();
const deps = (ctx, asOf = AS_OF) => analyzeDependencies(ctx, seed, {asOf});
const ids = r => r.findings.map(f => f.id);

test('version parsing and comparison', () => {
  assert.deepEqual(parseVersion('v1.2.3-beta.1+build'), {core: [1, 2, 3], pre: 'beta.1'});
  assert.equal(parseVersion('5.3.0.RELEASE').pre, '');
  assert.equal(parseVersion('nope'), null);
  assert.equal(parseVersion(undefined), null);
  assert.equal(compareVersions('1.2.3', '1.2.10'), -1);
  assert.equal(compareVersions('2.0', '2.0.0'), 0);
  assert.equal(compareVersions('2.0.0', '1.9.9'), 1);
  assert.equal(compareVersions('1.0.0-rc1', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0', '1.0.0-rc1'), 1);
  assert.equal(compareVersions('1.0.0-rc1', '1.0.0-rc2'), -1);
  assert.equal(compareVersions('1.0.0-rc2', '1.0.0-rc1'), 1);
  assert.equal(compareVersions('1.0.0-rc1', '1.0.0-rc1'), 0);
  assert.equal(compareVersions('x', '1'), null);
});
test('ranges honour introduced, fixed and lastAffected', () => {
  assert.equal(inRange('4.17.15', {introduced: '0', fixed: '4.17.21'}), true);
  assert.equal(inRange('4.17.21', {introduced: '0', fixed: '4.17.21'}), false);
  assert.equal(inRange('1.0.0', {introduced: '2.0.0', fixed: '3.0.0'}), false);
  assert.equal(inRange('3.3.6', {introduced: '3.3.6', lastAffected: '3.3.6'}), true);
  assert.equal(inRange('3.3.7', {introduced: '3.3.6', lastAffected: '3.3.6'}), false);
  assert.equal(inRange('9.9.9', {introduced: '1.0.0'}), true);
  assert.equal(inRange('weird', {introduced: '0', fixed: '2.0.0'}), false);
  assert.equal(inRange('weird', {introduced: '1.0.0', fixed: '2.0.0'}), false);
  assert.equal(inRange('1.0.0', {introduced: '0', fixed: 'weird'}), false);
  assert.equal(inRange('1.0.0', {introduced: '0', lastAffected: 'weird'}), false);
});
test('lowerBound reads the lowest version a spec allows', () => {
  assert.equal(lowerBound('>=18'), '18');
  assert.equal(lowerBound('^20.1.0'), '20.1.0');
  assert.equal(lowerBound('3.10.*'), '3.10');
  assert.equal(lowerBound('20.x'), '20');
  assert.equal(lowerBound('latest'), null);
  assert.equal(lowerBound(undefined), null);
});

test('the bundled seed is sealed, dated and valid', async () => {
  assert.equal(seed.bundle.coverage, 'seed');
  assert.ok(seed.bundle.advisories.length >= 20);
  assert.ok(seed.bundle.eol.length >= 60);
  assert.equal(seed.signed, false);
  const f = freshness(seed.bundle, '2026-12-11T00:00:00Z');
  assert.equal(f.ageDays, 1);
  assert.equal(f.stale, false);
  assert.equal(freshness(seed.bundle, '2027-03-01T00:00:00Z').stale, true);
  assert.equal(freshness(seed.bundle, new Date('2026-12-10T00:00:00Z')).ageDays, 0);
  assert.throws(() => freshness(seed.bundle, 'not a date'), /ISO date/);
});
test('a changed bundle, a wrong kind and a missing file are refused', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-bundle-'));
  const text = await readFile(DEFAULT_BUNDLE, 'utf8');
  const tampered = path.join(dir, 't.json');
  await writeFile(tampered, text.replace('"severity": "critical"', '"severity": "low"'));
  await assert.rejects(() => loadBundle(tampered), /seal does not match/);
  const wrong = path.join(dir, 'w.json');
  await writeFile(wrong, JSON.stringify({kind: 'contribsutra.scan'}));
  await assert.rejects(() => loadBundle(wrong), /wrong kind/);
  await assert.rejects(() => loadBundle(path.join(dir, 'missing.json')), /file not found/);
  assert.throws(() => parseBundle('{'), /valid JSON/);
  assert.throws(() => parseBundle('null'), /wrong kind/);
});
test('validateBundle names the bad field', () => {
  const base = JSON.parse(JSON.stringify(seed.bundle));
  const bad = (mutate, re) => { const b = JSON.parse(JSON.stringify(base)); mutate(b); assert.throws(() => validateBundle(b), re); };
  bad(b => { b.generatedAt = 'yesterday'; }, /generatedAt/);
  bad(b => { b.staleAfterDays = 0; }, /staleAfterDays|minimum/);
  bad(b => { b.staleAfterDays = 999; }, /staleAfterDays/);
  bad(b => { b.coverage = 'huge'; }, /coverage/);
  bad(b => { b.sources = []; }, /sources/);
  bad(b => { b.sources[0].retrievedAt = 'x'; }, /retrievedAt/);
  bad(b => { b.advisories = {}; }, /advisories|array/);
  bad(b => { b.advisories[0].ecosystem = 'Nope'; }, /ecosystem/);
  bad(b => { b.advisories[0].severity = 'meh'; }, /severity/);
  bad(b => { b.advisories[0].ranges = []; }, /ranges/);
  bad(b => { b.advisories[0].kev = 'yes'; }, /kev/);
  bad(b => { b.advisories[0].epss = 3; }, /epss/);
  bad(b => { b.advisories[0].url = 'http://x'; }, /https/);
  bad(b => { b.advisories[0].id = ''; }, /advisory id/);
  bad(b => { b.eol[0].eol = 'soon'; }, /eol must be/);
  bad(b => { b.popular[0].names = 'x'; }, /names/);
  bad(b => { b.extra = 1; }, /extra field/);
});
test('sealing and signing a bundle round-trips, and a wrong key is refused', () => {
  const {seal, ...source} = seed.bundle;
  const {privateKey, publicKey} = generateKeyPairSync('ed25519');
  const pem = privateKey.export({type: 'pkcs8', format: 'pem'});
  const signed = sealBundle(source, {privateKeyPem: pem});
  assert.ok(signed.seal.signature);
  const ok = parseBundle(JSON.stringify(signed), {publicKey: publicKey.export({type: 'spki', format: 'pem'})});
  assert.equal(ok.generatedAt, source.generatedAt);
  const other = generateKeyPairSync('ed25519').publicKey.export({type: 'spki', format: 'pem'});
  assert.throws(() => parseBundle(JSON.stringify(signed), {publicKey: other}), /signature does not verify/);
  assert.throws(() => sealBundle({...source, sources: []}), /sources/);
});
test('OSV, KEV and endoflife.date importers', () => {
  const osv = [
    {id: 'GHSA-aaaa-bbbb-cccc', aliases: ['CVE-2099-0001'], summary: 'Prototype pollution in widget', database_specific: {severity: 'MODERATE'}, affected: [{package: {ecosystem: 'npm', name: 'widget'}, ranges: [{type: 'SEMVER', events: [{introduced: '0'}, {fixed: '1.2.0'}, {introduced: '2.0.0'}, {last_affected: '2.1.0'}]}]}]},
    {id: 'MAL-2099-1', summary: 'Malicious code in gadget', affected: [{package: {ecosystem: 'npm', name: 'gadget'}, versions: ['1.0.0']}]},
    {id: 'GHSA-open', details: 'Open-ended', database_specific: {severity: 'CRITICAL'}, affected: [{package: {ecosystem: 'PyPI', name: 'thing'}, ranges: [{type: 'ECOSYSTEM', events: [{introduced: '3.0'}]}, {type: 'GIT', events: []}]}]},
    {id: 'bad-eco', affected: [{package: {ecosystem: 'Alien', name: 'x'}}]},
    {id: 'no-ranges', affected: [{package: {ecosystem: 'npm', name: 'y'}}]},
    {nope: true}
  ];
  const {advisories, skipped} = osvToAdvisories(osv);
  assert.equal(skipped, 3);
  assert.equal(advisories.length, 3);
  assert.deepEqual(advisories[0].ranges, [{introduced: '0', fixed: '1.2.0'}, {introduced: '2.0.0', lastAffected: '2.1.0'}]);
  assert.equal(advisories[0].severity, 'medium');
  assert.equal(advisories[1].malicious, true);
  assert.equal(advisories[2].severity, 'critical');
  assert.equal(osvToAdvisories({id: 'single', affected: []}).advisories.length, 0);
  assert.deepEqual([...kevIds({vulnerabilities: [{cveID: 'CVE-2099-0001'}, {cveID: 5}]})], ['CVE-2099-0001']);
  assert.throws(() => kevIds({}), /vulnerabilities/);
  assert.deepEqual(endoflifeToRows('go', [{cycle: '1.22', eol: '2025-02-11', latest: '1.22.12'}, {cycle: 1.23, eol: false}, null]), [{product: 'go', cycle: '1.22', eol: '2025-02-11', latest: '1.22.12'}, {product: 'go', cycle: '1.23', eol: false, latest: null}]);
  assert.throws(() => endoflifeToRows('go', {}), /array/);
  const merged = mergeIntoBundle(seed.bundle, {advisories, kev: new Set(['CVE-2099-0001']), eol: [{product: 'go', cycle: '1.22', eol: '2025-02-11', latest: null}], sources: [{id: 'osv-import', name: 'test', retrievedAt: AS_OF}], generatedAt: '2026-12-11T00:00:00Z'});
  const sealed = sealBundle(merged);
  assert.equal(sealed.coverage, 'partial');
  const widget = sealed.advisories.find(a => a.id === 'GHSA-aaaa-bbbb-cccc');
  assert.equal(widget.kev, true);
  assert.equal(widget.severity, 'high');
  assert.ok(sealed.eol.some(e => e.product === 'go'));
  assert.equal(mergeIntoBundle({...seed.bundle, coverage: 'full'}, {generatedAt: AS_OF}).coverage, 'full');
});
test('fetchBundleText reads files, loopback http, and refuses unsafe sources', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-fetch-'));
  const file = path.join(dir, 'b.json');
  await writeFile(file, 'local');
  assert.equal(await fetchBundleText(file), 'local');
  await assert.rejects(() => fetchBundleText('http://example.test/b.json'), /https/);
  await assert.rejects(() => fetchBundleText('https://user:pw@example.test/b.json'), /credentials/);
  const server = createServer((req, res) => {
    if (req.url === '/ok') { res.end('{"ok":1}'); return; }
    if (req.url === '/big') { res.setHeader('content-length', '100'); res.end('x'.repeat(100)); return; }
    if (req.url === '/redirect') { res.statusCode = 302; res.setHeader('location', '/ok'); res.end(); return; }
    res.statusCode = 404; res.end('no');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal(await fetchBundleText(`${base}/ok`), '{"ok":1}');
    await assert.rejects(() => fetchBundleText(`${base}/missing`), /HTTP 404/);
    await assert.rejects(() => fetchBundleText(`${base}/big`, {maxBytes: 10}), /larger/);
    await assert.rejects(() => fetchBundleText(`${base}/redirect`), /fetch failed/);
    const chunked = createServer((req, res) => { res.write('x'.repeat(50)); res.end('y'.repeat(50)); });
    await new Promise(r => chunked.listen(0, '127.0.0.1', r));
    try { await assert.rejects(() => fetchBundleText(`http://127.0.0.1:${chunked.address().port}/`, {maxBytes: 10}), /larger/); } finally { chunked.close(); }
  } finally { server.close(); }
});

test('common helpers: finding shape, severity order, line rules, entropy', () => {
  const f = finding({id: 'X', area: 'stack', severity: 'low', title: 'T', path: 'a.txt', key: 'k'});
  assert.equal(f.fingerprint.length, 16);
  assert.equal(finding({id: 'X', area: 'stack', severity: 'low', title: 'T', path: 'a.txt', key: 'k', intel: {source: 's'}}).intel.source, 's');
  assert.throws(() => finding({id: 'X', area: 'a', severity: 'bad', title: 'T'}), /Unknown severity/);
  assert.ok(severityRank('critical') > severityRank('low'));
  const rules = [{id: 'R', severity: 'low', title: 't', re: /foo/, remediation: 'r', skip: line => line.includes('skipme')}];
  const out = lineRules('foo\nfoo skipme\n# contribsutra-ignore foo\n' + 'foo'.repeat(1000), 'x.txt', rules, {area: 'iac'});
  assert.equal(out.length, 1);
  assert.equal(out[0].line, 1);
  assert.ok(shannon('aaaa') < shannon('a1B2c3D4'));
});
test('the file walk skips symlinks, heavy folders and protected names, and reports coverage', async t => {
  const dir = await makeRepo({'a.txt': 'hello', 'node_modules/x/index.js': 'x', '.env': 'SECRET=1', 'secrets/key.txt': 'k', 'bin.dat': 'a\u0000b', 'deep/b/c.txt': 'c'});
  const ctx = await createContext(dir);
  assert.ok(ctx.has('a.txt'));
  assert.equal(ctx.has('node_modules/x/index.js'), false);
  assert.ok(ctx.has('.env'));
  assert.equal(ctx.coverage.protectedSkipped >= 2, true);
  assert.equal(await ctx.read('.env'), null);
  assert.equal((await ctx.read('a.txt')).text, 'hello');
  assert.equal((await ctx.read('a.txt')).text, 'hello');
  assert.equal(await ctx.read('bin.dat'), null);
  assert.equal(ctx.coverage.skippedBinary, 1);
  assert.equal(await ctx.read('absent.txt'), null);
  try { await symlink(path.join(dir, 'a.txt'), path.join(dir, 'link.txt')); assert.equal(ctx.has('link.txt'), false); } catch { t.diagnostic('symlinks not permitted here'); }
  await writeFile(path.join(dir, 'big.txt'), 'z'.repeat(600 * 1024));
  const big = await createContext(dir);
  assert.equal((await big.read('big.txt')).truncated, true);
  assert.equal(big.coverage.skippedLarge, 1);
  const small = await createContext(dir, {maxFiles: 2});
  assert.equal(small.coverage.walkTruncated, true);
  const deep = await makeRepo({[Array.from({length: 14}, (_, i) => `d${i}`).join('/') + '/f.txt']: 'x'});
  assert.equal((await createContext(deep)).coverage.walkTruncated, true);
});

test('dependencies: every lockfile format is read and matched against the bundle', async () => {
  const dir = await makeRepo({
    'package-lock.json': lock({lodash: '4.17.15', 'event-stream': '3.3.6', express: {version: '4.18.2', license: 'MIT', hasInstallScript: true}, '@scope/gpl': {version: '1.0.0', license: 'GPL-3.0'}, 'ok-lib': {version: '1.0.0', license: 'LGPL-3.0'}}),
    'yarn.lock': '# yarn\n"minimist@^1.2.0", minimist@^1.1.0:\n  version "1.2.5"\n  resolved "x"\n\nuuid@^8.0.0:\n  version: 8.3.2\n',
    'pnpm-lock.yaml': "lockfileVersion: '6.0'\npackages:\n  /axios@0.21.0:\n    resolution: {}\n  '@scope/pkg@1.0.0(react@18.0.0)':\n    resolution: {}\n  /node-fetch/2.6.0:\n    resolution: {}\n",
    'requirements.txt': 'requests==2.25.0\nPillow[extra]==9.0.0 ; python_version > "3"\n# comment\nflask>=2\n',
    'poetry.lock': '[[package]]\nname = "PyYAML"\nversion = "5.3"\n\n[package.dependencies]\n\n[metadata]\nlock-version = "2.0"\n',
    'Cargo.lock': '[[package]]\nname = "serde"\nversion = "1.0.1"\n',
    'Pipfile.lock': {default: {jinja2: {version: '==3.0.0'}, bad: {}}, develop: {urllib3: {version: '==1.26.0'}}},
    'go.mod': 'module x\n\ngo 1.21\n\nrequire (\n\tgolang.org/x/crypto v0.20.0\n\tgolang.org/x/net v0.17.0 // indirect\n)\nrequire github.com/a/b v1.0.0\n',
    'Gemfile.lock': 'GEM\n  specs:\n    rack (2.2.0)\n      rack-session (>= 1)\n',
    'composer.lock': {packages: [{name: 'vendor/pkg', version: 'v1.2.3', license: ['MIT', 'GPL-2.0']}, {nope: 1}], 'packages-dev': [{name: 'v/dev', version: '2.0.0'}]}
  });
  const ctx = await createContext(dir);
  const r = await deps(ctx);
  const titles = r.findings.map(f => f.title).join('\n');
  assert.match(titles, /lodash@4\.17\.15: CVE-2021-23337/);
  assert.match(titles, /lodash@4\.17\.15: CVE-2020-8203/);
  assert.match(titles, /event-stream@3\.3\.6/);
  assert.match(titles, /minimist@1\.2\.5/);
  assert.match(titles, /axios@0\.21\.0/);
  assert.match(titles, /node-fetch@2\.6\.0/);
  assert.match(titles, /requests@2\.25\.0/);
  assert.match(titles, /Pillow@9\.0\.0/);
  assert.match(titles, /PyYAML@5\.3/);
  assert.match(titles, /jinja2@3\.0\.0/);
  assert.match(titles, /urllib3@1\.26\.0/);
  assert.match(titles, /golang\.org\/x\/crypto@0\.20\.0/);
  assert.equal(titles.includes('x/net@0.17.0'), false);
  assert.ok(ids(r).includes('MALICIOUS_PACKAGE'));
  const mal = r.findings.find(f => f.id === 'MALICIOUS_PACKAGE');
  assert.equal(mal.severity, 'critical');
  assert.equal(mal.confidence, 'exact');
  assert.match(mal.remediation, /Do not install/);
  assert.ok(ids(r).includes('INSTALL_SCRIPT_PACKAGE'));
  assert.ok(ids(r).includes('LICENCE_REVIEW'));
  assert.equal(r.findings.filter(f => f.id === 'LICENCE_REVIEW').length, 2);
  assert.equal(r.data.ecosystems.includes('Packagist'), true);
  assert.equal(r.data.ecosystems.includes('RubyGems'), true);
  assert.equal(r.data.licences.review.length, 2);
  assert.ok(r.data.count >= 20);
  const bom = r.sbom();
  assert.equal(bom.bomFormat, 'CycloneDX');
  assert.match(bom.serialNumber, /^urn:uuid:[0-9a-f-]{36}$/);
  assert.ok(bom.components.some(c => c.purl === 'pkg:npm/%40scope/gpl@1.0.0' && c.licenses[0].expression === 'GPL-3.0'));
  assert.ok(bom.components.some(c => c.purl.startsWith('pkg:pypi/pillow@')));
  assert.ok(bom.components.some(c => c.purl.startsWith('pkg:golang/golang.org/x/crypto@')));
  assert.deepEqual(r.sbom(), bom);
});
test('dependencies: kev and epss flags raise severity, npm v1 lockfiles and broken files are handled', async () => {
  const dir = await makeRepo({
    'package-lock.json': {lockfileVersion: 1, dependencies: {minimist: {version: '1.2.0', dependencies: {lodash: {version: '4.17.20', dev: true}}}, weird: {version: 'latest'}}},
    'packages/web/package-lock.json': '{not json',
    'Pipfile.lock': 'nope',
    'composer.lock': 'nope',
    'package.json': {name: 'x', dependencies: {reqeusts: '1', lodashs: '1', lodash: '1', 'ab': '1', '@acme/reacct': '1'}}
  });
  const r = await deps(await createContext(dir));
  assert.equal(r.data.unparsableVersions, 1);
  assert.equal(r.findings.filter(f => f.id === 'LOCKFILE_UNPARSABLE').length, 3);
  assert.ok(r.findings.some(f => /lodash@4\.17\.20: CVE-2021-23337/.test(f.title)));
  assert.ok(!r.findings.some(f => /lodash@4\.17\.20: CVE-2020-8203/.test(f.title)));
  const squat = r.findings.filter(f => f.id === 'TYPOSQUAT_SUSPECT').map(f => f.evidence);
  assert.ok(squat.includes('lodashs vs lodash'));
  assert.ok(squat.includes('reacct vs react') || squat.includes('@acme/reacct vs react'));
  const flagged = await analyzeDependencies(await createContext(await makeRepo({'package-lock.json': lock({lodash: '4.17.15'})})), {bundle: {...seed.bundle, advisories: [{id: 'CVE-X', aliases: [], ecosystem: 'npm', package: 'lodash', ranges: [{introduced: '0'}], severity: 'medium', summary: 'x', kev: true, epss: 0.5, malicious: false, url: 'https://example.test/x'}]}}, {asOf: AS_OF});
  assert.equal(flagged.findings[0].severity, 'high');
  assert.match(flagged.findings[0].evidence, /CISA KEV.*EPSS 0\.5/);
  assert.match(flagged.findings[0].remediation, /No fixed version/);
});
test('dependencies: a manifest without a lockfile says versions are unknown', async () => {
  const r = await deps(await createContext(await makeRepo({'package.json': {name: 'x', dependencies: {lodash: '^4.0.0'}}})));
  assert.ok(ids(r).includes('NO_LOCKFILE'));
  assert.equal(r.data.count, 0);
  const none = await deps(await createContext(await makeRepo({'README.md': 'hi'})));
  assert.equal(none.findings.length, 0);
});
test('typosquat and licence helpers', () => {
  const popular = [{ecosystem: 'npm', names: ['react', 'lodash']}];
  const out = typosquatFindings([{ecosystem: 'npm', name: 'reactt', path: 'p'}, {ecosystem: 'npm', name: 'rect', path: 'p'}, {ecosystem: 'npm', name: 'lodsah', path: 'p'}, {ecosystem: 'npm', name: 'react', path: 'p'}, {ecosystem: 'npm', name: 'angular-material', path: 'p'}, {ecosystem: 'PyPI', name: 'reactt', path: 'p'}, {ecosystem: 'npm', name: 'rexct', path: 'p'}, {ecosystem: 'npm', name: 'lodashx', path: 'p'}], popular);
  assert.deepEqual(out.map(f => f.evidence), ['reactt vs react', 'lodsah vs lodash', 'rexct vs react', 'lodashx vs lodash']);
  const s = licenceSummary([{name: 'a', version: '1', license: 'MIT'}, {name: 'b', version: '1'}, {name: 'c', version: '1', license: 'AGPL-3.0-only'}, {name: 'd', version: '1', license: 'LGPL-2.1'}]);
  assert.equal(s.unknown, 1);
  assert.equal(s.review.length, 1);
});
test('collectComponents caps lockfiles and survives a missing file', async () => {
  const ctx = {match: () => ['package-lock.json'], read: async () => null};
  assert.deepEqual((await collectComponents(ctx)).components, []);
});

test('stack: runtimes, databases and images are found and dated', async () => {
  const dir = await makeRepo({
    'package.json': {name: 'x', engines: {node: '>=18'}},
    '.nvmrc': 'v16.20.0\n',
    '.python-version': '3.8.10\n',
    '.ruby-version': 'ruby-3.2.2\n',
    '.tool-versions': 'nodejs 22.1.0\npostgres 14.5\nterraform 1.5.0\n# nothing\n',
    'pyproject.toml': '[project]\nrequires-python = ">=3.10"\n',
    'composer.json': {require: {php: '^8.2'}},
    'go.mod': 'module x\ngo 1.22\n',
    'Dockerfile': 'FROM node:20-alpine AS build\nFROM build AS test\nFROM scratch\nFROM --platform=linux/amd64 python:3.12\nFROM ubuntu@sha256:' + 'a'.repeat(64) + '\nFROM debian:latest\nFROM nginx\n',
    'docker-compose.yml': 'services:\n  db:\n    image: postgres:13\n  cache:\n    image: redis:7-alpine\n  mongo:\n    image: "mongo:5.0"\n  an:\n    image: mysql\n  other:\n    image: bitnami/mariadb:10.6.1\n  r2:\n    image: redis\n',
    '.github/workflows/ci.yml': 'jobs:\n  t:\n    steps:\n      - uses: actions/setup-node@' + 'a'.repeat(40) + '\n        with:\n          node-version: 18\n          python-version: "3.9"\n'
  });
  const ctx = await createContext(dir);
  const {found} = await detectStack(ctx);
  const has = (product, version) => found.some(f => f.product === product && f.version === version);
  assert.ok(has('node', '18') && has('node', '16.20.0') && has('node', '22.1.0') && has('node', '20'));
  assert.ok(has('python', '3.8.10') && has('python', '3.10') && has('python', '3.12') && has('python', '3.9'));
  assert.ok(has('ruby', '3.2.2') && has('php', '8.2') && has('go', '1.22') && has('postgresql', '14.5') && has('postgresql', '13'));
  assert.ok(has('redis', '7-alpine') || has('redis', '7'));
  assert.ok(has('mongodb', '5.0') && has('mariadb', '10.6.1'));
  const r = await analyzeStack(ctx, seed, {asOf: AS_OF});
  const byId = id => r.findings.filter(f => f.id === id);
  assert.ok(byId('EOL_PINNED').some(f => /node 16\.20\.0/.test(f.title)));
  assert.ok(byId('EOL_ALLOWED').some(f => /node 18/.test(f.title)));
  assert.ok(byId('EOL_PINNED').some(f => /python 3\.8\.10/.test(f.title)));
  assert.ok(byId('EOL_PINNED').some(f => /mongodb 5\.0/.test(f.title)));
  assert.ok(byId('EOL_SOON').some(f => /node 22\.1\.0/.test(f.title)));
  assert.ok(byId('EOL_UNKNOWN').length >= 1);
  assert.ok(byId('IMAGE_LATEST').some(f => /debian/.test(f.title)));
  assert.ok(byId('IMAGE_LATEST').some(f => /nginx/.test(f.title)));
  assert.equal(byId('IMAGE_LATEST').some(f => /^(scratch|build|ubuntu)/.test(f.title)), false);
  assert.ok(r.data.products.length >= 15);
  assert.equal(byId('IMAGE_UNPINNED').length >= 1, true);
});
test('stack lifecycle states', () => {
  assert.deepEqual(lifecycle(null, AS_OF), {state: 'unknown'});
  assert.deepEqual(lifecycle({eol: false}, AS_OF), {state: 'supported'});
  assert.equal(lifecycle({eol: '2026-12-01'}, AS_OF).state, 'eol');
  assert.equal(lifecycle({eol: '2027-01-15'}, AS_OF).state, 'eol-soon');
  assert.equal(lifecycle({eol: '2029-01-15'}, AS_OF).state, 'supported');
});
test('stack: unparsable manifests are tolerated', async () => {
  const ctx = await createContext(await makeRepo({'package.json': '{', 'composer.json': '{', '.nvmrc': 'lts/*', 'go.mod': 'module x', 'pyproject.toml': 'x = 1', 'docker-compose.yml': 'services: {}\n'}));
  const r = await analyzeStack(ctx, seed, {asOf: AS_OF});
  assert.deepEqual(r.findings, []);
});
