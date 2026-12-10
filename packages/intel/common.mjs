// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Shared pieces for the intel analyzers: severity order, finding shape, a bounded read-only file walk.
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {within, sha256, safeText} from '../core/util.mjs';

export const SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'];
export const severityRank = s => SEVERITIES.indexOf(s);
export const AREAS = ['dependencies', 'stack', 'services', 'iac', 'cicd', 'secrets'];

export const MAX_FILES = 6000;
export const MAX_FILE_BYTES = 512 * 1024;
export const MAX_DEPTH = 12;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', '.venv', 'venv', '__pycache__', 'target', '.next', 'coverage', '.tox', '.gradle', '.idea', '.terraform']);
// policies/permissions.json protectedPaths: the scanner lists these names but never opens them.
const PROTECTED = new Set(['.env', 'secrets', 'credentials']);

export function finding({id, area, severity, title, path: where = '', line = null, evidence = '', remediation = '', confidence = 'heuristic', key = '', intel = null}) {
  if (!SEVERITIES.includes(severity)) throw new Error(`Unknown severity ${severity}`);
  const out = {
    id, area, severity, title: safeText(title, 200), path: safeText(where, 240), line,
    evidence: safeText(evidence, 200), remediation: safeText(remediation, 300), confidence,
    fingerprint: sha256(`${id}|${where}|${key}`).slice(0, 16)
  };
  if (intel) out.intel = intel;
  return out;
}

/**
 * Read-only view of a repository. Lists files once (symlinks, protected names and heavy directories skipped),
 * then reads lazily through `within`, which refuses symlinks and paths that leave the root.
 */
export async function createContext(root, {maxFiles = MAX_FILES} = {}) {
  const files = [];
  const coverage = {filesListed: 0, filesRead: 0, skippedBinary: 0, skippedLarge: 0, walkTruncated: false, protectedSkipped: 0};
  async function walk(dir, rel, depth) {
    if (depth > MAX_DEPTH) { coverage.walkTruncated = true; return; }
    const entries = (await readdir(dir, {withFileTypes: true})).sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const entry of entries) {
      if (files.length >= maxFiles) { coverage.walkTruncated = true; return; }
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (PROTECTED.has(entry.name)) { coverage.protectedSkipped++; continue; }
        if (!SKIP_DIRS.has(entry.name)) await walk(path.join(dir, entry.name), r, depth + 1);
      } else if (entry.isFile()) {
        if (PROTECTED.has(entry.name)) coverage.protectedSkipped++;
        files.push(r);
      }
    }
  }
  await walk(root, '', 0);
  coverage.filesListed = files.length;
  const cache = new Map();
  const protectedName = rel => PROTECTED.has(path.posix.basename(rel));
  return {
    root, files, coverage,
    has: rel => files.includes(rel),
    match: re => files.filter(f => re.test(f)),
    protectedName,
    /** Text of one file, or null when it is absent, protected, oversized or binary. */
    async read(rel) {
      if (cache.has(rel)) return cache.get(rel);
      let result = null;
      if (!protectedName(rel)) {
        const entry = await within(root, rel, MAX_FILE_BYTES, {truncate: true});
        if (entry) {
          if (entry.content.subarray(0, 4096).includes(0)) coverage.skippedBinary++;
          else {
            if (entry.truncated) coverage.skippedLarge++;
            coverage.filesRead++;
            result = {text: entry.content.toString('utf8'), truncated: Boolean(entry.truncated)};
          }
        }
      }
      cache.set(rel, result);
      return result;
    }
  };
}

/** Apply line rules to text. A rule is {id, severity, title, re, remediation, area, confidence?, skip?(line)}. */
export function lineRules(text, rel, rules, extra = {}) {
  const out = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (/contribsutra-ignore/.test(line) || line.length > 2000) return;
    for (const rule of rules) {
      const m = rule.re.exec(line);
      if (!m || (rule.skip && rule.skip(line, m))) continue;
      out.push(finding({
        id: rule.id, area: rule.area ?? extra.area, severity: rule.severity, title: rule.title, path: rel, line: i + 1,
        evidence: line.trim(), remediation: rule.remediation, confidence: rule.confidence ?? 'heuristic', key: `${i}:${m[0]}`.slice(0, 120)
      }));
    }
  });
  return out;
}

export function shannon(value) {
  const counts = new Map();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) { const p = n / value.length; h -= p * Math.log2(p); }
  return h;
}
