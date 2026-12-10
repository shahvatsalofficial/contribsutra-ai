// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Secrets in your own diff before you push, and (opt-in) in git history. Runs read-only `git diff` / `git log`
// through spawnSync with fixed argument lists. No shell, no repository script, no hook.
import {spawnSync} from 'node:child_process';
import {finding} from './common.mjs';
import {scanLine, secretFinding} from './secrets.mjs';

const RANGE = /^[\w/@{}~^][\w./@{}~^-]{0,99}(?:\.{2,3}[\w/@{}~^][\w./@{}~^-]{0,99})?$/;
const MAX_BUFFER = 64 * 1024 * 1024;

export function gitText(root, args) {
  const r = spawnSync('git', ['-C', root, '-c', 'core.quotepath=off', '-c', 'core.fsmonitor=false', ...args], {encoding: 'utf8', timeout: 30000, maxBuffer: MAX_BUFFER, windowsHide: true});
  if (r.error) throw new Error(`git could not run: ${r.error.code === 'ENOENT' ? 'git is not installed' : r.error.message}`);
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${(r.stderr || '').trim().split(/\r?\n/)[0] || `exit ${r.status}`}`);
  return r.stdout;
}

export function checkRef(ref) {
  if (typeof ref !== 'string' || !RANGE.test(ref)) throw new Error('--range must be a plain git revision or range such as origin/main...HEAD');
  return ref;
}

/** Added lines from unified diff text: [{file, line, text, revision}]. Handles `git log -p` output too. */
export function addedLines(diff) {
  const out = [];
  let file = null, line = 0, revision = null;
  for (const raw of diff.split(/\r?\n/)) {
    const commit = /^commit ([0-9a-f]{7,40})\b/.exec(raw);
    if (commit) { revision = commit[1].slice(0, 12); continue; }
    if (raw.startsWith('+++ ')) { file = raw.startsWith('+++ b/') ? raw.slice(6) : null; continue; }
    if (raw.startsWith('--- ') || raw.startsWith('diff ')) continue;
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) { line = Number(hunk[1]); continue; }
    if (!file) continue;
    if (raw.startsWith('+')) { out.push({file, line, text: raw.slice(1), revision}); line++; }
    else if (!raw.startsWith('-') && !raw.startsWith('\\')) line++;
  }
  return out;
}

export function scanAdded(lines) {
  const out = [];
  for (const {file, line, text, revision} of lines) {
    if (/(^|\/)\.env(\.[\w-]+)?$/.test(file) && !/\.(example|sample|template|dist)$/.test(file) && !out.some(f => f.id === 'SECRET_ENV_FILE_ADDED' && f.path === (revision ? `${file}@${revision}` : file))) {
      out.push(finding({id: 'SECRET_ENV_FILE_ADDED', area: 'secrets', severity: 'high', title: 'A real .env file is part of this change', path: revision ? `${file}@${revision}` : file, line, evidence: 'File contents not shown.', remediation: 'Unstage it, add it to .gitignore, and rotate anything it held if it was ever pushed.', confidence: 'exact', key: file}));
      continue;
    }
    for (const hit of scanLine(text)) out.push(secretFinding(hit, {rel: file, line, revision, lineText: text}));
  }
  return out;
}

/** mode: staged | worktree | range | history */
export function analyzeDiff(root, {mode = 'staged', range = null, maxCommits = 500} = {}) {
  let diff;
  if (mode === 'staged') diff = gitText(root, ['diff', '--cached', '--no-color', '--no-ext-diff', '-U0']);
  else if (mode === 'worktree') diff = gitText(root, ['diff', 'HEAD', '--no-color', '--no-ext-diff', '-U0']);
  else if (mode === 'range') diff = gitText(root, ['diff', checkRef(range), '--no-color', '--no-ext-diff', '-U0']);
  else if (mode === 'history') {
    if (!Number.isInteger(maxCommits) || maxCommits < 1 || maxCommits > 100000) throw new Error('--max-commits must be 1-100000');
    diff = gitText(root, ['log', '-p', '--all', '--no-color', '--no-ext-diff', '-U0', `--max-count=${maxCommits}`]);
  } else throw new Error(`Unknown diff mode ${mode}`);
  const added = addedLines(diff);
  return {findings: scanAdded(added), data: {mode, addedLines: added.length, files: new Set(added.map(a => a.file)).size}};
}
