// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadFaq, renderReadme, renderLlms, spliceMarked, renderFaqJsonLd, FAQ_START, FAQ_END} from '../documents/faq.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('one FAQ file has 40 reviewed answers and feeds every copy', async () => {
  const faq = loadFaq(root);
  assert.equal(faq.items.length, 40);
  assert.equal(new Set(faq.items.map(item => item.id)).size, 40);
  const readme = await readFile(path.join(root, 'README.md'), 'utf8');
  const llms = await readFile(path.join(root, 'llms.txt'), 'utf8');
  assert.equal(spliceMarked(readme, renderReadme(faq)), readme);
  assert.equal(spliceMarked(llms, renderLlms(faq)), llms);
  for (const item of faq.items) {
    assert.match(readme, new RegExp(item.question.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(llms, new RegExp(item.question.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(readme, /logo-horizontal-light\.svg/);
  assert.match(readme, /logo-horizontal-dark\.svg/);
  assert.match(readme, /node-%E2%89%A522/);
  assert.match(readme, /25 portable agent skills/);
  const proof = await readFile(path.join(root, 'docs/proof/cli-version.txt'), 'utf8');
  const versionLine = proof.trim().split(/\r?\n/).at(-1);
  assert.match(await readFile(path.join(root, 'assets/readme-terminal.svg'), 'utf8'), new RegExp(versionLine.replace(/\./g, '\\.')));
  const ld = JSON.parse(renderFaqJsonLd(faq).replace(/\\u003c/g, '<'));
  assert.equal(ld['@type'], 'FAQPage');
  assert.equal(ld.mainEntity.length, 40);
  assert.ok(readme.includes(FAQ_START) && readme.includes(FAQ_END));
});

test('navigation labels exist in five languages and chapters stay English', async () => {
  const ui = JSON.parse(await readFile(path.join(root, 'docs/i18n/ui.json'), 'utf8'));
  assert.match(ui.note, /chapters are English/i);
  const keys = Object.keys(ui.locales.en);
  for (const locale of ['en', 'hi', 'es', 'pt', 'zh']) {
    assert.deepEqual(Object.keys(ui.locales[locale]), keys);
    for (const key of keys) assert.ok(ui.locales[locale][key].length > 0);
  }
  const cheat = await readFile(path.join(root, 'documents/md/17-cheat-sheet.md'), 'utf8');
  assert.match(cheat, /not a translation/);
  assert.doesNotMatch(cheat, /translated into Hindi/);
});
