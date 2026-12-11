// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

const MAX_PATH_LEN = 4096;
const MAX_FILE_BYTES = 512 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'target', '.next', 'coverage', 'vendor']);

function readBoundedText(filePath) {
  if (!existsSync(filePath)) return null;
  const st = statSync(filePath);
  if (!st.isFile() || st.size > MAX_FILE_BYTES) return null;
  return readFileSync(filePath, 'utf8');
}

function toPosix(rel) {
  return rel.split(path.sep).join('/');
}

function parsePnpmWorkspaceYaml(text) {
  const globs = [];
  const lines = text.split(/\r?\n/);
  let inPackages = false;
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '');
    if (/^\s*packages\s*:\s*$/.test(line)) {
      inPackages = true;
      continue;
    }
    if (inPackages) {
      const item = line.match(/^\s*-\s*['"]?([^'"]+)['"]?\s*$/);
      if (item) {
        const g = item[1].trim();
        if (g && !g.startsWith('!')) globs.push(g);
      } else if (/^\S/.test(line.trim())) {
        inPackages = false;
      }
    }
  }
  return globs;
}

function parseCargoWorkspace(text) {
  const wsIdx = text.search(/^\s*\[workspace\]/m);
  if (wsIdx < 0) return null;
  const rest = text.slice(wsIdx);
  const nextSection = rest.slice(11).search(/^\s*\[/m);
  const block = nextSection >= 0 ? rest.slice(0, 11 + nextSection) : rest;
  const m = block.match(/members\s*=\s*\[([\s\S]*?)\]/);
  const globs = [];
  if (m) {
    for (const match of m[1].matchAll(/['"]([^'"]+)['"]/g)) {
      if (match[1].trim()) globs.push(match[1].trim());
    }
  }
  return globs;
}

function parseGoWork(text) {
  const paths = [];
  for (const block of text.matchAll(/use\s*\(([\s\S]*?)\)/g)) {
    for (const line of block[1].split(/\r?\n/)) {
      const cleaned = line.replace(/\/\/.*$/, '').trim().replace(/^["']|["']$/g, '');
      if (cleaned) paths.push(cleaned.replace(/^\.\//, ''));
    }
  }
  for (const single of text.matchAll(/^\s*use\s+(?!\()([^\s/][^\s]*)/gm)) {
    const cleaned = single[1].trim().replace(/^["']|["']$/g, '').replace(/^\.\//, '');
    if (cleaned) paths.push(cleaned);
  }
  return paths;
}

function parseMavenPom(text) {
  const modulesBlock = text.match(/<modules>([\s\S]*?)<\/modules>/i);
  if (!modulesBlock) return null;
  const mods = [];
  for (const m of modulesBlock[1].matchAll(/<module>\s*([^<]+?)\s*<\/module>/gi)) {
    if (m[1].trim()) mods.push(m[1].trim());
  }
  return mods;
}

function parseGradleSettings(text) {
  const mods = [];
  for (const m of text.matchAll(/include\s*(?:\(([^)]+)\)|([^\r\n]+))/g)) {
    const raw = m[1] || m[2] || '';
    for (const s of raw.matchAll(/['"]([^'"]+)['"]/g)) {
      const cleaned = s[1].trim().replace(/^:/, '').replace(/:/g, '/');
      if (cleaned) mods.push(cleaned);
    }
  }
  return mods;
}

function expandPattern(root, pattern, limit) {
  const clean = pattern.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!clean || clean.includes('..')) return [];

  if (!clean.includes('*')) {
    const full = path.join(root, clean);
    if (existsSync(full) && statSync(full).isDirectory()) return [clean];
    return [];
  }

  const results = [];
  const parts = clean.split('/');
  const walk = (dir, depth) => {
    if (results.length >= limit) return;
    if (depth >= parts.length) {
      const rel = toPosix(path.relative(root, dir));
      if (rel) results.push(rel);
      return;
    }
    const seg = parts[depth];
    if (seg === '**') {
      walk(dir, depth + 1);
      let entries;
      try { entries = readdirSync(dir, {withFileTypes: true}); } catch { return; }
      for (const e of entries) {
        if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
        walk(path.join(dir, e.name), depth);
      }
      return;
    }
    if (seg === '*') {
      let entries;
      try { entries = readdirSync(dir, {withFileTypes: true}); } catch { return; }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      for (const e of entries) {
        if (!e.isDirectory() || SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
        walk(path.join(dir, e.name), depth + 1);
      }
      return;
    }
    const next = path.join(dir, seg);
    if (existsSync(next) && statSync(next).isDirectory()) {
      walk(next, depth + 1);
    }
  };

  walk(root, 0);
  return results;
}

export function detectWorkspaces(root) {
  if (typeof root !== 'string' || !root.trim() || root.length > MAX_PATH_LEN) {
    throw new Error('root must be a non-empty path string');
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error('root must point to an existing directory');
  }

  const tools = [];
  const globs = [];
  const explicitPaths = [];

  const pkgText = readBoundedText(path.join(root, 'package.json'));
  if (pkgText != null) {
    try {
      const pkg = JSON.parse(pkgText);
      const ws = Array.isArray(pkg?.workspaces)
        ? pkg.workspaces
        : (Array.isArray(pkg?.workspaces?.packages) ? pkg.workspaces.packages : null);
      if (ws && ws.length > 0) {
        tools.push({tool: 'npm/yarn-workspaces', configFile: 'package.json'});
        for (const g of ws) {
          if (typeof g === 'string' && g.trim() && !g.trim().startsWith('!')) globs.push(g.trim());
        }
      }
    } catch {
      // ignore invalid package.json
    }
  }

  const pnpmText = readBoundedText(path.join(root, 'pnpm-workspace.yaml'));
  if (pnpmText != null) {
    tools.push({tool: 'pnpm', configFile: 'pnpm-workspace.yaml'});
    globs.push(...parsePnpmWorkspaceYaml(pnpmText));
  }

  const cargoText = readBoundedText(path.join(root, 'Cargo.toml'));
  if (cargoText != null) {
    const members = parseCargoWorkspace(cargoText);
    if (members !== null) {
      tools.push({tool: 'cargo', configFile: 'Cargo.toml'});
      globs.push(...members);
    }
  }

  const goWorkText = readBoundedText(path.join(root, 'go.work'));
  if (goWorkText != null) {
    tools.push({tool: 'go-work', configFile: 'go.work'});
    explicitPaths.push(...parseGoWork(goWorkText));
  }

  const pomText = readBoundedText(path.join(root, 'pom.xml'));
  if (pomText != null) {
    const mods = parseMavenPom(pomText);
    if (mods !== null) {
      tools.push({tool: 'maven', configFile: 'pom.xml'});
      explicitPaths.push(...mods);
    }
  }

  for (const gradleFile of ['settings.gradle', 'settings.gradle.kts']) {
    const gradleText = readBoundedText(path.join(root, gradleFile));
    if (gradleText != null) {
      tools.push({tool: 'gradle', configFile: gradleFile});
      explicitPaths.push(...parseGradleSettings(gradleText));
      break;
    }
  }

  if (existsSync(path.join(root, 'nx.json'))) {
    tools.push({tool: 'nx', configFile: 'nx.json'});
  }
  if (existsSync(path.join(root, 'turbo.json'))) {
    tools.push({tool: 'turborepo', configFile: 'turbo.json'});
  }
  for (const bazelFile of ['MODULE.bazel', 'WORKSPACE', 'WORKSPACE.bazel']) {
    if (existsSync(path.join(root, bazelFile))) {
      tools.push({tool: 'bazel', configFile: bazelFile});
      break;
    }
  }

  const uniqueGlobs = [...new Set(globs)];
  const pkgSet = new Set();
  for (const p of explicitPaths) {
    const norm = p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    if (norm && !norm.includes('..') && existsSync(path.join(root, norm)) && statSync(path.join(root, norm)).isDirectory()) {
      pkgSet.add(norm);
    }
  }
  for (const g of uniqueGlobs) {
    for (const resolved of expandPattern(root, g, 500)) {
      pkgSet.add(resolved);
    }
  }

  // Fallback discovery for nx/turbo/bazel workspaces when no explicit globs are declared
  if (pkgSet.size === 0 && tools.some(t => t.tool === 'nx' || t.tool === 'turborepo' || t.tool === 'bazel')) {
    for (const dirName of ['packages', 'apps', 'libs', 'services']) {
      for (const resolved of expandPattern(root, `${dirName}/*`, 200)) {
        pkgSet.add(resolved);
      }
    }
  }

  const packages = [...pkgSet].sort((a, b) => a.localeCompare(b));

  return {
    isMonorepo: tools.length > 0 || packages.length > 0,
    root: path.resolve(root),
    tools,
    globs: uniqueGlobs,
    packages
  };
}

function findPolicyFile(dir, relBase, candidates) {
  for (const name of candidates) {
    const full = path.join(dir, name);
    if (existsSync(full) && statSync(full).isFile()) {
      return relBase === '.' ? name : `${relBase}/${name}`;
    }
  }
  return null;
}

function detectRuntimeAndMeta(dir) {
  let ecosystem = 'unknown';
  let name = path.basename(dir);
  let runtime = null;
  let testCommand = null;

  const pkgText = readBoundedText(path.join(dir, 'package.json'));
  if (pkgText != null) {
    ecosystem = 'node';
    try {
      const pkg = JSON.parse(pkgText);
      if (typeof pkg.name === 'string' && pkg.name.trim()) name = pkg.name.trim();
      if (typeof pkg?.engines?.node === 'string' && pkg.engines.node.trim()) {
        runtime = `node ${pkg.engines.node.trim()}`;
      }
      if (typeof pkg?.scripts?.test === 'string' && pkg.scripts.test.trim()) {
        testCommand = pkg.scripts.test.trim();
      }
    } catch {
      // ignore malformed package.json
    }
  }

  if (!runtime) {
    for (const pinFile of ['.nvmrc', '.node-version']) {
      const pin = readBoundedText(path.join(dir, pinFile));
      if (pin && pin.trim()) {
        runtime = `node ${pin.trim().split(/\r?\n/)[0].trim()}`;
        if (ecosystem === 'unknown') ecosystem = 'node';
        break;
      }
    }
  }

  const cargoText = readBoundedText(path.join(dir, 'Cargo.toml'));
  if (cargoText != null) {
    if (ecosystem === 'unknown') ecosystem = 'rust';
    const nameMatch = cargoText.match(/^\s*name\s*=\s*"([^"]+)"/m);
    if (nameMatch) name = nameMatch[1];
    const rvMatch = cargoText.match(/^\s*rust-version\s*=\s*"([^"]+)"/m);
    if (!runtime && rvMatch) runtime = `rust ${rvMatch[1]}`;
    if (!testCommand) testCommand = 'cargo test';
  }
  if (!runtime) {
    const rt = readBoundedText(path.join(dir, 'rust-toolchain.toml'));
    const ch = rt?.match(/channel\s*=\s*"([^"]+)"/);
    if (ch) runtime = `rust ${ch[1]}`;
  }

  const goModText = readBoundedText(path.join(dir, 'go.mod'));
  if (goModText != null) {
    if (ecosystem === 'unknown') ecosystem = 'go';
    const modMatch = goModText.match(/^\s*module\s+(\S+)/m);
    if (modMatch) name = modMatch[1];
    const goVer = goModText.match(/^\s*go\s+([0-9.]+)/m);
    if (!runtime && goVer) runtime = `go ${goVer[1]}`;
    if (!testCommand) testCommand = 'go test ./...';
  }

  const pyprojectText = readBoundedText(path.join(dir, 'pyproject.toml'));
  if (pyprojectText != null) {
    if (ecosystem === 'unknown') ecosystem = 'python';
    const pyName = pyprojectText.match(/^\s*name\s*=\s*"([^"]+)"/m);
    if (pyName) name = pyName[1];
    const reqPy = pyprojectText.match(/^\s*requires-python\s*=\s*"([^"]+)"/m);
    if (!runtime && reqPy) runtime = `python ${reqPy[1]}`;
    if (!testCommand) testCommand = 'pytest';
  }
  if (!runtime) {
    const pyPin = readBoundedText(path.join(dir, '.python-version'));
    if (pyPin && pyPin.trim()) runtime = `python ${pyPin.trim().split(/\r?\n/)[0].trim()}`;
  }

  const pomText = readBoundedText(path.join(dir, 'pom.xml'));
  if (pomText != null && ecosystem === 'unknown') {
    ecosystem = 'maven';
    const art = pomText.match(/<artifactId>\s*([^<]+?)\s*<\/artifactId>/);
    if (art) name = art[1].trim();
    if (!testCommand) testCommand = 'mvn test';
  }

  if (ecosystem === 'unknown' && (existsSync(path.join(dir, 'build.gradle')) || existsSync(path.join(dir, 'build.gradle.kts')))) {
    ecosystem = 'gradle';
    if (!testCommand) testCommand = './gradlew test';
  }

  if (ecosystem === 'unknown' && (existsSync(path.join(dir, 'BUILD')) || existsSync(path.join(dir, 'BUILD.bazel')))) {
    ecosystem = 'bazel';
    if (!testCommand) testCommand = 'bazel test //...';
  }

  return {name, ecosystem, runtime, testCommand};
}

function matchIssueToPackages(issue, packages) {
  if (!issue) return [];
  const textParts = [];
  const labels = [];
  if (typeof issue === 'string') {
    textParts.push(issue);
  } else if (typeof issue === 'object') {
    if (typeof issue.title === 'string') textParts.push(issue.title);
    if (typeof issue.body === 'string') textParts.push(issue.body);
    if (Array.isArray(issue.labels)) {
      for (const l of issue.labels) {
        const val = typeof l === 'string' ? l : l?.name;
        if (typeof val === 'string' && val.trim()) labels.push(val.toLowerCase().trim());
      }
    }
  }
  const haystack = textParts.join(' ').toLowerCase();
  if (!haystack && labels.length === 0) return [];

  const matches = [];
  for (const pkg of packages) {
    const base = path.posix.basename(pkg.path).toLowerCase();
    const pkgPath = pkg.path.toLowerCase();
    const pkgName = pkg.name.toLowerCase();
    const unscoped = pkgName.includes('/') ? pkgName.split('/').pop() : pkgName;

    const labelMatch = labels.some(l =>
      l === base || l === pkgName || l === unscoped || l === `pkg:${base}` || l === `package:${base}` || l === `scope:${base}`
    );
    const pathMatch = haystack.includes(pkgPath);
    const nameMatch = pkgName.length >= 2 && haystack.includes(pkgName);
    const baseMatch = base.length >= 3 && new RegExp(`\\b${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(haystack);

    if (labelMatch || pathMatch || nameMatch || baseMatch) {
      matches.push({
        name: pkg.name,
        path: pkg.path,
        reason: labelMatch ? 'label' : (pathMatch ? 'path' : 'name')
      });
    }
  }
  return matches;
}

export function scanMonorepo({root, issue = null, maxPackages = 100, timeBudgetMs = 4000} = {}) {
  if (typeof root !== 'string' || !root.trim() || root.length > MAX_PATH_LEN) {
    throw new Error('root must be a non-empty path string');
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error('root must point to an existing directory');
  }
  if (!Number.isSafeInteger(maxPackages) || maxPackages < 1 || maxPackages > 1000) {
    throw new Error('maxPackages must be an integer between 1 and 1000');
  }
  if (typeof timeBudgetMs !== 'number' || !Number.isFinite(timeBudgetMs) || timeBudgetMs < 1 || timeBudgetMs > 60000) {
    throw new Error('timeBudgetMs must be a finite number between 1 and 60000');
  }

  const startMs = Date.now();
  const detected = detectWorkspaces(root);

  const rootMeta = detectRuntimeAndMeta(root);
  const rootPolicy = {
    contributing: findPolicyFile(root, '.', ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'CONTRIBUTING']),
    codeowners: findPolicyFile(root, '.', ['CODEOWNERS', '.github/CODEOWNERS', 'docs/CODEOWNERS']),
    runtime: rootMeta.runtime,
    testCommand: rootMeta.testCommand
  };

  const packages = [];
  let truncated = false;
  let truncatedReason = null;

  for (const relPath of detected.packages) {
    if (packages.length >= maxPackages) {
      truncated = true;
      truncatedReason = 'maxPackages';
      break;
    }
    if (Date.now() - startMs > timeBudgetMs) {
      truncated = true;
      truncatedReason = 'timeBudgetMs';
      break;
    }

    const pkgDir = path.join(root, relPath);
    const meta = detectRuntimeAndMeta(pkgDir);
    const localContributing = findPolicyFile(pkgDir, relPath, ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'CONTRIBUTING']);
    const localCodeowners = findPolicyFile(pkgDir, relPath, ['CODEOWNERS', '.github/CODEOWNERS']);

    // Closest file wins
    const contributing = localContributing || rootPolicy.contributing;
    const codeowners = localCodeowners || rootPolicy.codeowners;
    const runtime = meta.runtime || rootPolicy.runtime;
    const testCommand = meta.testCommand || rootPolicy.testCommand;

    packages.push({
      name: meta.name,
      path: relPath,
      ecosystem: meta.ecosystem,
      contributing,
      codeowners,
      runtime,
      testCommand,
      overrides: {
        contributing: Boolean(localContributing),
        codeowners: Boolean(localCodeowners),
        runtime: Boolean(meta.runtime)
      }
    });
  }

  const matchedPackages = matchIssueToPackages(issue, packages);
  const suggestedPackage = matchedPackages.length > 0 ? matchedPackages[0].name : null;
  const needsPackageFlag = matchedPackages.length > 0;
  const packageFlagHint = needsPackageFlag ? `pass --package ${suggestedPackage}` : null;

  return {
    schemaVersion: '1.0',
    kind: 'contribsutra.monorepo-scan',
    isMonorepo: detected.isMonorepo,
    root: detected.root,
    tools: detected.tools,
    rootPolicy,
    packages,
    totalDetected: detected.packages.length,
    scannedCount: packages.length,
    truncated,
    truncatedReason,
    matchedPackages,
    suggestedPackage,
    needsPackageFlag,
    packageFlagHint,
    elapsedMs: Date.now() - startMs
  };
}
