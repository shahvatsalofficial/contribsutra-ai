// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {spawnSync} from 'node:child_process';
import {scanLine} from '../intel/secrets.mjs';

const MAX_ROOT_LEN = 1024;
const MAX_REF_LEN = 256;
const SAFE_REF_RE = /^[A-Za-z0-9._/~^@:-]+(?:\.\.\.?[A-Za-z0-9._/~^@:-]+)?$/;

const TEST_FILE_RE = /(?:^|\/)(?:tests?|__tests__|specs?)\/|\.(?:test|spec)\.[^./]+$/i;
const DOC_FILE_RE = /(?:^|\/)(?:docs?\/|README|CHANGELOG|CONTRIBUTING|SECURITY|CODE_OF_CONDUCT)|\.mdx?$/i;
const WORKFLOW_RE = /^\.github\/workflows\/.+$/;
const LOCKFILE_RE = /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|Pipfile\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/;
const ENV_FILE_RE = /(?:^|\/)\.env(?:\..+)?$/i;
const LICENSE_RE = /(?:^|\/)(?:LICENSE|LICENCE|COPYING)(?:\.[^/]+)?$/i;
const GENERATED_RE = /(?:^|\/)(?:dist|build)\/|\.(?:min\.js|min\.css|generated\.[^./]+|pb\.go)$/i;

const DCO_RE = /^Signed-off-by:\s+.+<[^>]+>/m;
const CONVENTIONAL_RE = /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([^)]+\))?!?:\s+.+/;

function runGit(root, args) {
  return spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024
  });
}

function parseUnifiedDiff(diffText) {
  const files = new Map();
  let currentFile = null;
  let newLine = 0;

  const lines = diffText.split(/\r?\n/);
  for (const raw of lines) {
    if (raw.startsWith('diff --git ')) {
      currentFile = null;
      continue;
    }
    if (raw.startsWith('+++ b/')) {
      currentFile = raw.slice(6).trim();
      if (!files.has(currentFile)) {
        files.set(currentFile, {
          file: currentFile,
          added: 0,
          deleted: 0,
          firstLine: 1,
          addedLines: [],
          deletedLines: []
        });
      }
      continue;
    }
    if (raw.startsWith('+++ /dev/null')) {
      currentFile = null;
      continue;
    }
    if (raw.startsWith('@@ ')) {
      const m = /\+(\d+)(?:,\d+)?/.exec(raw);
      newLine = m ? Number(m[1]) : 1;
      if (currentFile) {
        const entry = files.get(currentFile);
        if (entry.added === 0 && entry.deleted === 0) {
          entry.firstLine = newLine || 1;
        }
      }
      continue;
    }
    if (!currentFile) continue;

    const entry = files.get(currentFile);
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      const text = raw.slice(1);
      entry.added++;
      entry.addedLines.push({line: newLine || 1, text});
      newLine++;
    } else if (raw.startsWith('-') && !raw.startsWith('---')) {
      entry.deleted++;
      entry.deletedLines.push(raw.slice(1));
    } else if (raw.startsWith(' ')) {
      newLine++;
    }
  }
  return [...files.values()];
}

function isFormattingOnly(entry) {
  if (entry.added === 0 || entry.deleted === 0) return false;
  const normAdded = entry.addedLines.map(l => l.text.replace(/\s+/g, '')).join('');
  const normDeleted = entry.deletedLines.map(l => l.replace(/\s+/g, '')).join('');
  return normAdded === normDeleted;
}

function classifyRiskyTouch(file) {
  if (ENV_FILE_RE.test(file)) return {kind: 'risky_env_file', severity: 'critical', message: `Environment file touched: ${file}`};
  if (WORKFLOW_RE.test(file)) return {kind: 'risky_workflow', severity: 'high', message: `CI workflow modified: ${file}`};
  if (LICENSE_RE.test(file)) return {kind: 'risky_license', severity: 'high', message: `License file modified: ${file}`};
  if (LOCKFILE_RE.test(file)) return {kind: 'risky_lockfile', severity: 'medium', message: `Lockfile modified: ${file}`};
  if (GENERATED_RE.test(file)) return {kind: 'risky_generated', severity: 'low', message: `Generated file modified: ${file}`};
  return null;
}

function isInIssueScope(file, keywords, paths) {
  const lower = file.toLowerCase();
  for (const p of paths) {
    if (lower === p || lower.startsWith(`${p}/`) || lower.includes(p)) return true;
  }
  for (const kw of keywords) {
    if (lower.includes(kw)) return true;
  }
  return false;
}

function computeScopeBar(filesChanged, totalLines, outsideCount) {
  if (filesChanged >= 3 && outsideCount > filesChanged / 2) return 'scope_creep';
  if (filesChanged <= 3 && totalLines <= 100) return 'focused';
  if (filesChanged <= 8 && totalLines <= 300) return 'moderate';
  if (filesChanged <= 15 && totalLines <= 800) return 'wide';
  return 'scope_creep';
}

function parseCommits(logText) {
  if (!logText || !logText.trim()) return [];
  const records = logText.split('\x1e').map(r => r.trim()).filter(Boolean);
  return records.map(rec => {
    const [hash = '', gpgStatus = 'N', subject = '', body = ''] = rec.split('\x1f');
    const fullMessage = `${subject}\n${body}`;
    return {
      hash: hash.trim(),
      gpgStatus: gpgStatus.trim() || 'N',
      subject: subject.trim(),
      hasDco: DCO_RE.test(fullMessage),
      conventionalValid: CONVENTIONAL_RE.test(subject.trim())
    };
  });
}

/**
 * Analyze git diff and commit evidence for scope, risks, secrets, DCO, and style.
 */
export function analyzeDiffEvidence({
  root,
  base = 'HEAD',
  range,
  issueKeywords = [],
  issuePaths = [],
  contributingText = ''
} = {}) {
  if (typeof root !== 'string' || root.trim().length === 0 || root.length > MAX_ROOT_LEN) {
    throw new TypeError('root must be a non-empty string within length bounds');
  }
  if (typeof base !== 'string' || base.trim().length === 0 || base.length > MAX_REF_LEN || base.startsWith('-') || !SAFE_REF_RE.test(base)) {
    throw new TypeError('base must be a valid git ref');
  }
  if (range !== undefined && range !== null) {
    if (typeof range !== 'string' || range.trim().length === 0 || range.length > MAX_REF_LEN || range.startsWith('-') || !SAFE_REF_RE.test(range)) {
      throw new TypeError('range must be a valid git revision range');
    }
  }
  if (!Array.isArray(issueKeywords) || !Array.isArray(issuePaths)) {
    throw new TypeError('issueKeywords and issuePaths must be arrays');
  }
  if (typeof contributingText !== 'string') {
    throw new TypeError('contributingText must be a string');
  }

  const diffTarget = range ? [range] : [base];
  const diffRes = runGit(root, ['diff', '--unified=0', '--no-color', ...diffTarget]);
  if (diffRes.error || diffRes.status !== 0) {
    throw new Error(`git diff failed: ${diffRes.stderr || diffRes.error?.message || 'unknown error'}`);
  }

  const logArgs = range
    ? ['log', '--format=%H%x1f%G?%x1f%s%x1f%b%x1e', range]
    : ['log', '-n', '20', '--format=%H%x1f%G?%x1f%s%x1f%b%x1e', base];
  const logRes = runGit(root, logArgs);
  const commits = logRes && !logRes.error && logRes.status === 0 ? parseCommits(logRes.stdout) : [];

  const fileEntries = parseUnifiedDiff(diffRes.stdout || '');
  const normKeywords = issueKeywords.filter(k => typeof k === 'string' && k.trim()).map(k => k.trim().toLowerCase());
  const normPaths = issuePaths.filter(p => typeof p === 'string' && p.trim()).map(p => p.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase());
  const hasScopeFilter = normKeywords.length > 0 || normPaths.length > 0;

  let linesAdded = 0;
  let linesDeleted = 0;
  let testsAdded = false;
  let docsUpdated = false;
  const outsideIssueScope = [];
  const formattingOnlyFiles = [];
  const riskyTouches = [];
  const secretFindings = [];
  const findings = [];

  for (const entry of fileEntries) {
    linesAdded += entry.added;
    linesDeleted += entry.deleted;
    if (TEST_FILE_RE.test(entry.file) && entry.added > 0) testsAdded = true;
    if (DOC_FILE_RE.test(entry.file)) docsUpdated = true;

    const risky = classifyRiskyTouch(entry.file);
    if (risky) {
      const f = {...risky, file: entry.file, line: entry.firstLine};
      riskyTouches.push(f);
      findings.push(f);
    }

    if (hasScopeFilter && !isInIssueScope(entry.file, normKeywords, normPaths)) {
      outsideIssueScope.push(entry.file);
      findings.push({
        kind: 'scope_outside_issue',
        severity: 'medium',
        file: entry.file,
        line: entry.firstLine,
        message: `File appears outside issue scope: ${entry.file}`
      });
    }

    if (isFormattingOnly(entry)) {
      formattingOnlyFiles.push(entry.file);
      findings.push({
        kind: 'formatting_only_churn',
        severity: 'low',
        file: entry.file,
        line: entry.firstLine,
        message: `Formatting-only churn detected in ${entry.file}`
      });
    }

    for (const addedLine of entry.addedLines) {
      const hits = scanLine(addedLine.text);
      for (const hit of hits) {
        const sf = {
          kind: 'secret_exposed',
          severity: hit.severity,
          file: entry.file,
          line: addedLine.line,
          rule: hit.rule,
          label: hit.label,
          message: `${hit.label} detected (${hit.rule}, length ${hit.length}; value redacted)`
        };
        secretFindings.push(sf);
        findings.push(sf);
      }
    }
  }

  const filesChanged = fileEntries.length;
  const scopeBar = computeScopeBar(filesChanged, linesAdded + linesDeleted, outsideIssueScope.length);

  const dcoAllSigned = commits.length > 0 && commits.every(c => c.hasDco);
  const signedCommits = commits.filter(c => c.gpgStatus === 'G' || c.gpgStatus === 'U').length;
  const conventionalCommitsRequired = /conventional\s+commits?/i.test(contributingText);
  const conventionalCommitsCompliant = !conventionalCommitsRequired || commits.every(c => c.conventionalValid);

  for (const c of commits) {
    if (!c.hasDco) {
      findings.push({
        kind: 'missing_dco',
        severity: 'medium',
        file: '.git/COMMIT_EDITMSG',
        line: 1,
        commit: c.hash,
        message: `Commit ${c.hash.slice(0, 7)} is missing DCO Signed-off-by trailer`
      });
    }
    if (conventionalCommitsRequired && !c.conventionalValid) {
      findings.push({
        kind: 'commit_style_violation',
        severity: 'low',
        file: '.git/COMMIT_EDITMSG',
        line: 1,
        commit: c.hash,
        message: `Commit ${c.hash.slice(0, 7)} does not follow Conventional Commits`
      });
    }
  }

  return {
    filesChanged,
    linesAdded,
    linesDeleted,
    scopeBar,
    outsideIssueScope,
    formattingOnlyFiles,
    testsAdded,
    docsUpdated,
    riskyTouches,
    secretFindings,
    commits,
    dcoAllSigned,
    signedCommits,
    conventionalCommitsRequired,
    conventionalCommitsCompliant,
    findings
  };
}
