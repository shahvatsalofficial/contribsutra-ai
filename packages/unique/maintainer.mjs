// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const BEGINNER_LABELS = new Set([
  'good first issue',
  'good first bug',
  'beginner',
  'e easy',
  'newbie',
  'up for grabs',
  'first timers only'
]);

const LARGE_SCOPE_RE = /\b(?:entire|rewrite|overhaul|re-?architect\w*|from scratch|epic)\b/i;
const ACCEPTANCE_RE = /\b(?:acceptance criteria|expected behavior|expected outcome|done when|should (?:return|render|output|throw|pass)|-\s*\[[ x]\])\b/i;
const REPRO_RE = /\b(?:steps to reproduce|reproduction|repro|how to reproduce|actual behavior|current behavior|example:|```)\b/i;
const FILE_HINT_RE = /(?:[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+|`[^`]+\.(?:mjs|js|ts|tsx|py|go|rs|java|md|json|ya?ml)`|\b(?:src|packages|lib|tests|docs)\/[A-Za-z0-9_./-]+)/;
const CI_WORKFLOW_RE = /^(?:\.github\/workflows\/|\.gitlab-ci\.yml$|Jenkinsfile$|\.circleci\/|azure-pipelines\.ya?ml$)/i;

function normalizeLabel(label) {
  const name = typeof label === 'string' ? label : label?.name;
  if (typeof name !== 'string') return '';
  return name.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function labelsOf(issue) {
  if (!Array.isArray(issue?.labels)) return [];
  return issue.labels.map(normalizeLabel).filter(Boolean);
}

function buildDraftBody(issue, missing) {
  const title = typeof issue.title === 'string' && issue.title.trim() ? issue.title.trim() : `Issue #${issue.number}`;
  const existing = typeof issue.body === 'string' ? issue.body.trim() : '';
  const sections = [
    `## Summary`,
    existing || `Clarify the exact goal for: ${title}.`,
    ''
  ];
  if (missing.includes('reproductionSteps')) {
    sections.push(
      `## Steps to Reproduce / Context`,
      `1. Describe the starting state or command.`,
      `2. Show the current behavior vs. what should happen.`,
      ''
    );
  }
  if (missing.includes('filePathHints')) {
    sections.push(
      `## Starting Pointers`,
      `- Relevant files: \`path/to/file.mjs\``,
      `- Tests to run: \`npm test\``,
      ''
    );
  }
  if (missing.includes('acceptanceCriteria')) {
    sections.push(
      `## Acceptance Criteria`,
      `- [ ] Behavior matches the expected outcome described above`,
      `- [ ] Unit tests cover the new/fixed behavior`,
      ''
    );
  }
  return sections.join('\n').trim();
}

export function auditGoodFirstIssues(issues) {
  if (!Array.isArray(issues)) {
    throw new Error('issues must be an array.');
  }

  const openIssues = issues.filter(
    i => i && typeof i === 'object' && Number.isSafeInteger(i.number) && i.number > 0 &&
      String(i.state || 'open').toLowerCase() === 'open' && !i.pull_request
  );

  const beginnerOnly = openIssues.filter(i => labelsOf(i).some(l => BEGINNER_LABELS.has(l)));
  const targets = beginnerOnly.length > 0 ? beginnerOnly : openIssues;

  const fixCandidates = [];
  const audited = targets.map(issue => {
    const title = typeof issue.title === 'string' ? issue.title.trim() : '';
    const body = typeof issue.body === 'string' ? issue.body.trim() : '';
    const labels = labelsOf(issue);

    const scopeClarity = (title.length >= 12 ? 10 : 4) + (body.length >= 60 ? 10 : (body.length > 0 ? 5 : 0)) - (LARGE_SCOPE_RE.test(`${title} ${body}`) ? 10 : 0);
    const boundedScope = Math.max(0, Math.min(20, scopeClarity));
    const acceptanceCriteria = ACCEPTANCE_RE.test(body) ? 20 : 0;
    const reproductionSteps = REPRO_RE.test(body) ? 20 : 0;
    const filePathHints = FILE_HINT_RE.test(body) ? 20 : 0;
    const hasBeginnerOrHelp = labels.some(l => BEGINNER_LABELS.has(l) || l === 'help wanted');
    const hasBlockedOrTriage = labels.some(l => /^(?:needs triage|blocked|wontfix|duplicate|invalid)$/.test(l));
    const labelHygiene = (hasBeginnerOrHelp ? 15 : 5) + (hasBlockedOrTriage ? 0 : 5);

    const score = boundedScope + acceptanceCriteria + reproductionSteps + filePathHints + labelHygiene;
    const breakdown = {
      scopeClarity: boundedScope,
      acceptanceCriteria,
      reproductionSteps,
      filePathHints,
      labelHygiene
    };

    const missing = [];
    if (boundedScope < 15) missing.push('scopeClarity');
    if (acceptanceCriteria === 0) missing.push('acceptanceCriteria');
    if (reproductionSteps === 0) missing.push('reproductionSteps');
    if (filePathHints === 0) missing.push('filePathHints');
    if (labelHygiene < 20) missing.push('labelHygiene');

    const impactMap = {
      acceptanceCriteria: {impact: 20, action: `Add concrete acceptance criteria checklist to #${issue.number}`},
      filePathHints: {impact: 18, action: `Add starting file/path hints to #${issue.number}`},
      reproductionSteps: {impact: 16, action: `Add reproduction steps or example input/output to #${issue.number}`},
      scopeClarity: {impact: 15, action: `Clarify and narrow the scope of #${issue.number}`},
      labelHygiene: {impact: 10, action: `Clean up labels on #${issue.number} (add "good first issue" / remove triage blockers)`}
    };

    for (const key of missing) {
      fixCandidates.push({
        issueNumber: issue.number,
        category: key,
        impact: impactMap[key].impact,
        fix: impactMap[key].action
      });
    }

    return {
      number: issue.number,
      title,
      score,
      breakdown,
      missing,
      draftBody: score < 70 ? buildDraftBody(issue, missing) : null
    };
  });

  const topFixes = fixCandidates
    .sort((a, b) => b.impact - a.impact || a.issueNumber - b.issueNumber)
    .slice(0, 5);

  const averageScore = audited.length > 0
    ? Math.round(audited.reduce((sum, item) => sum + item.score, 0) / audited.length)
    : 0;

  return {
    auditedCount: audited.length,
    averageScore,
    issues: audited,
    topFixes
  };
}

export function triagePrPacket(packet, {diffEvidence = null, secretFindings = null} = {}) {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) {
    throw new Error('packet must be a non-null object.');
  }

  const issueNumber = Number.isSafeInteger(packet.issueNumber) && packet.issueNumber > 0
    ? packet.issueNumber
    : (Number.isSafeInteger(packet.issue?.number) && packet.issue.number > 0 ? packet.issue.number : null);

  const changedFiles = Array.isArray(diffEvidence?.files)
    ? diffEvidence.files
    : (Array.isArray(packet.changedFiles) ? packet.changedFiles : (Array.isArray(packet.diff?.files) ? packet.diff.files : []));

  const linesChanged = Number.isFinite(diffEvidence?.linesChanged)
    ? diffEvidence.linesChanged
    : (Number.isFinite(packet.diff?.linesChanged) ? packet.diff.linesChanged : null);

  const aiRaw = packet.aiAssistance ?? packet.aiDisclosure ?? 'undeclared';
  const aiValue = typeof aiRaw === 'string' && aiRaw.trim() ? aiRaw.trim() : 'undeclared';
  const aiOk = aiValue.toLowerCase() !== 'undeclared';

  const testsRaw = Array.isArray(packet.tests)
    ? packet.tests
    : (Array.isArray(packet.evidence?.tests) ? packet.evidence.tests : []);

  let verifiedCount = 0;
  let claimedCount = 0;
  let notRunCount = 0;

  for (const t of testsRaw) {
    if (!t || typeof t !== 'object') continue;
    if (t.verified === true || t.verification === 'verified') {
      verifiedCount += 1;
    } else if (String(t.userReportedStatus || t.status || '').toLowerCase() === 'not_run') {
      notRunCount += 1;
    } else {
      claimedCount += 1;
    }
  }

  const secretsCount = Array.isArray(secretFindings)
    ? secretFindings.length
    : (Array.isArray(packet.secretFindings) ? packet.secretFindings.length : 0);

  const ciFiles = changedFiles.filter(f => typeof f === 'string' && CI_WORKFLOW_RE.test(f));

  const diffRating = (linesChanged !== null && linesChanged > 500) || changedFiles.length > 15
    ? 'large'
    : ((linesChanged !== null && linesChanged > 150) || changedFiles.length > 5 ? 'medium' : 'small');

  const checks = {
    linkedIssue: {
      ok: issueNumber !== null,
      issueNumber,
      detail: issueNumber !== null ? `Linked to #${issueNumber}` : 'No linked/approved issue number found'
    },
    diffSize: {
      ok: diffRating !== 'large',
      fileCount: changedFiles.length,
      linesChanged,
      rating: diffRating,
      detail: `${changedFiles.length} file(s)${linesChanged !== null ? `, ${linesChanged} line(s)` : ''} (${diffRating})`
    },
    aiDisclosure: {
      ok: aiOk,
      value: aiValue,
      detail: aiOk ? `Declared: ${aiValue}` : 'AI assistance is undeclared'
    },
    tests: {
      ok: verifiedCount > 0,
      verifiedCount,
      claimedCount,
      notRunCount,
      detail: `${verifiedCount} verified, ${claimedCount} claimed-only, ${notRunCount} not run`
    },
    secrets: {
      ok: secretsCount === 0,
      count: secretsCount,
      detail: secretsCount === 0 ? '0 potential secrets detected' : `${secretsCount} potential secret finding(s) require immediate review`
    },
    ciWorkflowTouched: {
      touched: ciFiles.length > 0,
      files: ciFiles,
      detail: ciFiles.length > 0 ? `Touched CI/workflow files: ${ciFiles.join(', ')}` : 'No CI/workflow files touched'
    }
  };

  let recommendation = 'ready_for_review';
  if (!checks.secrets.ok || checks.ciWorkflowTouched.touched || !checks.linkedIssue.ok) {
    recommendation = 'hold';
  } else if (!checks.aiDisclosure.ok || !checks.tests.ok || !checks.diffSize.ok) {
    recommendation = 'needs_contributor_followup';
  }

  const box = ok => (ok ? '[x]' : '[ ]');
  const checklist = [
    `### Maintainer PR Triage Checklist`,
    `- ${box(checks.linkedIssue.ok)} **Linked issue:** ${checks.linkedIssue.detail}`,
    `- ${box(checks.diffSize.ok)} **Diff size:** ${checks.diffSize.detail}`,
    `- ${box(checks.aiDisclosure.ok)} **AI disclosure:** ${checks.aiDisclosure.detail}`,
    `- ${box(checks.tests.ok)} **Tests (verified vs claimed):** ${checks.tests.detail}`,
    `- ${box(checks.secrets.ok)} **Secrets scan:** ${checks.secrets.detail}`,
    `- ${box(!checks.ciWorkflowTouched.touched)} **CI/workflow files:** ${checks.ciWorkflowTouched.detail}`,
    ``,
    `**Recommendation:** \`${recommendation}\``
  ].join('\n');

  return {
    recommendation,
    checks,
    checklist
  };
}
