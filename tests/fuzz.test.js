// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import test from 'node:test';
import {safeText, sanitize} from '../packages/core/util.mjs';

let fc = null;
try {
  fc = (await import('fast-check')).default;
} catch {
  // fast-check is a devDependency; release.yml runs without npm install.
}

test('safeText drops control characters', {skip: !fc && 'fast-check not installed'}, () => {
  fc.assert(fc.property(fc.string(), (value) => {
    const out = safeText(value);
    assert.equal(typeof out, 'string');
    for (const ch of out) {
      const code = ch.codePointAt(0);
      assert.ok(code >= 32 && code !== 127);
    }
  }));
});

test('sanitize redacts a GitHub token shape', {skip: !fc && 'fast-check not installed'}, () => {
  fc.assert(fc.property(fc.stringMatching(/^[A-Za-z0-9_]{15,40}$/), (body) => {
    const token = `ghp_${body}`;
    const out = sanitize(`prefix ${token} suffix`);
    assert.equal(out.includes(token), false);
    assert.equal(out.includes('[REDACTED_TOKEN]'), true);
  }));
});
