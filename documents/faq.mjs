// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import fs from 'node:fs';
import path from 'node:path';

export const FAQ_START = '<!-- faq:start -->';
export const FAQ_END = '<!-- faq:end -->';
const CATEGORIES = ['Start here', 'Safety and offline', 'Reports and evidence', 'Issues and PRs', 'Skills and IDEs', 'For maintainers', 'Roadmap', 'Help'];
const SITE = 'https://shahvatsalofficial.github.io/contribsutra-ai/';
const ISSUES = 'https://github.com/shahvatsalofficial/contribsutra-ai/issues/new/choose';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function validateFaq(faq) {
  if (!faq || typeof faq !== 'object' || !Array.isArray(faq.items)) throw new Error('faq must be an object with items');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(faq.reviewed || '')) throw new Error('faq.reviewed must be YYYY-MM-DD');
  if (faq.items.length !== 41) throw new Error(`faq must have 41 questions, found ${faq.items.length}`);
  const ids = new Set();
  for (const item of faq.items) {
    if (!item || typeof item !== 'object') throw new Error('faq item must be an object');
    if (!/^[a-z0-9-]{3,40}$/.test(item.id || '')) throw new Error(`bad faq id ${item.id}`);
    if (ids.has(item.id)) throw new Error(`duplicate faq id ${item.id}`);
    ids.add(item.id);
    if (!CATEGORIES.includes(item.category)) throw new Error(`bad category for ${item.id}`);
    if (!['shipped', 'limit', 'planned'].includes(item.status)) throw new Error(`bad status for ${item.id}`);
    if (typeof item.question !== 'string' || item.question.length < 8 || item.question.length > 180) throw new Error(`bad question length for ${item.id}`);
    if (typeof item.answer !== 'string' || item.answer.length < 20 || item.answer.length > 500) throw new Error(`bad answer length for ${item.id}`);
    if (!/^[a-z0-9./_-]+\.html$/.test(item.learnMore || '')) throw new Error(`bad learnMore for ${item.id}`);
    if (item.status === 'planned' && !/not built|not implemented|planned/i.test(item.answer)) throw new Error(`${item.id} is planned but the answer does not say so`);
    if (item.status === 'shipped' && /not built yet|not implemented/i.test(item.answer)) throw new Error(`${item.id} is shipped but the answer says it is not`);
    if (item.status !== 'limit' && /OpenSSF gold is earned|Scorecard score of 10/i.test(item.answer)) throw new Error(`${item.id} claims a badge this project does not have`);
  }
  const home = faq.items.filter(item => item.home);
  if (home.length !== 6) throw new Error(`home teaser must be 6 questions, found ${home.length}`);
  return faq;
}

export function loadFaq(root) {
  const faq = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'faq.json'), 'utf8'));
  return validateFaq(faq);
}

export function groupFaq(faq) {
  return CATEGORIES.map(category => [category, faq.items.filter(item => item.category === category)]).filter(([, items]) => items.length);
}

export function renderReadme(faq) {
  const lines = [];
  for (const [category, items] of groupFaq(faq)) {
    lines.push(`### ${category}`, '');
    for (const item of items) {
      lines.push('<details>', `<summary>${item.question}</summary>`, '', item.answer, '', `Learn more: ${SITE}${item.learnMore}`, '', '</details>', '');
    }
  }
  return lines.join('\n').trim() + '\n';
}

export function renderLlms(faq) {
  const lines = ['## FAQ', '', `Reviewed ${faq.reviewed}. Source: docs/faq.json. Do not edit this copy by hand.`, ''];
  for (const item of faq.items) lines.push(`- **${item.question}** (${item.status}) ${item.answer}`);
  lines.push('');
  return lines.join('\n');
}

export function spliceMarked(text, block) {
  const start = text.indexOf(FAQ_START);
  const end = text.indexOf(FAQ_END);
  if (start < 0 || end < start) throw new Error('FAQ markers missing');
  return text.slice(0, start + FAQ_START.length) + '\n' + block.trim() + '\n' + text.slice(end);
}

export function renderHomeDetails(faq) {
  return faq.items.filter(item => item.home).map(item => `<details class="qa"><summary>${esc(item.question)}</summary><p>${esc(item.answer)}</p><p><a href="faq.html#${item.id}">Full answer</a></p></details>`).join('');
}

export function renderFaqEmbed(faq) {
  return groupFaq(faq).map(([category, items]) => `<section id="${slug(category)}" class="faq-group"><h2>${esc(category)}</h2>${items.map(item => `<details id="${item.id}" data-faq-q="${esc(item.question)}" data-faq-a="${esc(item.answer)}"><summary>${esc(item.question)}</summary><p>${esc(item.answer)}</p><p class="faq-more"><a href="${esc(item.learnMore)}">Learn more</a> · <a href="faq.html#${item.id}">Link to this answer</a></p></details>`).join('')}</section>`).join('');
}

export function renderFaqPage(faq) {
  const chips = groupFaq(faq).map(([category]) => `<a href="#${slug(category)}">${esc(category)}</a>`).join('');
  const sections = groupFaq(faq).map(([category, items]) => `<section id="${slug(category)}" class="faq-group"><h2>${esc(category)}</h2>${items.map(item => `<details id="${item.id}" data-faq-q="${esc(item.question)}" data-faq-a="${esc(item.answer)}"><summary>${esc(item.question)}</summary><p>${esc(item.answer)}</p><p class="faq-more"><a href="${esc(item.learnMore)}">Learn more</a> · <a href="#${item.id}">Link to this answer</a></p><p class="faq-more"><a href="${ISSUES}" rel="noopener">Still stuck? Open an issue</a></p></details>`).join('')}</section>`).join('');
  return `<p class="eyebrow">Help</p><h1>FAQ</h1><p>Answers come from one file, <code>docs/faq.json</code>, reviewed ${esc(faq.reviewed)}. Search works in this browser. It does not call a server.</p><div class="faq-tools"><label class="sr" for="faq-q">Search questions</label><input id="faq-q" type="search" placeholder="Search questions. Try API key, Windows, or unverified." autocomplete="off"><nav class="faq-chips" aria-label="FAQ categories">${chips}</nav></div><div id="faq-list">${sections}</div>`;
}

export function renderFaqJsonLd(faq) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    dateModified: faq.reviewed,
    mainEntity: faq.items.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {'@type': 'Answer', text: item.answer}
    }))
  }).replace(/</g, '\\u003c');
}

export function syncFaqCopies(root) {
  const faq = loadFaq(root);
  for (const [file, block] of [['README.md', renderReadme(faq)], ['llms.txt', renderLlms(faq)]]) {
    const full = path.join(root, file);
    fs.writeFileSync(full, spliceMarked(fs.readFileSync(full, 'utf8'), block));
  }
  return faq;
}
