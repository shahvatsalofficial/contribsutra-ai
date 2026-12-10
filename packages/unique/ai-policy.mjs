// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const POLICY_FILES = [
  'AI_POLICY.md',
  'CONTRIBUTING.md',
  '.github/CONTRIBUTING.md',
  'README.md',
  'SECURITY.md',
  '.github/pull_request_template.md',
];

const STATUS_PRIORITY = {
  banned: 3,
  human_review_only: 2,
  allowed_with_disclosure: 1,
  unspecified: 0,
};

const POLICY_PATTERNS = [
  {
    status: 'banned',
    regex: /\b(?:no\s+ai(?:-generated|\s+generated|\s+assisted)?\s+(?:code|prs?|pull\s+requests?|contributions?)|ai(?:-generated|\s+generated)?\s+(?:code|prs?|pull\s+requests?|contributions?)\s+(?:are|is)\s+(?:not\s+(?:accepted|allowed|permitted)|prohibited|banned|forbidden|disallowed)|do\s+not\s+(?:submit|use)\s+(?:ai|llm)(?:-generated|\s+generated)?\s+(?:code|prs?|pull\s+requests?|contributions?)|llm(?:-generated|\s+generated)?\s+(?:code|prs?|contributions?)\s+(?:are|is)\s+(?:prohibited|banned|not\s+accepted|rejected))\b/i,
  },
  {
    status: 'human_review_only',
    regex: /\b(?:human\s+review\s+only|human-authored\s+only|(?:must|shall)\s+be\s+(?:fully\s+)?reviewed\s+(?:and\s+understood\s+)?by\s+a\s+human|human\s+oversight\s+(?:is\s+)?required)\b/i,
  },
  {
    status: 'allowed_with_disclosure',
    regex: /\b(?:disclose\s+(?:any\s+)?(?:ai|llm)|ai\s+disclosure|declare\s+(?:any\s+)?(?:ai|llm)|assisted-by:|co-authored-by:.*(?:ai|copilot|claude|cursor)|(?:ai|llm)(?:-assisted|\s+assisted)?\s+(?:contributions?|code|prs?)\s+(?:are\s+)?(?:allowed|permitted|welcome)\s+(?:if|when|with)\s+(?:you\s+)?(?:disclose|disclosure|mention|note))\b/i,
  },
];

function assertDirectory(root) {
  if (typeof root !== 'string' || root.trim().length === 0) {
    throw new TypeError('root must be a non-empty string');
  }
  const resolved = path.resolve(root);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`root directory does not exist: ${resolved}`);
  }
  return resolved;
}

export function detectAiPolicy(root) {
  const resolvedRoot = assertDirectory(root);
  const scannedFiles = [];
  const matches = [];

  for (const relFile of POLICY_FILES) {
    const absPath = path.join(resolvedRoot, relFile);
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) continue;
    scannedFiles.push(relFile);
    const lines = fs.readFileSync(absPath, 'utf8').split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i].trim();
      if (!lineText) continue;
      for (const rule of POLICY_PATTERNS) {
        if (rule.regex.test(lineText)) {
          matches.push({
            status: rule.status,
            file: relFile,
            line: i + 1,
            excerpt: lineText.slice(0, 240),
          });
          break;
        }
      }
    }
  }

  let best = null;
  for (const match of matches) {
    if (!best || STATUS_PRIORITY[match.status] > STATUS_PRIORITY[best.status]) {
      best = match;
    }
  }

  return {
    status: best ? best.status : 'unspecified',
    evidence: best ? {file: best.file, line: best.line, excerpt: best.excerpt} : null,
    matches,
    scannedFiles,
  };
}

export function evaluateAiGate(policy, options = {}) {
  if (!policy || typeof policy !== 'object' || !(policy.status in STATUS_PRIORITY)) {
    throw new TypeError('policy must be a valid object returned by detectAiPolicy');
  }
  const {overrideReason} = options || {};

  if (policy.status === 'banned') {
    if (typeof overrideReason === 'string' && overrideReason.trim().length >= 15) {
      const cleanReason = overrideReason.trim();
      return {
        allowed: true,
        hardStop: false,
        overridden: true,
        overrideReason: cleanReason,
        status: 'banned',
        requiresDisclosure: false,
        message: `AI ban overridden with written reason: ${cleanReason}`,
      };
    }
    return {
      allowed: false,
      hardStop: true,
      overridden: false,
      overrideReason: null,
      status: 'banned',
      requiresDisclosure: false,
      message: 'Hard stop: repository policy bans AI-generated contributions. Provide a written overrideReason (>= 15 chars) only if you have explicit maintainer exception.',
    };
  }

  if (policy.status === 'allowed_with_disclosure') {
    return {
      allowed: true,
      hardStop: false,
      overridden: false,
      overrideReason: null,
      status: 'allowed_with_disclosure',
      requiresDisclosure: true,
      message: 'AI assistance is allowed with explicit disclosure in the pull request.',
    };
  }

  if (policy.status === 'human_review_only') {
    return {
      allowed: true,
      hardStop: false,
      overridden: false,
      overrideReason: null,
      status: 'human_review_only',
      requiresDisclosure: true,
      message: 'Repository requires full human review and authorship verification before submission.',
    };
  }

  return {
    allowed: true,
    hardStop: false,
    overridden: false,
    overrideReason: null,
    status: 'unspecified',
    requiresDisclosure: false,
    message: 'No explicit AI policy detected; disclose assistance transparently as good practice.',
  };
}

export function generateAiDisclosure(policy, options = {}) {
  if (!policy || typeof policy !== 'object' || !(policy.status in STATUS_PRIORITY)) {
    throw new TypeError('policy must be a valid object returned by detectAiPolicy');
  }
  const tool = options.tool === undefined ? 'AI coding assistant' : options.tool;
  const scope = options.scope === undefined ? 'code drafting and test review' : options.scope;

  if (typeof tool !== 'string' || tool.trim().length === 0 || tool.length > 120) {
    throw new TypeError('tool must be a non-empty string (<= 120 chars)');
  }
  if (typeof scope !== 'string' || scope.trim().length === 0 || scope.length > 240) {
    throw new TypeError('scope must be a non-empty string (<= 240 chars)');
  }

  const cleanTool = tool.trim();
  const cleanScope = scope.trim();
  const ref = policy.evidence ? ` (per ${policy.evidence.file}:${policy.evidence.line})` : '';

  if (policy.status === 'banned') {
    return `AI Policy Notice${ref}: This repository prohibits AI-generated contributions. Do not submit AI-generated changes without an explicit maintainer exception.`;
  }
  if (policy.status === 'human_review_only') {
    return `AI Disclosure${ref}: Assisted by ${cleanTool} for ${cleanScope}. All changes were independently understood, manually reviewed, and verified by a human contributor.`;
  }
  if (policy.status === 'allowed_with_disclosure') {
    return `AI Disclosure${ref}: Assisted-by ${cleanTool} (${cleanScope}). All generated suggestions were reviewed and tested by the author.`;
  }
  return `AI Disclosure: Assisted by ${cleanTool} for ${cleanScope}. All changes were reviewed and tested locally by the author.`;
}

function collectFilesRecursive(baseAbs, relPrefix, predicate, results) {
  if (!fs.existsSync(baseAbs)) return;
  const stat = fs.lstatSync(baseAbs);
  if (stat.isSymbolicLink() || !stat.isDirectory()) return;

  const entries = fs.readdirSync(baseAbs, {withFileTypes: true})
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const dirent of entries) {
    if (dirent.isSymbolicLink()) continue;
    const abs = path.join(baseAbs, dirent.name);
    const rel = `${relPrefix}/${dirent.name}`;
    if (dirent.isDirectory()) {
      collectFilesRecursive(abs, rel, predicate, results);
    } else if (dirent.isFile() && predicate(dirent.name)) {
      results.push({rel, abs});
    }
  }
}

function sha256File(absPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

export function computeSkillManifest(root) {
  const resolvedRoot = assertDirectory(root);
  const targets = [];

  collectFilesRecursive(
    path.join(resolvedRoot, 'skills'),
    'skills',
    name => name === 'SKILL.md',
    targets,
  );
  collectFilesRecursive(
    path.join(resolvedRoot, '.claude', 'agents'),
    '.claude/agents',
    name => name.endsWith('.md'),
    targets,
  );

  targets.sort((a, b) => a.rel.localeCompare(b.rel));
  const files = {};
  for (const item of targets) {
    files[item.rel] = sha256File(item.abs);
  }
  return {
    algorithm: 'sha256',
    files,
    count: targets.length,
  };
}

export function verifySkillIntegrity(root, expectedManifest) {
  if (!expectedManifest || typeof expectedManifest !== 'object' || Array.isArray(expectedManifest)) {
    throw new TypeError('expectedManifest must be an object');
  }
  const expectedFiles = expectedManifest.files && typeof expectedManifest.files === 'object'
    ? expectedManifest.files
    : expectedManifest;

  const current = computeSkillManifest(root);
  const modified = [];
  const missing = [];
  const unknown = [];

  for (const [relPath, expectedHash] of Object.entries(expectedFiles)) {
    if (!(relPath in current.files)) {
      missing.push(relPath);
    } else if (current.files[relPath] !== expectedHash) {
      modified.push({path: relPath, expected: expectedHash, actual: current.files[relPath]});
    }
  }
  for (const relPath of Object.keys(current.files)) {
    if (!(relPath in expectedFiles)) {
      unknown.push(relPath);
    }
  }

  modified.sort((a, b) => a.path.localeCompare(b.path));
  missing.sort();
  unknown.sort();

  const supplyChainRisk = modified.length > 0 || missing.length > 0 || unknown.length > 0;
  return {
    ok: !supplyChainRisk,
    supplyChainRisk,
    modified,
    missing,
    unknown,
    checkedCount: current.count,
  };
}
