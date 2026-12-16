// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import {mkdtemp, writeFile, readFile, rm, mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {uniqueCommand} from '../packages/unique/cli.mjs';
import {main} from '../packages/cli/index.mjs';

function makeIo() {
  let buf = '';
  return {out: s => { buf += s; }, text: () => buf};
}

test('uniqueCommand handles help, benchmark, recipe, codemap, licence, monorepo, ai-policy, claims, maintainer, journey, bridge, run-tests, diff-evidence, github-fetch', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-ucli-'));
  const outDir = await mkdtemp(path.join(tmpdir(), 'cs-ucli-out-'));
  try {
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({name: 'demo', license: 'MIT', scripts: {test: 'node --test'}}));
    await writeFile(path.join(dir, 'LICENSE'), 'MIT License\nPermission is hereby granted, free of charge');
    await writeFile(path.join(dir, 'CONTRIBUTING.md'), '# Contributing\nRun `npm test`.\nAI-generated pull requests must disclose AI assistance.\n');
    await writeFile(path.join(dir, 'index.mjs'), 'export const x = 1;\n');
    const issuesFile = path.join(outDir, 'issues.json');
    await writeFile(issuesFile, JSON.stringify([{
      number: 10, title: 'Fix docs typo', body: 'Acceptance criteria: fix typo in index.mjs. Steps to reproduce: open index.mjs.',
      state: 'open', labels: [{name: 'good first issue'}], assignees: [], locked: false, comments: []
    }]));

    // help
    let io = makeIo();
    assert.equal(await uniqueCommand('recipe', undefined, {help: true}, io), 0);
    assert.match(io.text(), /contributor & maintainer toolkit/);

    // recipe + --out
    io = makeIo();
    const outFile = path.join(outDir, 'recipe.json');
    assert.equal(await uniqueCommand('recipe', undefined, {root: dir, out: outFile, quiet: true}, io), 0);
    assert.equal(io.text(), '');
    assert.ok(JSON.parse(await readFile(outFile, 'utf8')));

    // codemap with issue
    io = makeIo();
    assert.equal(await uniqueCommand('codemap', undefined, {root: dir, issues: issuesFile, issue: '10'}, io), 0);
    assert.ok(JSON.parse(io.text()).entryPoints);

    // licence
    io = makeIo();
    assert.equal(await uniqueCommand('licence', undefined, {root: dir}, io), 0);
    assert.ok(JSON.parse(io.text()).inboundOutbound);

    // monorepo
    io = makeIo();
    assert.equal(await uniqueCommand('monorepo', undefined, {root: dir, issues: issuesFile, issue: '10'}, io), 0);
    assert.ok(JSON.parse(io.text()));

    // ai-policy
    io = makeIo();
    assert.equal(await uniqueCommand('ai-policy', undefined, {root: dir}, io), 0);
    assert.equal(JSON.parse(io.text()).gate.allowed, true);

    // ai-policy verify-skills on repo root
    io = makeIo();
    const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
    assert.equal(await uniqueCommand('ai-policy', undefined, {root: repoRoot, 'verify-skills': true}, io), 0);
    const manifestObj = JSON.parse(io.text()).skillIntegrity;
    const manifestFile = path.join(outDir, 'skills.json');
    await writeFile(manifestFile, JSON.stringify(manifestObj));
    io = makeIo();
    assert.equal(await uniqueCommand('ai-policy', undefined, {root: repoRoot, 'verify-skills': true, manifest: manifestFile}, io), 0);

    // benchmark pass & fail threshold
    io = makeIo();
    assert.equal(await uniqueCommand('benchmark', undefined, {'fail-on-threshold': true}, io), 0);
    assert.equal(JSON.parse(io.text()).passed, true);
    io = makeIo();
    assert.equal(await uniqueCommand('benchmark', undefined, {'min-precision': '0.999', 'fail-on-threshold': true}, io), 1);
    io = makeIo();
    assert.equal(await uniqueCommand('benchmark', undefined, {corpus: path.join(repoRoot, 'packages/unique/data/ranking-corpus.json'), 'fail-on-threshold': true}, io), 0);
    const corpusBench = JSON.parse(io.text());
    assert.equal(corpusBench.passed, true);
    assert.equal(corpusBench.corpus.source, 'github-public-issues');
    assert.ok(corpusBench.corpus.issues >= 40);
    assert.match(corpusBench.limits, /Recorded public GitHub/);

    // claims + missing issue error
    io = makeIo();
    assert.equal(await uniqueCommand('claims', undefined, {issues: issuesFile, issue: '10'}, io), 0);
    assert.equal(JSON.parse(io.text()).posted, false);
    await assert.rejects(() => uniqueCommand('claims', undefined, {issues: issuesFile, issue: '999'}, makeIo()), /not found/);

    // maintainer audit + triage + bad subcommand
    io = makeIo();
    assert.equal(await uniqueCommand('maintainer', 'audit', {issues: issuesFile}, io), 0);
    const packetFile = path.join(outDir, 'packet.json');
    await writeFile(packetFile, JSON.stringify({issueNumber: 10, evidence: {verified: [], userReported: ['npm test']}}));
    io = makeIo();
    assert.equal(await uniqueCommand('maintainer', 'triage', {packet: packetFile}, io), 0);
    await assert.rejects(() => uniqueCommand('maintainer', 'nope', {}, makeIo()), /lint, or templates/);

    // journey programmes + record + summary + export
    io = makeIo();
    assert.equal(await uniqueCommand('journey', 'programmes', {}, io), 0);
    io = makeIo();
    assert.equal(await uniqueCommand('journey', 'programmes', {programme: 'hacktoberfest'}, io), 0);
    const jFile = path.join(outDir, 'journey.json');
    io = makeIo();
    assert.equal(await uniqueCommand('journey', 'record', {file: jFile, type: 'issue_tried', repo: 'a/b', ref: '#10', 'evidence-url': 'https://github.com/a/b/issues/10', skills: 'docs'}, io), 0);
    io = makeIo();
    assert.equal(await uniqueCommand('journey', 'summary', {file: jFile}, io), 0);
    io = makeIo();
    assert.equal(await uniqueCommand('journey', 'export', {file: jFile}, io), 0);

    // bridge hook, ide, sarif, summary, bad sub
    io = makeIo();
    assert.equal(await uniqueCommand('bridge', 'hook', {kind: 'pre-commit'}, io), 0);
    io = makeIo();
    assert.equal(await uniqueCommand('bridge', 'ide', {host: 'vscode'}, io), 0);
    io = makeIo();
    assert.equal(await uniqueCommand('bridge', 'sarif', {root: dir}, io), 0);
    assert.equal(JSON.parse(io.text()).version, '2.1.0');
    io = makeIo();
    assert.equal(await uniqueCommand('bridge', 'summary', {root: dir}, io), 0);
    await assert.rejects(() => uniqueCommand('bridge', 'bad', {}, makeIo()), /sarif, summary, hook, or ide/);

    // run-tests unapproved returns exit 1
    io = makeIo();
    assert.equal(await uniqueCommand('run-tests', undefined, {root: dir, command: 'npm test'}, io), 1);

    // diff-evidence on repoRoot
    io = makeIo();
    assert.equal(await uniqueCommand('diff-evidence', undefined, {root: repoRoot}, io), 0);

    // github-fetch against local mock
    const srv = http.createServer((req, res) => {
      if (req.url.includes('/contents/')) { res.writeHead(404, {'content-type': 'application/json'}); return res.end('{}'); }
      res.writeHead(200, {'content-type': 'application/json', etag: '"e1"'});
      res.end('[]');
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    try {
      io = makeIo();
      assert.equal(await uniqueCommand('github-fetch', undefined, {
        repo: 'acme/demo', token: 'test_token_value', 'api-base': `http://127.0.0.1:${port}`
      }, io), 0);
      assert.equal(JSON.parse(io.text()).network, 'github.com read-only');
    } finally {
      srv.closeAllConnections?.();
      srv.close();
    }

    // unknown command + missing option
    await assert.rejects(() => uniqueCommand('unknown-cmd', undefined, {}, makeIo()), /Unknown command/);
    await assert.rejects(() => uniqueCommand('recipe', undefined, {}, makeIo()), /Missing --root/);

    // main() routing smoke check
    await main(['benchmark', '--quiet']);
  } finally {
    await rm(dir, {recursive: true, force: true});
    await rm(outDir, {recursive: true, force: true});
  }
});
