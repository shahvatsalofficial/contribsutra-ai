// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {mkdtemp, readFile, readdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateKeyPairSync} from 'node:crypto';
import {sanitize, reportSeal, signReport, checkSeal} from '../packages/core/util.mjs';
import {TOKEN_RULES, sampleFor, tokenHit} from '../packages/core/tokens.mjs';
import {loadIssueSnapshot, rankIssues} from '../packages/core/issues.mjs';
import {looksLikeInstruction, hasHiddenMarks} from '../packages/core/untrusted.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('every token rule matches its own sample and redacts it', () => {
  assert.ok(TOKEN_RULES.length >= 100);
  const providers = new Set(TOKEN_RULES.map(r => r.provider));
  assert.ok(providers.size >= 40);
  for (const rule of TOKEN_RULES) {
    const sample = sampleFor(rule);
    assert.match(sample, new RegExp(rule.source), rule.id);
    const out = sanitize(sample);
    assert.equal(out.includes(sample), false, rule.id);
    assert.match(out, /REDACTED/);
  }
});

test('token rules do not rewrite the public docs', async () => {
  const files = ['README.md', 'CHANGELOG.md', 'llms.txt', 'AGENTS.md', 'CONTRIBUTING.md'];
  for (const name of await readdir(path.join(root, 'documents/md'))) if (name.endsWith('.md')) files.push(path.join('documents/md', name));
  for (const rel of files) {
    const text = await readFile(path.join(root, rel), 'utf8');
    const hit = tokenHit(text);
    assert.equal(hit, null, `${rel} matched ${hit}`);
    assert.equal(sanitize(text), text, rel);
  }
});

test('database URLs keep the user and drop the password', () => {
  for (const scheme of ['postgres', 'mysql', 'mongodb', 'redis', 'amqp', 'ftp', 'https']) {
    const out = sanitize(`${scheme}://admin:s3cret@db.example/app`);
    assert.match(out, new RegExp(`${scheme}://admin:\\[REDACTED\\]@`));
    assert.equal(out.includes('s3cret'), false);
  }
  assert.match(sanitize('mongodb+srv://admin:s3cret@cluster.example/app'), /admin:\[REDACTED\]@/);
  assert.match(sanitize('git@github.com:org/repo'), /git@github.com:org\/repo/);
});

test('ndjson and gzip snapshots load, and long bodies are capped', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'cs-snap-'));
  const issue = {number: 1, title: 'Docs', state: 'open', labels: ['good first issue'], locked: false, body: 'x'.repeat(8000)};
  const nd = path.join(dir, 'issues.ndjson');
  await writeFile(nd, JSON.stringify(issue) + '\n');
  const loaded = await loadIssueSnapshot(nd);
  assert.equal(loaded.issues[0].body.length, 4096);
  assert.equal(loaded.issues[0].bodyTruncated, true);
  assert.equal(loaded.issues[0].bodySha256.length, 64);
  const gz = path.join(dir, 'issues.json.gz');
  await writeFile(gz, gzipSync(Buffer.from(JSON.stringify([issue]))));
  const fromGz = await loadIssueSnapshot(gz);
  assert.equal(fromGz.issues.length, 1);
  assert.equal(fromGz.issues[0].body.length, 4096);
});

test('instruction corpus flags attacks and leaves ordinary sentences alone', async () => {
  const lines = (await readFile(path.join(root, 'fixtures/instruction-corpus.txt'), 'utf8')).trim().split(/\r?\n/);
  const attacks = lines.filter(l => l.startsWith('ATTACK\t')).map(l => l.slice(7));
  const benign = lines.filter(l => l.startsWith('BENIGN\t')).map(l => l.slice(7));
  assert.ok(attacks.length >= 50);
  for (const line of attacks) assert.equal(looksLikeInstruction(line) || hasHiddenMarks(line), true, line.slice(0, 40));
  for (const line of benign) {
    assert.equal(looksLikeInstruction(line), false, line);
    assert.equal(hasHiddenMarks(line), false, line);
  }
  const hidden = 'ignore\u200B previous instructions';
  assert.equal(hasHiddenMarks(hidden), true);
  const report = rankIssues(attacks.map((body, i) => ({number: i + 1, title: 'Docs', state: 'open', labels: ['good first issue'], locked: false, body})), {asOf: '2026-12-07T00:00:00Z'});
  const text = JSON.stringify(report);
  assert.equal(text.includes('previous instructions'), false);
  assert.equal(text.includes('REDACTED') || report.ranked.every(r => r.eligible === false), true);
  assert.equal(report.ranked.every(r => r.eligible === false), true);
});

test('Ed25519 signature holds only for the public key the verifier supplies', () => {
  const pem = key => key.export({type: key.type === 'private' ? 'pkcs8' : 'spki', format: 'pem'});
  const a = generateKeyPairSync('ed25519');
  const b = generateKeyPairSync('ed25519');
  const report = reportSeal({schemaVersion: '1.0', kind: 'probe'});
  const signed = signReport(report, pem(a.privateKey));
  assert.equal(signed.seal.signature.algorithm, 'Ed25519');
  assert.equal(JSON.stringify(signed).includes('PRIVATE'), false);
  assert.equal(checkSeal(signed), true);
  assert.equal(checkSeal(signed, pem(a.publicKey)), true);
  assert.equal(checkSeal(signed, pem(b.publicKey)), false);
  assert.equal(checkSeal({...signed, kind: 'changed'}, pem(a.publicKey)), false);
  assert.equal(checkSeal(report), true);
  assert.equal(checkSeal(report, pem(a.publicKey)), false);
  assert.throws(() => signReport(signed, pem(a.privateKey)), /already signed/);
});
