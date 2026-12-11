// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PROGRAMMES = Object.freeze({
  hacktoberfest: Object.freeze({
    id: 'hacktoberfest',
    name: 'Hacktoberfest',
    summary: 'Annual October open-source contribution event celebrating meaningful pull requests to participating repositories.',
    eligibility: [
      'Open to contributors worldwide with a GitHub or GitLab account.',
      'Target repository must opt in via the hacktoberfest topic or maintainers must label the PR hacktoberfest-accepted.',
      'Complete the required number of accepted pull requests within the October event window.',
    ],
    antiSpamRules: [
      'Never submit automated, whitespace-only, or typo-farm pull requests.',
      'Avoid drive-by README edits or unsolicited AI-generated PRs.',
      'Two or more PRs marked spam or invalid can disqualify your registration.',
    ],
    invalidPrRules: [
      'PRs labeled invalid or spam by maintainers do not count.',
      'PRs to repositories without the hacktoberfest topic and without hacktoberfest-accepted are ineligible.',
      'Draft or unmerged PRs without maintainer approval do not count.',
    ],
    typicalTimeline: [
      {phase: 'Registration opens', window: 'Late September'},
      {phase: 'Contribution window', window: 'October 1 - October 31'},
      {phase: 'Review & grace period', window: 'Early November (7-day review window)'},
    ],
    checklist: [
      'Verify repository has the hacktoberfest topic before starting work.',
      'Read CONTRIBUTING.md and claim an open issue before coding.',
      'Include tests and clear reproduction steps in your PR description.',
      'Respond promptly and respectfully to maintainer review feedback.',
    ],
  }),
  gsoc: Object.freeze({
    id: 'gsoc',
    name: 'Google Summer of Code (GSoC)',
    summary: 'Global mentored program pairing open-source contributors with mentoring organizations for 12-22 week coding projects.',
    eligibility: [
      'Must be 18 years or older at registration and eligible to work in your country of residence.',
      'Open to students and open-source beginners (not a prior two-time GSoC contributor).',
      'Must submit a scoped project proposal to an accepted mentoring organization.',
    ],
    antiSpamRules: [
      'Do not mass-submit identical AI-written proposals across organizations.',
      'Engage with mentors in public channels and demonstrate understanding with real small PRs first.',
      'Never plagiarize proposals, code, or design documents.',
    ],
    invalidPrRules: [
      'Trivial or unrequested PRs submitted solely to pad contributor history hurt selection.',
      'PRs that bypass organization style guides, DCO/CLA, or test requirements will be rejected.',
    ],
    typicalTimeline: [
      {phase: 'Mentoring organizations announced', window: 'Late February'},
      {phase: 'Contributor application & proposals', window: 'Mid March - Early April'},
      {phase: 'Community bonding', window: 'May'},
      {phase: 'Coding period & evaluations', window: 'June - August (extended up to November)'},
    ],
    checklist: [
      'Shortlist 1-2 mentoring organizations aligned with your skills.',
      'Complete at least one genuine bug fix or feature PR before submitting a proposal.',
      'Draft a milestone-based proposal with realistic deliverables and seek mentor feedback early.',
      'Confirm time commitment (small, medium, or large project size).',
    ],
  }),
  outreachy: Object.freeze({
    id: 'outreachy',
    name: 'Outreachy',
    summary: 'Paid, remote 3-month open-source and open-science internships supporting people subject to systemic bias and underrepresentation in tech.',
    eligibility: [
      'Open to applicants globally who meet Outreachy initial application eligibility and time-availability rules.',
      'Requires at least 30 hours per week during the 13-week internship period.',
      'Must complete at least one recorded contribution to a participating project during the contribution period.',
    ],
    antiSpamRules: [
      'Focus deeply on 1-2 projects rather than scattering superficial contributions across many projects.',
      'Always document your own understanding; never submit unreviewed AI output as your work.',
      'Respect mentor bandwidth and ask clear, researched questions.',
    ],
    invalidPrRules: [
      'Contributions not recorded in the Outreachy system before the deadline do not count toward final applications.',
      'Low-effort or duplicate PRs on already-claimed tasks are rejected.',
    ],
    typicalTimeline: [
      {phase: 'Initial application (May cohort / Dec cohort)', window: 'Jan-Feb / Aug'},
      {phase: 'Contribution period', window: 'March / September - October'},
      {phase: 'Internships run', window: 'May - August / December - March'},
    ],
    checklist: [
      'Submit the initial eligibility application before the deadline.',
      'Introduce yourself in the project community channel and pick a starter task.',
      'Record every merged or reviewed contribution in the Outreachy portal.',
      'Draft and iterate on your final project timeline with mentors.',
    ],
  }),
  lfx: Object.freeze({
    id: 'lfx',
    name: 'LFX Mentorship',
    summary: 'Linux Foundation mentorship program connecting aspiring open-source developers with CNCF and LF project maintainers across three annual terms.',
    eligibility: [
      'Open to developers meeting the specific mentorship listing prerequisites and availability (full-time or part-time).',
      'Cannot hold overlapping LFX mentorships in the same term.',
      'Must complete the project screening tasks and submit required resume/cover letter via LFX.',
    ],
    antiSpamRules: [
      'Do not spam maintainers with empty PRs or generic AI cover letters.',
      'Follow DCO (`Signed-off-by:`) and CNCF/LF code of conduct strictly.',
      'Tailor your application to specific open issues and project architecture.',
    ],
    invalidPrRules: [
      'PRs missing DCO sign-off or CLA checks fail CI and cannot be merged.',
      'Unsolicited bulk formatting or doc-churn PRs are closed as invalid.',
    ],
    typicalTimeline: [
      {phase: 'Term 1 (Spring)', window: 'Applications Jan-Feb; Mentorship Mar-May'},
      {phase: 'Term 2 (Summer)', window: 'Applications Apr-May; Mentorship Jun-Aug'},
      {phase: 'Term 3 (Fall)', window: 'Applications Jul-Aug; Mentorship Sep-Nov'},
    ],
    checklist: [
      'Configure git commit sign-off (`git commit -s`) for DCO compliance.',
      'Complete any screening issue or assessment listed on the mentorship card.',
      'Read the project governance, ADRs, and CI workflow before opening a PR.',
      'Prepare a clear learning plan and availability schedule for mentors.',
    ],
  }),
});

const PROGRAMME_ALIASES = new Map([
  ['hacktoberfest', 'hacktoberfest'],
  ['gsoc', 'gsoc'],
  ['google-summer-of-code', 'gsoc'],
  ['outreachy', 'outreachy'],
  ['lfx', 'lfx'],
  ['lfx-mentorship', 'lfx'],
]);

const VALID_ENTRY_TYPES = new Set([
  'issue_tried',
  'pr_opened',
  'pr_merged',
  'review_feedback',
  'skill_gained',
]);

const THEME_RECOMMENDATIONS = new Map([
  ['tests', 'Practice writing isolated unit and edge-case tests before opening a PR.'],
  ['testing', 'Practice writing isolated unit and edge-case tests before opening a PR.'],
  ['types', 'Strengthen static typing and boundary validation for public interfaces.'],
  ['docs', 'Document public behavior, edge cases, and migration notes alongside code changes.'],
  ['security', 'Review input validation, path handling, and least-privilege patterns (OWASP/OpenSSF).'],
  ['scope', 'Keep pull requests small, single-purpose, and tied to one issue.'],
  ['git', 'Practice clean commit history, rebasing, and DCO sign-off hygiene.'],
  ['error-handling', 'Handle failure paths explicitly with actionable error messages and tests.'],
  ['performance', 'Profile hot paths and avoid unbounded loops or redundant I/O.'],
  ['accessibility', 'Audit keyboard navigation, ARIA labels, and contrast for UI changes.'],
  ['style', 'Run project linters and formatters locally before pushing commits.'],
]);

export function listProgrammes() {
  return Object.values(PROGRAMMES);
}

export function getProgrammePack(name) {
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw new TypeError('programme name must be a non-empty string');
  }
  const key = PROGRAMME_ALIASES.get(name.trim().toLowerCase());
  if (!key) {
    throw new RangeError(`Unknown programme: ${name}. Available: ${Object.keys(PROGRAMMES).join(', ')}`);
  }
  return PROGRAMMES[key];
}

function resolveCanonical(targetPath) {
  const abs = path.resolve(targetPath);
  try {
    return fs.realpathSync(abs);
  } catch {
    const parent = path.dirname(abs);
    try {
      return path.join(fs.realpathSync(parent), path.basename(abs));
    } catch {
      return abs;
    }
  }
}

export function assertJourneyOutsideRepo(journeyFile, repoRoot) {
  if (typeof journeyFile !== 'string' || journeyFile.trim().length === 0) {
    throw new TypeError('journeyFile must be a non-empty string');
  }
  if (typeof repoRoot !== 'string' || repoRoot.trim().length === 0) {
    throw new TypeError('repoRoot must be a non-empty string');
  }
  const resolvedJourney = resolveCanonical(journeyFile);
  const resolvedRepo = resolveCanonical(repoRoot);

  const cmpJourney = process.platform === 'win32' ? resolvedJourney.toLowerCase() : resolvedJourney;
  const cmpRepo = process.platform === 'win32' ? resolvedRepo.toLowerCase() : resolvedRepo;
  const rel = path.relative(cmpRepo, cmpJourney);

  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
    throw new Error(`Journey file must live outside the inspected repository: ${resolvedJourney} is inside ${resolvedRepo}`);
  }
  return {ok: true, journeyFile: resolvedJourney, repoRoot: resolvedRepo};
}

function hasValidEvidence(entry) {
  const hasUrl = typeof entry?.evidenceUrl === 'string' && /^https?:\/\/\S{3,500}$/i.test(entry.evidenceUrl.trim());
  const hasHash = typeof entry?.evidenceHash === 'string' && /^[a-f0-9]{7,128}$/i.test(entry.evidenceHash.trim());
  return hasUrl || hasHash;
}

function validateStringArray(value, fieldName) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new TypeError(`${fieldName} must be an array of strings`);
  }
  return value.map(item => {
    if (typeof item !== 'string' || item.trim().length === 0 || item.length > 100) {
      throw new TypeError(`${fieldName} items must be non-empty strings (<= 100 chars)`);
    }
    return item.trim();
  });
}

function validateEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new TypeError('entry must be a plain object');
  }
  if (!VALID_ENTRY_TYPES.has(entry.type)) {
    throw new RangeError(`entry.type must be one of: ${[...VALID_ENTRY_TYPES].join(', ')}`);
  }
  if (typeof entry.repo !== 'string' || entry.repo.trim().length === 0 || entry.repo.length > 200) {
    throw new TypeError('entry.repo must be a non-empty string (<= 200 chars)');
  }
  if (typeof entry.ref !== 'string' || entry.ref.trim().length === 0 || entry.ref.length > 200) {
    throw new TypeError('entry.ref must be a non-empty string (<= 200 chars)');
  }
  if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(entry.date.trim()) || Number.isNaN(Date.parse(entry.date))) {
    throw new TypeError('entry.date must be a valid ISO date string (YYYY-MM-DD)');
  }
  if (!hasValidEvidence(entry)) {
    throw new TypeError('entry requires a valid evidenceUrl (http/https) or evidenceHash (hex >= 7 chars)');
  }
  const feedbackThemes = validateStringArray(entry.feedbackThemes, 'feedbackThemes');
  const skills = validateStringArray(entry.skills, 'skills');
  const notes = entry.notes === undefined ? '' : entry.notes;
  if (typeof notes !== 'string' || notes.length > 1000) {
    throw new TypeError('entry.notes must be a string (<= 1000 chars)');
  }

  const normalized = {
    type: entry.type,
    repo: entry.repo.trim(),
    ref: entry.ref.trim(),
    date: entry.date.trim(),
    evidenceUrl: typeof entry.evidenceUrl === 'string' ? entry.evidenceUrl.trim() : null,
    evidenceHash: typeof entry.evidenceHash === 'string' ? entry.evidenceHash.trim() : null,
    feedbackThemes,
    skills,
    notes: notes.trim(),
  };
  const id = crypto
    .createHash('sha256')
    .update(JSON.stringify([normalized.type, normalized.repo, normalized.ref, normalized.date, normalized.evidenceUrl, normalized.evidenceHash]))
    .digest('hex')
    .slice(0, 16);

  return {id, ...normalized};
}

export function loadJourney(filePath) {
  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    throw new TypeError('filePath must be a non-empty string');
  }
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    return {version: 1, entries: []};
  }
  const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.entries)) {
    throw new Error(`Invalid journey file structure: ${resolved}`);
  }
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    entries: raw.entries,
  };
}

export function recordJourneyEntry(filePath, entry, options = {}) {
  if (options && options.repoRoot) {
    assertJourneyOutsideRepo(filePath, options.repoRoot);
  }
  const normalized = validateEntry(entry);
  const journey = loadJourney(filePath);
  journey.entries.push(normalized);

  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), {recursive: true});
  fs.writeFileSync(resolved, `${JSON.stringify(journey, null, 2)}\n`, 'utf8');
  return {entry: normalized, journey};
}

export function summarizeJourney(journey) {
  if (!journey || typeof journey !== 'object' || !Array.isArray(journey.entries)) {
    throw new TypeError('journey must be an object with an entries array');
  }
  const counts = {
    total: 0,
    issuesTried: 0,
    prsOpened: 0,
    prsMerged: 0,
    reviewFeedback: 0,
    skillsGained: 0,
  };
  let unevidencedExcluded = 0;
  const repos = new Set();
  const skills = new Set();
  const themeCounts = new Map();
  const evidencedEntries = [];

  for (const entry of journey.entries) {
    if (!entry || !VALID_ENTRY_TYPES.has(entry.type) || !hasValidEvidence(entry)) {
      unevidencedExcluded += 1;
      continue;
    }
    evidencedEntries.push(entry);
    counts.total += 1;
    if (entry.type === 'issue_tried') counts.issuesTried += 1;
    else if (entry.type === 'pr_opened') counts.prsOpened += 1;
    else if (entry.type === 'pr_merged') counts.prsMerged += 1;
    else if (entry.type === 'review_feedback') counts.reviewFeedback += 1;
    else if (entry.type === 'skill_gained') counts.skillsGained += 1;

    if (typeof entry.repo === 'string' && entry.repo.trim()) repos.add(entry.repo.trim());
    for (const s of Array.isArray(entry.skills) ? entry.skills : []) {
      skills.add(s);
    }
    for (const theme of Array.isArray(entry.feedbackThemes) ? entry.feedbackThemes : []) {
      const key = theme.trim().toLowerCase();
      if (key) themeCounts.set(key, (themeCounts.get(key) || 0) + 1);
    }
  }

  const whatToLearnNext = [...themeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([theme, count]) => ({
      theme,
      count,
      recommendation: THEME_RECOMMENDATIONS.get(theme) || `Focus on improving "${theme}" based on repeated review feedback.`,
    }));

  return {
    counts,
    unevidencedExcluded,
    repos: [...repos].sort(),
    skills: [...skills].sort(),
    whatToLearnNext,
    evidencedEntries,
  };
}

export function exportJourneyProfile(journey, options = {}) {
  const {format = 'both'} = options;
  if (!['both', 'markdown', 'json'].includes(format)) {
    throw new RangeError('format must be one of: both, markdown, json');
  }
  const summary = summarizeJourney(journey);
  const json = {
    honestyNotice: 'Counts include ONLY entries backed by an evidenceUrl or evidenceHash. Unverified items are never fabricated.',
    counts: summary.counts,
    unevidencedExcluded: summary.unevidencedExcluded,
    repos: summary.repos,
    skills: summary.skills,
    evidencedContributions: summary.evidencedEntries.map(e => ({
      type: e.type,
      repo: e.repo,
      ref: e.ref,
      date: e.date,
      evidence: e.evidenceUrl || e.evidenceHash,
    })),
    whatToLearnNext: summary.whatToLearnNext,
  };

  const lines = [
    '# Open-Source Contributor Journey Profile',
    '',
    `> ${json.honestyNotice}`,
    '',
    '## Evidenced Summary',
    `- Evidenced entries: ${summary.counts.total}`,
    `- Merged PRs: ${summary.counts.prsMerged}`,
    `- Opened PRs: ${summary.counts.prsOpened}`,
    `- Issues tried: ${summary.counts.issuesTried}`,
    `- Review feedback items: ${summary.counts.reviewFeedback}`,
    `- Skills gained: ${summary.counts.skillsGained}`,
    '',
    '## Repositories',
    ...(summary.repos.length > 0 ? summary.repos.map(r => `- ${r}`) : ['- None recorded yet']),
    '',
    '## Skills',
    ...(summary.skills.length > 0 ? summary.skills.map(s => `- ${s}`) : ['- None recorded yet']),
    '',
    '## What To Learn Next',
    ...(summary.whatToLearnNext.length > 0
      ? summary.whatToLearnNext.map(item => `- **${item.theme}** (${item.count}x): ${item.recommendation}`)
      : ['- No review feedback themes recorded yet']),
    '',
    '## Evidenced Contributions',
    ...(json.evidencedContributions.length > 0
      ? json.evidencedContributions.map(c => `- [${c.date}] \`${c.type}\` in \`${c.repo}\` (${c.ref}) — evidence: ${c.evidence}`)
      : ['- No evidenced contributions recorded yet']),
  ];
  const markdown = lines.join('\n');

  if (format === 'markdown') return markdown;
  if (format === 'json') return json;
  return {markdown, json};
}
