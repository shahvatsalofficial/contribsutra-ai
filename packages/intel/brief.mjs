// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Breach and change brief: what is new for this stack since the last intel report you kept.
import {readFile} from 'node:fs/promises';
import {reportSeal, checkSeal, parsedJSON} from '../core/util.mjs';
import {assertSchema} from '../core/schema.mjs';
import {severityRank} from './common.mjs';
import {runIntel, summarize} from './index.mjs';

const MAX_PREVIOUS = 16 * 1024 * 1024;
const brief = f => ({fingerprint: f.fingerprint, id: f.id, severity: f.severity, title: f.title, path: f.path, area: f.area});

export async function readPreviousReport(file) {
  let buffer;
  try { buffer = await readFile(file); } catch (e) { if (e.code === 'ENOENT') throw new Error('Previous report not found'); throw e; }
  if (buffer.length > MAX_PREVIOUS) throw new Error('Previous report is larger than 16 MiB');
  const report = parsedJSON(buffer.toString('utf8'), 'Previous report');
  assertSchema(report);
  if (report.kind !== 'contribsutra.intel') throw new Error('Previous report must be a contribsutra.intel report');
  if (!checkSeal(report)) throw new Error('Previous report seal does not match; refusing to compare against an altered file');
  return report;
}

/** Compare a fresh scan with a previous report. Suppressed findings are compared too, so an ignore never hides a change. */
export function compareReports(previous, current) {
  const before = new Map([...previous.findings, ...previous.suppressed].map(f => [f.fingerprint, f]));
  const now = new Map([...current.findings, ...current.suppressed].map(f => [f.fingerprint, f]));
  const added = [], resolved = [], worse = [];
  for (const [fp, f] of now) {
    const old = before.get(fp);
    if (!old) added.push(f);
    else if (severityRank(f.severity) > severityRank(old.severity)) worse.push({...brief(f), was: old.severity});
  }
  for (const [fp, f] of before) if (!now.has(fp)) resolved.push(f);
  const order = (a, b) => severityRank(b.severity) - severityRank(a.severity) || (a.id < b.id ? -1 : 1);
  return {
    previous: {sealHash: previous.seal.hash, asOf: previous.asOf, bundleGeneratedAt: previous.intel.generatedAt},
    current: {bundleGeneratedAt: current.intel.generatedAt},
    intelNewerByDays: Math.max(0, Math.round((new Date(current.intel.generatedAt) - new Date(previous.intel.generatedAt)) / 86400000)),
    new: added.sort(order).map(brief), resolved: resolved.sort(order).map(brief), worse, unchanged: now.size - added.length - worse.length,
    headline: added.length ? `${added.length} new finding${added.length === 1 ? '' : 's'} since ${previous.asOf.slice(0, 10)}${added.some(f => severityRank(f.severity) >= severityRank('high')) ? ', including high or critical' : ''}` : `Nothing new since ${previous.asOf.slice(0, 10)}`
  };
}

export async function runBrief({previousFile, previous: given = null, ...options}) {
  const previous = given ?? await readPreviousReport(previousFile);
  const {report: current} = await runIntel({...options, mode: 'scan'});
  const comparison = compareReports(previous, current);
  const {seal, ...rest} = current;
  const report = reportSeal({...rest, mode: 'brief', brief: comparison, summary: summarize(current.findings, current.suppressed)});
  assertSchema(report);
  return {report, current};
}

/** Re-run the brief on an interval and call onChange only when something new appears. Bounded by maxRuns. */
export async function watchBrief({intervalMs, maxRuns = Infinity, onRun, sleep = ms => new Promise(r => setTimeout(r, ms)), ...options}) {
  if (!Number.isFinite(intervalMs) || intervalMs < 1000 || intervalMs > 86400000) throw new Error('--interval must be 1-86400 seconds');
  let runs = 0, baseline = null, last = null;
  while (runs < maxRuns) {
    const {report, current} = await runBrief({...options, previous: baseline});
    runs++;
    last = report;
    baseline = current;
    onRun(report, runs);
    if (runs >= maxRuns) break;
    await sleep(intervalMs);
  }
  return last;
}
