// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {renderWeeklyIssue, shouldTrackWeekly, upsertWeeklyIssue, WEEKLY_TITLE} from '../packages/unique/weekly.mjs';

const decision = shouldTrackWeekly({
  track: process.env.CS_TRACK,
  isFork: process.env.CS_IS_FORK,
  token: process.env.GITHUB_TOKEN
});
if (!decision.track) {
  console.log(`Weekly issue was not opened (${decision.reason}).`);
  process.exit(0);
}
const body = renderWeeklyIssue({
  summary: process.env.CS_SUMMARY || '',
  verdict: process.env.CS_VERDICT || 'unknown',
  findingCount: process.env.CS_FINDING_COUNT || '0'
});
const result = await upsertWeeklyIssue({
  request: fetch,
  apiBase: process.env.CS_API_URL || 'https://api.github.com',
  repository: process.env.GITHUB_REPOSITORY || '',
  token: process.env.GITHUB_TOKEN,
  title: WEEKLY_TITLE,
  body
});
if (result.opened) console.log(result.updated ? 'Weekly issue updated.' : 'Weekly issue created.');
else console.log(`Weekly issue was not opened (${result.reason}).`);
process.exit(0);
