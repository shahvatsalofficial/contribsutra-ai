// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

import {analyzeLicences, checkCompatibility, normalizeSpdx, SPDX_LICENCES} from '../packages/unique/licence.mjs';
import {DEFAULT_WEIGHTS, loadWeightsConfig, explainIssueScore, generateBenchmarkDataset, runRankingBenchmark, loadRankingCorpus} from '../packages/unique/benchmark.mjs';
import {detectWorkspaces, scanMonorepo} from '../packages/unique/monorepo.mjs';

function makeTempDir(prefix = 'cs-unique-') {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

function writeFile(root, rel, content) {
  const full = path.join(root, rel);
  mkdirSync(path.dirname(full), {recursive: true});
  writeFileSync(full, content, 'utf8');
}

// ============================================================================
// 1. licence.mjs tests (15+ fixtures)
// ============================================================================

test('licence.mjs: 15 distinct conflict, fit, mismatch, DCO, and CLA fixtures', () => {
  const base = makeTempDir('cs-lic-15-');
  try {
    const mitRepo = path.join(base, 'mit-repo');
    writeFile(mitRepo, 'LICENSE', 'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy.\n');
    writeFile(mitRepo, 'package.json', JSON.stringify({name: 'mit-app', license: 'MIT'}, null, 2));

    const apacheRepo = path.join(base, 'apache-repo');
    writeFile(apacheRepo, 'LICENSE', 'Apache License\nVersion 2.0, January 2004\n');
    writeFile(apacheRepo, 'package.json', JSON.stringify({name: 'apache-app', license: 'Apache-2.0'}, null, 2));

    // Fixture 1: GPL-3.0 in MIT -> conflict
    const f1 = analyzeLicences({root: mitRepo, dependencies: [{name: 'gpl3-lib', license: 'GPL-3.0-only', source: 'package-lock.json:12'}]});
    assert.equal(f1.conflicts.length, 1);
    assert.equal(f1.conflicts[0].severity, 'critical');
    assert.match(f1.conflicts[0].verdict, /GPL-3\.0-only.*strong copyleft.*MIT/i);
    assert.equal(f1.conflicts[0].source, 'package-lock.json:12');

    // Fixture 2: GPL-3.0 in Apache-2.0 -> conflict
    const f2 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'gpl3-lib', license: 'GPL-3.0', source: 'package-lock.json:20'}]});
    assert.equal(f2.conflicts.length, 1);
    assert.equal(f2.conflicts[0].severity, 'critical');
    assert.match(f2.conflicts[0].verdict, /GPL-3\.0-only.*Apache-2\.0/i);
    assert.equal(f2.conflicts[0].source, 'package-lock.json:20');

    // Fixture 3: AGPL-3.0 in MIT -> conflict
    const f3 = analyzeLicences({root: mitRepo, dependencies: [{name: 'agpl-srv', license: 'AGPL-3.0-only', source: 'package-lock.json:31'}]});
    assert.equal(f3.conflicts.length, 1);
    assert.equal(f3.conflicts[0].code, 'NETWORK_COPYLEFT_CONFLICT');
    assert.match(f3.conflicts[0].verdict, /AGPL-3\.0-only.*network copyleft/i);
    assert.equal(f3.conflicts[0].source, 'package-lock.json:31');

    // Fixture 4: GPL-2.0-only in Apache-2.0 -> conflict
    const f4 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'gpl2-mod', license: 'GPL-2.0-only', source: 'package-lock.json:44'}]});
    assert.equal(f4.conflicts.length, 1);
    assert.equal(f4.conflicts[0].code, 'GPL2_APACHE2_INCOMPATIBLE');
    assert.match(f4.conflicts[0].verdict, /GPL-2\.0-only is incompatible with Apache-2\.0/i);
    assert.equal(f4.conflicts[0].source, 'package-lock.json:44');

    // Fixture 5: UNLICENSED dep -> conflict
    const f5 = analyzeLicences({root: mitRepo, dependencies: [{name: 'closed-pkg', license: 'UNLICENSED', source: 'package-lock.json:55'}]});
    assert.equal(f5.conflicts.length, 1);
    assert.equal(f5.conflicts[0].code, 'UNLICENSED_DEPENDENCY');
    assert.match(f5.conflicts[0].verdict, /UNLICENSED/i);

    // Fixture 6: missing licence dep -> conflict
    const f6 = analyzeLicences({root: mitRepo, dependencies: [{name: 'mystery-pkg', license: null, source: 'package-lock.json:66'}]});
    assert.equal(f6.conflicts.length, 1);
    assert.equal(f6.conflicts[0].code, 'MISSING_LICENCE');
    assert.match(f6.conflicts[0].verdict, /no licence/i);

    // Fixture 7: Proprietary dep -> conflict
    const f7 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'corp-sdk', license: 'SEE LICENSE IN PROPRIETARY.txt', source: 'package-lock.json:77'}]});
    assert.equal(f7.conflicts.length, 1);
    assert.equal(f7.conflicts[0].code, 'PROPRIETARY_DEPENDENCY');
    assert.match(f7.conflicts[0].verdict, /Proprietary/i);

    // Fixture 8: package.json vs LICENSE mismatch
    const mismatchRepo = path.join(base, 'mismatch-repo');
    writeFile(mismatchRepo, 'LICENSE', 'Apache License\nVersion 2.0, January 2004\n');
    writeFile(mismatchRepo, 'package.json', JSON.stringify({name: 'mismatch-app', license: 'MIT'}, null, 2));
    const f8 = analyzeLicences({root: mismatchRepo});
    assert.equal(f8.summary.hasMismatch, true);
    assert.equal(f8.project.mismatch.code, 'LICENCE_MISMATCH');
    assert.match(f8.project.mismatch.source, /package\.json:\d+ vs LICENSE:\d+/);
    assert.match(f8.project.mismatch.verdict, /Licence mismatch/i);

    // Fixture 9: MIT in Apache-2.0 -> ok
    const f9 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'tiny-mit', license: 'MIT', source: 'package-lock.json:9'}]});
    assert.equal(f9.conflicts.length, 0);
    assert.equal(f9.dependencies[0].compatible, true);
    assert.equal(f9.dependencies[0].severity, 'ok');
    assert.match(f9.dependencies[0].verdict, /MIT.*permissive.*Apache-2\.0/i);

    // Fixture 10: BSD-3 in MIT -> ok
    const f10 = analyzeLicences({root: mitRepo, dependencies: [{name: 'bsd3-util', license: 'BSD-3-Clause', source: 'package-lock.json:10'}]});
    assert.equal(f10.conflicts.length, 0);
    assert.equal(f10.dependencies[0].compatible, true);
    assert.match(f10.dependencies[0].verdict, /BSD-3-Clause.*permissive.*MIT/i);

    // Fixture 11: ISC in Apache-2.0 -> ok
    const f11 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'isc-glob', license: 'ISC', source: 'package-lock.json:11'}]});
    assert.equal(f11.conflicts.length, 0);
    assert.equal(f11.dependencies[0].compatible, true);
    assert.match(f11.dependencies[0].verdict, /ISC.*permissive.*Apache-2\.0/i);

    // Fixture 12: MPL-2.0 weak-copyleft warning
    const f12 = analyzeLicences({root: mitRepo, dependencies: [{name: 'mpl-codec', license: 'MPL-2.0', source: 'package-lock.json:12'}]});
    assert.equal(f12.conflicts.length, 0);
    assert.equal(f12.dependencies[0].compatible, true);
    assert.equal(f12.dependencies[0].severity, 'warning');
    assert.equal(f12.summary.warnings, 1);
    assert.match(f12.dependencies[0].verdict, /MPL-2\.0.*weak copyleft/i);

    // Fixture 13: LGPL-3.0 notice
    const f13 = analyzeLicences({root: apacheRepo, dependencies: [{name: 'lgpl-audio', license: 'LGPL-3.0-only', source: 'package-lock.json:13'}]});
    assert.equal(f13.conflicts.length, 0);
    assert.equal(f13.dependencies[0].compatible, true);
    assert.equal(f13.dependencies[0].severity, 'info');
    assert.equal(f13.notices.length, 1);
    assert.match(f13.dependencies[0].verdict, /LGPL-3\.0-only.*weak copyleft/i);

    // Fixture 14: DCO detected
    const dcoRepo = path.join(base, 'dco-repo');
    writeFile(dcoRepo, 'LICENSE', 'Apache License\nVersion 2.0\n');
    writeFile(dcoRepo, 'CONTRIBUTING.md', '# Contributing\n\nAll commits must include a Signed-off-by line (DCO).\n');
    const f14 = analyzeLicences({root: dcoRepo});
    assert.equal(f14.inboundOutbound.contributionAgreement, 'DCO');
    assert.equal(f14.inboundOutbound.dco.detected, true);
    assert.equal(f14.inboundOutbound.dco.source, 'CONTRIBUTING.md:3');
    assert.match(f14.inboundOutbound.summary, /Developer Certificate of Origin/i);

    // Fixture 15: CLA detected
    const claRepo = path.join(base, 'cla-repo');
    writeFile(claRepo, 'LICENSE', 'MIT License\nPermission is hereby granted, free of charge.\n');
    writeFile(claRepo, 'README.md', '# Project\n\nPlease sign our Contributor License Agreement (CLA) before submitting PRs.\n');
    const f15 = analyzeLicences({root: claRepo});
    assert.equal(f15.inboundOutbound.contributionAgreement, 'CLA');
    assert.equal(f15.inboundOutbound.cla.detected, true);
    assert.equal(f15.inboundOutbound.cla.source, 'README.md:3');
    assert.match(f15.inboundOutbound.summary, /Contributor License Agreement/i);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

test('licence.mjs: lockfile reading, text detectors, edge cases, and validation', () => {
  const base = makeTempDir('cs-lic-edge-');
  try {
    // package-lock.json automatic reading + DCO+CLA
    const lockRepo = path.join(base, 'lock-repo');
    writeFile(lockRepo, 'LICENSE.md', 'SPDX-License-Identifier: BSD-2-Clause\n');
    writeFile(lockRepo, 'CONTRIBUTING.md', 'Use git commit -s for DCO.\nAlso sign EasyCLA.\n');
    writeFile(lockRepo, 'package-lock.json', JSON.stringify({
      name: 'lock-app',
      packages: {
        '': {name: 'lock-app', license: 'BSD-2-Clause'},
        'node_modules/good-dep': {version: '1.0.0', license: 'MIT'},
        'node_modules/bad-dep': {version: '2.0.0', license: 'GPL-3.0-only'}
      }
    }, null, 2));
    const resLock = analyzeLicences({root: lockRepo});
    assert.equal(resLock.project.spdx, 'BSD-2-Clause');
    assert.equal(resLock.inboundOutbound.contributionAgreement, 'DCO+CLA');
    assert.equal(resLock.summary.totalDependencies, 2);
    assert.equal(resLock.summary.conflicts, 1);
    assert.match(resLock.conflicts[0].source, /^package-lock\.json:\d+$/);

    // package.json dependency fallback when no lockfile
    const pkgOnlyRepo = path.join(base, 'pkg-only');
    writeFile(pkgOnlyRepo, 'package.json', JSON.stringify({name: 'pkg-only', license: 'ISC', dependencies: {'some-dep': '^1.0.0'}}, null, 2));
    const resPkg = analyzeLicences({root: pkgOnlyRepo});
    assert.equal(resPkg.project.spdx, 'ISC');
    assert.equal(resPkg.dependencies.length, 1);
    assert.equal(resPkg.dependencies[0].code, 'MISSING_LICENCE');
    assert.match(resPkg.dependencies[0].source, /^package\.json:\d+$/);

    // Detect various LICENSE file texts
    const licenceTexts = [
      ['AGPL-3.0-only', 'GNU AFFERO GENERAL PUBLIC LICENSE\nVersion 3'],
      ['LGPL-2.1-only', 'GNU LESSER GENERAL PUBLIC LICENSE\nVersion 2.1'],
      ['LGPL-3.0-only', 'GNU LESSER GENERAL PUBLIC LICENSE\nVersion 3'],
      ['GPL-2.0-only', 'GNU GENERAL PUBLIC LICENSE\nVersion 2'],
      ['GPL-3.0-only', 'GNU GENERAL PUBLIC LICENSE\nVersion 3'],
      ['MPL-2.0', 'Mozilla Public License Version 2.0'],
      ['ISC', 'ISC License\nPermission to use, copy, modify, and/or distribute'],
      ['BSD-2-Clause', 'Redistribution and use in source and binary forms'],
      ['BSD-3-Clause', 'Redistribution and use in source and binary forms\nNeither the name of the author'],
      ['Unlicense', 'This is free and unencumbered software released into the public domain.'],
      ['CC0-1.0', 'CC0 1.0 Universal'],
      ['Proprietary', 'All rights reserved.'],
      ['UNKNOWN', 'Just some random text without licence clauses.']
    ];
    for (let i = 0; i < licenceTexts.length; i++) {
      const [expected, text] = licenceTexts[i];
      const dir = path.join(base, `txt-${i}`);
      writeFile(dir, 'COPYING', text);
      const out = analyzeLicences({root: dir});
      assert.equal(out.project.spdx, expected);
    }

    // Direct checkCompatibility branches
    assert.equal(checkCompatibility('AGPL-3.0-only', 'AGPL-3.0-only').compatible, true);
    assert.equal(checkCompatibility('GPL-2.0-only', 'GPL-2.0-only').compatible, true);
    assert.equal(checkCompatibility('MIT', 'GPL-2.0-only').compatible, false);
    assert.equal(checkCompatibility('GPL-3.0-only', 'GPL-3.0-only').compatible, true);
    assert.equal(checkCompatibility('MIT', 'Custom-Weird-1.0').code, 'UNRECOGNIZED_LICENCE');
    assert.equal(normalizeSpdx(null), 'UNKNOWN');
    assert.equal(normalizeSpdx(123), 'UNKNOWN');
    assert.equal(normalizeSpdx('   '), 'UNKNOWN');
    assert.ok(SPDX_LICENCES['Apache-2.0']);

    // Validation errors
    assert.throws(() => analyzeLicences({root: ''}), /non-empty path/);
    assert.throws(() => analyzeLicences({root: path.join(base, 'does-not-exist')}), /existing directory/);
    assert.throws(() => analyzeLicences({root: lockRepo, dependencies: 'bad'}), /array/);
    assert.throws(() => analyzeLicences({root: lockRepo, dependencies: [{name: ''}]}), /non-empty name/);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

// ============================================================================
// 2. benchmark.mjs tests
// ============================================================================

test('benchmark.mjs: 500 issues across 50 repos passes default CI gate; broken weights FAIL', () => {
  const ds1 = generateBenchmarkDataset(42, 50, 10);
  const ds2 = generateBenchmarkDataset(42, 50, 10);
  assert.equal(ds1.length, 500);
  assert.deepEqual(ds1, ds2); // deterministic

  const passResult = runRankingBenchmark({dataset: ds1});
  assert.equal(passResult.totalIssues, 500);
  assert.equal(passResult.repoCount, 50);
  assert.ok(passResult.precisionAt5 >= 0.75, `expected precisionAt5 >= 0.75, got ${passResult.precisionAt5}`);
  assert.ok(passResult.falseDeclineRate <= 0.10, `expected falseDeclineRate <= 0.10, got ${passResult.falseDeclineRate}`);
  assert.equal(passResult.passed, true);
  assert.match(passResult.limits, /synthetic offline corpus/i);

  // Deliberately broken weights should FAIL the benchmark gate
  const brokenWeights = {
    ...DEFAULT_WEIGHTS,
    goodFirstIssue: {value: -100, reason: 'Broken negative weight'},
    helpWanted: {value: -100, reason: 'Broken negative weight'},
    clearAcceptance: {value: -50, reason: 'Broken negative weight'}
  };
  const failResult = runRankingBenchmark({dataset: ds1, weights: brokenWeights});
  assert.equal(failResult.passed, false);
  assert.ok(failResult.precisionAt5 < 0.75);
  assert.ok(failResult.falseDeclineRate > 0.10);
});

test('benchmark.mjs: explainIssueScore factor bars, loadWeightsConfig, and validation', () => {
  const explained = explainIssueScore({
    title: 'Add typescript parser test',
    body: 'Steps to reproduce: run parser on empty string. Expected behavior: return empty AST with acceptance criteria met.',
    labels: ['good first issue', 'help wanted', 'documentation', 'typescript'],
    skills: ['typescript'],
    state: 'open',
    locked: false,
    updated_at: '2026-11-25T00:00:00.000Z'
  });
  assert.equal(explained.eligible, true);
  assert.ok(explained.score > 80);
  assert.ok(explained.factors.length >= 4);
  for (const f of explained.factors) {
    assert.equal(typeof f.key, 'string');
    assert.equal(typeof f.points, 'number');
    assert.equal(typeof f.reason, 'string');
    assert.match(f.bar, /^[+-]\[#+\] \([+-]?\d+\)$/);
  }

  // Title skill match, stale, largeScope, underSpecified
  const penaltyIssue = explainIssueScore({
    title: 'Rewrite entire python engine from scratch',
    body: 'short',
    labels: ['epic'],
    skills: ['python'],
    state: 'open',
    updated_at: '2025-01-01T00:00:00.000Z'
  });
  assert.ok(penaltyIssue.factors.some(f => f.key === 'skillMatchTitle'));
  assert.ok(penaltyIssue.factors.some(f => f.key === 'largeScope' && f.points < 0));
  assert.ok(penaltyIssue.factors.some(f => f.key === 'stale' && f.points < 0));
  assert.ok(penaltyIssue.factors.some(f => f.key === 'underSpecified' && f.points < 0));

  // Ineligible issues (assigned, locked, security, closed)
  const blocked = explainIssueScore({
    title: 'CVE-2026-1234 secret exposure',
    body: 'details',
    labels: [{name: 'security'}],
    assignee: 'alice',
    locked: true,
    state: 'closed'
  });
  assert.equal(blocked.eligible, false);
  assert.equal(blocked.score, 0);
  assert.ok(blocked.factors.some(f => f.key === 'assigned'));
  assert.ok(blocked.factors.some(f => f.key === 'locked'));
  assert.ok(blocked.factors.some(f => f.key === 'security'));

  // loadWeightsConfig valid & invalid
  const base = makeTempDir('cs-bench-cfg-');
  try {
    const validFile = path.join(base, 'weights.json');
    writeFileSync(validFile, JSON.stringify({
      goodFirstIssue: 60,
      helpWanted: {value: 25, reason: 'Custom boost'}
    }), 'utf8');
    const loaded = loadWeightsConfig(validFile);
    assert.equal(loaded.goodFirstIssue.value, 60);
    assert.equal(loaded.helpWanted.value, 25);
    assert.equal(loaded.helpWanted.reason, 'Custom boost');
    assert.equal(loaded.documentation.value, DEFAULT_WEIGHTS.documentation.value);

    const badJson = path.join(base, 'bad.json');
    writeFileSync(badJson, '{not-json', 'utf8');
    assert.throws(() => loadWeightsConfig(badJson), /valid JSON/);

    const unknownKey = path.join(base, 'unknown.json');
    writeFileSync(unknownKey, JSON.stringify({bogusWeight: 10}), 'utf8');
    assert.throws(() => loadWeightsConfig(unknownKey), /Unknown weight key/);

    const outOfBounds = path.join(base, 'bounds.json');
    writeFileSync(outOfBounds, JSON.stringify({goodFirstIssue: 999}), 'utf8');
    assert.throws(() => loadWeightsConfig(outOfBounds), /between/);

    assert.throws(() => loadWeightsConfig(''), /non-empty string/);
    assert.throws(() => loadWeightsConfig(path.join(base, 'missing.json')), /not found/);
    assert.throws(() => explainIssueScore(null), /must be an object/);
    assert.throws(() => generateBenchmarkDataset(1.5), /safe integer/);
    assert.throws(() => generateBenchmarkDataset(1, 0, 10), /between 1 and 500/);
    assert.throws(() => generateBenchmarkDataset(1, 10, 0), /between 1 and 200/);
    assert.throws(() => runRankingBenchmark({dataset: []}), /non-empty array/);
    assert.throws(() => runRankingBenchmark({dataset: [{title: 'x'}], minPrecisionAt5: 2}), /between 0 and 1/);
    assert.throws(() => runRankingBenchmark({dataset: [{title: 'x'}], maxFalseDeclineRate: -1}), /between 0 and 1/);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

test('loadRankingCorpus holds the recorded public snapshot at its measured baseline', () => {
  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  const corpus = loadRankingCorpus(path.join(repoRoot, 'packages/unique/data/ranking-corpus.json'));
  assert.equal(corpus.source, 'github-public-issues');
  assert.ok(corpus.issues.length >= 40);
  assert.ok(corpus.issues.every(item => item.state === 'open' && item.rankingView === 'before_close'));
  const held = runRankingBenchmark({
    dataset: corpus.issues,
    minPrecisionAt5: corpus.baselinePrecisionAt5,
    maxFalseDeclineRate: corpus.baselineFalseDeclineRate,
    limitsNote: corpus.limits
  });
  assert.equal(held.precisionAt5, corpus.baselinePrecisionAt5);
  assert.equal(held.falseDeclineRate, corpus.baselineFalseDeclineRate);
  assert.equal(held.passed, true);
  assert.match(held.limits, /Recorded public GitHub/);

  const stricter = runRankingBenchmark({
    dataset: corpus.issues,
    minPrecisionAt5: Math.min(1, Number((corpus.baselinePrecisionAt5 + 0.0001).toFixed(4))),
    maxFalseDeclineRate: corpus.baselineFalseDeclineRate
  });
  assert.equal(stricter.passed, false);

  const base = makeTempDir('cs-corpus-');
  try {
    assert.throws(() => loadRankingCorpus(''), /non-empty string/);
    assert.throws(() => loadRankingCorpus(path.join(base, 'missing.json')), /not found/);
    assert.throws(() => loadRankingCorpus(base), /not found/);
    const bad = path.join(base, 'bad.json');
    writeFileSync(bad, '{', 'utf8');
    assert.throws(() => loadRankingCorpus(bad), /not valid JSON/);
    writeFileSync(bad, JSON.stringify({issues: []}), 'utf8');
    assert.throws(() => loadRankingCorpus(bad), /non-empty issues/);
    writeFileSync(bad, JSON.stringify({issues: [{repo: 'a/b', title: 't', outcome: 'nope'}]}), 'utf8');
    assert.throws(() => loadRankingCorpus(bad), /outcome/);
    writeFileSync(bad, 'x'.repeat(2 * 1024 * 1024 + 1));
    assert.throws(() => loadRankingCorpus(bad), /over 2 MiB/);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

// ============================================================================
// 3. monorepo.mjs tests
// ============================================================================

test('monorepo.mjs: 30-package workspace with closest-file-wins policies and --package prompt', () => {
  const base = makeTempDir('cs-mono-30-');
  try {
    writeFile(base, 'package.json', JSON.stringify({
      name: 'mega-mono',
      private: true,
      engines: {node: '>=20'},
      scripts: {test: 'npm run test --workspaces'},
      workspaces: ['packages/*']
    }, null, 2));
    writeFile(base, 'CONTRIBUTING.md', '# Root contributing guide\n');
    writeFile(base, '.github/CODEOWNERS', '* @root-maintainers\n');

    for (let i = 1; i <= 30; i++) {
      const id = String(i).padStart(2, '0');
      const pkgDir = `packages/pkg-${id}`;
      const pkgJson = {
        name: `@mono/pkg-${id}`,
        version: '1.0.0',
        scripts: {test: `node --test pkg-${id}`}
      };
      if (i % 5 === 0) {
        pkgJson.engines = {node: '>=22'};
      }
      writeFile(base, `${pkgDir}/package.json`, JSON.stringify(pkgJson, null, 2));
      if (i === 7) {
        writeFile(base, `${pkgDir}/CONTRIBUTING.md`, '# Package 07 specific guide\n');
      }
      if (i === 12) {
        writeFile(base, `${pkgDir}/CODEOWNERS`, '* @pkg12-team\n');
      }
    }

    const res = scanMonorepo({
      root: base,
      issue: {
        title: 'Fix validation edge case in packages/pkg-07',
        body: 'Occurs when passing empty options to @mono/pkg-07.',
        labels: ['bug']
      }
    });

    assert.equal(res.isMonorepo, true);
    assert.equal(res.totalDetected, 30);
    assert.equal(res.scannedCount, 30);
    assert.equal(res.truncated, false);

    const pkg01 = res.packages.find(p => p.path === 'packages/pkg-01');
    assert.equal(pkg01.name, '@mono/pkg-01');
    assert.equal(pkg01.ecosystem, 'node');
    assert.equal(pkg01.contributing, 'CONTRIBUTING.md');
    assert.equal(pkg01.codeowners, '.github/CODEOWNERS');
    assert.equal(pkg01.runtime, 'node >=20');
    assert.equal(pkg01.testCommand, 'node --test pkg-01');

    const pkg05 = res.packages.find(p => p.path === 'packages/pkg-05');
    assert.equal(pkg05.runtime, 'node >=22');
    assert.equal(pkg05.overrides.runtime, true);

    const pkg07 = res.packages.find(p => p.path === 'packages/pkg-07');
    assert.equal(pkg07.contributing, 'packages/pkg-07/CONTRIBUTING.md');
    assert.equal(pkg07.overrides.contributing, true);

    const pkg12 = res.packages.find(p => p.path === 'packages/pkg-12');
    assert.equal(pkg12.codeowners, 'packages/pkg-12/CODEOWNERS');
    assert.equal(pkg12.overrides.codeowners, true);

    // Issue match -> --package hint
    assert.equal(res.needsPackageFlag, true);
    assert.equal(res.suggestedPackage, '@mono/pkg-07');
    assert.equal(res.packageFlagHint, 'pass --package @mono/pkg-07');

    // Match by label
    const labelMatch = scanMonorepo({root: base, issue: {title: 'Small fix', labels: ['scope:pkg-12']}});
    assert.equal(labelMatch.needsPackageFlag, true);
    assert.equal(labelMatch.suggestedPackage, '@mono/pkg-12');

    // maxPackages budget truncation
    const capped = scanMonorepo({root: base, maxPackages: 5});
    assert.equal(capped.scannedCount, 5);
    assert.equal(capped.truncated, true);
    assert.equal(capped.truncatedReason, 'maxPackages');
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});

test('monorepo.mjs: detects pnpm, Cargo, go.work, Maven, Gradle, Nx, Turborepo, and Bazel', () => {
  const base = makeTempDir('cs-mono-tools-');
  try {
    // pnpm
    const pnpmDir = path.join(base, 'pnpm');
    writeFile(pnpmDir, 'pnpm-workspace.yaml', 'packages:\n  - "apps/*"\n  - "!apps/ignored"\n');
    writeFile(pnpmDir, 'apps/web/.nvmrc', '22.11.0\n');
    const pnpmDet = detectWorkspaces(pnpmDir);
    assert.ok(pnpmDet.tools.some(t => t.tool === 'pnpm'));
    assert.deepEqual(pnpmDet.packages, ['apps/web']);
    const pnpmScan = scanMonorepo({root: pnpmDir});
    assert.equal(pnpmScan.packages[0].runtime, 'node 22.11.0');

    // Cargo
    const cargoDir = path.join(base, 'cargo');
    writeFile(cargoDir, 'Cargo.toml', '[workspace]\nmembers = ["crates/*"]\n');
    writeFile(cargoDir, 'crates/core/Cargo.toml', '[package]\nname = "sutra-core"\nrust-version = "1.82"\n');
    const cargoDet = detectWorkspaces(cargoDir);
    assert.ok(cargoDet.tools.some(t => t.tool === 'cargo'));
    assert.deepEqual(cargoDet.packages, ['crates/core']);
    const cargoScan = scanMonorepo({root: cargoDir});
    assert.equal(cargoScan.packages[0].name, 'sutra-core');
    assert.equal(cargoScan.packages[0].ecosystem, 'rust');
    assert.equal(cargoScan.packages[0].runtime, 'rust 1.82');
    assert.equal(cargoScan.packages[0].testCommand, 'cargo test');

    // go.work
    const goDir = path.join(base, 'gowork');
    writeFile(goDir, 'go.work', 'go 1.23\n\nuse (\n  ./svc-a\n  ./svc-b\n)\n');
    writeFile(goDir, 'svc-a/go.mod', 'module example.com/svc-a\n\ngo 1.23.1\n');
    writeFile(goDir, 'svc-b/go.mod', 'module example.com/svc-b\n\ngo 1.22\n');
    const goDet = detectWorkspaces(goDir);
    assert.ok(goDet.tools.some(t => t.tool === 'go-work'));
    assert.deepEqual(goDet.packages, ['svc-a', 'svc-b']);
    const goScan = scanMonorepo({root: goDir});
    assert.equal(goScan.packages[0].ecosystem, 'go');
    assert.equal(goScan.packages[0].runtime, 'go 1.23.1');

    // Maven
    const mavenDir = path.join(base, 'maven');
    writeFile(mavenDir, 'pom.xml', '<project><modules><module>api</module><module>worker</module></modules></project>');
    writeFile(mavenDir, 'api/pom.xml', '<project><artifactId>sutra-api</artifactId></project>');
    writeFile(mavenDir, 'worker/pom.xml', '<project><artifactId>sutra-worker</artifactId></project>');
    const mavenDet = detectWorkspaces(mavenDir);
    assert.ok(mavenDet.tools.some(t => t.tool === 'maven'));
    assert.deepEqual(mavenDet.packages, ['api', 'worker']);
    const mavenScan = scanMonorepo({root: mavenDir});
    assert.equal(mavenScan.packages[0].name, 'sutra-api');
    assert.equal(mavenScan.packages[0].testCommand, 'mvn test');

    // Gradle (settings.gradle.kts)
    const gradleDir = path.join(base, 'gradle');
    writeFile(gradleDir, 'settings.gradle.kts', 'rootProject.name = "demo"\ninclude(":app", ":lib:common")\n');
    writeFile(gradleDir, 'app/build.gradle.kts', '// app');
    writeFile(gradleDir, 'lib/common/build.gradle.kts', '// common');
    const gradleDet = detectWorkspaces(gradleDir);
    assert.ok(gradleDet.tools.some(t => t.tool === 'gradle'));
    assert.deepEqual(gradleDet.packages, ['app', 'lib/common']);
    const gradleScan = scanMonorepo({root: gradleDir});
    assert.equal(gradleScan.packages[0].ecosystem, 'gradle');

    // Nx + Turborepo + Python package
    const nxDir = path.join(base, 'nx-turbo');
    writeFile(nxDir, 'nx.json', '{}');
    writeFile(nxDir, 'turbo.json', '{}');
    writeFile(nxDir, 'packages/py-ml/pyproject.toml', '[project]\nname = "py-ml"\nrequires-python = ">=3.11"\n');
    const nxDet = detectWorkspaces(nxDir);
    assert.ok(nxDet.tools.some(t => t.tool === 'nx'));
    assert.ok(nxDet.tools.some(t => t.tool === 'turborepo'));
    assert.deepEqual(nxDet.packages, ['packages/py-ml']);
    const nxScan = scanMonorepo({root: nxDir});
    assert.equal(nxScan.packages[0].ecosystem, 'python');
    assert.equal(nxScan.packages[0].runtime, 'python >=3.11');
    assert.equal(nxScan.packages[0].testCommand, 'pytest');

    // Bazel (MODULE.bazel)
    const bazelDir = path.join(base, 'bazel');
    writeFile(bazelDir, 'MODULE.bazel', 'module(name = "demo")');
    writeFile(bazelDir, 'services/auth/BUILD.bazel', '# build');
    const bazelDet = detectWorkspaces(bazelDir);
    assert.ok(bazelDet.tools.some(t => t.tool === 'bazel'));
    assert.deepEqual(bazelDet.packages, ['services/auth']);
    const bazelScan = scanMonorepo({root: bazelDir});
    assert.equal(bazelScan.packages[0].ecosystem, 'bazel');
    assert.equal(bazelScan.packages[0].testCommand, 'bazel test //...');

    // Extra coverage: pnpm extra key, go.work single-line use, ** glob, rust-toolchain.toml, .python-version, string issue, workspaces.packages object
    const extraDir = path.join(base, 'extra');
    writeFile(extraDir, 'package.json', JSON.stringify({name: 'extra', workspaces: {packages: ['direct', 'deep/**']}}));
    writeFile(extraDir, 'pnpm-workspace.yaml', 'packages:\n  - "direct"\ncatalog:\n  foo: 1.0.0\n');
    writeFile(extraDir, 'go.work', 'go 1.23\nuse ./go-single\n');
    writeFile(extraDir, 'direct/rust-toolchain.toml', '[toolchain]\nchannel = "1.83.0"\n');
    writeFile(extraDir, 'deep/nested/.python-version', '3.12.4\n');
    writeFile(extraDir, 'go-single/go.mod', 'module example.com/single\n\ngo 1.23\n');
    const extraScan = scanMonorepo({root: extraDir, issue: 'Please fix crash in go-single module'});
    assert.ok(extraScan.packages.some(p => p.path === 'direct' && p.runtime === 'rust 1.83.0'));
    assert.ok(extraScan.packages.some(p => p.path === 'deep/nested' && p.runtime === 'python 3.12.4'));
    assert.equal(extraScan.needsPackageFlag, true);
    assert.equal(extraScan.suggestedPackage, 'example.com/single');

    // Validation errors
    assert.throws(() => detectWorkspaces(''), /non-empty path/);
    assert.throws(() => detectWorkspaces(path.join(base, 'nope')), /existing directory/);
    assert.throws(() => scanMonorepo({root: ''}), /non-empty path/);
    assert.throws(() => scanMonorepo({root: pnpmDir, maxPackages: 0}), /between 1 and 1000/);
    assert.throws(() => scanMonorepo({root: pnpmDir, timeBudgetMs: 0}), /between 1 and 60000/);
  } finally {
    rmSync(base, {recursive: true, force: true});
  }
});
