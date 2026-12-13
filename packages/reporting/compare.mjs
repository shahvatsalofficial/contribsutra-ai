// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const MAX_FINDINGS = 5000;
const MAX_ID = 120;

function idsOf(report, label) {
  const list = Array.isArray(report.findings) ? report.findings : [];
  if (list.length > MAX_FINDINGS) throw new RangeError(`${label} findings exceed ${MAX_FINDINGS}`);
  const ids = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
    const id = item.id.trim();
    if (!id) continue;
    if (id.length > MAX_ID) throw new RangeError('finding id too long');
    ids.push(id);
  }
  return ids;
}

function verdictOf(report) {
  return typeof report.verdict === 'string' ? report.verdict : null;
}

function assuranceOf(report) {
  const value = report.assurance;
  if (!value || typeof value !== 'object') return null;
  const pick = key => Number.isInteger(value[key]) ? value[key] : null;
  return {passed: pick('passed'), failed: pick('failed'), skipped: pick('skipped'), total: pick('total')};
}

export function compareReports(older, newer) {
  if (!older || typeof older !== 'object' || Array.isArray(older)) throw new TypeError('older report must be an object');
  if (!newer || typeof newer !== 'object' || Array.isArray(newer)) throw new TypeError('newer report must be an object');
  const oldIds = new Set(idsOf(older, 'older'));
  const newIds = new Set(idsOf(newer, 'newer'));
  const olderVerdict = verdictOf(older);
  const newerVerdict = verdictOf(newer);
  return {
    olderVerdict,
    newerVerdict,
    verdictChanged: olderVerdict !== newerVerdict,
    added: [...newIds].filter(id => !oldIds.has(id)),
    removed: [...oldIds].filter(id => !newIds.has(id)),
    unchanged: [...newIds].filter(id => oldIds.has(id)),
    olderAssurance: assuranceOf(older),
    newerAssurance: assuranceOf(newer)
  };
}

export function renderCompareMarkdown(diff) {
  const line = side => side ? `${side.passed} passed, ${side.failed} failed, ${side.skipped} skipped of ${side.total}` : 'not recorded';
  const list = (title, ids) => ids.length ? [`### ${title}`, '', ...ids.map(id => `- ${id}`), ''] : [`### ${title}`, '', 'None.', ''];
  return [
    '# What changed between two reports',
    '',
    `Older verdict: ${diff.olderVerdict ?? 'none'}`,
    `Newer verdict: ${diff.newerVerdict ?? 'none'}`,
    `Verdict changed: ${diff.verdictChanged ? 'yes' : 'no'}`,
    '',
    `Older checks: ${line(diff.olderAssurance)}`,
    `Newer checks: ${line(diff.newerAssurance)}`,
    '',
    ...list('Added finding ids', diff.added),
    ...list('Removed finding ids', diff.removed),
    'This comparison matches finding ids and the verdict. It is not a certification.',
    ''
  ].join('\n');
}
