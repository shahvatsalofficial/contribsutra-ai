// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// CI/CD and supply-chain integrity: GitHub Actions workflows, install scripts, publish provenance.
import {finding, lineRules} from './common.mjs';

const INJECTABLE = /\$\{\{\s*(?:github\.event\.(?:issue\.(?:title|body)|pull_request\.(?:title|body|head\.ref|head\.label|head\.repo\.default_branch)|comment\.body|review\.body|review_comment\.body|discussion\.(?:title|body)|head_commit\.(?:message|author\.(?:email|name))|commits\[[^\]]*\]\.(?:message|author\.(?:email|name))|pages\[[^\]]*\]\.page_name)|github\.head_ref)\s*\}\}/;
const FULL_SHA = /^[0-9a-f]{40}$/;

export const WORKFLOW_RULES = [
  {id: 'CI_PIPE_TO_SHELL', severity: 'medium', title: 'Workflow downloads and runs code in one step', re: /\b(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/i, remediation: 'Download, verify a checksum, then run.'},
  {id: 'CI_UNSECURE_COMMANDS', severity: 'high', title: 'Deprecated unsafe workflow commands are re-enabled', re: /ACTIONS_ALLOW_UNSECURE_COMMANDS\s*:\s*["']?true/i, remediation: 'Remove it and use GITHUB_ENV and GITHUB_PATH files.'},
  {id: 'CI_WRITE_ALL', severity: 'high', title: 'Workflow token has write access to everything', re: /^\s*permissions:\s*write-all\b/, remediation: 'List only the scopes each job needs.'},
  {id: 'CI_SELF_HOSTED', severity: 'low', title: 'Job runs on a self-hosted runner', re: /^\s*(?:-\s*)?runs-on:\s*\[?\s*["']?self-hosted/, remediation: 'Self-hosted runners must never run code from forks.'}
];

/** Expressions inside run: and github-script script: bodies are expanded before the shell or JS sees them. */
function injectionFindings(rel, lines) {
  const out = [];
  let block = null; // indent of the key that opened a block scalar
  lines.forEach((line, i) => {
    const lead = line.length - line.trimStart().length;
    if (block !== null && line.trim() && lead <= block) block = null;
    const key = /^(\s*)(?:-\s*)?(run|script):\s*(.*)$/.exec(line);
    let body = null;
    if (key) {
      const rest = key[3].trim();
      if (/^[|>][+-]?\d*\s*(?:#.*)?$/.test(rest)) { block = key[1].length; return; }
      body = rest;
    } else if (block !== null) body = line;
    if (body && INJECTABLE.test(body)) {
      out.push(finding({id: 'CI_SCRIPT_INJECTION', area: 'cicd', severity: 'high', title: 'Untrusted text from the event is placed straight into a script', path: rel, line: i + 1, evidence: line.trim(), remediation: 'Pass it through an environment variable and quote it in the script.', confidence: 'exact', key: `${i}:${line.trim()}`.slice(0, 120)}));
    }
  });
  return out;
}
function analyzeWorkflow(rel, text) {
  const lines = text.split(/\r?\n/);
  const out = [...lineRules(text, rel, WORKFLOW_RULES, {area: 'cicd'}), ...injectionFindings(rel, lines)];
  lines.forEach((line, i) => {
    const m = /^\s*(?:-\s*)?uses:\s*["']?([^\s"'#]+)/.exec(line);
    if (!m) return;
    const [action, ref] = m[1].split('@');
    if (action.startsWith('./') || action.startsWith('docker://')) return;
    if (ref === undefined || !FULL_SHA.test(ref)) {
      const official = /^actions\//.test(action);
      out.push(finding({id: 'CI_UNPINNED_ACTION', area: 'cicd', severity: official ? 'low' : 'medium', title: `${action} is pinned to ${ref ? `"${ref}"` : 'nothing'}, a tag or branch that can move`, path: rel, line: i + 1, evidence: line.trim(), remediation: 'Pin the full 40-character commit SHA and keep the tag in a comment.', confidence: 'exact', key: `${action}@${ref}`}));
    }
  });
  const hasTarget = /^\s*(?:on:\s*)?(?:-\s*)?pull_request_target\b|^\s+pull_request_target:|\bon:\s*\[[^\]]*pull_request_target/m.test(text);
  if (hasTarget) {
    const checkout = lines.findIndex((l, i) => /actions\/checkout/.test(l) && lines.slice(i, i + 8).some(x => /ref:\s*\$\{\{\s*github\.(?:event\.pull_request\.head\.(?:sha|ref)|head_ref)/.test(x)));
    const line = lines.findIndex(l => /pull_request_target/.test(l)) + 1;
    if (checkout >= 0) out.push(finding({id: 'CI_PWN_REQUEST', area: 'cicd', severity: 'critical', title: 'pull_request_target checks out the pull request head: untrusted code runs with repository secrets', path: rel, line: checkout + 1, evidence: lines[checkout].trim(), remediation: 'Do not check out the PR head under pull_request_target. Split into an unprivileged pull_request job and a separate workflow_run job.', confidence: 'exact', key: 'pwn'}));
    else out.push(finding({id: 'CI_PULL_REQUEST_TARGET', area: 'cicd', severity: 'medium', title: 'Workflow uses pull_request_target, which runs with secrets for fork PRs', path: rel, line, evidence: 'pull_request_target trigger', remediation: 'Confirm it never checks out or runs code from the PR.', confidence: 'heuristic', key: 'target'}));
  }
  if (!/^permissions:/m.test(text) && !/^\s{4,}permissions:/m.test(text)) out.push(finding({id: 'CI_NO_PERMISSIONS', area: 'cicd', severity: 'medium', title: 'Workflow sets no permissions block, so the token gets the repository default', path: rel, line: 1, evidence: 'no permissions: key', remediation: 'Add "permissions: contents: read" at the top and widen per job.', confidence: 'exact', key: 'perms'}));
  return out;
}

export async function analyzeCicd(ctx) {
  const findings = [];
  const workflows = ctx.match(/^\.github\/workflows\/[^/]+\.ya?ml$/).slice(0, 50);
  let publishes = false, provenance = false;
  for (const rel of workflows) {
    const f = await ctx.read(rel);
    if (!f) continue;
    findings.push(...analyzeWorkflow(rel, f.text));
    if (/\bnpm\s+publish\b/.test(f.text)) { publishes = true; if (/--provenance|NPM_CONFIG_PROVENANCE\s*:\s*["']?true|id-token:\s*write/.test(f.text)) provenance = true; }
  }
  for (const rel of ctx.match(/(^|\/)package\.json$/).slice(0, 20)) {
    const f = await ctx.read(rel);
    let pkg = null;
    try { pkg = f && JSON.parse(f.text); } catch { pkg = null; }
    if (!pkg || typeof pkg !== 'object') continue;
    for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
      const cmd = pkg.scripts?.[hook];
      if (typeof cmd !== 'string') continue;
      const risky = /\b(?:curl|wget)\b|\|\s*(?:ba)?sh\b|\beval\b|base64\s+(?:-d|--decode)|https?:\/\//i.test(cmd);
      findings.push(finding({id: risky ? 'INSTALL_SCRIPT_RISKY' : 'INSTALL_SCRIPT', area: 'cicd', severity: risky ? 'high' : 'info', title: `package.json runs "${hook}" automatically when you install${risky ? ' and it reaches the network or evals' : ''}`, path: rel, evidence: `${hook}: ${cmd}`, remediation: 'Read the script. Install with --ignore-scripts if you only need to read or test.', confidence: 'exact', key: `${hook}:${cmd}`}));
    }
    if (pkg.private !== true && pkg.name && !pkg.publishConfig?.provenance && !provenance) {
      findings.push(finding({id: 'NO_PROVENANCE', area: 'cicd', severity: 'info', title: `${pkg.name} is publishable but no publish workflow signs provenance`, path: rel, evidence: publishes ? 'npm publish without --provenance' : 'no publish workflow found', remediation: 'Publish from CI with --provenance (needs id-token: write).', confidence: 'heuristic', key: pkg.name}));
    }
  }
  return {findings, data: {workflows: workflows.length}};
}
