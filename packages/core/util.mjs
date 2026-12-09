// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {createHash, createPrivateKey, createPublicKey, sign, verify} from 'node:crypto';
import {open, lstat, realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {redactTokens, URL_SCHEMES} from './tokens.mjs';

export function sha256(value) { return createHash('sha256').update(value).digest('hex'); }

// Heuristic redaction. It reduces accidental leakage; it cannot prove that no sensitive text remains.
export function sanitize(value) {
  if (typeof value !== 'string') return value;
  let out = value.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[REDACTED_PRIVATE_KEY]');
  out = out.replace(new RegExp(`\\b((?:${URL_SCHEMES.join('|')}):\\/\\/)([^/\\s:@]+):([^@\\s/]+)@`, 'gi'), '$1$2:[REDACTED]@');
  out = redactTokens(out);
  out = out.replace(/((?:password|passwd|api[_-]?key|auth[_-]?token|access[_-]?token|secret|aws_secret_access_key|accountkey|private_key_id)\s*[:=]\s*)(?:"[^"]+"|'[^']+'|[^\s,;]+)/gi, '$1[REDACTED]');
  // git@host:path is an SCP remote, not an email address.
  out = out.replace(/\b(?!git@)([\w.+-]+)@[\w.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]');
  return out;
}
export function safeText(value, max = 180) {
  return sanitize(String(value ?? '').replace(/[\x00-\x1f\x7f\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max));
}
export async function existingRoot(root) {
  const resolved = path.resolve(root);
  let st;
  try { st = await lstat(resolved); } catch (e) { if (e.code === 'ENOENT') throw new Error(`Target repository not found: ${path.basename(resolved)}`); throw e; }
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Target repository must be a real directory');
  return resolved;
}
// Read one file below root. Returns null when absent, a symlink, or outside the real root.
export async function within(root, relative, maxBytes = 256 * 1024, {truncate = false} = {}) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).some(x => x === '..')) throw new Error('Unsafe source path');
  const target = path.resolve(root, relative);
  if (target !== root && !target.startsWith(root + path.sep)) throw new Error('Unsafe source path');
  const realRoot = await realpath(root);
  // Open first, then check what was opened, and read through the same handle: the path cannot be swapped between
  // check and read. O_NOFOLLOW and O_NONBLOCK exist on POSIX only; the identity check below covers Windows.
  let handle;
  try { handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)); }
  catch (e) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'EISDIR'].includes(e.code)) return null;
    throw e;
  }
  try {
    const opened = await handle.stat({bigint: true});
    const named = await lstat(target, {bigint: true});
    if (named.isSymbolicLink() || !opened.isFile() || named.ino !== opened.ino || named.dev !== opened.dev) return null;
    const actual = await realpath(target);
    if (!actual.startsWith(realRoot + path.sep)) return null;
    // Read at most one byte past the cap, so a file that grows after the check is still refused.
    const buffer = Buffer.alloc(maxBytes + 1);
    let size = 0;
    while (size < buffer.length) {
      const {bytesRead} = await handle.read(buffer, size, buffer.length - size, size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    if (size > maxBytes) {
      if (!truncate) throw new Error(`Source file too large: ${relative}`);
      const head = Buffer.from(buffer.subarray(0, maxBytes));
      return {relative, content: head, hash: sha256(head), size: maxBytes, truncated: true};
    }
    const content = Buffer.from(buffer.subarray(0, size));
    return {relative, content, hash: sha256(content), size};
  } finally { await handle.close(); }
}
export function parsedJSON(value, context = 'Input') { try { return JSON.parse(value); } catch { throw new Error(`${context} must contain valid JSON`); } }
function canonicalize(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('Report contains a non-finite number'); return JSON.stringify(value); }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  return 'null';
}
export function reportSeal(data) {
  const {seal, ...rest} = data;
  return {...rest, seal: {method: 'RFC8785-JCS-SHA-256', hash: sha256(canonicalize(rest))}};
}
export function checkSeal(report, expectedPublicKey) {
  if (!report?.seal?.hash) return false;
  const rest = Object.fromEntries(Object.entries(report).filter(([k]) => k !== 'seal'));
  const hashOk = report.seal.method === 'SHA-256 JSON serialization'
    ? report.seal.hash === sha256(JSON.stringify(rest))
    : report.seal.hash === sha256(canonicalize(rest));
  if (!hashOk) return false;
  const sig = report.seal.signature;
  if (!sig && !expectedPublicKey) return true;
  if (!sig || sig.algorithm !== 'Ed25519' || !sig.value) return false;
  try {
    return verify(null, Buffer.from(report.seal.hash, 'hex'), expectedPublicKey || sig.publicKey, Buffer.from(sig.value, 'base64'));
  } catch { return false; }
}
// Signs the seal hash. The private key is never stored in the report. An embedded
// public key can be swapped together with the signature, so authorship holds only
// when the verifier passes the public key they already trust.
export function signReport(report, privateKeyPem) {
  if (!checkSeal(report)) throw new Error('Refusing to sign a report whose seal does not match');
  if (report.seal.signature) throw new Error('Report is already signed');
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Signing key must be Ed25519');
  const value = sign(null, Buffer.from(report.seal.hash, 'hex'), key).toString('base64');
  const publicKey = createPublicKey(key).export({type: 'spki', format: 'pem'});
  return {...report, seal: {...report.seal, signature: {algorithm: 'Ed25519', publicKey, value}}};
}
export function enforceOutputOutside(root, output) {
  const p = path.resolve(output); const r = path.resolve(root);
  if (p === r || p.startsWith(r + path.sep)) throw new Error('Report output must be outside the inspected repository; use a separate reports directory');
  return p;
}
export function markdownSafe(v) {
  // HTML-escape first so a title cannot contain a raw tag, then escape Markdown syntax.
  return safeText(v, 240)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[[\]()*_#!\\`|]/g, ch => `\\${ch}`);
}
// 1-based line number of the first match of `re` in `text`, or 1 when absent.
export function lineOf(text, re) {
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return i + 1;
  return 1;
}
export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, x => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[x]));
