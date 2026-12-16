// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {sha256} from '../core/util.mjs';

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

export function recordedNow(asOf, epoch = process.env.SOURCE_DATE_EPOCH) {
  if (asOf) {
    if (!ISO.test(asOf)) throw new Error('--as-of must be UTC ISO-8601');
    return asOf;
  }
  if (epoch != null && epoch !== '') {
    if (!/^\d{1,12}$/.test(String(epoch))) throw new Error('SOURCE_DATE_EPOCH is not a unix second');
    return new Date(Number(epoch) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  }
  return new Date().toISOString();
}

export function lineEndingHashes(text) {
  const raw = String(text ?? '');
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return {raw: sha256(Buffer.from(raw)), normalized: sha256(Buffer.from(normalized))};
}

export function reproBody(report) {
  return {
    kind: report?.kind || '',
    recordedAt: report?.recordedAt || '',
    verdict: report?.verdict || '',
    findings: (report?.findings || []).map(item => item.id).sort()
  };
}

export function reproHash(report) {
  return sha256(Buffer.from(JSON.stringify(reproBody(report))));
}
