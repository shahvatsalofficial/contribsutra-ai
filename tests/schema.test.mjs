// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scanRepository} from '../packages/core/scan.mjs';
import {verifyReport} from '../packages/core/verify.mjs';
import {assertPolicy, loadPolicy} from '../packages/core/policy.mjs';
import {assertSchema, assertSnapshot, schemaErrors, schemaFailure} from '../packages/core/schema.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.join(root, 'fixtures/demo-repo');

async function filesUnder(dir) {
  const out = [];
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await filesUnder(full));
    else if (entry.name.endsWith('.mjs')) out.push(path.relative(root, full).replaceAll('\\', '/'));
  }
  return out;
}

test('verify names a missing field and an extra field', async () => {
  const scan = await scanRepository(repo);
  const missing = {...scan};
  delete missing.license;
  const missingResult = await verifyReport(missing, repo);
  assert.equal(missingResult.verified, false);
  assert.match(missingResult.note, /missing license/);
  const extra = {...scan, notAField: true};
  const extraResult = await verifyReport(extra, repo);
  assert.equal(extraResult.verified, false);
  assert.match(extraResult.note, /extra field notAField/);
});

test('permission policy denies network and process execution outside the allowlist', async () => {
  const policy = loadPolicy();
  assert.equal(policy.default, 'read-only');
  assert.equal(policy.externalNetwork, 'denied');
  assert.equal(policy.githubWrite, 'denied');
  assert.equal(policy.arbitraryProcessExecution, 'denied');
  const calls = [
    [/spawnSync\s*\(/, policy.allowedProcessFiles],
    [/fetch\s*\(/, policy.allowedFetchFiles],
    [/createServer\s*\(/, policy.allowedListenFiles],
  ];
  for (const file of await filesUnder(path.join(root, 'packages'))) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert.doesNotMatch(text, /https?\.request\s*\(/, file);
    for (const [pattern, allowed] of calls) {
      if (pattern.test(text)) assert.ok(allowed.includes(file), `${file} is outside the permission policy`);
    }
  }
});

test('schema subset rejects wrong types, bounds, patterns and unknown kinds', () => {
  assert.deepEqual(schemaErrors('x', null), []);
  assert.match(schemaErrors('no', {const: 'yes'}).join(' '), /must be "yes"/);
  assert.deepEqual(schemaErrors('yes', {const: 'yes'}), []);
  assert.match(schemaErrors('later', {enum: ['now']}).join(' '), /not an allowed value/);
  assert.deepEqual(schemaErrors('now', {enum: ['now']}), []);
  assert.match(schemaErrors(1, {type: 'string'}).join(' '), /must be a string/);
  assert.match(schemaErrors('ab', {type: 'string', pattern: '^[a-f]{64}$'}).join(' '), /wrong shape/);
  assert.deepEqual(schemaErrors('ab', {type: 'string', pattern: '^ab$'}), []);
  assert.match(schemaErrors('ab', {type: 'string', pattern: '('.repeat(201)}).join(' '), /pattern is not usable/);
  assert.match(schemaErrors('ab', {type: 'string', pattern: '('}).join(' '), /pattern is not usable/);
  assert.match(schemaErrors('ab', {type: 'string', pattern: ''}).join(' '), /pattern is not usable/);
  assert.match(schemaErrors(1.5, {type: 'integer', minimum: 1}).join(' '), /must be an integer/);
  assert.match(schemaErrors(0, {type: 'integer', minimum: 1}).join(' '), /below the minimum/);
  assert.deepEqual(schemaErrors(1, {type: 'integer', minimum: 1}), []);
  assert.match(schemaErrors('no', {type: 'boolean'}).join(' '), /must be a boolean/);
  assert.deepEqual(schemaErrors(true, {type: 'boolean'}), []);
  assert.match(schemaErrors({}, {type: 'array', maxItems: 1}).join(' '), /must be an array/);
  assert.match(schemaErrors([1, 2], {type: 'array', maxItems: 1, items: {type: 'integer'}}).join(' '), /too many items/);
  assert.match(schemaErrors([0], {type: 'array', items: {type: 'integer', minimum: 1}}).join(' '), /below the minimum/);
  assert.match(schemaErrors([], {type: 'object'}).join(' '), /must be an object/);
  assert.match(schemaErrors({}, {type: 'object', required: ['license'], properties: {license: {type: 'string'}}}).join(' '), /missing license/);
  const hidden = {};
  Object.defineProperty(hidden, '__proto__', {value: {polluted: true}, enumerable: true});
  assert.match(schemaErrors(hidden, {type: 'object', additionalProperties: false, properties: {}}).join(' '), /extra field __proto__/);
  assert.deepEqual(schemaErrors({extra: 1}, {type: 'object', properties: {}}), []);
  assert.equal(schemaFailure(null), 'Report does not match its schema: report must be an object');
  assert.match(schemaFailure([]), /report must be an object/);
  assert.match(schemaFailure({kind: '../x'}), /missing or unknown kind/);
  assert.match(schemaFailure({kind: 'contribsutra.missing-kind'}), /no schema for contribsutra.missing-kind/);
  assert.throws(() => assertSchema({kind: 'nope'}), /missing or unknown kind/);
  assert.throws(() => assertSnapshot([{title: 'x'}]), /Issue snapshot does not match its schema/);
  assert.doesNotThrow(() => assertSnapshot([{number: 1, title: 'x'}]));
});

test('permission policy rejects a policy that opens network or process execution', () => {
  const ok = loadPolicy();
  assert.doesNotThrow(() => assertPolicy(ok));
  assert.throws(() => assertPolicy(null), /must be an object/);
  assert.throws(() => assertPolicy([]), /must be an object/);
  assert.throws(() => assertPolicy({...ok, default: 'write'}), /default must be read-only/);
  assert.throws(() => assertPolicy({...ok, externalNetwork: 'allowed'}), /deny external network/);
  assert.throws(() => assertPolicy({...ok, githubWrite: 'allowed'}), /deny GitHub writes/);
  assert.throws(() => assertPolicy({...ok, arbitraryProcessExecution: 'allowed'}), /deny arbitrary process execution/);
  assert.throws(() => assertPolicy({...ok, allowedProcessFiles: ['../doctor.mjs']}), /allowedProcessFiles must be a list of relative files/);
  assert.throws(() => assertPolicy({...ok, allowedFetchFiles: ['/tmp/audit.mjs']}), /allowedFetchFiles must be a list of relative files/);
  assert.throws(() => assertPolicy({...ok, allowedListenFiles: ['C:/server.mjs']}), /allowedListenFiles must be a list of relative files/);
});
