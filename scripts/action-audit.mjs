// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {appendFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {renderStickyComment, shouldPostSticky, upsertStickyComment} from '../packages/unique/sticky.mjs';

const root = process.env.CS_ACTION_PATH
  ? path.resolve(process.env.CS_ACTION_PATH, '..', '..', '..')
  : process.cwd();

const {runIntel} = await import(pathToFileURL(path.join(root, 'packages', 'intel', 'index.mjs')).href);

const reportRoot = process.env.CS_ROOT || '.';
const {report} = await runIntel({root: reportRoot});
const {toSarif, toJobSummary} = await import(pathToFileURL(path.join(root, 'packages', 'unique', 'bridges.mjs')).href);
const sarifPath = process.env.CS_SARIF_FILE || 'contribsutra-intel.sarif';
writeFileSync(sarifPath, `${JSON.stringify(toSarif(report), null, 2)}\n`, 'utf8');

const decision = shouldPostSticky({
  comment: process.env.CS_COMMENT,
  isFork: process.env.CS_IS_FORK,
  prNumber: process.env.CS_PR_NUMBER,
  token: process.env.GITHUB_TOKEN
});

let note = '';
if (!decision.post) {
  note = `Sticky comment was not posted (${decision.reason}). This job summary is the fallback.\n`;
  console.log(note.trim());
} else {
  const body = renderStickyComment(report, {reportUrl: process.env.CS_REPORT_URL || ''});
  const result = await upsertStickyComment({
    request: fetch,
    apiBase: process.env.CS_API_URL || 'https://api.github.com',
    repository: process.env.CS_REPOSITORY || '',
    prNumber: decision.prNumber,
    token: process.env.GITHUB_TOKEN,
    body
  });
  if (result.posted) console.log(`Sticky comment ${result.updated ? 'updated' : 'created'}.`);
  else {
    note = `Sticky comment was not posted (${result.reason}). This job summary is the fallback.\n`;
    console.log(note.trim());
  }
}

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath) appendFileSync(summaryPath, `${toJobSummary(report)}${note}`, 'utf8');

const order = ['info', 'low', 'medium', 'high', 'critical'];
const failOn = (process.env.CS_FAIL_ON || 'none').toLowerCase();
const threshold = order.indexOf(failOn);
if (threshold >= 0 && report.findings.some(finding => order.indexOf(finding.severity) >= threshold)) {
  console.error(`ContribSutra AI found findings at or above severity "${failOn}".`);
  process.exit(1);
}
