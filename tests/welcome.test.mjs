// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {lintWelcome, renderWelcome, writeWelcomeTemplates} from '../packages/unique/welcome.mjs';
import {uniqueCommand} from '../packages/unique/cli.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function tempRepo() {
  return mkdtemp(path.join(tmpdir(), 'cs-welcome-'));
}

test('a bare folder explains each missing welcome file and adds no names', async () => {
  const dir = await tempRepo();
  const result = await lintWelcome(dir);
  const ids = result.findings.map(item => item.id);
  assert.equal(result.ok, false);
  assert.ok(ids.includes('MISSING_CONTRIBUTING'));
  assert.ok(ids.includes('MISSING_CONDUCT'));
  assert.ok(ids.includes('MISSING_TEMPLATES'));
  assert.ok(ids.includes('NO_CONTRIBUTOR_RECORD'));
  for (const item of result.findings) assert.ok(item.plain.length > 20, item.id);
  const text = renderWelcome(result);
  assert.match(text, /No names were added/);
  assert.match(text, /MISSING_CONTRIBUTING/);
  assert.throws(() => renderWelcome(null), TypeError);
});

test('short files, a bad record, and a valid record stay explained', async () => {
  const dir = await tempRepo();
  await writeFile(path.join(dir, 'CONTRIBUTING.md'), 'Too short.');
  await writeFile(path.join(dir, 'CODE_OF_CONDUCT.md'), 'Be kind to people and report harm in private to the maintainers.');
  await mkdir(path.join(dir, '.github', 'ISSUE_TEMPLATE'), {recursive: true});
  await writeFile(path.join(dir, '.github', 'ISSUE_TEMPLATE', 'bug.md'), '# Bug\n\nWhat happened?\n');
  await writeFile(path.join(dir, '.all-contributorsrc'), '{');
  const bad = await lintWelcome(dir);
  assert.ok(bad.findings.some(item => item.id === 'SHORT_CONTRIBUTING'));
  assert.ok(bad.findings.some(item => item.id === 'BAD_CONTRIBUTOR_RECORD'));
  await writeFile(path.join(dir, 'CONTRIBUTING.md'), `${'# Contributing\n\nRun the tests. Open one pull request and say if a tool helped.\n'.repeat(2)}`);
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({
    contributors: [{login: 'person@example.com', contributions: ['code']}, {login: 'ada', contributions: ['nope']}]
  }));
  const people = await lintWelcome(dir);
  const email = people.findings.find(item => item.id === 'BAD_CONTRIBUTOR_LOGIN');
  assert.ok(email);
  assert.equal(email.plain.includes('person@example.com'), false);
  assert.ok(people.findings.some(item => item.id === 'UNKNOWN_CONTRIBUTION_KIND'));
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({contributors: [{login: 'ada', contributions: ['doc']}] }));
  const ok = await lintWelcome(dir);
  assert.equal(ok.ok, true);
  assert.equal(ok.findings.some(item => item.id === 'NO_CONTRIBUTOR_RECORD'), false);
});

test('templates write once, skip existing files, and refuse a file path', async () => {
  const dir = await tempRepo();
  const first = await writeWelcomeTemplates(dir);
  assert.ok(first.wrote.includes('CONTRIBUTORS.md'));
  assert.ok(first.wrote.includes('.github/LABELS.md'));
  const page = await readFile(path.join(dir, 'CONTRIBUTORS.md'), 'utf8');
  assert.match(page, /No names are listed yet/);
  assert.equal(page.includes('@'), false);
  const second = await writeWelcomeTemplates(dir);
  assert.equal(second.wrote.length, 0);
  assert.ok(second.skipped.includes('CONTRIBUTORS.md'));
  const forced = await writeWelcomeTemplates(dir, {force: true});
  assert.ok(forced.wrote.includes('CONTRIBUTORS.md'));
  const file = path.join(dir, 'not-a-dir');
  await writeFile(file, 'x');
  await assert.rejects(() => writeWelcomeTemplates(file), /Output path is a file/);
  await assert.rejects(() => writeWelcomeTemplates(''), /Output directory is required/);
});

test('this repository passes the lint and the command prints plain sentences', async () => {
  const here = await lintWelcome(root);
  assert.equal(here.ok, true, renderWelcome(here));
  let text = '';
  const code = await uniqueCommand('maintainer', 'lint', {root}, {out: chunk => { text += chunk; }});
  assert.equal(code, 0);
  assert.match(text, /Welcome lint/);
  const out = await tempRepo();
  text = '';
  assert.equal(await uniqueCommand('maintainer', 'templates', {out, json: true}, {out: chunk => { text += chunk; }}), 0);
  const parsed = JSON.parse(text);
  assert.ok(parsed.wrote.includes('.github/ISSUE_TEMPLATE/bug_report.md'));
  assert.match(parsed.note, /No contributor names were added/);
});

test('record shapes and a README marker each get their own sentence', async t => {
  const dir = await tempRepo();
  const long = '# Contributing\n\nRun the tests before you open a pull request. One change at a time.\n';
  await writeFile(path.join(dir, 'CONTRIBUTING.md'), long);
  await writeFile(path.join(dir, 'CODE_OF_CONDUCT.md'), 'Short.');
  await writeFile(path.join(dir, 'README.md'), 'ALL-CONTRIBUTORS-LIST\n');
  await mkdir(path.join(dir, '.github', 'ISSUE_TEMPLATE'), {recursive: true});
  await writeFile(path.join(dir, '.github', 'ISSUE_TEMPLATE', 'config.yml'), 'blank_issues_enabled: true\n');
  const marker = await lintWelcome(dir);
  assert.ok(marker.findings.some(item => item.id === 'SHORT_CONDUCT'));
  assert.ok(marker.findings.some(item => item.id === 'MISSING_TEMPLATES'));
  assert.ok(marker.findings.some(item => item.id === 'MARKER_WITHOUT_RECORD'));
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({contributors: 'nope'}));
  assert.ok((await lintWelcome(dir)).findings.some(item => item.id === 'BAD_CONTRIBUTOR_RECORD'));
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({contributors: []}));
  assert.ok((await lintWelcome(dir)).findings.some(item => item.id === 'EMPTY_CONTRIBUTORS'));
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({contributors: [{login: 'ada', contributions: []}]}));
  assert.ok((await lintWelcome(dir)).findings.some(item => item.id === 'MISSING_CONTRIBUTION_KIND'));
  const many = Array.from({length: 21}, (_, i) => ({login: `user${i}`, contributions: ['code']}));
  await writeFile(path.join(dir, '.all-contributorsrc'), JSON.stringify({contributors: many}));
  assert.ok((await lintWelcome(dir)).findings.some(item => item.id === 'CONTRIBUTOR_LIST_CAPPED'));
  await writeFile(path.join(dir, '.all-contributorsrc'), 'x'.repeat(100_000));
  assert.ok((await lintWelcome(dir)).findings.some(item => item.id === 'CONTRIBUTOR_RECORD_CAPPED'));
  const empty = renderWelcome({findings: [], note: 'Offline read.'});
  assert.match(empty, /Required files are present/);
  await assert.rejects(() => lintWelcome(''), /root is required/);
  const link = path.join(dir, 'out-link');
  try {
    await symlink(dir, link, 'dir');
    await assert.rejects(() => writeWelcomeTemplates(link), /Output path is a link/);
  } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES' || error.code === 'ENOSYS') t.diagnostic('symlinks not permitted here');
    else throw error;
  }
});

test('the welcome workflow stays read-only', async () => {
  for (const file of ['.github/workflows/welcome.yml', 'examples/welcome-lint.yml']) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.match(text, /^permissions:\n  contents: read\n/m, file);
    assert.doesNotMatch(text, /pull_request_target/, file);
    assert.match(text, /node scripts\/welcome-lint\.mjs/, file);
    assert.match(text, /timeout-minutes:/, file);
  }
});
