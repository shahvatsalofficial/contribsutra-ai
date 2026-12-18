// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFile(path.join(root, rel), 'utf8');

test('docs site keeps Google tags consent-gated', async () => {
  const home = await read('documents/html/index.html');
  const privacyHtml = await read('documents/html/10-security-and-privacy.html');
  const privacyMd = await read('documents/md/10-security-and-privacy.md');
  const privacyRoot = await read('PRIVACY.md');
  const js = await read('documents/site/site.js');
  const builder = await read('documents/build.mjs');

  assert.match(home, /id="consent"/, 'consent banner missing');
  assert.match(home, /Optional analytics/, 'consent title missing');
  assert.match(home, /Nothing loads until you Accept/, 'consent copy missing');
  assert.match(home, /id="consent-reopen"/, 'cookie settings missing');
  assert.doesNotMatch(home, /src="https:\/\/www\.googletagmanager\.com/, 'GTM/GA must not load before consent');
  const start = home.indexOf('<div id="consent"');
  const end = home.indexOf('<script>', start);
  assert.ok(start >= 0 && end > start, 'could not isolate consent banner');
  const banner = home.slice(start, end);
  assert.doesNotMatch(banner, /GTM-TQCR8V82/, 'banner must not dump the GTM id');
  assert.doesNotMatch(banner, /G-KFGG09VSLF/, 'banner must not dump the GA id');

  assert.match(privacyMd, /GTM-TQCR8V82/);
  assert.match(privacyMd, /G-KFGG09VSLF/);
  assert.match(privacyMd, /16573907997/);
  assert.match(privacyHtml, /id="docs-site-analytics"/);
  assert.match(privacyRoot, /GTM-TQCR8V82/);
  assert.match(privacyRoot, /G-KFGG09VSLF/);

  assert.match(js, /GTM-TQCR8V82/);
  assert.match(js, /G-KFGG09VSLF/);
  assert.match(js, /loadAnalytics/);
  assert.match(js, /cs-docs-analytics/);
  assert.match(js, /analytics_storage: 'denied'/);
  assert.match(builder, /id="consent"/);
});
