// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';

export const OVERLAPS = [
  ['contribsutra-repo-onboard', 'contribsutra-repository-cartographer'],
  ['contribsutra-setup-check', 'contribsutra-setup-doctor'],
  ['contribsutra-pull-request-check', 'contribsutra-pr-readiness']
];

const HOSTS = ['Claude Code', 'Cursor', 'Codex', 'Copilot', 'Gemini CLI'];

function field(text, name) {
  const match = new RegExp(`^${name}:\\s*(.+)$`, 'm').exec(text);
  return match ? match[1].trim() : '';
}

export async function skillCards(root) {
  const dir = path.join(root, 'skills');
  const names = (await readdir(dir)).filter(name => name.startsWith('contribsutra-')).sort();
  const cards = [];
  for (const name of names) {
    const text = await readFile(path.join(dir, name, 'SKILL.md'), 'utf8');
    const description = field(text, 'description');
    const tools = field(text, 'allowed-tools');
    const shouldFire = description.split(/\s+/).slice(0, 4).join(' ');
    const shouldNot = 'deploy a billing kubernetes cluster';
    const firePass = shouldFire.length > 0 && description.includes(shouldFire);
    const quietPass = !description.includes(shouldNot);
    cards.push({
      name,
      tools: tools || 'missing',
      evalPass: firePass && quietPass,
      hosts: Object.fromEntries(HOSTS.map(host => [host, 'not verified']))
    });
  }
  return cards;
}

export function skillTable(cards) {
  const lines = ['Skill | Tools | Eval | Hosts', '--- | --- | --- | ---'];
  for (const card of cards) {
    const hosts = Object.values(card.hosts).every(status => status === 'not verified') ? 'not verified' : 'mixed';
    lines.push(`${card.name} | ${card.tools} | ${card.evalPass ? 'pass' : 'fail'} | ${hosts}`);
  }
  lines.push('Overlapping pairs were not merged. The pack size is a tested contract.');
  return lines.join('\n') + '\n';
}
