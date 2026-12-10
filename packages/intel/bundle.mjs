// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// The signed, dated intel bundle. Reading it is offline. Network is used only by fetchBundleText(), and only
// when a person runs `contribsutra intel update` with a source they chose.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {reportSeal, checkSeal, signReport, sha256, parsedJSON} from '../core/util.mjs';
import {assertSchema} from '../core/schema.mjs';
import {severityRank} from './common.mjs';

export const BUNDLE_KIND = 'contribsutra.intel-bundle';
export const DEFAULT_BUNDLE = fileURLToPath(new URL('./data/bundle.json', import.meta.url));
export const MAX_BUNDLE_BYTES = 32 * 1024 * 1024;
export const ECOSYSTEMS = ['npm', 'PyPI', 'crates.io', 'Go', 'RubyGems', 'Packagist', 'Maven', 'NuGet'];
const SEVERITY_NAMES = ['info', 'low', 'medium', 'high', 'critical'];
const ISO = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/;
const day = 86400000;

function fail(msg) { throw new Error(`Intel bundle is not valid: ${msg}`); }
const str = (v, max, what) => { if (typeof v !== 'string' || !v || v.length > max) fail(`${what} must be a string of 1-${max} characters`); return v; };

export function validateBundle(b) {
  assertSchema(b);
  if (!ISO.test(b.generatedAt)) fail('generatedAt must be an ISO date');
  if (!Number.isInteger(b.staleAfterDays) || b.staleAfterDays < 1 || b.staleAfterDays > 365) fail('staleAfterDays must be 1-365');
  if (!['seed', 'partial', 'full'].includes(b.coverage)) fail('coverage must be seed, partial or full');
  if (!Array.isArray(b.sources) || !b.sources.length) fail('sources must list where the data came from');
  for (const s of b.sources) { str(s.id, 60, 'source id'); str(s.name, 240, 'source name'); if (!ISO.test(s.retrievedAt)) fail('source retrievedAt must be an ISO date'); }
  for (const key of ['advisories', 'eol', 'popular']) if (!Array.isArray(b[key])) fail(`${key} must be an array`);
  if (b.advisories.length > 200000 || b.eol.length > 5000) fail('bundle is larger than the supported limit');
  for (const a of b.advisories) {
    str(a.id, 100, 'advisory id');
    if (!ECOSYSTEMS.includes(a.ecosystem)) fail(`${a.id}: unknown ecosystem`);
    str(a.package, 200, `${a.id}: package`);
    if (!SEVERITY_NAMES.includes(a.severity)) fail(`${a.id}: unknown severity`);
    str(a.summary, 300, `${a.id}: summary`);
    if (!Array.isArray(a.ranges) || !a.ranges.length) fail(`${a.id}: ranges required`);
    for (const r of a.ranges) for (const k of ['introduced', 'fixed', 'lastAffected']) if (k in r) str(r[k], 60, `${a.id}: ${k}`);
    if (typeof a.kev !== 'boolean' || typeof a.malicious !== 'boolean') fail(`${a.id}: kev and malicious must be booleans`);
    if (a.epss !== null && !(typeof a.epss === 'number' && a.epss >= 0 && a.epss <= 1)) fail(`${a.id}: epss must be null or 0-1`);
    if (!/^https:\/\//.test(a.url ?? '')) fail(`${a.id}: url must be https`);
  }
  for (const e of b.eol) {
    str(e.product, 60, 'eol product'); str(e.cycle, 40, 'eol cycle');
    if (e.eol !== false && !ISO.test(e.eol)) fail(`${e.product} ${e.cycle}: eol must be false or an ISO date`);
  }
  for (const p of b.popular) { str(p.ecosystem, 20, 'popular ecosystem'); if (!Array.isArray(p.names)) fail('popular names must be an array'); }
  return b;
}

export function parseBundle(text, {publicKey} = {}) {
  const b = parsedJSON(text, 'Intel bundle');
  if (b?.kind !== BUNDLE_KIND) fail('wrong kind');
  validateBundle(b);
  if (!checkSeal(b)) fail('seal does not match; the file changed after it was sealed');
  if (publicKey && !checkSeal(b, publicKey)) fail('signature does not verify against the public key you supplied');
  return b;
}

export async function loadBundle(file = DEFAULT_BUNDLE, {publicKey} = {}) {
  let buffer;
  try { buffer = await readFile(file); } catch (e) { if (e.code === 'ENOENT') fail('file not found'); throw e; }
  if (buffer.length > MAX_BUNDLE_BYTES) fail('file is larger than 32 MiB');
  const bundle = parseBundle(buffer.toString('utf8'), {publicKey});
  return {bundle, sha256: sha256(buffer), signed: Boolean(bundle.seal.signature)};
}

export function freshness(bundle, asOf = new Date()) {
  const now = asOf instanceof Date ? asOf : new Date(asOf);
  if (Number.isNaN(now.getTime())) throw new Error('--as-of must be an ISO date');
  const ageDays = Math.max(0, Math.floor((now.getTime() - new Date(bundle.generatedAt).getTime()) / day));
  return {generatedAt: bundle.generatedAt, ageDays, staleAfterDays: bundle.staleAfterDays, stale: ageDays > bundle.staleAfterDays, coverage: bundle.coverage};
}

/** Seal (and optionally sign) a bundle source. Inputs are validated before sealing. */
export function sealBundle(source, {privateKeyPem} = {}) {
  const body = {schemaVersion: '1.0', ...source, kind: BUNDLE_KIND};
  const probe = reportSeal(body);
  validateBundle(probe);
  return privateKeyPem ? signReport(probe, privateKeyPem) : probe;
}

// ---- offline importers: each takes data a person already downloaded ----

/** OSV records (https://ossf.github.io/osv-schema/) to bundle advisories. Malformed records are skipped and counted. */
export function osvToAdvisories(records) {
  const advisories = []; let skipped = 0;
  for (const rec of Array.isArray(records) ? records : [records]) {
    if (!rec || typeof rec.id !== 'string' || !Array.isArray(rec.affected)) { skipped++; continue; }
    const sev = String(rec.database_specific?.severity ?? '').toLowerCase();
    const severity = sev === 'moderate' ? 'medium' : SEVERITY_NAMES.includes(sev) ? sev : 'medium';
    const malicious = /^MAL-/.test(rec.id) || /malicious/i.test(rec.summary ?? '');
    for (const aff of rec.affected) {
      const eco = ECOSYSTEMS.find(e => e.toLowerCase() === String(aff.package?.ecosystem ?? '').split(':')[0].toLowerCase());
      if (!eco || typeof aff.package?.name !== 'string') { skipped++; continue; }
      const ranges = [];
      for (const r of aff.ranges ?? []) {
        if (r.type !== 'SEMVER' && r.type !== 'ECOSYSTEM') continue;
        let cur = {};
        for (const ev of r.events ?? []) {
          if ('introduced' in ev) { if (Object.keys(cur).length) ranges.push(cur); cur = {introduced: String(ev.introduced)}; }
          else if ('fixed' in ev) { ranges.push({...cur, fixed: String(ev.fixed)}); cur = {}; }
          else if ('last_affected' in ev) { ranges.push({...cur, lastAffected: String(ev.last_affected)}); cur = {}; }
        }
        if (Object.keys(cur).length) ranges.push(cur);
      }
      for (const v of aff.versions ?? []) ranges.push({introduced: String(v), lastAffected: String(v)});
      if (!ranges.length) { skipped++; continue; }
      advisories.push({
        id: rec.id.slice(0, 100), aliases: (rec.aliases ?? []).filter(x => typeof x === 'string').slice(0, 10), ecosystem: eco, package: aff.package.name,
        ranges, severity, summary: String(rec.summary ?? rec.details ?? rec.id).replace(/\s+/g, ' ').slice(0, 300) || rec.id,
        kev: false, epss: null, malicious, url: `https://osv.dev/vulnerability/${encodeURIComponent(rec.id)}`
      });
    }
  }
  return {advisories, skipped};
}

/** CISA KEV catalogue JSON: returns the set of CVE ids. */
export function kevIds(json) {
  if (!Array.isArray(json?.vulnerabilities)) throw new Error('KEV file must contain a vulnerabilities array');
  return new Set(json.vulnerabilities.map(v => v.cveID).filter(id => typeof id === 'string'));
}

/** endoflife.date product JSON (an array of cycles) to bundle eol rows. */
export function endoflifeToRows(product, json) {
  if (!Array.isArray(json)) throw new Error(`endoflife.date data for ${product} must be an array`);
  return json.filter(c => c && c.cycle !== undefined).map(c => ({product, cycle: String(c.cycle), eol: typeof c.eol === 'string' ? c.eol : false, latest: typeof c.latest === 'string' ? c.latest : null}));
}

/** Combine a base bundle with new material. Advisories are keyed by id+package; later input wins. */
export function mergeIntoBundle(base, {advisories = [], kev = null, eol = [], sources = [], generatedAt}) {
  const map = new Map(base.advisories.map(a => [`${a.id}|${a.ecosystem}|${a.package}`, a]));
  for (const a of advisories) map.set(`${a.id}|${a.ecosystem}|${a.package}`, a);
  const merged = [...map.values()].map(a => (kev && [a.id, ...(a.aliases ?? [])].some(x => kev.has(x)) ? {...a, kev: true, severity: severityRank(a.severity) < severityRank('high') ? 'high' : a.severity} : a));
  const eolMap = new Map(base.eol.map(e => [`${e.product}|${e.cycle}`, e]));
  for (const e of eol) eolMap.set(`${e.product}|${e.cycle}`, e);
  const {seal, ...rest} = base;
  return {...rest, generatedAt, advisories: merged.sort((x, y) => (x.id < y.id ? -1 : 1)), eol: [...eolMap.values()], sources: [...base.sources, ...sources], coverage: base.coverage === 'seed' ? 'partial' : base.coverage};
}

/** Only an explicit `intel update` calls this. https only; loopback http is allowed so tests need no certificate. */
export async function fetchBundleText(source, {maxBytes = MAX_BUNDLE_BYTES, timeoutMs = 20000} = {}) {
  let url;
  try { url = new URL(source); } catch { url = null; }
  if (!url || !['http:', 'https:'].includes(url.protocol)) return (await readFile(source)).toString('utf8');
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !loopback) throw new Error('Intel updates must use https');
  if (url.username || url.password) throw new Error('Intel update URL must not contain credentials');
  const res = await fetch(url, {redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: {accept: 'application/json'}});
  if (!res.ok) throw new Error(`Intel update failed: HTTP ${res.status}`);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new Error('Intel update is larger than the allowed size');
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > maxBytes) throw new Error('Intel update is larger than the allowed size');
  return body.toString('utf8');
}
