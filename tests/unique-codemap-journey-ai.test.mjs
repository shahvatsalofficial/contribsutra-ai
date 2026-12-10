// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {buildCodeMap, filesLikelyForIssue} from '../packages/unique/codemap.mjs';
import {
  PROGRAMMES,
  listProgrammes,
  getProgrammePack,
  assertJourneyOutsideRepo,
  loadJourney,
  recordJourneyEntry,
  summarizeJourney,
  exportJourneyProfile,
} from '../packages/unique/journey.mjs';
import {
  detectAiPolicy,
  evaluateAiGate,
  generateAiDisclosure,
  computeSkillManifest,
  verifySkillIntegrity,
} from '../packages/unique/ai-policy.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `cs-unique-${prefix}-`));
}

function writeFiles(baseDir, fileMap) {
  for (const [rel, content] of Object.entries(fileMap)) {
    const abs = path.join(baseDir, rel);
    fs.mkdirSync(path.dirname(abs), {recursive: true});
    fs.writeFileSync(abs, content, 'utf8');
  }
}

// ---------------------------------------------------------------------------
// 1. codemap.mjs tests
// ---------------------------------------------------------------------------

test('codemap: multi-language imports, entry points, testToSource, CODEOWNERS, readingOrder, Mermaid', () => {
  const dir = makeTempDir('codemap-multi');
  try {
    writeFiles(dir, {
      'package.json': JSON.stringify({
        name: 'demo-polyglot',
        main: './src/index.mjs',
        bin: {demo: './src/cli.mjs'},
        exports: {'.': {import: './src/index.mjs'}},
      }),
      '.github/CODEOWNERS': [
        '# Default owner',
        '* @core-team',
        '/src/auth/ @security-team',
        '*.rs @rust-team',
      ].join('\n'),
      'src/index.mjs': [
        "import {login} from './auth';",
        "const helper = require('./utils.cjs');",
        'export function startApp() { return login() + helper(); }',
        'export default startApp;',
      ].join('\n'),
      'src/cli.mjs': "import {startApp} from './index.mjs';\nexport const runCli = () => startApp();\n",
      'src/auth/index.mjs': "export function login() { return 'ok'; }\n",
      'src/utils.cjs': 'module.exports = () => 1;\n',
      'tests/auth.test.mjs': "import {login} from '../src/auth/index.mjs';\nlogin();\n",
      'tests/utils.spec.mjs': '// matched by basename\n',
      'py/pkg/__init__.py': '',
      'py/pkg/parser.py': 'def parse_config():\n    return {}\n',
      'py/pkg/runner.py': 'from .parser import parse_config\nimport os, sys as s\ndef run_all():\n    return parse_config()\n',
      'py/tests/test_parser.py': 'from py.pkg.parser import parse_config\n',
      'go/internal/cache/cache.go': 'package cache\nfunc NewCache() {}\n',
      'go/cmd/main.go': 'package main\nimport (\n  "fmt"\n  "example.com/demo/go/internal/cache"\n)\nfunc MainRun() {}\n',
      'go/internal/cache/cache_test.go': 'package cache\n',
      'rust/src/lib.rs': 'pub mod engine;\nuse crate::engine::Engine;\npub fn boot() {}\n',
      'rust/src/engine.rs': 'pub struct Engine;\n',
      'rust/src/sub/mod.rs': 'use super::engine;\npub fn helper() {}\n',
      'node_modules/ignored/index.js': 'export const ignored = true;\n',
      'dist/bundle.js': 'export const bundled = true;\n',
      '.git/HEAD': 'ref: refs/heads/main\n',
    });

    const map = buildCodeMap({
      root: dir,
      churnMap: {'src/auth/index.mjs': 12, 'src/index.mjs': 5},
      issue: {
        title: 'Fix login token expiry in auth module',
        body: 'Seeing bug in src/auth/index.mjs when calling login',
        labels: ['auth', 'security'],
        paths: ['src/auth/index.mjs'],
      },
    });

    assert.equal(map.truncated, false);
    assert.equal(map.truncationReason, null);
    assert.ok(!map.moduleGraph.nodes.some(n => n.id.startsWith('node_modules/') || n.id.startsWith('dist/') || n.id.startsWith('.git/')));

    // Entry points
    assert.ok(map.entryPoints.includes('src/index.mjs'));
    assert.ok(map.entryPoints.includes('src/cli.mjs'));
    assert.ok(map.entryPoints.includes('go/cmd/main.go'));
    assert.ok(map.entryPoints.includes('rust/src/lib.rs'));

    // Multi-language resolved edges
    const hasEdge = (from, to) => map.moduleGraph.edges.some(e => e.from === from && e.to === to);
    assert.ok(hasEdge('src/index.mjs', 'src/auth/index.mjs'));
    assert.ok(hasEdge('src/index.mjs', 'src/utils.cjs'));
    assert.ok(hasEdge('src/cli.mjs', 'src/index.mjs'));
    assert.ok(hasEdge('py/pkg/runner.py', 'py/pkg/parser.py'));
    assert.ok(hasEdge('go/cmd/main.go', 'go/internal/cache/cache.go'));
    assert.ok(hasEdge('rust/src/lib.rs', 'rust/src/engine.rs'));

    // Test-to-source mapping
    assert.ok(map.testToSource['tests/auth.test.mjs'].includes('src/auth/index.mjs'));
    assert.ok(map.testToSource['tests/utils.spec.mjs'].includes('src/utils.cjs'));
    assert.ok(map.testToSource['py/tests/test_parser.py'].includes('py/pkg/parser.py'));
    assert.ok(map.testToSource['go/internal/cache/cache_test.go'].includes('go/internal/cache/cache.go'));

    // CODEOWNERS
    assert.equal(map.owners.sourceFile, '.github/CODEOWNERS');
    assert.deepEqual(map.owners.byFile['src/auth/index.mjs'], ['@security-team']);
    assert.deepEqual(map.owners.byFile['rust/src/engine.rs'], ['@rust-team']);
    assert.deepEqual(map.owners.byFile['src/cli.mjs'], ['@core-team']);

    // Hotspots & reading order & Mermaid diagram
    assert.equal(map.hotSpots[0].file, 'src/auth/index.mjs');
    assert.ok(map.readingOrder.indexOf('src/index.mjs') < map.readingOrder.indexOf('tests/auth.test.mjs'));
    assert.ok(map.diagram.startsWith('graph TD\n'));
    assert.match(map.diagram, /-->/);

    // filesLikelyForIssue with explicit reasons
    assert.ok(map.likelyFiles.length >= 2);
    assert.equal(map.likelyFiles[0].file, 'src/auth/index.mjs');
    assert.ok(map.likelyFiles[0].reasons.length >= 2);
    assert.ok(map.likelyFiles.some(f => f.file === 'tests/auth.test.mjs' && f.reasons.some(r => r.includes('Tests likely-affected'))));

    // String issue also works
    const fromString = filesLikelyForIssue(map, 'parse_config broken in parser');
    assert.ok(fromString.some(f => f.file === 'py/pkg/parser.py' && f.reasons.length > 0));
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('codemap: truncates cleanly on maxFiles and timeBudgetMs for large synthetic tree', () => {
  const dir = makeTempDir('codemap-budget');
  try {
    const files = {};
    for (let i = 0; i < 320; i += 1) {
      const bucket = Math.floor(i / 40);
      files[`pkg${bucket}/mod_${i}.mjs`] = `export const v${i} = ${i};\n`;
    }
    writeFiles(dir, files);

    const byFiles = buildCodeMap({root: dir, maxFiles: 50, timeBudgetMs: 4000});
    assert.equal(byFiles.truncated, true);
    assert.equal(byFiles.truncationReason, 'maxFiles');
    assert.equal(byFiles.scannedFiles, 50);

    const byTime = buildCodeMap({root: dir, maxFiles: 5000, timeBudgetMs: 0.0001});
    assert.equal(byTime.truncated, true);
    assert.equal(byTime.truncationReason, 'timeBudget');
    assert.ok(byTime.scannedFiles < 320);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

test('codemap: validates inputs and handles string bin / invalid package.json / missing CODEOWNERS', () => {
  const dir = makeTempDir('codemap-edge');
  try {
    writeFiles(dir, {
      'package.json': '{not-valid-json',
      'index.mjs': 'export const ok = 1;\n',
    });
    const map = buildCodeMap({root: dir});
    assert.equal(map.owners.sourceFile, null);
    assert.deepEqual(map.owners.rules, []);
    assert.ok(map.entryPoints.includes('index.mjs'));

    assert.throws(() => buildCodeMap(null), TypeError);
    assert.throws(() => buildCodeMap({root: ''}), TypeError);
    assert.throws(() => buildCodeMap({root: path.join(dir, 'nope')}), Error);
    assert.throws(() => buildCodeMap({root: dir, maxFiles: 0}), RangeError);
    assert.throws(() => buildCodeMap({root: dir, timeBudgetMs: -1}), RangeError);
    assert.throws(() => buildCodeMap({root: dir, churnMap: []}), TypeError);
    assert.throws(() => filesLikelyForIssue(null, 'test'), TypeError);
    assert.throws(() => filesLikelyForIssue(map, 123), TypeError);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

// ---------------------------------------------------------------------------
// 2. journey.mjs tests
// ---------------------------------------------------------------------------

test('journey: all 4 programme packs and aliases are complete', () => {
  const list = listProgrammes();
  assert.equal(list.length, 4);
  assert.deepEqual(Object.keys(PROGRAMMES).sort(), ['gsoc', 'hacktoberfest', 'lfx', 'outreachy']);

  for (const id of ['hacktoberfest', 'gsoc', 'outreachy', 'lfx']) {
    const pack = getProgrammePack(id);
    assert.equal(pack.id, id);
    assert.ok(pack.eligibility.length >= 2);
    assert.ok(pack.antiSpamRules.length >= 2);
    assert.ok(pack.invalidPrRules.length >= 2);
    assert.ok(pack.typicalTimeline.length >= 3);
    assert.ok(pack.checklist.length >= 3);
  }
  assert.equal(getProgrammePack('google-summer-of-code').id, 'gsoc');
  assert.equal(getProgrammePack('LFX-Mentorship').id, 'lfx');
  assert.throws(() => getProgrammePack(''), TypeError);
  assert.throws(() => getProgrammePack('unknown-prog'), RangeError);
});

test('journey: refuses journey path inside repo, records entries, generates whatToLearnNext, never invents merged PRs', () => {
  const base = makeTempDir('journey');
  const repoDir = path.join(base, 'inspected-repo');
  const outsideDir = path.join(base, 'user-home');
  fs.mkdirSync(repoDir, {recursive: true});
  fs.mkdirSync(outsideDir, {recursive: true});

  try {
    const insideFile = path.join(repoDir, '.contribsutra-journey.json');
    const outsideFile = path.join(outsideDir, 'journey.json');

    assert.throws(() => assertJourneyOutsideRepo(insideFile, repoDir), /outside the inspected repository/i);
    assert.throws(() => assertJourneyOutsideRepo(repoDir, repoDir), /outside the inspected repository/i);
    assert.equal(assertJourneyOutsideRepo(outsideFile, repoDir).ok, true);

    assert.throws(
      () => recordJourneyEntry(insideFile, {
        type: 'issue_tried',
        repo: 'org/repo',
        ref: '#10',
        date: '2026-10-01',
        evidenceUrl: 'https://github.com/org/repo/issues/10',
      }, {repoRoot: repoDir}),
      /outside the inspected repository/i,
    );

    // Load non-existent journey returns empty
    assert.deepEqual(loadJourney(outsideFile), {version: 1, entries: []});

    // Record valid entries (note: ZERO pr_merged entries)
    recordJourneyEntry(outsideFile, {
      type: 'issue_tried',
      repo: 'org/repo',
      ref: '#10',
      date: '2026-10-02',
      evidenceUrl: 'https://github.com/org/repo/issues/10',
      skills: ['debugging'],
    }, {repoRoot: repoDir});

    recordJourneyEntry(outsideFile, {
      type: 'pr_opened',
      repo: 'org/repo',
      ref: '#11',
      date: '2026-10-03',
      evidenceUrl: 'https://github.com/org/repo/pull/11',
      skills: ['javascript'],
    }, {repoRoot: repoDir});

    recordJourneyEntry(outsideFile, {
      type: 'review_feedback',
      repo: 'org/repo',
      ref: '#11',
      date: '2026-10-04',
      evidenceHash: 'a1b2c3d4e5f607',
      feedbackThemes: ['tests', 'security', 'custom-naming'],
      notes: 'Add edge-case tests and validate path input',
    }, {repoRoot: repoDir});

    recordJourneyEntry(outsideFile, {
      type: 'review_feedback',
      repo: 'org/repo',
      ref: '#11',
      date: '2026-10-05',
      evidenceHash: 'f6e5d4c3b2a109',
      feedbackThemes: ['tests'],
    }, {repoRoot: repoDir});

    recordJourneyEntry(outsideFile, {
      type: 'skill_gained',
      repo: 'org/repo',
      ref: 'unit-testing',
      date: '2026-10-06',
      evidenceHash: '1234567890abcd',
      skills: ['node:test'],
    }, {repoRoot: repoDir});

    const loaded = loadJourney(outsideFile);
    assert.equal(loaded.entries.length, 5);

    // Inject an unverified fake pr_merged directly in memory to prove summarize/export NEVER counts it
    const tamperedJourney = {
      version: 1,
      entries: [
        ...loaded.entries,
        {type: 'pr_merged', repo: 'org/fake', ref: '#999', date: '2026-10-07'},
      ],
    };

    const summary = summarizeJourney(tamperedJourney);
    assert.equal(summary.counts.total, 5);
    assert.equal(summary.counts.prsMerged, 0);
    assert.equal(summary.counts.prsOpened, 1);
    assert.equal(summary.counts.issuesTried, 1);
    assert.equal(summary.counts.reviewFeedback, 2);
    assert.equal(summary.counts.skillsGained, 1);
    assert.equal(summary.unevidencedExcluded, 1);
    assert.equal(summary.whatToLearnNext[0].theme, 'tests');
    assert.equal(summary.whatToLearnNext[0].count, 2);
    assert.ok(summary.whatToLearnNext.some(w => w.theme === 'custom-naming' && w.recommendation.includes('custom-naming')));

    const profile = exportJourneyProfile(tamperedJourney);
    assert.equal(profile.json.counts.prsMerged, 0);
    assert.match(profile.markdown, /Merged PRs: 0/);
    assert.ok(!profile.markdown.includes('org/fake'));
    assert.equal(typeof exportJourneyProfile(tamperedJourney, {format: 'markdown'}), 'string');
    assert.equal(exportJourneyProfile(tamperedJourney, {format: 'json'}).counts.prsMerged, 0);

    // Validation errors
    assert.throws(() => assertJourneyOutsideRepo('', repoDir), TypeError);
    assert.throws(() => assertJourneyOutsideRepo(outsideFile, ''), TypeError);
    assert.throws(() => loadJourney(''), TypeError);
    assert.throws(() => summarizeJourney(null), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, null), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'bad', repo: 'a/b', ref: '#1', date: '2026-01-01', evidenceHash: '1234567'}), RangeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: '', ref: '#1', date: '2026-01-01', evidenceHash: '1234567'}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '', date: '2026-01-01', evidenceHash: '1234567'}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '#1', date: 'not-a-date', evidenceHash: '1234567'}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '#1', date: '2026-01-01'}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '#1', date: '2026-01-01', evidenceHash: '1234567', feedbackThemes: 'bad'}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '#1', date: '2026-01-01', evidenceHash: '1234567', skills: ['']}), TypeError);
    assert.throws(() => recordJourneyEntry(outsideFile, {type: 'pr_merged', repo: 'a/b', ref: '#1', date: '2026-01-01', evidenceHash: '1234567', notes: 42}), TypeError);
    assert.throws(() => exportJourneyProfile(loaded, {format: 'xml'}), RangeError);

    // Evidenced pr_merged IS counted honestly
    recordJourneyEntry(outsideFile, {
      type: 'pr_merged',
      repo: 'org/repo',
      ref: '#11',
      date: '2026-10-08',
      evidenceUrl: 'https://github.com/org/repo/pull/11',
    }, {repoRoot: repoDir});
    assert.equal(summarizeJourney(loadJourney(outsideFile)).counts.prsMerged, 1);

    // Empty journey export renders clean empty-state sections
    const emptyProfile = exportJourneyProfile({version: 1, entries: []});
    assert.match(emptyProfile.markdown, /None recorded yet/);
    assert.match(emptyProfile.markdown, /No evidenced contributions recorded yet/);

    // Invalid journey JSON file throws
    const badFile = path.join(outsideDir, 'bad.json');
    fs.writeFileSync(badFile, JSON.stringify({version: 1, entries: 'not-an-array'}), 'utf8');
    assert.throws(() => loadJourney(badFile), /Invalid journey file/);
  } finally {
    fs.rmSync(base, {recursive: true, force: true});
  }
});

// ---------------------------------------------------------------------------
// 3. ai-policy.mjs tests
// ---------------------------------------------------------------------------

test('ai-policy: detects banned, human_review_only, allowed_with_disclosure, unspecified + gate & disclosure', () => {
  const dirBanned = makeTempDir('ai-banned');
  const dirDisclosure = makeTempDir('ai-disclosure');
  const dirHuman = makeTempDir('ai-human');
  const dirNone = makeTempDir('ai-none');

  try {
    writeFiles(dirBanned, {
      'CONTRIBUTING.md': '# Contributing\n\nPlease disclose AI usage.\n',
      'AI_POLICY.md': '# AI Policy\nLine 2\nAI-generated pull requests are not accepted in this repository.\n',
    });
    const bannedPolicy = detectAiPolicy(dirBanned);
    assert.equal(bannedPolicy.status, 'banned');
    assert.equal(bannedPolicy.evidence.file, 'AI_POLICY.md');
    assert.equal(bannedPolicy.evidence.line, 3);
    assert.match(bannedPolicy.evidence.excerpt, /not accepted/i);

    const stopGate = evaluateAiGate(bannedPolicy);
    assert.equal(stopGate.allowed, false);
    assert.equal(stopGate.hardStop, true);
    assert.equal(stopGate.overridden, false);

    // Short override still blocked
    const shortOverride = evaluateAiGate(bannedPolicy, {overrideReason: 'too short'});
    assert.equal(shortOverride.allowed, false);
    assert.equal(shortOverride.hardStop, true);

    // Written override (>= 15 chars) succeeds
    const validOverride = evaluateAiGate(bannedPolicy, {
      overrideReason: 'Maintainer approved exception in issue #42 for docs',
    });
    assert.equal(validOverride.allowed, true);
    assert.equal(validOverride.hardStop, false);
    assert.equal(validOverride.overridden, true);
    assert.match(validOverride.overrideReason, /issue #42/);
    assert.match(generateAiDisclosure(bannedPolicy), /prohibits AI-generated/i);

    // allowed_with_disclosure
    writeFiles(dirDisclosure, {
      '.github/pull_request_template.md': '## Checklist\n- [ ] Disclose any AI tools used in this PR.\n',
    });
    const discPolicy = detectAiPolicy(dirDisclosure);
    assert.equal(discPolicy.status, 'allowed_with_disclosure');
    assert.equal(discPolicy.evidence.file, '.github/pull_request_template.md');
    assert.equal(discPolicy.evidence.line, 2);
    const discGate = evaluateAiGate(discPolicy);
    assert.equal(discGate.allowed, true);
    assert.equal(discGate.requiresDisclosure, true);
    const discText = generateAiDisclosure(discPolicy, {tool: 'Claude Code', scope: 'unit tests'});
    assert.match(discText, /Claude Code/);
    assert.match(discText, /unit tests/);
    assert.match(discText, /\.github\/pull_request_template\.md:2/);

    // human_review_only
    writeFiles(dirHuman, {
      'README.md': 'All submissions must be fully reviewed and understood by a human.\n',
    });
    const humanPolicy = detectAiPolicy(dirHuman);
    assert.equal(humanPolicy.status, 'human_review_only');
    assert.equal(evaluateAiGate(humanPolicy).requiresDisclosure, true);
    assert.match(generateAiDisclosure(humanPolicy), /manually reviewed/i);

    // unspecified
    writeFiles(dirNone, {'README.md': '# Hello\nJust a regular project.\n'});
    const nonePolicy = detectAiPolicy(dirNone);
    assert.equal(nonePolicy.status, 'unspecified');
    assert.equal(nonePolicy.evidence, null);
    assert.equal(evaluateAiGate(nonePolicy).allowed, true);
    assert.equal(evaluateAiGate(nonePolicy).requiresDisclosure, false);
    assert.match(generateAiDisclosure(nonePolicy), /AI Disclosure/);

    // Validation errors
    assert.throws(() => detectAiPolicy(''), TypeError);
    assert.throws(() => detectAiPolicy(path.join(dirNone, 'does-not-exist')), Error);
    assert.throws(() => evaluateAiGate({status: 'nope'}), TypeError);
    assert.throws(() => generateAiDisclosure(null), TypeError);
    assert.throws(() => generateAiDisclosure(nonePolicy, {tool: ''}), TypeError);
    assert.throws(() => generateAiDisclosure(nonePolicy, {scope: ''}), TypeError);
  } finally {
    fs.rmSync(dirBanned, {recursive: true, force: true});
    fs.rmSync(dirDisclosure, {recursive: true, force: true});
    fs.rmSync(dirHuman, {recursive: true, force: true});
    fs.rmSync(dirNone, {recursive: true, force: true});
  }
});

test('ai-policy: skill manifest SHA-256 hash lock detects tampered, missing, and unknown files', () => {
  const dir = makeTempDir('ai-manifest');
  try {
    writeFiles(dir, {
      'skills/alpha/SKILL.md': '# Alpha Skill\nSafe instructions.\n',
      'skills/beta/SKILL.md': '# Beta Skill\nSafe instructions.\n',
      'skills/beta/notes.txt': 'ignored non-SKILL.md file\n',
      '.claude/agents/reviewer.md': '# Reviewer Agent\n',
    });

    const manifest = computeSkillManifest(dir);
    assert.equal(manifest.algorithm, 'sha256');
    assert.equal(manifest.count, 3);
    assert.match(manifest.files['skills/alpha/SKILL.md'], /^[a-f0-9]{64}$/);
    assert.ok(!('skills/beta/notes.txt' in manifest.files));

    // Clean verify passes (both full manifest and plain files map)
    const clean = verifySkillIntegrity(dir, manifest);
    assert.equal(clean.ok, true);
    assert.equal(clean.supplyChainRisk, false);
    assert.equal(verifySkillIntegrity(dir, manifest.files).ok, true);

    // Tamper two skills/agents, delete one, inject unknown agent
    fs.writeFileSync(path.join(dir, 'skills/alpha/SKILL.md'), '# Alpha Skill\nINJECTED PAYLOAD\n', 'utf8');
    fs.writeFileSync(path.join(dir, '.claude/agents/reviewer.md'), '# Reviewer Agent\nTAMPERED\n', 'utf8');
    fs.unlinkSync(path.join(dir, 'skills/beta/SKILL.md'));
    fs.writeFileSync(path.join(dir, '.claude/agents/rogue.md'), '# Rogue Agent\n', 'utf8');

    const tampered = verifySkillIntegrity(dir, manifest);
    assert.equal(tampered.ok, false);
    assert.equal(tampered.supplyChainRisk, true);
    assert.equal(tampered.modified.length, 2);
    assert.equal(tampered.modified[0].path, '.claude/agents/reviewer.md');
    assert.equal(tampered.modified[1].path, 'skills/alpha/SKILL.md');
    assert.deepEqual(tampered.missing, ['skills/beta/SKILL.md']);
    assert.deepEqual(tampered.unknown, ['.claude/agents/rogue.md']);

    assert.throws(() => verifySkillIntegrity(dir, null), TypeError);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
