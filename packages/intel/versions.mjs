// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Version comparison good enough for advisory ranges. It is not a full semver, PEP 440 or Maven resolver:
// a version it cannot parse never matches (and is counted), so a gap shows up as "not checked", not "safe".

const RELEASE_TAGS = /^(final|release|ga|sp\d*|post\d*)$/i;

export function parseVersion(input) {
  const s = String(input ?? '').trim().replace(/^[vV=]\s*/, '').split('+')[0];
  const m = /^(\d+(?:\.\d+)*)(.*)$/.exec(s);
  if (!m) return null;
  let pre = m[2].replace(/^[-_.]/, '');
  if (RELEASE_TAGS.test(pre)) pre = '';
  return {core: m[1].split('.').map(Number), pre};
}

/** -1, 0, 1, or null when either side cannot be parsed. */
export function compareVersions(a, b) {
  const pa = parseVersion(a), pb = parseVersion(b);
  if (!pa || !pb) return null;
  const n = Math.max(pa.core.length, pb.core.length);
  for (let i = 0; i < n; i++) {
    const d = (pa.core[i] ?? 0) - (pb.core[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  if (pa.pre === pb.pre) return 0;
  if (!pa.pre) return 1;
  if (!pb.pre) return -1;
  const c = pa.pre.localeCompare(pb.pre, 'en', {numeric: true});
  return c < 0 ? -1 : c > 0 ? 1 : 0;
}

/** OSV-style range: introduced (inclusive), then fixed (exclusive) or lastAffected (inclusive). */
export function inRange(version, range) {
  if (range.introduced && range.introduced !== '0') {
    const c = compareVersions(version, range.introduced);
    if (c === null || c < 0) return false;
  } else if (!parseVersion(version)) return false;
  if (range.fixed) { const c = compareVersions(version, range.fixed); return c !== null && c < 0; }
  if (range.lastAffected) { const c = compareVersions(version, range.lastAffected); return c !== null && c <= 0; }
  return true;
}

/** Lowest version a declared spec such as ">=18", "^20.1", "~3.10", "20.x" or "3.10.*" allows, or null. */
export function lowerBound(spec) {
  const m = /(\d+(?:\.(?:\d+|x|\*))*)/i.exec(String(spec ?? ''));
  if (!m) return null;
  return m[1].replace(/\.(?:x|\*)/gi, '');
}
