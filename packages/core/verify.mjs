// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile} from 'node:fs/promises';
import {existingRoot, within, parsedJSON, checkSeal} from './util.mjs';
import {schemaFailure} from './schema.mjs';

export async function verifyReport(report, root, {publicKey} = {}) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) throw new Error('Report must be a JSON object');
  const schemaMessage = schemaFailure(report);
  const intact = checkSeal(report, publicKey);
  const findings = [];
  let sourceChecked = false;
  if (report.kind === 'contribsutra.repository-scan' && root) {
    const r = await existingRoot(root); sourceChecked = true;
    for (const item of report.artifacts || []) {
      let source = null;
      try { source = await within(r, item.path); } catch { source = null; }
      findings.push({path: item.path, status: source?.hash === item.sha256 ? 'MATCH' : 'STALE_OR_MISSING'});
    }
  }
  return {
    kind: report.kind ?? 'unknown', integrity: intact ? 'MATCH' : 'MISMATCH',
    sourceChecks: findings, sourceChecked,
    verified: intact && !schemaMessage && findings.every(f => f.status === 'MATCH'),
    signature: report.seal?.signature ? (publicKey ? (intact ? 'MATCH' : 'MISMATCH') : 'UNCHECKED') : 'UNSIGNED',
    note: schemaMessage || (report.seal?.signature
      ? (publicKey
        ? 'Ed25519 was checked against the public key you supplied. A match covers this file only.'
        : 'This report has an Ed25519 signature. Authorship is not proven until you pass the public key you trust. A key inside the file can be replaced together with the signature.')
      : 'A SHA-256 seal detects accidental change; it is not a signature and does not prove who made the report.')
  };
}
export async function readReport(file) {
  const content = await readFile(file);
  if (content.length > 8 * 1024 * 1024) throw new Error('Report too large');
  return parsedJSON(content.toString('utf8'), 'Report');
}
