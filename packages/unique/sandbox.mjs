// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';

const MAX_CMD_LEN = 4096;
const MAX_ROOT_LEN = 1024;
const MAX_OUTPUT_CHARS = 32768;
const SAFE_IMAGE_RE = /^[A-Za-z0-9._:/@-]{1,256}$/;
const SAFE_MEMORY_RE = /^\d+[bkmgBKMG]?$/;
const SAFE_CPUS_RE = /^\d+(?:\.\d+)?$/;

const DANGEROUS_PATTERNS = [
  {re: /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|-r\s+-f|-f\s+-r)\b/i, reason: 'Recursive force delete (rm -rf)'},
  {re: /\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh|dash|ksh|python|node|perl)\b/i, reason: 'Piping remote download directly to shell/interpreter'},
  {re: /\bsudo\b/i, reason: 'Privilege escalation via sudo'},
  {re: /(?:^|[;&|]\s*)eval\b/i, reason: 'Dynamic shell evaluation via eval'},
  {re: /\bchmod\s+(?:-R\s+)?0?777\b/i, reason: 'World-writable permissions (chmod 777)'},
  {re: /\bdd\s+if=/i, reason: 'Raw disk/device copy via dd'},
  {re: /\bmkfs(?:\.[a-z0-9]+)?\b/i, reason: 'Filesystem formatting via mkfs'},
  {re: /:\(\)\s*\{/, reason: 'Fork bomb pattern detected'},
  {re: />\s*\/dev\/(?!null\b|stdout\b|stderr\b)/i, reason: 'Redirecting output to raw device under /dev/'},
  {re: /(?:`[^`]*\b(?:curl|wget|nc|ncat|ssh|scp)\b[^`]*`|\$\([^)]*\b(?:curl|wget|nc|ncat|ssh|scp)\b[^)]*\))/i, reason: 'Subshell or backtick containing network command'},
  {re: /\b(?:nc|ncat)\b[^\n]*\s-e\b|\/dev\/tcp\//i, reason: 'Reverse shell pattern detected'}
];

const REVIEW_PATTERNS = [
  {re: /\b(?:curl|wget|ssh|scp|git\s+push|npm\s+publish|pip\s+install|npx)\b/i, reason: 'Network or package-install command requires review'},
  {re: /(?:&&|\|\||[;|]|>>?)/, reason: 'Shell chaining, piping, or redirection requires review'},
  {re: /(?:`[^`]+`|\$\([^)]+\))/, reason: 'Command substitution requires review'},
  {re: /\b(?:sh|bash|zsh)\s+-c\b|\b(?:node|python3?|ruby|perl)\s+-e\b/i, reason: 'Inline script execution requires review'}
];

const SAFE_PREFIX_RE = /^(?:npm\s+(?:test|run\s+[\w:.-]+|ci)|pnpm\s+(?:test|run\s+[\w:.-]+)|yarn\s+(?:test|run\s+[\w:.-]+)|node\s+--test(?:\s+[\w./-]+)*|pytest(?:\s+[\w./=-]+)*|cargo\s+(?:test|check|clippy|fmt(?:\s+--check)?)(?:\s+[\w./=-]+)*|go\s+(?:test|vet|build)(?:\s+[\w./=-]+)*|mvn\s+test|gradle\s+test|make\s+(?:test|check|lint|build)|npx?\s+)?(?:eslint|prettier|ruff|black|flake8|mypy|vitest|jest|mocha|tsc|golangci-lint|echo)\b|^(?:npm\s+(?:test|run\s+[\w:.-]+|ci)|pnpm\s+(?:test|run\s+[\w:.-]+)|yarn\s+(?:test|run\s+[\w:.-]+)|node\s+--test|pytest|cargo\s+(?:test|check|clippy|fmt)|go\s+(?:test|vet|build)|mvn\s+test|gradle\s+test|make\s+(?:test|check|lint|build))\b/;

/**
 * Assess shell command risk.
 * @param {string} cmd
 * @returns {{risk: 'safe' | 'review_first' | 'dangerous', reasons: string[]}}
 */
export function assessCommand(cmd) {
  if (typeof cmd !== 'string' || cmd.trim().length === 0) {
    return {risk: 'dangerous', reasons: ['Command must be a non-empty string']};
  }
  if (cmd.length > MAX_CMD_LEN) {
    return {risk: 'dangerous', reasons: [`Command exceeds maximum length of ${MAX_CMD_LEN} characters`]};
  }
  const trimmed = cmd.trim();
  const dangerousReasons = [];
  for (const {re, reason} of DANGEROUS_PATTERNS) {
    if (re.test(trimmed)) dangerousReasons.push(reason);
  }
  if (dangerousReasons.length > 0) {
    return {risk: 'dangerous', reasons: dangerousReasons};
  }

  const reviewReasons = [];
  for (const {re, reason} of REVIEW_PATTERNS) {
    if (re.test(trimmed)) reviewReasons.push(reason);
  }
  if (reviewReasons.length > 0) {
    return {risk: 'review_first', reasons: reviewReasons};
  }

  if (!SAFE_PREFIX_RE.test(trimmed)) {
    return {risk: 'review_first', reasons: ['Command is not in the recognized safe test/lint allowlist']};
  }

  return {risk: 'safe', reasons: []};
}

function defaultRunner(bin, args, options) {
  return spawnSync(bin, args, {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    ...options
  });
}

function runLocalProcess({exec, root, command, timeoutMs}) {
  const shell = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'sh';
  const args = process.platform === 'win32' ? ['/d', '/s', '/c', command] : ['-c', command];
  const gitCheck = exec('git', ['rev-parse', 'HEAD'], {cwd: root, timeout: 5000});
  const commit = gitCheck && !gitCheck.error && gitCheck.status === 0 ? (gitCheck.stdout || '').trim() : null;
  const runResult = exec(shell, args, {cwd: root, timeout: timeoutMs, windowsHide: true});
  const timedOut = Boolean(runResult?.error && (runResult.error.code === 'ETIMEDOUT' || runResult.signal === 'SIGTERM'));
  const exitCode = typeof runResult?.status === 'number' ? runResult.status : 1;
  const out = capOutput(runResult?.stdout);
  const err = capOutput(runResult?.stderr);
  const outputSha256 = createHash('sha256').update(`${out.text}\n---STDERR---\n${err.text}`).digest('hex');
  const passed = exitCode === 0 && !timedOut && !runResult?.error;
  return {
    status: passed ? 'verified_pass' : 'verified_fail',
    evidenceChannel: 'verified_local_process',
    reason: 'Docker was not available. The approved command ran on this machine. The network was not blocked. This is not a sandbox result.',
    passed,
    exitCode,
    timedOut,
    command,
    commit,
    outputSha256,
    stdout: out.text,
    stderr: err.text,
    truncated: out.truncated || err.truncated,
    environment: {
      sandbox: 'none',
      network: 'not_isolated',
      readOnly: false,
      runner: 'local-process'
    }
  };
}

function capOutput(text) {
  const str = typeof text === 'string' ? text : '';
  if (str.length <= MAX_OUTPUT_CHARS) {
    return {text: str, truncated: false};
  }
  return {text: str.slice(0, MAX_OUTPUT_CHARS), truncated: true};
}

/**
 * Execute tests in an isolated Docker sandbox with strict approval and fallback semantics.
 */
export function runSandboxedTests({
  root,
  command,
  approved,
  approvedCommand,
  image = 'node:22-alpine',
  timeoutMs = 60000,
  memory = '512m',
  cpus = '1',
  runner
} = {}) {
  if (typeof root !== 'string' || root.trim().length === 0 || root.length > MAX_ROOT_LEN) {
    throw new TypeError('root must be a non-empty string within length bounds');
  }
  if (typeof image !== 'string' || !SAFE_IMAGE_RE.test(image)) {
    throw new TypeError('image must be a valid Docker image reference');
  }
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600000) {
    throw new RangeError('timeoutMs must be a finite number between 1000 and 600000');
  }
  if (typeof memory !== 'string' || !SAFE_MEMORY_RE.test(memory)) {
    throw new TypeError('memory must be a valid Docker memory limit (e.g. 512m)');
  }
  const cpusStr = String(cpus);
  if (!SAFE_CPUS_RE.test(cpusStr)) {
    throw new TypeError('cpus must be a positive numeric string or number');
  }

  const assessment = assessCommand(command);
  if (assessment.risk === 'dangerous') {
    return {
      status: 'refused',
      evidenceChannel: 'refused',
      reason: 'Dangerous command refused',
      risk: assessment.risk,
      reasons: assessment.reasons,
      command,
      passed: false
    };
  }

  if (approved !== true || approvedCommand !== command) {
    return {
      status: 'approval_required',
      evidenceChannel: 'not_run',
      reason: 'Explicit approval matching the exact command is required before running',
      risk: assessment.risk,
      reasons: assessment.reasons,
      command,
      passed: null
    };
  }

  const exec = typeof runner === 'function' ? runner : defaultRunner;

  const dockerCheck = exec('docker', ['--version'], {timeout: 5000});
  if (!dockerCheck || dockerCheck.error || dockerCheck.status !== 0) {
    return runLocalProcess({exec, root, command, timeoutMs});
  }

  const dockerVersion = (dockerCheck.stdout || '').trim();
  const gitCheck = exec('git', ['rev-parse', 'HEAD'], {cwd: root, timeout: 5000});
  const commit = gitCheck && !gitCheck.error && gitCheck.status === 0 ? (gitCheck.stdout || '').trim() : null;

  const resolvedRoot = path.resolve(root);
  const dockerArgs = [
    'run',
    '--rm',
    '--network', 'none',
    '--read-only',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
    '--cpus', cpusStr,
    '--memory', memory,
    '-v', `${resolvedRoot}:/workspace:ro`,
    '-w', '/workspace',
    image,
    'sh', '-c', command
  ];

  const runResult = exec('docker', dockerArgs, {timeout: timeoutMs});
  const timedOut = Boolean(runResult?.error && runResult.error.code === 'ETIMEDOUT');
  const exitCode = typeof runResult?.status === 'number' ? runResult.status : 1;
  const out = capOutput(runResult?.stdout);
  const err = capOutput(runResult?.stderr);
  const outputSha256 = createHash('sha256')
    .update(`${out.text}\n---STDERR---\n${err.text}`)
    .digest('hex');

  const passed = exitCode === 0 && !timedOut && !runResult?.error;

  return {
    status: passed ? 'verified_pass' : 'verified_fail',
    evidenceChannel: 'verified_sandbox_run',
    passed,
    exitCode,
    timedOut,
    command,
    commit,
    outputSha256,
    stdout: out.text,
    stderr: err.text,
    truncated: out.truncated || err.truncated,
    environment: {
      image,
      memory,
      cpus: cpusStr,
      network: 'none',
      readOnly: true,
      dockerVersion
    }
  };
}
