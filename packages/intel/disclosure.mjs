// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Responsible-disclosure assistant. It writes a private report draft to a file you choose. It never sends
// anything, never opens an issue or pull request, and never copies a secret value into the draft.
import {readFile} from 'node:fs/promises';
import {checkSeal, parsedJSON, safeText} from '../core/util.mjs';
import {assertSchema} from '../core/schema.mjs';
import {VERSION} from '../core/version.mjs';

const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;

export async function readIntelReport(file) {
  const report = parsedJSON((await readFile(file, 'utf8')), 'Intel report');
  assertSchema(report);
  if (report.kind !== 'contribsutra.intel') throw new Error('--report must be a contribsutra.intel report');
  if (!checkSeal(report)) throw new Error('Report seal does not match; refusing to build a disclosure from an altered file');
  return report;
}

export function findFinding(report, selector) {
  const all = [...report.findings];
  const hit = all.find(f => f.fingerprint === selector) ?? (all.filter(f => f.id === selector).length === 1 ? all.find(f => f.id === selector) : null);
  if (!hit) {
    const ambiguous = all.filter(f => f.id === selector).length > 1;
    throw new Error(ambiguous ? `Several findings share the id ${selector}; use a fingerprint` : `No finding matches ${safeText(selector, 40)}; pass a fingerprint or a unique id from the report`);
  }
  return hit;
}

export function disclosureDraft(report, finding, {repo = null, own = false} = {}) {
  if (repo !== null && !REPO.test(repo)) throw new Error('--repo must look like owner/name');
  const isSecret = finding.area === 'secrets';
  const where = repo ? `https://github.com/${repo}/security/advisories/new` : null;
  const lines = [
    `# Private security report draft`, '',
    `Created with ContribSutra AI ${VERSION}. Nothing was sent. Review every line, then send it yourself through a private channel.`, '',
    '## Where to send it', '',
    where ? `- GitHub private vulnerability reporting: ${where}` : '- Read the project\'s SECURITY.md and use the private channel it names.',
    '- If there is no private channel, ask a maintainer for one without describing the problem. Do not open a public issue or pull request.', '',
    '## What I found', '',
    `- Type: ${safeText(finding.title, 200)}`,
    `- Where: ${safeText(finding.path, 240)}${finding.line ? `:${finding.line}` : ''}`,
    `- Severity (tool estimate, not confirmed): ${finding.severity}`,
    `- How it was found: static scan of the files with ContribSutra AI ${VERSION}, intel dated ${report.intel.generatedAt.slice(0, 10)}`,
    `- Confidence: ${finding.confidence}`, '',
    '## Evidence', '',
    isSecret ? '- The secret value is deliberately not in this draft. The maintainer can see it at the location above.' : `- ${safeText(finding.evidence || 'See the location above.', 200)}`, '',
    '## What I did not do', '',
    '- I did not test the finding against any live system.',
    isSecret ? '- I did not use, test or copy the credential.' : '- I did not exploit it or access data that is not mine.',
    '- I have not shared this anywhere public.', '',
    '## Suggested fix', '', `- ${safeText(finding.remediation || 'Fix and release a patched version.', 300)}`, ''
  ];
  if (isSecret) {
    lines.push('## About the key', '');
    lines.push(own
      ? '- You said this key is yours: revoke it now, then rotate it. Removing the line is not enough if it was ever pushed.'
      : '- It is not yours. Do not try it. Tell the maintainer privately so they can revoke it; they are the only ones who can.');
    lines.push('');
  }
  lines.push('## Before you send', '', '- Re-read it for anything personal or any secret value.', '- Give the maintainers time to respond before you say anything in public.', '- Follow the project\'s disclosure policy if it has one.', '');
  return lines.join('\n');
}
