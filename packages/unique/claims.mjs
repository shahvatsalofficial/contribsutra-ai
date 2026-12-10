// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const CLAIM_PHRASE_RE = /\b(?:i(?:'ll| will|'m going to| am going to| want to| would like to|'d like to)?\s+(?:take|work on|pick up|handle|tackle|grab|claim)\s+(?:this|it)|working on (?:this|it)|can i (?:take|work on|pick up|claim)|may i (?:take|work on)|let me (?:take|work on)|claim(?:ing)?\s+(?:this|it))\b|^\s*\/assign\b/im;

function loginOf(user) {
  if (typeof user === 'string') return user.trim() || null;
  if (user && typeof user === 'object' && typeof user.login === 'string') return user.login.trim() || null;
  return null;
}

function parseTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

function findLinkedPrs(issueNumber, openPullRequests) {
  const refRe = new RegExp(`(?:\\b(?:fixes|closes|resolves|fix|close|resolve)\\s+)?#${issueNumber}\\b`, 'i');
  const linked = [];
  for (const pr of openPullRequests) {
    if (!pr || typeof pr !== 'object') continue;
    const state = String(pr.state || 'open').toLowerCase();
    if (state !== 'open') continue;
    const text = `${pr.title || ''}\n${pr.body || ''}`;
    const explicit = Array.isArray(pr.linkedIssues) && pr.linkedIssues.includes(issueNumber);
    if (explicit || refRe.test(text)) {
      linked.push({
        number: pr.number,
        title: typeof pr.title === 'string' ? pr.title : '',
        author: loginOf(pr.user) || loginOf(pr.author) || 'unknown',
        createdAt: pr.created_at || pr.createdAt || null,
        url: pr.html_url || pr.url || null
      });
    }
  }
  return linked;
}

export function detectClaims({
  issue,
  comments = [],
  openPullRequests = [],
  asOf = null,
  staleDays = 14
} = {}) {
  if (!issue || typeof issue !== 'object' || !Number.isSafeInteger(issue.number) || issue.number <= 0) {
    throw new Error('issue must be an object with a positive integer number.');
  }
  if (!Array.isArray(comments)) {
    throw new Error('comments must be an array.');
  }
  if (!Array.isArray(openPullRequests)) {
    throw new Error('openPullRequests must be an array.');
  }
  if (typeof staleDays !== 'number' || !Number.isFinite(staleDays) || staleDays <= 0) {
    throw new Error('staleDays must be a positive finite number.');
  }

  const nowMs = asOf ? parseTimestamp(asOf) : Date.now();
  if (nowMs === null) {
    throw new Error('asOf must be a valid ISO-8601 date string.');
  }

  const linkedPrs = findLinkedPrs(issue.number, openPullRequests);
  if (linkedPrs.length > 0) {
    const primary = linkedPrs[0];
    const when = primary.createdAt;
    const whenMs = parseTimestamp(when);
    const ageDays = whenMs !== null ? Math.max(0, Math.floor((nowMs - whenMs) / 86400000)) : null;
    return {
      issueNumber: issue.number,
      status: 'open_pr_exists',
      who: primary.author,
      when,
      ageDays,
      linkedPrs,
      advice: `An open PR (#${primary.number} by @${primary.author}) already references #${issue.number}. Avoid duplicating work; offer a review or pick another issue.`,
      commentDraft: `Hi @${primary.author}, I saw your open PR #${primary.number} for #${issue.number}. Let me know if you'd like a second pair of eyes or any help testing it!`,
      posted: false
    };
  }

  const assignees = [];
  if (Array.isArray(issue.assignees)) {
    for (const a of issue.assignees) {
      const login = loginOf(a);
      if (login && !assignees.includes(login)) assignees.push(login);
    }
  }
  const singleAssignee = loginOf(issue.assignee);
  if (singleAssignee && !assignees.includes(singleAssignee)) {
    assignees.push(singleAssignee);
  }

  if (assignees.length > 0) {
    const who = assignees[0];
    const when = issue.updated_at || issue.updatedAt || null;
    const whenMs = parseTimestamp(when);
    const ageDays = whenMs !== null ? Math.max(0, Math.floor((nowMs - whenMs) / 86400000)) : null;
    return {
      issueNumber: issue.number,
      status: 'assigned',
      who,
      when,
      ageDays,
      linkedPrs: [],
      advice: `Issue #${issue.number} is assigned to @${who}. Check with the assignee or maintainer before starting work.`,
      commentDraft: `Hi @${who}, are you still actively working on #${issue.number}? No rush—just checking before I look at other open issues.`,
      posted: false
    };
  }

  const claimComments = comments
    .filter(c => c && typeof c.body === 'string' && CLAIM_PHRASE_RE.test(c.body))
    .map(c => ({
      who: loginOf(c.user) || loginOf(c.author) || 'unknown',
      when: c.created_at || c.createdAt || null,
      ms: parseTimestamp(c.created_at || c.createdAt)
    }))
    .sort((a, b) => (a.ms ?? 0) - (b.ms ?? 0));

  if (claimComments.length > 0) {
    const latest = claimComments[claimComments.length - 1];
    const ageDays = latest.ms !== null ? Math.max(0, Math.floor((nowMs - latest.ms) / 86400000)) : 0;
    const isStale = ageDays > staleDays;

    if (isStale) {
      return {
        issueNumber: issue.number,
        status: 'stale_claim',
        who: latest.who,
        when: latest.when,
        ageDays,
        linkedPrs: [],
        advice: `@${latest.who} expressed interest ${ageDays} days ago (> ${staleDays}d) with no open PR. Politely ask if they are still working on it before taking over.`,
        commentDraft: `Hi @${latest.who}, I noticed you offered to work on #${issue.number} about ${ageDays} days ago. Are you still planning to submit a PR, or would it be alright if I pick this up?`,
        posted: false
      };
    }

    return {
      issueNumber: issue.number,
      status: 'fresh_claim',
      who: latest.who,
      when: latest.when,
      ageDays,
      linkedPrs: [],
      advice: `@${latest.who} recently claimed #${issue.number} (${ageDays} days ago). Give them space to submit a PR or offer to collaborate.`,
      commentDraft: `Hi @${latest.who}, thanks for picking up #${issue.number}! Let me know if you'd like any help with testing or follow-up tasks.`,
      posted: false
    };
  }

  return {
    issueNumber: issue.number,
    status: 'unclaimed',
    who: null,
    when: null,
    ageDays: null,
    linkedPrs: [],
    advice: `No open PR, assignee, or claim comment found for #${issue.number}. Introduce your plan briefly and ask maintainers before investing major time.`,
    commentDraft: `Hi! I'd like to work on #${issue.number}. Before I start, could you confirm this is still open and welcome for a PR?`,
    posted: false
  };
}
