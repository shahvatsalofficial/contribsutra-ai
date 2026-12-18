// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir, access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = path.join(root, 'documents/html');
const exists = p => access(p).then(() => true, () => false);
// Repeats until nothing changes, so a tag rebuilt from the pieces of a removed one cannot survive.
const withoutScripts = text => {
  let out = text, before;
  do { before = out; out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script[^>]*>/gi, ''); } while (out !== before);
  return out;
};
const pages = async () => (await readdir(html)).filter(f => f.endsWith('.html'));

test('documentation site has 17 chapter pages, home and 404', async () => {
  const p = await pages();
  assert.ok(p.includes('index.html') && p.includes('404.html'));
  assert.equal(p.filter(f => /^\d\d-/.test(f)).length, 17);
});
test('light theme is the default and dark is remembered by choice only', async () => {
  const home = await readFile(path.join(html, 'index.html'), 'utf8');
  assert.match(home, /<html lang="en" data-theme="light">/);
  assert.match(home, /ok\[t\]\?t:'light'/);
  assert.match(home, /class="icon-btn theme-btn"/);
});
test('hero lockups stay theme-gated and .lockup never forces display', async () => {
  const css = await readFile(path.join(root, 'documents/site/site.css'), 'utf8');
  const home = await readFile(path.join(html, 'index.html'), 'utf8');
  assert.match(home, /class="lockup light-only"/);
  assert.match(home, /class="lockup dark-only"/);
  assert.match(css, /\.light-only\{display:block\}/);
  assert.match(css, /\.dark-only\{display:none\}/);
  assert.match(css, /\[data-theme=dark\]\.light-only|\[data-theme=dark\] \.light-only/);
  assert.match(css, /\[data-theme=mix\] \.light-only\{display:none\}|\[data-theme=mix\]\.light-only/);
  assert.doesNotMatch(css, /\.lockup\{display\s*:/, '.lockup must not set display or it overrides .dark-only');
});
test('every internal link and asset in the site resolves', async () => {
  const broken = [];
  for (const f of await pages()) {
    const text = await readFile(path.join(html, f), 'utf8');
    for (const m of text.matchAll(/(?:href|src)="([^"#?]+)(?:#[^"]*)?"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|data:|\/)/.test(u)) continue;
      if (!(await exists(path.join(html, u)))) broken.push(`${f} -> ${u}`);
    }
  }
  assert.deepEqual(broken, []);
});
test('no unfilled placeholders or unknown directives remain', async () => {
  for (const f of await pages()) {
    const text = await readFile(path.join(html, f), 'utf8');
    assert.doesNotMatch(withoutScripts(text), /\{\{[^}]+\}\}/, f);
  }
});
test('docs pages contain diagrams, charts and flowcharts', async () => {
  const arch = await readFile(path.join(html, '05-architecture.html'), 'utf8');
  assert.match(arch, /externalNetwork/);
  assert.match(arch, /policies\/permissions\.json/);
  assert.ok((arch.match(/<svg class="dia"/g) || []).length >= 6);
  const scn = await readFile(path.join(html, '04-real-world-scenarios.html'), 'utf8');
  assert.ok((scn.match(/<ol class="flow/g) || []).length >= 9);
  assert.match(scn, /class="chart"/);
  assert.match(await readFile(path.join(html, 'index.html'), 'utf8'), /class="bars"/);
});
test('site has accessibility basics: skip link, labelled nav, svg roles, mobile viewport', async () => {
  const text = await readFile(path.join(html, '03-user-guide.html'), 'utf8');
  assert.match(text, /class="skip"/); assert.match(text, /aria-label="Documentation"/);
  assert.match(text, /name="viewport" content="width=device-width,initial-scale=1"/);
  const arch = await readFile(path.join(html, '05-architecture.html'), 'utf8');
  for (const m of arch.matchAll(/<svg class="dia"([^>]*)>/g)) assert.match(m[1], /role="img"/);
});
test('site claims stay honest: no unverified IDE activation or adoption claims', async () => {
  for (const f of await pages()) {
    const text = withoutScripts(await readFile(path.join(html, f), 'utf8'));
    assert.doesNotMatch(text, /natively (verified|tested) in/i, f);
    assert.doesNotMatch(text, /\b(testimonial|trusted by \d|\d+[,\d]* (downloads|stars|users))\b/i, f);
  }
});
test('pages workflow deploys the built site folder', async () => {
  const w = await readFile(path.join(root, '.github/workflows/pages.yml'), 'utf8');
  assert.match(w, /path: documents\/html/);
});
test('diagram labels are safe inside attributes', async () => {
  const source = await readFile(path.join(root, 'documents/site/diagrams.mjs'), 'utf8');
  assert.match(source, /&quot;/);
  const {DIAGRAMS} = await import('../documents/site/diagrams.mjs');
  for (const draw of Object.values(DIAGRAMS)) assert.match(draw(), /aria-label="[^"<>]+"><defs>/);
});
test('one logo is used by the README, the site and the npm package', async () => {
  const logo = (await readFile(path.join(root, 'assets/logo.svg'), 'utf8')).replace(/\r/g, '');
  assert.doesNotMatch(logo, /<script|href=|onload=/i);
  assert.match(logo, /#1B2430/);
  assert.match(logo, /#B8F03A/);
  assert.doesNotMatch(logo, /#4f46e5/i);
  assert.equal((await readFile(path.join(html, 'assets/logo.svg'), 'utf8')).replace(/\r/g, ''), logo);
  const readme = await readFile(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /assets\/logo-horizontal-light\.svg/);
  assert.match(readme, /assets\/logo-horizontal-dark\.svg/);
  assert.match(await readFile(path.join(html, 'index.html'), 'utf8'), /<img src="assets\/logo\.svg"/);
  assert.ok(JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')).files.includes('assets'));
  const home = await readFile(path.join(html, 'index.html'), 'utf8');
  assert.match(home, /og:image/);
  assert.match(home, /social-card-1200x630\.png/);
  assert.match(home, /rel="manifest" href="site\.webmanifest"/);
  assert.match(await readFile(path.join(html, 'site.webmanifest'), 'utf8'), /"theme_color": "#1B2430"/);
  assert.match(await readFile(path.join(html, 'brand.html'), 'utf8'), /Brand/);
  assert.ok(await exists(path.join(html, 'brand/brand-kit.html')));
  assert.ok(await exists(path.join(html, 'assets/social-card-1200x630.png')));
  assert.match(await readFile(path.join(html, 'faq.html'), 'utf8'), /FAQPage/);
  assert.match(await readFile(path.join(html, 'sw.js'), 'utf8'), /contribsutra-docs-v1/);
  assert.match(await readFile(path.join(html, 'playground.html'), 'utf8'), /EXAMPLE_ONLY/);
  assert.match(await readFile(path.join(html, 'index.html'), 'utf8'), /logo-horizontal-light\.svg/);
  assert.match(await readFile(path.join(html, 'sitemap.xml'), 'utf8'), /faq\.html/);
});
test('maintainer skills stay outside the 25-skill product pack', async () => {
  assert.equal((await readdir(path.join(root, 'skills'))).length, 25);
  assert.match(await readFile(path.join(root, '.agents/skills/clean-tree/SKILL.md'), 'utf8'), /^---\r?\nname: clean-tree/);
  assert.match(await readFile(path.join(root, '.kiro/steering/clean-tree.md'), 'utf8'), /AGENTS\.md/);
});
test('version, Node range and skill count agree across the public docs', async () => {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
  const readme = await readFile(path.join(root, 'README.md'), 'utf8');
  const citation = await readFile(path.join(root, 'CITATION.cff'), 'utf8');
  const llms = await readFile(path.join(root, 'llms.txt'), 'utf8');
  const overview = await readFile(path.join(root, 'documents/md/01-overview.md'), 'utf8');
  assert.equal(pkg.engines.node, '>=22');
  assert.match(readme, /node-%E2%89%A522/);
  assert.match(readme, /25 portable agent skills/);
  assert.match(citation, new RegExp(`^version: ${pkg.version}$`, 'm'));
  assert.match(llms, /Node\.js 22\+/);
  assert.match(llms, /25 portable Agent Skills/);
  assert.match(overview, /\{\{VERSION\}\}/);
  assert.match(await readFile(path.join(html, 'index.html'), 'utf8'), new RegExp(pkg.version.replace(/\./g, '\\.')));
});
