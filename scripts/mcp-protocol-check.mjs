// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const child = spawn(process.execPath, ['packages/cli/index.mjs', 'mcp', '--root', root], {
  cwd: root,
  stdio: ['pipe', 'pipe', 'inherit']
});

let buffer = '';
const waiters = new Map();

child.stdout.on('data', chunk => {
  buffer += chunk.toString('utf8');
  let idx = buffer.indexOf('\n');
  while (idx !== -1) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    idx = buffer.indexOf('\n');
    if (!line) continue;
    const msg = JSON.parse(line);
    const waiter = waiters.get(msg.id);
    if (waiter) {
      waiters.delete(msg.id);
      waiter(msg);
    }
  }
});

function rpc(id, method, params) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${method}`)), 60000);
    waiters.set(id, msg => {
      clearTimeout(timer);
      resolve(msg);
    });
    child.stdin.write(`${JSON.stringify({jsonrpc: '2.0', id, method, params})}\n`);
  });
}

const init = await rpc(1, 'initialize', {protocolVersion: '2024-11-05', capabilities: {}, clientInfo: {name: 'contribsutra-ci', version: '0.4.1'}});
if (init.error || !init.result) {
  console.error(init);
  process.exit(1);
}
const listed = await rpc(2, 'tools/list', {});
const names = (listed.result?.tools || []).map(t => t.name);
for (const name of ['contribsutra_scan', 'contribsutra_issues', 'contribsutra_intel', 'contribsutra_secrets']) {
  if (!names.includes(name)) {
    console.error(`missing tool ${name}`);
    process.exit(1);
  }
}
const called = await rpc(3, 'tools/call', {name: 'contribsutra_scan', arguments: {root}});
const text = called.result?.content?.[0]?.text || '';
const body = JSON.parse(text);
if (body.untrusted !== true || !body.data) {
  console.error('scan result was not labelled untrusted');
  process.exit(1);
}
child.stdin.end();
child.kill();
console.log('MCP stdio protocol check passed against the real CLI. This does not start Cursor, Claude Code, or Copilot.');
process.exit(0);
