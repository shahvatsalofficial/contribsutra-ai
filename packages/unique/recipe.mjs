// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {existsSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {assessCommand} from './sandbox.mjs';

const MAX_ROOT_LEN = 1024;
const MAX_MD_LEN = 1024 * 1024;
const SHELL_LANGS = new Set(['', 'sh', 'bash', 'shell', 'zsh', 'console', 'powershell', 'ps1', 'cmd']);
const ASK_MAINTAINER = 'ask a maintainer';

const CONTRIBUTING_CANDIDATES = ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md'];
const PR_TEMPLATE_CANDIDATES = ['.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE.md', 'pull_request_template.md'];

const FORMATTER_CONFIGS = [
  {file: '.prettierrc', tool: 'prettier'},
  {file: '.prettierrc.json', tool: 'prettier'},
  {file: 'prettier.config.js', tool: 'prettier'},
  {file: 'rustfmt.toml', tool: 'rustfmt'},
  {file: '.rustfmt.toml', tool: 'rustfmt'}
];

const LINTER_CONFIGS = [
  {file: '.eslintrc', tool: 'eslint'},
  {file: '.eslintrc.json', tool: 'eslint'},
  {file: '.eslintrc.js', tool: 'eslint'},
  {file: '.eslintrc.cjs', tool: 'eslint'},
  {file: 'eslint.config.js', tool: 'eslint'},
  {file: 'eslint.config.mjs', tool: 'eslint'},
  {file: 'ruff.toml', tool: 'ruff'},
  {file: '.ruff.toml', tool: 'ruff'},
  {file: '.golangci.yml', tool: 'golangci-lint'},
  {file: '.golangci.yaml', tool: 'golangci-lint'}
];

const BEGINNER_LABELS = [
  'good-first-issue',
  'good first issue',
  'beginner',
  'easy',
  'up-for-grabs',
  'help wanted',
  'help-wanted',
  'starter',
  'first-timers-only'
];

/**
 * Fence-aware Markdown parser that handles ``` and ~~~ code fences, headings, lists, and shell commands.
 * @param {string} text
 */
export function parseMarkdownSections(text) {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  if (text.length > MAX_MD_LEN) {
    throw new RangeError(`Markdown input exceeds maximum length of ${MAX_MD_LEN} characters`);
  }

  const sections = [];
  const allCodeBlocks = [];
  const allCommands = [];

  let current = {heading: '(preamble)', level: 0, lines: [], listItems: [], codeBlocks: [], commands: []};
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceLang = '';
  let fenceLines = [];

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (!inFence) {
      const openMatch = /^\s*(`{3,}|~{3,})\s*([^\s`~]*).*$/.exec(line);
      if (openMatch) {
        inFence = true;
        fenceChar = openMatch[1][0];
        fenceLen = openMatch[1].length;
        fenceLang = (openMatch[2] || '').toLowerCase();
        fenceLines = [];
        continue;
      }

      const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
      if (headingMatch) {
        if (current.level > 0 || current.lines.length > 0 || current.codeBlocks.length > 0) {
          sections.push(current);
        }
        current = {
          heading: headingMatch[2].trim(),
          level: headingMatch[1].length,
          lines: [],
          listItems: [],
          codeBlocks: [],
          commands: []
        };
        continue;
      }

      const listMatch = /^\s*(?:[-*+]|\d+\.)\s+(.+)$/.exec(line);
      if (listMatch) {
        current.listItems.push(listMatch[1].trim());
      }
      if (line.trim().length > 0) {
        current.lines.push(line);
      }
    } else {
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(line)) {
        const block = {lang: fenceLang, content: fenceLines.join('\n'), heading: current.heading};
        current.codeBlocks.push(block);
        allCodeBlocks.push(block);

        if (SHELL_LANGS.has(fenceLang)) {
          for (const fl of fenceLines) {
            const trimmed = fl.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const cleaned = trimmed.replace(/^(?:\$|>)\s+/, '');
            if (cleaned) {
              current.commands.push(cleaned);
              allCommands.push({command: cleaned, heading: current.heading});
            }
          }
        }
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceLang = '';
        fenceLines = [];
      } else {
        fenceLines.push(line);
      }
    }
  }

  if (current.level > 0 || current.lines.length > 0 || current.codeBlocks.length > 0) {
    sections.push(current);
  }

  return {sections, allCodeBlocks, allCommands};
}

function readIfExists(root, rel) {
  const full = path.join(root, rel);
  if (!existsSync(full)) return null;
  try {
    return readFileSync(full, 'utf8');
  } catch {
    return null;
  }
}

function classifyCommandCategory(cmd, heading = '') {
  const h = heading.toLowerCase();
  const c = cmd.toLowerCase();
  if (/test|spec|pytest|vitest|jest|mocha|cargo test|go test|node --test/.test(c) || /test/.test(h)) return 'test';
  if (/lint|format|fmt|eslint|prettier|ruff|black|clippy|golangci|pre-commit/.test(c) || /lint|format|style/.test(h)) return 'lint';
  if (/build|compile|install|setup|ci|cargo build|go build|tsc/.test(c) || /build|setup|install/.test(h)) return 'build';
  return 'other';
}

/**
 * Build a structured project contribution recipe and 1-page Markdown summary.
 * @param {string} root
 */
export function buildProjectRecipe(root) {
  if (typeof root !== 'string' || root.trim().length === 0 || root.length > MAX_ROOT_LEN) {
    throw new TypeError('root must be a non-empty string within length bounds');
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Project root directory does not exist: ${root}`);
  }

  const sources = [];
  const formatters = new Set();
  const linters = new Set();
  const testFrameworks = new Set();
  const beginnerLabels = new Set();
  const commitConventions = [];
  const rawCommands = [];

  // Contributing docs
  let contributingText = '';
  for (const rel of CONTRIBUTING_CANDIDATES) {
    const content = readIfExists(root, rel);
    if (content !== null) {
      sources.push(rel);
      contributingText += `\n${content}`;
      const parsed = parseMarkdownSections(content);
      for (const item of parsed.allCommands) {
        rawCommands.push({command: item.command, source: rel, heading: item.heading});
      }
    }
  }

  // PR templates
  let prTemplate = null;
  for (const rel of PR_TEMPLATE_CANDIDATES) {
    const content = readIfExists(root, rel);
    if (content !== null) {
      sources.push(rel);
      prTemplate = {path: rel, sections: parseMarkdownSections(content).sections.map(s => s.heading)};
      break;
    }
  }

  // .editorconfig
  const editorConfigRaw = readIfExists(root, '.editorconfig');
  const editorConfig = editorConfigRaw !== null;
  if (editorConfig) sources.push('.editorconfig');

  // .pre-commit-config.yaml
  const preCommitRaw = readIfExists(root, '.pre-commit-config.yaml');
  const preCommit = preCommitRaw !== null;
  if (preCommit) {
    sources.push('.pre-commit-config.yaml');
    rawCommands.push({command: 'pre-commit run --all-files', source: '.pre-commit-config.yaml', heading: 'lint'});
  }

  // Formatter & linter configs
  for (const {file, tool} of FORMATTER_CONFIGS) {
    if (existsSync(path.join(root, file))) {
      sources.push(file);
      formatters.add(tool);
    }
  }
  for (const {file, tool} of LINTER_CONFIGS) {
    if (existsSync(path.join(root, file))) {
      sources.push(file);
      linters.add(tool);
    }
  }

  // pyproject.toml
  const pyproject = readIfExists(root, 'pyproject.toml');
  if (pyproject !== null) {
    sources.push('pyproject.toml');
    if (/\[tool\.ruff/i.test(pyproject)) linters.add('ruff');
    if (/\[tool\.black/i.test(pyproject)) formatters.add('black');
    if (/\[tool\.pytest/i.test(pyproject) || /pytest/i.test(pyproject)) {
      testFrameworks.add('pytest');
      rawCommands.push({command: 'pytest', source: 'pyproject.toml', heading: 'test'});
    }
  }

  // Cargo.toml
  const cargoToml = readIfExists(root, 'Cargo.toml');
  if (cargoToml !== null) {
    sources.push('Cargo.toml');
    testFrameworks.add('cargo-test');
    rawCommands.push({command: 'cargo build', source: 'Cargo.toml', heading: 'build'});
    rawCommands.push({command: 'cargo test', source: 'Cargo.toml', heading: 'test'});
    if (formatters.has('rustfmt')) {
      rawCommands.push({command: 'cargo fmt --check', source: 'Cargo.toml', heading: 'lint'});
    }
  }

  // go.mod
  const goMod = readIfExists(root, 'go.mod');
  if (goMod !== null) {
    sources.push('go.mod');
    testFrameworks.add('go-test');
    formatters.add('gofmt');
    rawCommands.push({command: 'go build ./...', source: 'go.mod', heading: 'build'});
    rawCommands.push({command: 'go test ./...', source: 'go.mod', heading: 'test'});
    if (linters.has('golangci-lint')) {
      rawCommands.push({command: 'golangci-lint run', source: '.golangci.yml', heading: 'lint'});
    }
  }

  // package.json
  const pkgRaw = readIfExists(root, 'package.json');
  if (pkgRaw !== null) {
    sources.push('package.json');
    try {
      const pkg = JSON.parse(pkgRaw);
      const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
      for (const [name, scriptCmd] of Object.entries(scripts)) {
        if (typeof scriptCmd === 'string') {
          rawCommands.push({command: `npm run ${name}`, source: 'package.json', heading: name});
          if (/node\s+--test/.test(scriptCmd)) testFrameworks.add('node:test');
        }
      }
      const allDeps = {...(pkg.dependencies || {}), ...(pkg.devDependencies || {})};
      for (const fw of ['vitest', 'jest', 'mocha', 'ava', 'tap', 'playwright', 'cypress']) {
        if (allDeps[fw]) testFrameworks.add(fw);
      }
      if (allDeps.eslint) linters.add('eslint');
      if (allDeps.prettier) formatters.add('prettier');
    } catch {
      // Ignore malformed package.json
    }
  }

  // Extract conventions & beginner labels from contributingText
  if (/conventional\s+commits?/i.test(contributingText)) commitConventions.push('Conventional Commits');
  if (/signed-off-by|\bdco\b/i.test(contributingText)) commitConventions.push('DCO (Signed-off-by)');
  if (/gpg|ssh\s+sign/i.test(contributingText)) commitConventions.push('Signed commits (GPG/SSH)');

  const lowerDoc = contributingText.toLowerCase();
  for (const label of BEGINNER_LABELS) {
    if (lowerDoc.includes(label)) beginnerLabels.add(label);
  }

  // Deduplicate and tag commands
  const seenCmds = new Set();
  const commands = [];
  for (const item of rawCommands) {
    if (seenCmds.has(item.command)) continue;
    seenCmds.add(item.command);
    const assessment = assessCommand(item.command);
    commands.push({
      command: item.command,
      source: item.source,
      category: classifyCommandCategory(item.command, item.heading),
      risk: assessment.risk,
      reasons: assessment.reasons
    });
  }

  const byCat = cat => commands.filter(c => c.category === cat);
  const buildCmds = byCat('build');
  const testCmds = byCat('test');
  const lintCmds = byCat('lint');

  const sections = {
    build: buildCmds.length > 0 ? buildCmds.map(c => c.command) : ASK_MAINTAINER,
    test: testCmds.length > 0 ? testCmds.map(c => c.command) : ASK_MAINTAINER,
    lint: lintCmds.length > 0 || linters.size > 0 || formatters.size > 0
      ? [...lintCmds.map(c => c.command), ...linters, ...formatters]
      : ASK_MAINTAINER,
    commits: commitConventions.length > 0 ? commitConventions : ASK_MAINTAINER,
    review: prTemplate ? `PR template at ${prTemplate.path}` : ASK_MAINTAINER
  };

  const fmtSection = val => (Array.isArray(val) ? val.join(', ') : val);
  const cmdLines = commands.length > 0
    ? commands.map(c => `- \`${c.command}\` [${c.risk}] (${c.source})`).join('\n')
    : `- ${ASK_MAINTAINER}`;

  const markdown = [
    `# Project Contribution Recipe`,
    ``,
    `- **Build:** ${fmtSection(sections.build)}`,
    `- **Test:** ${fmtSection(sections.test)}`,
    `- **Lint & Format:** ${fmtSection(sections.lint)}`,
    `- **Commits:** ${fmtSection(sections.commits)}`,
    `- **Review:** ${fmtSection(sections.review)}`,
    `- **Beginner Labels:** ${beginnerLabels.size > 0 ? [...beginnerLabels].join(', ') : 'none detected'}`,
    `- **EditorConfig:** ${editorConfig ? 'yes' : 'no'} | **Pre-commit:** ${preCommit ? 'yes' : 'no'}`,
    ``,
    `## Commands`,
    cmdLines
  ].join('\n');

  return {
    root,
    sources,
    testFrameworks: [...testFrameworks],
    formatters: [...formatters],
    linters: [...linters],
    preCommit,
    editorConfig,
    prTemplate,
    beginnerLabels: [...beginnerLabels],
    sections,
    commands,
    markdown
  };
}
