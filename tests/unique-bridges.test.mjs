// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {describe, it, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, writeFile, rm, mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {PassThrough} from 'node:stream';
import {
  handleMcpMessage,
  startMcpServer,
  MCP_PROTOCOL_VERSION,
  MCP_TOOLS,
  TRUST_NOTICE
} from '../packages/unique/mcp.mjs';
import {
  toSarif,
  toJobSummary,
  generateGitHook,
  generateIdeBridgeConfig
} from '../packages/unique/bridges.mjs';

function parseMcpToolPayload(response) {
  assert.equal(response.jsonrpc, '2.0');
  assert.ok(response.result, `Expected result, got error: ${JSON.stringify(response.error)}`);
  assert.equal(response.result.content.length, 1);
  assert.equal(response.result.content[0].type, 'text');
  return JSON.parse(response.result.content[0].text);
}

describe('ContribSutra MCP server (read-only JSON-RPC 2.0)', () => {
  let tmpBase;
  let repoDir;
  let outsideDir;
  let snapshotPath;

  before(async () => {
    tmpBase = await mkdtemp(path.join(os.tmpdir(), 'cs-mcp-test-'));
    repoDir = path.join(tmpBase, 'repo');
    outsideDir = path.join(tmpBase, 'outside');
    await mkdir(repoDir, {recursive: true});
    await mkdir(outsideDir, {recursive: true});

    await writeFile(path.join(repoDir, 'README.md'), '# Demo Repo\n\nRun `npm test` before submitting.\n', 'utf8');
    await writeFile(path.join(repoDir, 'LICENSE'), 'SPDX-License-Identifier: Apache-2.0\n', 'utf8');
    await writeFile(path.join(repoDir, 'package.json'), JSON.stringify({
      name: 'demo-repo',
      version: '1.0.0',
      scripts: {test: 'node --test'}
    }, null, 2), 'utf8');

    snapshotPath = path.join(repoDir, 'issues.json');
    await writeFile(snapshotPath, JSON.stringify([
      {
        number: 1,
        title: 'Add unit tests for parser',
        state: 'open',
        labels: [{name: 'good first issue'}, {name: 'javascript'}],
        body: 'Expected behavior: add unit tests for the parser module with clear assertions.',
        updated_at: '2026-03-01T00:00:00Z',
        locked: false
      },
      {
        number: 2,
        title: 'Closed issue',
        state: 'closed',
        labels: [],
        body: 'Already resolved.'
      }
    ]), 'utf8');
  });

  after(async () => {
    if (tmpBase) await rm(tmpBase, {recursive: true, force: true});
  });

  it('handles initialize, ping, notifications, and tools/list', async () => {
    const initRes = await handleMcpMessage(
      {jsonrpc: '2.0', id: 1, method: 'initialize', params: {}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(initRes.id, 1);
    assert.equal(initRes.result.protocolVersion, MCP_PROTOCOL_VERSION);
    assert.equal(initRes.result.serverInfo.name, 'contribsutra-mcp');
    assert.deepEqual(initRes.result.capabilities, {tools: {}});

    const pingRes = await handleMcpMessage(
      {jsonrpc: '2.0', id: 2, method: 'ping'},
      {allowedRoots: [repoDir]}
    );
    assert.deepEqual(pingRes, {jsonrpc: '2.0', id: 2, result: {}});

    const notifRes = await handleMcpMessage(
      {jsonrpc: '2.0', method: 'notifications/initialized'},
      {allowedRoots: [repoDir]}
    );
    assert.equal(notifRes, null);

    const listRes = await handleMcpMessage(
      {jsonrpc: '2.0', id: 3, method: 'tools/list'},
      {allowedRoots: [repoDir]}
    );
    assert.equal(listRes.result.tools.length, 4);
    assert.deepEqual(
      listRes.result.tools.map(t => t.name),
      MCP_TOOLS.map(t => t.name)
    );
    for (const tool of listRes.result.tools) {
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.destructiveHint, false);
    }
  });

  it('executes all 4 allow-listed read-only tools and labels responses as untrusted', async () => {
    const scanRes = await handleMcpMessage(
      {jsonrpc: '2.0', id: 10, method: 'tools/call', params: {name: 'contribsutra_scan', arguments: {root: repoDir}}},
      {allowedRoots: [repoDir]}
    );
    const scanPayload = parseMcpToolPayload(scanRes);
    assert.equal(scanPayload.untrusted, true);
    assert.equal(scanPayload.trustNotice, TRUST_NOTICE);
    assert.equal(scanPayload.data.kind, 'contribsutra.repository-scan');

    const defaultRootScan = await handleMcpMessage(
      {jsonrpc: '2.0', id: 11, method: 'tools/call', params: {name: 'contribsutra_scan'}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(parseMcpToolPayload(defaultRootScan).untrusted, true);

    const issuesRes = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 12,
        method: 'tools/call',
        params: {
          name: 'contribsutra_issues',
          arguments: {
            snapshot: snapshotPath,
            skills: ['javascript'],
            asOf: '2026-04-01T00:00:00Z',
            staleDays: 90
          }
        }
      },
      {allowedRoots: [repoDir]}
    );
    const issuesPayload = parseMcpToolPayload(issuesRes);
    assert.equal(issuesPayload.untrusted, true);
    assert.equal(issuesPayload.trustNotice, TRUST_NOTICE);
    assert.equal(issuesPayload.data.kind, 'contribsutra.issue-shortlist');
    assert.equal(issuesPayload.data.summary.eligible, 1);

    const intelRes = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 13,
        method: 'tools/call',
        params: {
          name: 'contribsutra_intel',
          arguments: {root: repoDir, only: ['stack', 'secrets'], asOf: '2026-04-01T00:00:00Z'}
        }
      },
      {allowedRoots: [repoDir]}
    );
    const intelPayload = parseMcpToolPayload(intelRes);
    assert.equal(intelPayload.untrusted, true);
    assert.equal(intelPayload.trustNotice, TRUST_NOTICE);
    assert.equal(intelPayload.data.kind, 'contribsutra.intel');

    const secretsRes = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 14,
        method: 'tools/call',
        params: {
          name: 'contribsutra_secrets',
          arguments: {asOf: '2026-04-01T00:00:00Z'}
        }
      },
      {allowedRoots: [repoDir]}
    );
    const secretsPayload = parseMcpToolPayload(secretsRes);
    assert.equal(secretsPayload.untrusted, true);
    assert.equal(secretsPayload.trustNotice, TRUST_NOTICE);
    assert.equal(secretsPayload.data.kind, 'contribsutra.intel');
    assert.ok(Object.prototype.hasOwnProperty.call(secretsPayload.data.areas, 'secrets'));
  });

  it('refuses path escapes, non-existent paths, unknown/write tools, and invalid requests', async () => {
    const escapeViaParent = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 20,
        method: 'tools/call',
        params: {name: 'contribsutra_scan', arguments: {root: path.join(repoDir, '..', 'outside')}}
      },
      {allowedRoots: [repoDir]}
    );
    assert.equal(escapeViaParent.error.code, -32602);
    assert.match(escapeViaParent.error.message, /outside allowed roots/);

    const escapeDirect = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: {name: 'contribsutra_secrets', arguments: {root: outsideDir}}
      },
      {allowedRoots: [repoDir]}
    );
    assert.equal(escapeDirect.error.code, -32602);

    const missingPath = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 22,
        method: 'tools/call',
        params: {name: 'contribsutra_scan', arguments: {root: path.join(repoDir, 'does-not-exist')}}
      },
      {allowedRoots: [repoDir]}
    );
    assert.equal(missingPath.error.code, -32602);

    const writeTool = await handleMcpMessage(
      {
        jsonrpc: '2.0',
        id: 23,
        method: 'tools/call',
        params: {name: 'contribsutra_write_file', arguments: {root: repoDir}}
      },
      {allowedRoots: [repoDir]}
    );
    assert.equal(writeTool.error.code, -32601);

    const unknownMethod = await handleMcpMessage(
      {jsonrpc: '2.0', id: 24, method: 'resources/write'},
      {allowedRoots: [repoDir]}
    );
    assert.equal(unknownMethod.error.code, -32601);

    const badReq = await handleMcpMessage('not-an-object', {allowedRoots: [repoDir]});
    assert.equal(badReq.error.code, -32600);

    const badVersion = await handleMcpMessage({jsonrpc: '1.0', id: 25, method: 'ping'}, {allowedRoots: [repoDir]});
    assert.equal(badVersion.error.code, -32600);

    const badCallParams = await handleMcpMessage({jsonrpc: '2.0', id: 26, method: 'tools/call', params: {}}, {allowedRoots: [repoDir]});
    assert.equal(badCallParams.error.code, -32602);

    const badArgsType = await handleMcpMessage(
      {jsonrpc: '2.0', id: 27, method: 'tools/call', params: {name: 'contribsutra_scan', arguments: []}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badArgsType.error.code, -32602);

    const missingSnapshot = await handleMcpMessage(
      {jsonrpc: '2.0', id: 28, method: 'tools/call', params: {name: 'contribsutra_issues', arguments: {}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(missingSnapshot.error.code, -32602);

    const badSkills = await handleMcpMessage(
      {jsonrpc: '2.0', id: 29, method: 'tools/call', params: {name: 'contribsutra_issues', arguments: {snapshot: snapshotPath, skills: [123]}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badSkills.error.code, -32602);

    const badStaleDays = await handleMcpMessage(
      {jsonrpc: '2.0', id: 30, method: 'tools/call', params: {name: 'contribsutra_issues', arguments: {snapshot: snapshotPath, staleDays: 0}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badStaleDays.error.code, -32602);

    const badAsOf = await handleMcpMessage(
      {jsonrpc: '2.0', id: 31, method: 'tools/call', params: {name: 'contribsutra_intel', arguments: {root: repoDir, asOf: 'not-a-date'}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badAsOf.error.code, -32602);

    const badOnly = await handleMcpMessage(
      {jsonrpc: '2.0', id: 32, method: 'tools/call', params: {name: 'contribsutra_intel', arguments: {root: repoDir, only: ['bogus']}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badOnly.error.code, -32602);

    const badRootString = await handleMcpMessage(
      {jsonrpc: '2.0', id: 33, method: 'tools/call', params: {name: 'contribsutra_scan', arguments: {root: ''}}},
      {allowedRoots: [repoDir]}
    );
    assert.equal(badRootString.error.code, -32602);

    await assert.rejects(
      () => handleMcpMessage({jsonrpc: '2.0', id: 34, method: 'ping'}, {allowedRoots: []}),
      /allowedRoots/
    );
    await assert.rejects(
      () => handleMcpMessage({jsonrpc: '2.0', id: 35, method: 'ping'}, {allowedRoots: ['']}),
      /allowedRoot/
    );
  });

  it('handles stdio JSON-RPC line framing over PassThrough streams', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const chunks = [];
    output.on('data', c => chunks.push(c.toString('utf8')));

    const server = startMcpServer({allowedRoots: [repoDir], input, output});

    // Split one JSON-RPC message across two chunks, include blank lines, notification, invalid JSON, and trailing message without newline.
    input.write('{"jsonrpc":"2.0","id":1,');
    input.write('"method":"ping"}\n\n');
    input.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    input.write('{not valid json}\n');
    input.write(`${'x'.repeat(1024 * 1024 + 10)}\n`);
    input.write('{"jsonrpc":"2.0","id":2,"method":"tools/list"}');
    input.end();

    await server.done;

    const lines = chunks.join('').trim().split('\n').map(l => JSON.parse(l));
    assert.equal(lines.length, 4);
    assert.deepEqual(lines[0], {jsonrpc: '2.0', id: 1, result: {}});
    assert.equal(lines[1].error.code, -32700);
    assert.equal(lines[2].error.code, -32600);
    assert.equal(lines[3].id, 2);
    assert.equal(lines[3].result.tools.length, 4);

    // Verify close() is idempotent and stops listening.
    const input2 = new PassThrough();
    const output2 = new PassThrough();
    const server2 = startMcpServer({allowedRoots: [repoDir], input: input2, output: output2});
    server2.close();
    input2.write('{"jsonrpc":"2.0","id":99,"method":"ping"}\n');
    await server2.done;
    assert.equal(output2.read(), null);
  });
});

describe('ContribSutra bridges (SARIF, Job Summary, Git Hooks, IDE Configs)', () => {
  const sampleReport = {
    sourceDirectory: 'sample-repo',
    mode: 'scan',
    asOf: '2026-04-01T00:00:00.000Z',
    intel: {toolVersion: '0.3.0'},
    summary: {total: 5, suppressed: 1},
    findings: [
      {
        id: 'SECRET_AWS_KEY',
        area: 'secrets',
        severity: 'critical',
        title: 'Possible AWS key in config',
        path: 'src\\config.js',
        line: 12,
        remediation: 'Rotate the credential and remove it from git.',
        confidence: 'exact',
        fingerprint: 'abcdef0123456789'
      },
      {
        id: 'DEP_VULN',
        area: 'dependencies',
        severity: 'high',
        title: 'Known advisory in package',
        path: './package-lock.json',
        line: 44,
        remediation: 'Upgrade to patched version.',
        confidence: 'exact'
      },
      {
        id: 'CI_UNPINNED',
        area: 'cicd',
        severity: 'medium',
        title: 'Workflow action not pinned to SHA',
        path: '.github/workflows/ci.yml',
        line: 18,
        remediation: 'Pin action to 40-char commit SHA.'
      },
      {
        id: 'IAC_DEFAULT',
        area: 'iac',
        severity: 'low',
        title: 'Permissive default rule',
        path: 'infra/main.tf',
        line: null
      },
      {
        id: 'CI_UNPINNED',
        area: 'cicd',
        severity: 'info',
        title: 'Informational duplicate rule',
        path: '',
        line: 0
      }
    ]
  };

  it('produces valid SARIF 2.1.0 JSON with severity mapping, rules, locations, and fingerprints', () => {
    const sarif = toSarif(sampleReport);
    assert.equal(sarif.$schema, 'https://json.schemastore.org/sarif-2.1.0.json');
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs.length, 1);

    const run = sarif.runs[0];
    assert.equal(run.tool.driver.name, 'ContribSutra AI');
    assert.equal(run.tool.driver.version, '0.3.0');
    // 5 findings with 1 duplicate ruleId -> 4 unique rules
    assert.equal(run.tool.driver.rules.length, 4);
    assert.equal(run.results.length, 5);

    assert.equal(run.results[0].level, 'error');
    assert.equal(run.results[0].locations[0].physicalLocation.artifactLocation.uri, 'src/config.js');
    assert.equal(run.results[0].locations[0].physicalLocation.region.startLine, 12);
    assert.equal(run.results[0].fingerprints['contribsutra/v1'], 'abcdef0123456789');

    assert.equal(run.results[1].level, 'error');
    assert.equal(run.results[1].locations[0].physicalLocation.artifactLocation.uri, 'package-lock.json');
    assert.match(run.results[1].fingerprints['contribsutra/v1'], /^[0-9a-f]{16}$/);

    assert.equal(run.results[2].level, 'warning');
    assert.equal(run.results[3].level, 'note');
    assert.equal(run.results[3].locations[0].physicalLocation.region, undefined);
    assert.equal(run.results[4].level, 'note');
    assert.equal(run.results[4].locations[0].physicalLocation.artifactLocation.uri, '.');

    assert.throws(() => toSarif(null), TypeError);
    assert.throws(() => toSarif({}), TypeError);
  });

  it('produces concise, bounded, secret-safe GitHub Actions job summaries', () => {
    const md = toJobSummary(sampleReport);
    assert.match(md, /## ContribSutra AI Intel Summary/);
    assert.match(md, /\*\*Repository:\*\* `sample-repo`/);
    assert.match(md, /\| 1 \| 1 \| 1 \| 1 \| 1 \|/);
    assert.match(md, /`SECRET_AWS_KEY`/);
    assert.match(md, /`src\/config\.js:12`/);

    const emptyMd = toJobSummary({findings: []});
    assert.match(emptyMd, /No findings matched/);

    // Verify bounding when there are >25 findings and secret redaction on titles
    const manyFindings = Array.from({length: 30}, (_, i) => ({
      id: `RULE_${i}`,
      severity: 'high',
      title: `Leak password=supersecretvalue${i}`,
      path: `file-${i}.js`,
      line: i + 1
    }));
    const bounded = toJobSummary({sourceDirectory: 'big-repo', findings: manyFindings});
    assert.match(bounded, /Showing 25 of 30 findings/);
    assert.doesNotMatch(bounded, /supersecretvalue0/);
    assert.ok(bounded.length <= 16000);

    assert.throws(() => toJobSummary('bad'), TypeError);
  });

  it('generates pre-commit and pre-push git hooks and rejects invalid kinds', () => {
    const preCommit = generateGitHook();
    assert.match(preCommit, /^#!\/usr\/bin\/env sh/);
    assert.match(preCommit, /contribsutra intel diff --root \. --staged --fail-on high/);

    const prePush = generateGitHook('pre-push');
    assert.match(prePush, /contribsutra intel diff --root \. --worktree --fail-on high/);

    assert.throws(() => generateGitHook('post-merge'), /Unsupported git hook kind/);
  });

  it('generates read-only VS Code and JetBrains bridge configs and rejects invalid hosts', () => {
    const vscode = generateIdeBridgeConfig();
    assert.equal(vscode.host, 'vscode');
    assert.equal(vscode.readOnly, true);
    assert.deepEqual(vscode.mcp.servers.contribsutra.args, ['mcp', '--root', '${workspaceFolder}']);
    assert.equal(vscode.tasks.tasks[0].command, 'contribsutra');

    const jetbrains = generateIdeBridgeConfig('jetbrains');
    assert.equal(jetbrains.host, 'jetbrains');
    assert.equal(jetbrains.readOnly, true);
    assert.deepEqual(jetbrains.mcp.mcpServers.contribsutra.args, ['mcp', '--root', '$PROJECT_DIR$']);
    assert.equal(jetbrains.externalTools[0].program, 'contribsutra');

    assert.throws(() => generateIdeBridgeConfig('vim'), /Unsupported IDE host/);
  });
});
