// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {lstat, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';

export const CONTRIBUTION_TYPES = Object.freeze(['code', 'doc', 'ideas', 'bug', 'review', 'test', 'maintenance']);
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const MAX_RECORD_CHARS = 100_000;
const MAX_DOC_CHARS = 200_000;

const CONTRIBUTING = ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md'];
const CONDUCT = ['CODE_OF_CONDUCT.md', '.github/CODE_OF_CONDUCT.md', 'docs/CODE_OF_CONDUCT.md'];

function finding(id, severity, plain, file) {
  return {id, severity, plain, path: file || null};
}

function showLogin(login) {
  const text = String(login ?? '');
  if (text.includes('@')) return '[redacted]';
  return text.slice(0, 39);
}

async function readFileInside(root, rel) {
  const full = path.resolve(root, rel);
  const relTo = path.relative(root, full);
  if (!relTo || relTo.startsWith('..') || path.isAbsolute(relTo)) return null;
  let info;
  try {
    info = await lstat(full);
  } catch {
    return null;
  }
  if (info.isSymbolicLink() || !info.isFile()) return null;
  const text = await readFile(full, 'utf8');
  return {rel, text: text.slice(0, MAX_DOC_CHARS)};
}

async function firstFile(root, names) {
  for (const rel of names) {
    const found = await readFileInside(root, rel);
    if (found) return found;
  }
  return null;
}

function checkRecord(text) {
  const out = [];
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    out.push(finding('BAD_CONTRIBUTOR_RECORD', 'medium', 'The contributor file is not JSON, so no names were read.', '.all-contributorsrc'));
    return out;
  }
  const people = parsed && parsed.contributors;
  if (!Array.isArray(people)) {
    out.push(finding('BAD_CONTRIBUTOR_RECORD', 'medium', 'The contributor file has no contributors list, so no names were read.', '.all-contributorsrc'));
    return out;
  }
  if (people.length === 0) {
    out.push(finding('EMPTY_CONTRIBUTORS', 'info', 'The contributor file has no people. That is honest. Do not fill it with guessed names.', '.all-contributorsrc'));
    return out;
  }
  const shown = people.slice(0, 20);
  for (const person of shown) {
    const login = person && person.login;
    const label = showLogin(login);
    if (typeof login !== 'string' || login.includes('@') || !LOGIN.test(login)) {
      out.push(finding('BAD_CONTRIBUTOR_LOGIN', 'medium', `One contributor entry (${label}) is not a login. Store a login, not an email address.`, '.all-contributorsrc'));
      continue;
    }
    const kinds = person.contributions;
    if (!Array.isArray(kinds) || kinds.length === 0) {
      out.push(finding('MISSING_CONTRIBUTION_KIND', 'medium', `${label} has no listed kind of help. Say what they did, or remove the row.`, '.all-contributorsrc'));
      continue;
    }
    for (const kind of kinds) {
      if (!CONTRIBUTION_TYPES.includes(kind)) {
        out.push(finding('UNKNOWN_CONTRIBUTION_KIND', 'medium', `${label} uses a help kind this lint does not know. Use one of: ${CONTRIBUTION_TYPES.join(', ')}.`, '.all-contributorsrc'));
        break;
      }
    }
  }
  if (people.length > shown.length) {
    out.push(finding('CONTRIBUTOR_LIST_CAPPED', 'info', 'Only the first 20 contributor rows were checked.', '.all-contributorsrc'));
  }
  return out;
}

export async function lintWelcome(root) {
  if (typeof root !== 'string' || !root.trim()) throw new Error('root is required');
  const base = path.resolve(root);
  const findings = [];
  const contributing = await firstFile(base, CONTRIBUTING);
  if (!contributing) {
    findings.push(finding('MISSING_CONTRIBUTING', 'medium', 'New contributors have no page that says how to start. Add CONTRIBUTING.md with how to run tests and how to open a pull request.', 'CONTRIBUTING.md'));
  } else if (contributing.text.trim().length < 80) {
    findings.push(finding('SHORT_CONTRIBUTING', 'medium', 'CONTRIBUTING.md is too short to tell someone how to start. Add how to run tests and how to open a pull request.', contributing.rel));
  }
  const conduct = await firstFile(base, CONDUCT);
  if (!conduct) {
    findings.push(finding('MISSING_CONDUCT', 'medium', 'There is no code of conduct. Add CODE_OF_CONDUCT.md so people know how to report a bad interaction.', 'CODE_OF_CONDUCT.md'));
  } else if (conduct.text.trim().length < 40) {
    findings.push(finding('SHORT_CONDUCT', 'low', 'The code of conduct is too short to explain how to report a bad interaction.', conduct.rel));
  }
  const templateDir = path.resolve(base, '.github', 'ISSUE_TEMPLATE');
  let templates = [];
  try {
    const info = await lstat(templateDir);
    if (info.isDirectory() && !info.isSymbolicLink()) {
      const names = await readdir(templateDir);
      templates = names.filter(name => /\.(md|yml|yaml)$/i.test(name) && name.toLowerCase() !== 'config.yml');
    }
  } catch {
    templates = [];
  }
  if (templates.length === 0) {
    findings.push(finding('MISSING_TEMPLATES', 'medium', 'GitHub will show a blank issue form. Add a Markdown file under .github/ISSUE_TEMPLATE so a report asks for steps and a version.', '.github/ISSUE_TEMPLATE'));
  }
  const readme = await firstFile(base, ['README.md', 'README']);
  const record = await readFileInside(base, '.all-contributorsrc');
  if (readme && readme.text.includes('ALL-CONTRIBUTORS-LIST') && !record) {
    findings.push(finding('MARKER_WITHOUT_RECORD', 'medium', 'The README has a contributor marker and no .all-contributorsrc. Do not paste names into that block by hand.', readme.rel));
  }
  if (!record) {
    findings.push(finding('NO_CONTRIBUTOR_RECORD', 'info', 'There is no contributor record. This command will not invent names. Add a person only after they agree.', '.all-contributorsrc'));
  } else if (record.text.length >= MAX_RECORD_CHARS) {
    findings.push(finding('CONTRIBUTOR_RECORD_CAPPED', 'medium', 'The contributor file is too large to check. No names were added.', '.all-contributorsrc'));
  } else {
    findings.push(...checkRecord(record.text));
  }
  const blocking = findings.some(item => item.severity === 'high' || item.severity === 'medium');
  return {
    ok: !blocking,
    note: 'Offline read. No GitHub labels were created. No contributor names were added.',
    findings
  };
}

export function renderWelcome(result) {
  if (!result || !Array.isArray(result.findings)) throw new TypeError('welcome result is required');
  const lines = ['Welcome lint. Offline. No names were added.', ''];
  if (result.findings.length === 0) lines.push('Required files are present.');
  for (const item of result.findings) lines.push(`- [${item.severity}] ${item.id}: ${item.plain}`);
  if (result.note) lines.push('', result.note);
  return `${lines.join('\n')}\n`;
}

export function welcomeTemplates() {
  return [
    ['CONTRIBUTING.md', '# Contributing\n\nAsk in an issue before a large change. Run the project tests. Do not open many pull requests at once. Say if a tool wrote part of the change. A person remains responsible for the submission.\n'],
    ['CODE_OF_CONDUCT.md', '# Code of conduct\n\nBe respectful. Do not insult or harass people. Report a problem to the maintainers in private. This is a starter. Name a contact before you rely on it.\n'],
    ['.github/ISSUE_TEMPLATE/bug_report.md', '---\nname: Bug report\ndescription: Something does not work\n---\n\n## What did you expect?\n\n## What happened?\n\n## Steps\n\n## Version\n\nDo not paste tokens or private source.\n'],
    ['.github/ISSUE_TEMPLATE/good_first_issue.md', '---\nname: Good first issue\ndescription: A small task for a new contributor\n---\n\n## What to change\n\n## Done when\n\n## Where to look\n\nA maintainer adds the label after reading this. The template does not apply the label.\n'],
    ['.github/ISSUE_TEMPLATE/config.yml', 'blank_issues_enabled: true\n'],
    ['.github/LABELS.md', '# Label set\n\nApply these in the GitHub label settings. This file does not create them.\n\n| Name | Meaning |\n| --- | --- |\n| good first issue | A small change a new contributor can finish with the notes in the issue. |\n| help wanted | Maintainers want a contribution and will review it. |\n| bug | Something does not work as the project described. |\n| documentation | The change is to docs, examples, or comments. |\n'],
    ['CONTRIBUTORS.md', '# Contributors\n\nNo names are listed yet. Add a person only after they agree. Do not copy names from git history into this file without asking.\n\n| Login | What they did |\n| --- | --- |\n']
  ];
}

function under(root, rel) {
  const full = path.resolve(root, rel);
  const relTo = path.relative(root, full);
  if (!relTo || relTo.startsWith('..') || path.isAbsolute(relTo)) throw new Error('Path is not allowed');
  return full;
}

export async function writeWelcomeTemplates(outDir, {force = false} = {}) {
  if (typeof outDir !== 'string' || !outDir.trim()) throw new Error('Output directory is required');
  const root = path.resolve(outDir);
  let info;
  try {
    info = await lstat(root);
  } catch {
    info = null;
  }
  if (info && info.isSymbolicLink()) throw new Error('Output path is a link');
  if (info && !info.isDirectory()) throw new Error('Output path is a file');
  await mkdir(root, {recursive: true});
  const wrote = [];
  const skipped = [];
  for (const [rel, contents] of welcomeTemplates()) {
    const full = under(root, rel);
    let exists = false;
    try {
      const current = await lstat(full);
      exists = current.isFile();
      if (current.isSymbolicLink()) throw new Error('Path is not allowed');
    } catch (error) {
      if (error.message === 'Path is not allowed') throw error;
      exists = false;
    }
    if (exists && !force) {
      skipped.push(rel);
      continue;
    }
    await mkdir(path.dirname(full), {recursive: true});
    await writeFile(full, contents, 'utf8');
    wrote.push(rel);
  }
  return {
    note: 'Local files only. No GitHub labels were created. No contributor names were added.',
    wrote,
    skipped
  };
}
