// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Orchestrates the intel analyzers into one sealed, dated report.
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {reportSeal, existingRoot, within, parsedJSON, safeText} from '../core/util.mjs';
import {assertSchema} from '../core/schema.mjs';
import {VERSION} from '../core/version.mjs';
import {AREAS, SEVERITIES, severityRank, createContext, finding} from './common.mjs';
import {loadBundle, freshness, DEFAULT_BUNDLE} from './bundle.mjs';
import {analyzeDependencies} from './deps.mjs';
import {analyzeStack} from './stack.mjs';
import {analyzeServices} from './services.mjs';
import {analyzeIac} from './iac.mjs';
import {analyzeCicd} from './cicd.mjs';
import {analyzeSecrets} from './secrets.mjs';
import {analyzeDiff} from './diff.mjs';

export const IGNORE_FILE = '.contribsutra-intel-ignore.json';
const MAX_IGNORES = 500;

export const LIMITATIONS = [
  'Intel is a dated snapshot. A clean result means "nothing in this bundle matched", not "safe".',
  'A product or package missing from the bundle is reported as unchecked, never as safe.',
  'Dependency matching needs a lockfile. Without one, exact versions are unknown and nothing is matched.',
  'Version comparison is not a full semver, PEP 440 or Maven resolver; an unparsable version is counted and skipped.',
  'Secret rules match known token shapes plus entropy heuristics. A match is not proof the key is live; no key is tested against any service.',
  'Infrastructure and service checks are line and block heuristics, not a policy engine. They flag patterns for a human to read.',
  'Nothing was installed, built or executed. Repository scripts were not run. No GitHub write was made.',
  'This is not a penetration test, a legal opinion on licences, or a substitute for the maintainers\' own security process.'
];

export function validateIgnores(data, asOf) {
  const list = Array.isArray(data) ? data : data?.ignores;
  if (!Array.isArray(list)) throw new Error('Ignore file must hold an "ignores" array');
  if (list.length > MAX_IGNORES) throw new Error(`Ignore file has more than ${MAX_IGNORES} entries`);
  return list.map((entry, i) => {
    const at = `ignores[${i}]`;
    if (!entry || typeof entry !== 'object') throw new Error(`${at} must be an object`);
    const hasFingerprint = typeof entry.fingerprint === 'string' && /^[0-9a-f]{16}$/.test(entry.fingerprint);
    const hasIdPath = typeof entry.id === 'string' && entry.id.length > 0 && entry.id.length <= 80 && typeof entry.path === 'string' && entry.path.length <= 240;
    if (!hasFingerprint && !hasIdPath) throw new Error(`${at} needs a 16-character fingerprint, or an id and a path`);
    if (typeof entry.reason !== 'string' || entry.reason.trim().length < 10 || entry.reason.length > 300) throw new Error(`${at} needs a reason of 10-300 characters`);
    const when = new Date(entry.expires);
    if (typeof entry.expires !== 'string' || Number.isNaN(when.getTime())) throw new Error(`${at} needs an expires date (ISO)`);
    return {fingerprint: hasFingerprint ? entry.fingerprint : null, id: hasIdPath ? entry.id : null, path: hasIdPath ? entry.path : null, reason: safeText(entry.reason, 300), expires: entry.expires, expired: when.getTime() < new Date(asOf).getTime()};
  });
}

export function applyIgnores(findings, ignores) {
  const kept = [], suppressed = [], warnings = [];
  const active = ignores.filter(i => !i.expired);
  for (const e of ignores.filter(i => i.expired)) warnings.push(finding({id: 'IGNORE_EXPIRED', area: 'stack', severity: 'low', title: `An ignore entry expired on ${e.expires.slice(0, 10)} and no longer applies`, path: IGNORE_FILE, evidence: e.fingerprint ?? `${e.id} ${e.path}`, remediation: 'Renew it with a fresh reason, or fix the finding.', confidence: 'exact', key: e.fingerprint ?? `${e.id}|${e.path}`}));
  for (const f of findings) {
    const hit = active.find(i => (i.fingerprint && i.fingerprint === f.fingerprint) || (i.id && i.id === f.id && i.path === f.path));
    if (hit) suppressed.push({...f, suppressedBy: {reason: hit.reason, expires: hit.expires}});
    else kept.push(f);
  }
  return {kept: [...kept, ...warnings], suppressed};
}

async function loadIgnores(root, explicit, asOf) {
  let text = null;
  if (explicit) {
    try { text = await readFile(explicit, 'utf8'); } catch (e) { if (e.code === 'ENOENT') throw new Error('Ignore file not found'); throw e; }
  } else {
    const entry = await within(root, IGNORE_FILE, 256 * 1024);
    if (entry) text = entry.content.toString('utf8');
  }
  return text === null ? [] : validateIgnores(parsedJSON(text, 'Ignore file'), asOf);
}

const ANALYZERS = {dependencies: analyzeDependencies, stack: analyzeStack, services: analyzeServices, iac: analyzeIac, cicd: analyzeCicd, secrets: analyzeSecrets};

export function summarize(findings, suppressed) {
  const bySeverity = Object.fromEntries(SEVERITIES.map(s => [s, 0]));
  const byArea = Object.fromEntries(AREAS.map(a => [a, 0]));
  for (const f of findings) { bySeverity[f.severity]++; byArea[f.area] = (byArea[f.area] ?? 0) + 1; }
  return {total: findings.length, bySeverity, byArea, suppressed: suppressed.length};
}

/**
 * mode scan: analyse a repository tree. mode diff/history: secrets in a change or in history (opt-in).
 * Output is deterministic for the same files, bundle and asOf.
 */
export async function runIntel({root, mode = 'scan', bundleFile = DEFAULT_BUNDLE, publicKey, asOf = new Date().toISOString(), only = AREAS, ignoreFile = null, diff = {}, ignores = true}) {
  const resolved = await existingRoot(root);
  const when = new Date(asOf);
  if (Number.isNaN(when.getTime())) throw new Error('--as-of must be an ISO date');
  const asOfIso = when.toISOString();
  for (const a of only) if (!AREAS.includes(a)) throw new Error(`Unknown area ${a}. Use ${AREAS.join(', ')}`);
  const intel = await loadBundle(bundleFile, {publicKey});
  const fresh = freshness(intel.bundle, asOfIso);
  const findings = [], areas = {}, extra = {};
  let sbom = null, coverage = null;

  if (mode === 'scan') {
    const ctx = await createContext(resolved);
    for (const area of only) {
      const result = await ANALYZERS[area](ctx, intel, {asOf: asOfIso});
      findings.push(...result.findings);
      areas[area] = {findings: result.findings.length, ...(result.data ?? {})};
      if (area === 'dependencies') { sbom = result.sbom; extra.dependencies = result.data; }
      if (area === 'stack') extra.stack = result.data;
    }
    coverage = ctx.coverage;
  } else {
    const result = analyzeDiff(resolved, {mode: mode === 'history' ? 'history' : diff.mode ?? 'staged', range: diff.range, maxCommits: diff.maxCommits});
    findings.push(...result.findings);
    areas.secrets = {findings: result.findings.length, ...result.data};
  }

  if (fresh.stale) findings.push(finding({id: 'INTEL_STALE', area: 'dependencies', severity: 'medium', title: `Intel is ${fresh.ageDays} days old; the limit is ${fresh.staleAfterDays}. Results can miss newer issues.`, path: '', evidence: `generated ${fresh.generatedAt}`, remediation: 'Run contribsutra intel update with a fresher signed bundle.', confidence: 'exact', key: fresh.generatedAt}));

  const ignoreList = ignores && mode === 'scan' ? await loadIgnores(resolved, ignoreFile, asOfIso) : [];
  const {kept, suppressed} = applyIgnores(findings, ignoreList);
  kept.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) || (a.line ?? 0) - (b.line ?? 0) || (a.id < b.id ? -1 : 1));

  const report = reportSeal({
    schemaVersion: '1.0', kind: 'contribsutra.intel', product: 'ContribSutra AI', mode, sourceDirectory: path.basename(resolved), asOf: asOfIso,
    intel: {...fresh, sources: intel.bundle.sources.map(s => ({id: s.id, name: s.name, retrievedAt: s.retrievedAt})), advisories: intel.bundle.advisories.length, lifecycleRows: intel.bundle.eol.length, bundleSha256: intel.sha256, signed: intel.signed, toolVersion: VERSION},
    summary: summarize(kept, suppressed), findings: kept, suppressed, areas, ...extra,
    ...(coverage ? {coverage} : {}),
    limitations: LIMITATIONS
  });
  assertSchema(report);
  return {report, sbom};
}

export {AREAS, SEVERITIES};
