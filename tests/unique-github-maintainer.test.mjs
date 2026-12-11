// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {parseRepoSlug, fetchGitHubIssues} from '../packages/unique/github.mjs';
import {detectClaims} from '../packages/unique/claims.mjs';
import {auditGoodFirstIssues, triagePrPacket} from '../packages/unique/maintainer.mjs';
import {rankIssues} from '../packages/core/issues.mjs';

function startMockGitHubServer(handler) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      resolve({
        server,
        apiBase: `http://127.0.0.1:${port}`,
        close: () => new Promise(res => server.close(res))
      });
    });
  });
}

test('parseRepoSlug validates strict owner/repo format and rejects invalid slugs', () => {
  assert.deepEqual(parseRepoSlug('octo-org/demo.repo_1'), {
    owner: 'octo-org',
    name: 'demo.repo_1',
    slug: 'octo-org/demo.repo_1'
  });
  assert.throws(() => parseRepoSlug(123), /must be a string/);
  assert.throws(() => parseRepoSlug(''), /Invalid repository slug/);
  assert.throws(() => parseRepoSlug('no-slash'), /Invalid repository slug/);
  assert.throws(() => parseRepoSlug('a/b/c'), /Invalid repository slug/);
  assert.throws(() => parseRepoSlug('owner/bad repo'), /Invalid repository slug/);
  assert.throws(() => parseRepoSlug('../secret'), /Path traversal/);
  assert.throws(() => parseRepoSlug('owner/..'), /Path traversal/);
});

test('fetchGitHubIssues rejects missing token, insecure URLs, embedded credentials, and bad options', async () => {
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: '   '}),
    /fine-grained read-only GitHub token is required/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_test\nbad'}),
    /Invalid GitHub token format/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', apiBase: 'http://example.com'}),
    /Refusing insecure apiBase/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', apiBase: 'https://user:pass@api.github.com'}),
    /embedded credentials/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', apiBase: 'not-a-url'}),
    /Invalid apiBase URL/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', apiBase: ''}),
    /non-empty URL string/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', maxPages: 0}),
    /maxPages must be an integer/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', cacheDir: ''}),
    /cacheDir must be a non-empty string/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', fetchImpl: null}),
    /fetchImpl must be a function/
  );
  await assert.rejects(
    () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', sleep: null}),
    /sleep must be a function/
  );
});

test('fetchGitHubIssues live fetch parity with rankIssues, ETag 304 cache hit, details, and CODEOWNERS', async () => {
  const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'cs-unique-cache-'));
  const methodsSeen = new Set();
  const sampleIssues = [
    {
      number: 101,
      title: 'Add JSON output flag to CLI',
      body: 'Please add `--json` to `packages/cli/index.mjs`. Acceptance criteria: outputs valid JSON.',
      state: 'open',
      locked: false,
      assignees: [],
      labels: [{name: 'good first issue'}, {name: 'help wanted'}],
      updated_at: '2026-12-01T00:00:00Z',
      user: {login: 'maintainer'}
    },
    {
      number: 102,
      title: 'Locked discussion issue',
      body: 'Closed for comments.',
      state: 'open',
      locked: true,
      assignees: [{login: 'dev1'}],
      labels: [{name: 'good first issue'}],
      updated_at: '2026-12-02T00:00:00Z',
      user: {login: 'maintainer'}
    },
    {
      number: 103,
      title: 'PR returned in issues endpoint',
      body: 'Fixes #101',
      state: 'open',
      locked: false,
      pull_request: {url: 'https://api.github.com/repos/acme/app/pulls/103'},
      assignees: [],
      labels: [],
      updated_at: '2026-12-03T00:00:00Z',
      user: {login: 'contrib1'}
    }
  ];
  const samplePrs = [
    {
      number: 103,
      title: 'Implement JSON output flag',
      body: 'Closes #101',
      state: 'open',
      draft: false,
      user: {login: 'contrib1'},
      created_at: '2026-12-03T00:00:00Z'
    }
  ];

  const mock = await startMockGitHubServer((req, res) => {
    methodsSeen.add(req.method);
    const url = req.url;
    res.setHeader('x-ratelimit-limit', '5000');
    res.setHeader('x-ratelimit-remaining', '4999');
    res.setHeader('x-ratelimit-reset', String(Math.floor(Date.now() / 1000) + 3600));

    if (url.startsWith('/repos/acme/app/issues?')) {
      const etag = '"issues-v1"';
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304);
        res.end();
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json', ETag: etag});
      res.end(JSON.stringify(sampleIssues));
      return;
    }
    if (url.startsWith('/repos/acme/app/pulls?')) {
      res.writeHead(200, {'Content-Type': 'application/json', ETag: '"prs-v1"'});
      res.end(JSON.stringify(samplePrs));
      return;
    }
    if (url.startsWith('/repos/acme/app/labels?')) {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify([{name: 'good first issue', description: 'Good for newcomers', color: '7057ff'}]));
      return;
    }
    if (url === '/repos/acme/app/contents/.github/CODEOWNERS') {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({content: Buffer.from('* @acme/maintainers\n').toString('base64')}));
      return;
    }
    if (url.startsWith('/repos/acme/app/issues/101/comments')) {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify([{user: {login: 'alice'}, body: 'I will take this!', created_at: '2026-12-05T00:00:00Z'}]));
      return;
    }
    if (url.startsWith('/repos/acme/app/issues/101/timeline')) {
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify([{event: 'labeled', label: {name: 'good first issue'}}]));
      return;
    }
    res.writeHead(404, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({message: 'Not Found'}));
  });

  try {
    const first = await fetchGitHubIssues({
      repo: 'acme/app',
      token: 'ghp_readonly_test_token',
      apiBase: mock.apiBase,
      cacheDir,
      includeDetails: true
    });

    assert.deepEqual([...methodsSeen], ['GET']);
    assert.equal(first.repo, 'acme/app');
    assert.equal(first.network, 'github.com read-only');
    assert.equal(first.cached, false);
    assert.equal(first.rateLimit.remaining, 4999);
    assert.equal(first.issues.length, 3);
    assert.equal(first.openPullRequests.length, 1);
    assert.equal(first.codeowners?.path, '.github/CODEOWNERS');
    assert.match(first.codeowners?.content || '', /@acme\/maintainers/);
    assert.equal(first.issues[0].commentsData.length, 1);
    assert.equal(first.issues[0].timeline.length, 1);

    // Parity check with offline rankIssues
    const ranked = rankIssues(first.issues, {asOf: '2026-12-10T00:00:00Z'});
    assert.equal(ranked.summary.total, 3);
    assert.equal(ranked.summary.eligible, 1);
    assert.equal(ranked.ranked[0].number, 101);
    assert.equal(ranked.ranked[0].eligible, true);

    // Second fetch should hit ETag 304 cache
    const second = await fetchGitHubIssues({
      repo: 'acme/app',
      token: 'ghp_readonly_test_token',
      apiBase: mock.apiBase,
      cacheDir
    });
    assert.equal(second.cached, true);
    assert.equal(second.issues.length, 3);
  } finally {
    await mock.close();
    await rm(cacheDir, {recursive: true, force: true});
  }
});

test('fetchGitHubIssues handles 401 revoked token, 429/403 rate-limit backoff, exhaustion, and 500 error', async () => {
  // 401 Unauthorized
  const mock401 = await startMockGitHubServer((_req, res) => {
    res.writeHead(401, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({message: 'Bad credentials'}));
  });
  try {
    await assert.rejects(
      () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_revoked', apiBase: mock401.apiBase}),
      /401 Unauthorized.*revoked/i
    );
  } finally {
    await mock401.close();
  }

  // 429 backoff then succeed
  let attempts = 0;
  const sleeps = [];
  const mock429Recover = await startMockGitHubServer((req, res) => {
    if (req.url.startsWith('/repos/acme/app/issues?')) {
      attempts += 1;
      if (attempts === 1) {
        res.writeHead(429, {'retry-after': '1', 'x-ratelimit-remaining': '0'});
        res.end(JSON.stringify({message: 'Too Many Requests'}));
        return;
      }
      res.writeHead(200, {'Content-Type': 'application/json', 'x-ratelimit-remaining': '10'});
      res.end(JSON.stringify([]));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  try {
    const res = await fetchGitHubIssues({
      repo: 'acme/app',
      token: 'ghp_ok',
      apiBase: mock429Recover.apiBase,
      sleep: async ms => { sleeps.push(ms); }
    });
    assert.equal(attempts, 2);
    assert.equal(sleeps.length, 1);
    assert.equal(sleeps[0], 1000);
    assert.equal(res.codeowners, null);
  } finally {
    await mock429Recover.close();
  }

  // 403 rate limit exhausted
  const mock403Exhausted = await startMockGitHubServer((_req, res) => {
    res.writeHead(403, {
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': '1796900000'
    });
    res.end(JSON.stringify({message: 'API rate limit exceeded'}));
  });
  try {
    await assert.rejects(
      () => fetchGitHubIssues({
        repo: 'acme/app',
        token: 'ghp_ok',
        apiBase: mock403Exhausted.apiBase,
        sleep: async () => {}
      }),
      /rate limit exhausted \(403\)/i
    );
  } finally {
    await mock403Exhausted.close();
  }

  // 500 server error
  const mock500 = await startMockGitHubServer((_req, res) => {
    res.writeHead(500);
    res.end('Internal Server Error');
  });
  try {
    await assert.rejects(
      () => fetchGitHubIssues({repo: 'acme/app', token: 'ghp_ok', apiBase: mock500.apiBase}),
      /failed with status 500/
    );
  } finally {
    await mock500.close();
  }
});

test('detectClaims distinguishes open PR, assigned, fresh claim, stale claim, and unclaimed with posted=false', () => {
  const asOf = '2026-12-10T00:00:00Z';

  // Open PR closing #42
  const openPr = detectClaims({
    issue: {number: 42, assignees: []},
    comments: [],
    openPullRequests: [
      {number: 99, title: 'Fix bug', body: 'Closes #42', state: 'open', user: {login: 'pr-author'}, created_at: '2026-12-08T00:00:00Z'}
    ],
    asOf
  });
  assert.equal(openPr.status, 'open_pr_exists');
  assert.equal(openPr.who, 'pr-author');
  assert.equal(openPr.ageDays, 2);
  assert.equal(openPr.linkedPrs.length, 1);
  assert.equal(openPr.posted, false);
  assert.ok(openPr.commentDraft.includes('#99'));

  // Assigned
  const assigned = detectClaims({
    issue: {number: 42, assignees: [{login: 'dev-a'}], updated_at: '2026-12-05T00:00:00Z'},
    comments: [],
    openPullRequests: [],
    asOf
  });
  assert.equal(assigned.status, 'assigned');
  assert.equal(assigned.who, 'dev-a');
  assert.equal(assigned.ageDays, 5);
  assert.equal(assigned.posted, false);

  // Fresh claim (<= 14d)
  const fresh = detectClaims({
    issue: {number: 42, assignees: []},
    comments: [
      {user: {login: 'newbie'}, body: "I'll work on this!", created_at: '2026-12-06T00:00:00Z'}
    ],
    openPullRequests: [],
    asOf,
    staleDays: 14
  });
  assert.equal(fresh.status, 'fresh_claim');
  assert.equal(fresh.who, 'newbie');
  assert.equal(fresh.ageDays, 4);
  assert.equal(fresh.posted, false);

  // Stale claim (> 14d) via /assign
  const stale = detectClaims({
    issue: {number: 42, assignees: []},
    comments: [
      {user: {login: 'ghost-dev'}, body: '/assign', created_at: '2026-11-10T00:00:00Z'}
    ],
    openPullRequests: [],
    asOf,
    staleDays: 14
  });
  assert.equal(stale.status, 'stale_claim');
  assert.equal(stale.who, 'ghost-dev');
  assert.equal(stale.ageDays, 30);
  assert.equal(stale.posted, false);
  assert.match(stale.commentDraft, /30 days ago/);

  // Unclaimed
  const unclaimed = detectClaims({
    issue: {number: 42, assignees: []},
    comments: [{user: {login: 'reader'}, body: 'Great idea!', created_at: '2026-12-01T00:00:00Z'}],
    openPullRequests: [{number: 88, title: 'Closed PR', body: 'Fixes #42', state: 'closed'}],
    asOf
  });
  assert.equal(unclaimed.status, 'unclaimed');
  assert.equal(unclaimed.who, null);
  assert.equal(unclaimed.posted, false);

  // Assigned (via single string assignee + default asOf)
  const assignedSingle = detectClaims({
    issue: {number: 42, assignee: 'solo-dev'}
  });
  assert.equal(assignedSingle.status, 'assigned');
  assert.equal(assignedSingle.who, 'solo-dev');
  assert.equal(assignedSingle.posted, false);

  // Validation errors
  assert.throws(() => detectClaims({issue: null}), /positive integer number/);
  assert.throws(() => detectClaims({issue: {number: 1}, comments: 'bad'}), /comments must be an array/);
  assert.throws(() => detectClaims({issue: {number: 1}, openPullRequests: 'bad'}), /openPullRequests must be an array/);
  assert.throws(() => detectClaims({issue: {number: 1}, staleDays: 0}), /staleDays must be a positive/);
  assert.throws(() => detectClaims({issue: {number: 1}, asOf: 'not-a-date'}), /valid ISO-8601/);
});

test('auditGoodFirstIssues scores issues, produces draftBody for weak issues, and returns top 5 fixes', () => {
  const issues = [
    {
      number: 1,
      title: 'Fix typo',
      body: 'There is a typo.',
      state: 'open',
      labels: ['good first issue']
    },
    {
      number: 2,
      title: 'Add --quiet flag to CLI output',
      body: [
        'When running `packages/cli/index.mjs`, users want a `--quiet` flag.',
        'Steps to reproduce: run `node packages/cli/index.mjs --help`.',
        'Acceptance criteria:',
        '- [ ] `--quiet` suppresses non-error output'
      ].join('\n'),
      state: 'open',
      labels: ['good first issue']
    },
    {
      number: 3,
      title: 'Rewrite entire parser from scratch',
      body: '',
      state: 'open',
      labels: ['good first issue', 'needs-triage']
    }
  ];

  const report = auditGoodFirstIssues(issues);
  assert.equal(report.auditedCount, 3);
  assert.ok(report.averageScore > 0 && report.averageScore < 100);
  assert.equal(report.topFixes.length, 5);

  const weak = report.issues.find(i => i.number === 1);
  assert.ok(weak.score < 70);
  assert.ok(typeof weak.draftBody === 'string' && weak.draftBody.includes('## Acceptance Criteria'));

  const strong = report.issues.find(i => i.number === 2);
  assert.equal(strong.score, 100);
  assert.equal(strong.draftBody, null);

  // Fallback when no beginner labels exist
  const fallback = auditGoodFirstIssues([
    {number: 10, title: 'Improve error message in validator', body: 'Small fix', state: 'open', labels: ['bug']}
  ]);
  assert.equal(fallback.auditedCount, 1);

  // Validation
  assert.throws(() => auditGoodFirstIssues('not-an-array'), /must be an array/);
});

test('triagePrPacket evaluates verified vs claimed tests, secrets, CI touches, and outputs pasteable checklist', () => {
  // Ready for review
  const ready = triagePrPacket({
    kind: 'contribsutra.pr-readiness',
    issueNumber: 42,
    aiAssistance: 'Assisted with unit tests; human reviewed',
    changedFiles: ['packages/unique/claims.mjs', 'tests/unique-github-maintainer.test.mjs'],
    tests: [{name: 'node --test', verified: true}]
  }, {
    diffEvidence: {files: ['packages/unique/claims.mjs', 'tests/unique-github-maintainer.test.mjs'], linesChanged: 120},
    secretFindings: []
  });
  assert.equal(ready.recommendation, 'ready_for_review');
  assert.equal(ready.checks.tests.verifiedCount, 1);
  assert.equal(ready.checks.tests.claimedCount, 0);
  assert.equal(ready.checks.secrets.count, 0);
  assert.equal(ready.checks.ciWorkflowTouched.touched, false);
  assert.match(ready.checklist, /### Maintainer PR Triage Checklist/);
  assert.match(ready.checklist, /`ready_for_review`/);

  // Needs contributor followup (claimed-only tests, undeclared AI, large diff)
  const followup = triagePrPacket({
    issue: {number: 7},
    aiDisclosure: 'undeclared',
    diff: {files: ['a.mjs'], linesChanged: 650},
    evidence: {
      tests: [
        {name: 'npm test', userReportedStatus: 'passed'},
        {name: 'npm run lint', userReportedStatus: 'not_run'}
      ]
    }
  });
  assert.equal(followup.recommendation, 'needs_contributor_followup');
  assert.equal(followup.checks.tests.verifiedCount, 0);
  assert.equal(followup.checks.tests.claimedCount, 1);
  assert.equal(followup.checks.tests.notRunCount, 1);
  assert.equal(followup.checks.diffSize.rating, 'large');

  // Hold: secrets + CI workflow touched + missing issue
  const hold = triagePrPacket({
    changedFiles: ['.github/workflows/ci.yml', 'src/index.mjs'],
    aiAssistance: 'none',
    tests: [{name: 'unit', verified: true}]
  }, {
    secretFindings: [{file: 'src/index.mjs', rule: 'generic-api-key'}]
  });
  assert.equal(hold.recommendation, 'hold');
  assert.equal(hold.checks.linkedIssue.ok, false);
  assert.equal(hold.checks.secrets.count, 1);
  assert.equal(hold.checks.ciWorkflowTouched.touched, true);
  assert.deepEqual(hold.checks.ciWorkflowTouched.files, ['.github/workflows/ci.yml']);

  // Validation
  assert.throws(() => triagePrPacket(null), /non-null object/);
});
