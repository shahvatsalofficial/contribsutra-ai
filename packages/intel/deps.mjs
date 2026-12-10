// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Dependency and lockfile risk. Reads lockfiles as text. Never installs, resolves or runs anything.
import {createHash} from 'node:crypto';
import path from 'node:path';
import {finding} from './common.mjs';
import {inRange, parseVersion} from './versions.mjs';

const normName = (eco, name) => (eco === 'PyPI' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name);
const LOCKS = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|requirements[\w.-]*\.txt|poetry\.lock|Pipfile\.lock|Cargo\.lock|go\.mod|Gemfile\.lock|composer\.lock)$/;
const MAX_LOCKFILES = 50;

function jsonOrNull(text) { try { return JSON.parse(text); } catch { return null; } }

const PARSERS = {
  'package-lock.json'(text) { return npmLock(text); },
  'npm-shrinkwrap.json'(text) { return npmLock(text); },
  'yarn.lock'(text) {
    const out = []; let names = null;
    for (const line of text.split(/\r?\n/)) {
      if (line && !/^\s/.test(line) && !line.startsWith('#') && line.endsWith(':')) {
        names = line.slice(0, -1).split(',').map(s => s.trim().replace(/^"|"$/g, '')).map(s => s.slice(0, s.lastIndexOf('@'))).filter(Boolean);
      } else if (names) {
        const v = /^\s+version:?\s+"?([^"\s]+)"?\s*$/.exec(line);
        if (v) { for (const n of new Set(names)) out.push({ecosystem: 'npm', name: n, version: v[1]}); names = null; }
      }
    }
    return {components: out};
  },
  'pnpm-lock.yaml'(text) {
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      const a = /^ {2}['"]?\/?((?:@[^/@\s'"]+\/)?[^@\s'"/]+)@(\d[^:('"\s]*)/.exec(line) || /^ {2}\/((?:@[^/\s]+\/)?[^/\s]+)\/(\d[^:_\s]*)/.exec(line);
      if (a) out.push({ecosystem: 'npm', name: a[1], version: a[2]});
    }
    return {components: out};
  },
  'poetry.lock'(text) { return {components: toml(text, 'PyPI')}; },
  'Cargo.lock'(text) { return {components: toml(text, 'crates.io')}; },
  'Pipfile.lock'(text) {
    const j = jsonOrNull(text);
    if (!j) return {error: 'not valid JSON'};
    const out = [];
    for (const group of ['default', 'develop']) for (const [name, v] of Object.entries(j[group] ?? {})) if (typeof v?.version === 'string') out.push({ecosystem: 'PyPI', name, version: v.version.replace(/^==/, ''), dev: group === 'develop'});
    return {components: out};
  },
  'go.mod'(text) {
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*(?:require\s+)?([A-Za-z0-9.-]+\.[A-Za-z]{2,}\/[^\s]+)\s+v(\d[^\s]*)/.exec(line);
      if (m) out.push({ecosystem: 'Go', name: m[1], version: m[2]});
    }
    return {components: out};
  },
  'Gemfile.lock'(text) {
    const out = [];
    for (const line of text.split(/\r?\n/)) { const m = /^ {4}([A-Za-z0-9_.-]+) \((\d[^)]*)\)$/.exec(line); if (m) out.push({ecosystem: 'RubyGems', name: m[1], version: m[2]}); }
    return {components: out};
  },
  'composer.lock'(text) {
    const j = jsonOrNull(text);
    if (!j) return {error: 'not valid JSON'};
    const out = [];
    for (const [group, dev] of [['packages', false], ['packages-dev', true]]) for (const p of j[group] ?? []) if (typeof p?.name === 'string' && typeof p?.version === 'string') out.push({ecosystem: 'Packagist', name: p.name, version: p.version.replace(/^v/, ''), license: Array.isArray(p.license) ? p.license.join(' OR ') : null, dev});
    return {components: out};
  }
};

function npmLock(text) {
  const j = jsonOrNull(text);
  if (!j || typeof j !== 'object') return {error: 'not valid JSON'};
  const out = [];
  if (j.packages && typeof j.packages === 'object') {
    for (const [key, v] of Object.entries(j.packages)) {
      if (!key || !v || v.link || typeof v.version !== 'string') continue;
      out.push({ecosystem: 'npm', name: v.name || key.split('node_modules/').pop(), version: v.version, license: typeof v.license === 'string' ? v.license : null, installScript: Boolean(v.hasInstallScript), dev: Boolean(v.dev)});
    }
  } else {
    const walk = deps => { for (const [name, v] of Object.entries(deps ?? {})) { if (typeof v?.version === 'string') out.push({ecosystem: 'npm', name, version: v.version, dev: Boolean(v.dev)}); walk(v?.dependencies); } };
    walk(j.dependencies);
  }
  return {components: out};
}

function toml(text, ecosystem) {
  const out = []; let cur = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^\[\[package\]\]/.test(line)) { cur = {ecosystem}; out.push(cur); continue; }
    if (/^\[/.test(line)) { cur = null; continue; }
    const m = /^(name|version)\s*=\s*"([^"]+)"/.exec(line);
    if (cur && m) cur[m[1]] = m[2];
  }
  return out.filter(c => c.name && c.version);
}

function requirements(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z0-9][A-Za-z0-9_.-]*)(?:\[[^\]]*\])?\s*==\s*(\d[^\s;#,]*)/.exec(line);
    if (m) out.push({ecosystem: 'PyPI', name: m[1], version: m[2]});
  }
  return out;
}

/** Collect resolved components from every supported lockfile found under the repository. */
export async function collectComponents(ctx) {
  const lockfiles = ctx.match(LOCKS).slice(0, MAX_LOCKFILES);
  const components = [], problems = [];
  for (const rel of lockfiles) {
    const file = await ctx.read(rel);
    if (!file) continue;
    const base = path.posix.basename(rel);
    const parsed = /^requirements/.test(base) ? {components: requirements(file.text)} : PARSERS[base](file.text);
    if (parsed.error) { problems.push({path: rel, reason: parsed.error}); continue; }
    for (const c of parsed.components) components.push({...c, source: rel});
  }
  return {components, lockfiles, problems};
}

function distance1(a, b) {
  if (a === b) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one substitution
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // one swap
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(0, i) + long.slice(i + 1) === short; // one insertion or deletion
}

/** Direct dependency names declared in package.json and requirements files. */
async function declaredNames(ctx) {
  const out = [];
  for (const rel of ctx.match(/(^|\/)package\.json$/).slice(0, 20)) {
    const f = await ctx.read(rel);
    const pkg = f && jsonOrNull(f.text);
    if (!pkg || typeof pkg !== 'object') continue;
    for (const key of ['dependencies', 'devDependencies', 'optionalDependencies']) for (const name of Object.keys(pkg[key] ?? {})) out.push({ecosystem: 'npm', name, path: rel});
  }
  for (const rel of ctx.match(/(^|\/)requirements[\w.-]*\.txt$/).slice(0, 20)) {
    const f = await ctx.read(rel);
    if (f) for (const line of f.text.split(/\r?\n/)) { const m = /^\s*([A-Za-z0-9][A-Za-z0-9_.-]*)/.exec(line); if (m) out.push({ecosystem: 'PyPI', name: m[1], path: rel}); }
  }
  return out;
}

export function typosquatFindings(declared, popular) {
  const out = [];
  for (const {ecosystem, name, path: where} of declared) {
    const n = normName(ecosystem, name).replace(/^@[^/]+\//, '');
    const list = popular.find(p => p.ecosystem === ecosystem)?.names ?? [];
    if (n.length < 5 || list.includes(n)) continue;
    const near = list.find(p => distance1(n, p));
    if (near) out.push(finding({id: 'TYPOSQUAT_SUSPECT', area: 'dependencies', severity: 'medium', title: `Dependency ${name} is one character away from the popular package ${near}`, path: where, evidence: `${name} vs ${near}`, remediation: `Check the spelling and the package owner before installing. Do not install it blindly.`, confidence: 'heuristic', key: `${ecosystem}:${name}`}));
  }
  return out;
}

const COPYLEFT = /\b(?:AGPL|GPL|SSPL|BUSL|CC-BY-NC|Commons-Clause)\b/i;

export function licenceSummary(components) {
  const withLicence = components.filter(c => c.license);
  const counts = {};
  for (const c of withLicence) counts[c.license] = (counts[c.license] ?? 0) + 1;
  const review = withLicence.filter(c => COPYLEFT.test(c.license) && !/\bLGPL\b/i.test(c.license));
  return {known: withLicence.length, unknown: components.length - withLicence.length, counts, review: review.slice(0, 50).map(c => ({name: c.name, version: c.version, license: c.license, source: c.source}))};
}

function cycloneDx(components, {asOf, name}) {
  const unique = new Map();
  for (const c of components) unique.set(`${c.ecosystem}|${c.name}|${c.version}`, c);
  const list = [...unique.values()].sort((a, b) => (`${a.ecosystem}${a.name}${a.version}` < `${b.ecosystem}${b.name}${b.version}` ? -1 : 1));
  const purlType = {npm: 'npm', PyPI: 'pypi', 'crates.io': 'cargo', Go: 'golang', RubyGems: 'gem', Packagist: 'composer', Maven: 'maven', NuGet: 'nuget'};
  const purl = c => {
    const encode = s => encodeURIComponent(s).replace(/%2F/g, '/');
    return `pkg:${purlType[c.ecosystem]}/${encode(normName(c.ecosystem, c.name))}@${encodeURIComponent(c.version)}`;
  };
  const digest = createHash('sha256').update(JSON.stringify(list.map(purl))).digest('hex');
  const serial = `urn:uuid:${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', serialNumber: serial, version: 1,
    metadata: {timestamp: new Date(asOf).toISOString(), tools: {components: [{type: 'application', name: 'ContribSutra AI', author: 'Vatsal Shah'}]}, component: {type: 'application', name: name || 'repository'}},
    components: list.map(c => ({type: 'library', 'bom-ref': purl(c), name: c.name, version: c.version, purl: purl(c), ...(c.license ? {licenses: [{expression: c.license}]} : {})}))
  };
}

export async function analyzeDependencies(ctx, intel, {asOf}) {
  const {bundle} = intel;
  const {components, lockfiles, problems} = await collectComponents(ctx);
  const findings = [];
  const date = bundle.generatedAt.slice(0, 10);
  const index = new Map();
  for (const a of bundle.advisories) {
    const key = `${a.ecosystem}|${normName(a.ecosystem, a.package)}`;
    (index.get(key) ?? index.set(key, []).get(key)).push(a);
  }
  const seen = new Set();
  let unparsable = 0;
  for (const c of components) {
    if (!parseVersion(c.version)) { unparsable++; continue; }
    for (const a of index.get(`${c.ecosystem}|${normName(c.ecosystem, c.name)}`) ?? []) {
      if (!a.ranges.some(r => inRange(c.version, r))) continue;
      const dedupe = `${a.id}|${c.name}|${c.version}|${c.source}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const flags = [a.malicious ? 'known malicious' : null, a.kev ? 'CISA KEV: exploited in the wild' : null, a.epss !== null ? `EPSS ${a.epss}` : null].filter(Boolean).join(', ');
      const fixes = a.ranges.map(r => r.fixed).filter(Boolean);
      findings.push(finding({
        id: a.malicious ? 'MALICIOUS_PACKAGE' : 'KNOWN_VULNERABILITY', area: 'dependencies',
        severity: a.malicious || a.kev ? (a.severity === 'critical' ? 'critical' : 'high') : a.severity,
        title: `${c.name}@${c.version}: ${a.id} ${a.summary}`, path: c.source, evidence: `${c.ecosystem} ${c.name} ${c.version}${flags ? ` (${flags})` : ''}`,
        remediation: a.malicious ? 'Do not install or run this version. Pin a clean release and rotate any secret that was on a machine that ran it.' : fixes.length ? `Upgrade to ${fixes.join(' or ')} or later in the matching series, after the maintainers agree.` : 'No fixed version is listed in this intel. Check the advisory.',
        confidence: 'exact', key: `${a.id}|${c.name}|${c.version}`,
        intel: {source: a.url, bundleDate: date}
      }));
    }
    if (c.installScript) findings.push(finding({id: 'INSTALL_SCRIPT_PACKAGE', area: 'dependencies', severity: 'info', title: `${c.name}@${c.version} runs an install script when you npm install`, path: c.source, evidence: `hasInstallScript for ${c.name}`, remediation: 'Install with --ignore-scripts first when you only need to read or test the code.', confidence: 'exact', key: `${c.name}@${c.version}`}));
  }
  for (const p of problems) findings.push(finding({id: 'LOCKFILE_UNPARSABLE', area: 'dependencies', severity: 'low', title: `Lockfile could not be read: ${p.reason}`, path: p.path, remediation: 'Dependencies in this file were not checked.', confidence: 'exact', key: p.path}));
  const declared = await declaredNames(ctx);
  findings.push(...typosquatFindings(declared, bundle.popular));
  const hasManifest = ctx.match(/(^|\/)(package\.json|pyproject\.toml|Cargo\.toml|Gemfile|composer\.json)$/).length > 0;
  if (hasManifest && !lockfiles.length) findings.push(finding({id: 'NO_LOCKFILE', area: 'dependencies', severity: 'info', title: 'Dependency manifest found but no lockfile: exact versions are unknown, so advisories cannot be matched', path: '', remediation: 'Ask the maintainers whether a lockfile exists. This tool does not resolve versions or install anything.', confidence: 'exact', key: 'none'}));
  const licences = licenceSummary(components);
  for (const r of licences.review) findings.push(finding({id: 'LICENCE_REVIEW', area: 'dependencies', severity: 'low', title: `${r.name}@${r.version} is ${r.license}: check it fits this project's licence`, path: r.source, evidence: r.license, remediation: 'Licence fit is a legal question. Ask the maintainers; this is not legal advice.', confidence: 'exact', key: `${r.name}@${r.version}`}));
  return {
    findings,
    data: {count: new Set(components.map(c => `${c.ecosystem}|${c.name}|${c.version}`)).size, ecosystems: [...new Set(components.map(c => c.ecosystem))].sort(), lockfiles, unparsableVersions: unparsable, licences},
    sbom: () => cycloneDx(components, {asOf, name: path.basename(ctx.root)})
  };
}
