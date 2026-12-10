// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import fs from 'node:fs';
import path from 'node:path';

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'target']);
const MAX_READ_BYTES = 512 * 1024;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where',
  'what', 'which', 'should', 'would', 'could', 'have', 'has', 'had', 'not', 'but',
  'are', 'was', 'were', 'been', 'being', 'will', 'can', 'all', 'any', 'our', 'your',
  'their', 'about', 'after', 'before', 'under', 'over', 'more', 'most', 'some', 'such',
  'only', 'also', 'than', 'then', 'them', 'they', 'there', 'here', 'issue', 'bug',
  'fix', 'add', 'update', 'make', 'need', 'needs', 'file', 'files', 'code', 'error',
]);

const EXT_TO_LANG = new Map([
  ['.js', 'javascript'],
  ['.mjs', 'javascript'],
  ['.cjs', 'javascript'],
  ['.jsx', 'javascript'],
  ['.ts', 'typescript'],
  ['.tsx', 'typescript'],
  ['.py', 'python'],
  ['.go', 'go'],
  ['.rs', 'rust'],
]);

const JS_EXTENSIONS = ['.mjs', '.js', '.cjs', '.ts', '.tsx', '.jsx'];
const CODEOWNERS_CANDIDATES = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];
const ENTRY_BASENAMES = new Set([
  'index.js', 'index.mjs', 'index.cjs', 'index.ts', 'index.tsx',
  'main.js', 'main.mjs', 'main.ts', 'main.py', 'main.go', 'main.rs',
  'cli.js', 'cli.mjs', 'cli.ts', 'cli.py', 'lib.rs', '__main__.py',
]);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function assertPositiveInt(value, name, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new RangeError(`${name} must be an integer between 1 and ${max}`);
  }
}

function assertPositiveNumber(value, name, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    throw new RangeError(`${name} must be a finite number between 0 and ${max}`);
  }
}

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

function isTestFile(relPath) {
  const base = path.posix.basename(relPath);
  if (base.startsWith('test_')) return true;
  if (/\.(test|spec)\.[^./]+$/i.test(base)) return true;
  if (/_test\.[^./]+$/i.test(base)) return true;
  return false;
}

function testStem(relPath) {
  const base = path.posix.basename(relPath);
  return base
    .replace(/^test_/i, '')
    .replace(/\.(test|spec)(?=\.[^./]+$)/i, '')
    .replace(/_test(?=\.[^./]+$)/i, '')
    .replace(/\.[^./]+$/, '')
    .toLowerCase();
}

function sourceStem(relPath) {
  const base = path.posix.basename(relPath);
  return base.replace(/\.[^./]+$/, '').toLowerCase();
}

function extractJsTs(content) {
  const imports = new Set();
  const exports = new Set();

  for (const m of content.matchAll(/(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    imports.add(m[1]);
  }
  for (const m of content.matchAll(/(?:require|import)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    imports.add(m[1]);
  }
  for (const m of content.matchAll(/export\s+(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g)) {
    exports.add(m[1]);
  }
  if (/export\s+default\b/.test(content)) {
    exports.add('default');
  }
  return {imports: [...imports], exports: [...exports]};
}

function extractPython(content) {
  const imports = new Set();
  const exports = new Set();

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const fromMatch = trimmed.match(/^from\s+([.\w]+)\s+import\s+/);
    if (fromMatch) {
      imports.add(fromMatch[1]);
      continue;
    }
    const importMatch = trimmed.match(/^import\s+(.+)$/);
    if (importMatch) {
      for (const part of importMatch[1].split(',')) {
        const mod = part.trim().split(/\s+as\s+/)[0].trim();
        if (mod) imports.add(mod);
      }
      continue;
    }
    const defMatch = line.match(/^(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/);
    if (defMatch && !defMatch[1].startsWith('_')) {
      exports.add(defMatch[1]);
    }
  }
  return {imports: [...imports], exports: [...exports]};
}

function extractGo(content) {
  const imports = new Set();
  const exports = new Set();

  for (const m of content.matchAll(/^import\s+(?:[A-Za-z_.]\w*\s+)?"([^"]+)"/gm)) {
    imports.add(m[1]);
  }
  for (const block of content.matchAll(/import\s*\(([\s\S]*?)\)/g)) {
    for (const m of block[1].matchAll(/(?:^|\s)(?:[A-Za-z_.]\w*\s+)?"([^"]+)"/g)) {
      imports.add(m[1]);
    }
  }
  for (const m of content.matchAll(/^(?:func(?:\s*\([^)]*\))?|type)\s+([A-Z]\w*)/gm)) {
    exports.add(m[1]);
  }
  return {imports: [...imports], exports: [...exports]};
}

function extractRust(content) {
  const imports = new Set();
  const exports = new Set();

  for (const m of content.matchAll(/^\s*(?:pub\s+)?use\s+([^;]+);/gm)) {
    imports.add(m[1].trim());
  }
  for (const m of content.matchAll(/^\s*(?:pub\s+)?mod\s+([A-Za-z_]\w*)\s*;/gm)) {
    imports.add(`mod:${m[1]}`);
  }
  for (const m of content.matchAll(/^\s*pub\s+(?:async\s+)?(?:fn|struct|enum|trait|mod|const|type)\s+([A-Za-z_]\w*)/gm)) {
    exports.add(m[1]);
  }
  return {imports: [...imports], exports: [...exports]};
}

function extractImportsExports(lang, content) {
  if (lang === 'javascript' || lang === 'typescript') return extractJsTs(content);
  if (lang === 'python') return extractPython(content);
  if (lang === 'go') return extractGo(content);
  if (lang === 'rust') return extractRust(content);
  return {imports: [], exports: []};
}

function resolveImportTarget(fromFile, lang, spec, fileSet, allFiles) {
  const fromDir = path.posix.dirname(fromFile);
  if (lang === 'javascript' || lang === 'typescript') {
    if (!spec.startsWith('.')) return null;
    const base = path.posix.normalize(path.posix.join(fromDir, spec));
    if (fileSet.has(base)) return base;
    for (const ext of JS_EXTENSIONS) {
      if (fileSet.has(base + ext)) return base + ext;
    }
    for (const ext of JS_EXTENSIONS) {
      const idx = path.posix.join(base, `index${ext}`);
      if (fileSet.has(idx)) return idx;
    }
    return null;
  }

  if (lang === 'python') {
    if (spec.startsWith('.')) {
      const dots = spec.match(/^\.+/)[0].length;
      const rest = spec.slice(dots).replace(/\./g, '/');
      let dir = fromDir;
      for (let i = 1; i < dots; i += 1) {
        dir = path.posix.dirname(dir);
      }
      const base = rest ? path.posix.normalize(path.posix.join(dir, rest)) : dir;
      if (fileSet.has(`${base}.py`)) return `${base}.py`;
      if (fileSet.has(path.posix.join(base, '__init__.py'))) return path.posix.join(base, '__init__.py');
      return null;
    }
    const asPath = spec.replace(/\./g, '/');
    if (fileSet.has(`${asPath}.py`)) return `${asPath}.py`;
    if (fileSet.has(path.posix.join(asPath, '__init__.py'))) return path.posix.join(asPath, '__init__.py');
    const suffix = `/${asPath}.py`;
    return allFiles.find(f => f.endsWith(suffix)) || null;
  }

  if (lang === 'go') {
    const parts = spec.split('/').filter(Boolean);
    for (let i = 0; i < parts.length; i += 1) {
      const sub = parts.slice(i).join('/');
      const match = allFiles.find(f => f.endsWith('.go') && !isTestFile(f) && path.posix.dirname(f) === sub);
      if (match) return match;
    }
    return null;
  }

  if (lang === 'rust') {
    if (spec.startsWith('mod:')) {
      const name = spec.slice(4);
      const sibling = path.posix.normalize(path.posix.join(fromDir, `${name}.rs`));
      if (fileSet.has(sibling)) return sibling;
      const nested = path.posix.normalize(path.posix.join(fromDir, name, 'mod.rs'));
      if (fileSet.has(nested)) return nested;
      return null;
    }
    const clean = spec.replace(/::\{[^}]*\}$/, '');
    const segs = clean.split('::').filter(Boolean);
    if (segs[0] === 'crate' && segs[1]) {
      const candidate = `src/${segs[1]}.rs`;
      if (fileSet.has(candidate)) return candidate;
      const modCandidate = `src/${segs[1]}/mod.rs`;
      if (fileSet.has(modCandidate)) return modCandidate;
    }
    if (segs[0] === 'super' && segs[1]) {
      const parent = path.posix.dirname(fromDir);
      const candidate = path.posix.normalize(path.posix.join(parent, `${segs[1]}.rs`));
      if (fileSet.has(candidate)) return candidate;
    }
    return null;
  }

  return null;
}

function collectPackageEntryPoints(root, fileSet) {
  const found = new Set();
  const pkgPath = path.join(root, 'package.json');
  if (!fs.existsSync(pkgPath)) return found;
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  } catch {
    return found;
  }
  const addCandidate = rel => {
    if (typeof rel !== 'string') return;
    const norm = path.posix.normalize(rel.replace(/^\.\//, ''));
    if (fileSet.has(norm)) found.add(norm);
  };
  addCandidate(pkg.main);
  if (typeof pkg.bin === 'string') {
    addCandidate(pkg.bin);
  } else if (pkg.bin && typeof pkg.bin === 'object') {
    for (const v of Object.values(pkg.bin)) addCandidate(v);
  }
  const walkExports = node => {
    if (typeof node === 'string') {
      addCandidate(node);
    } else if (node && typeof node === 'object') {
      for (const v of Object.values(node)) walkExports(v);
    }
  };
  walkExports(pkg.exports);
  return found;
}

function patternToRegex(pattern) {
  const anchored = pattern.startsWith('/');
  const clean = anchored ? pattern.slice(1) : pattern;
  const escaped = clean
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '::DOUBLE_STAR::')
    .replace(/\*/g, '[^/]*')
    .replace(/::DOUBLE_STAR::/g, '.*');
  if (clean.endsWith('/')) {
    return new RegExp(anchored ? `^${escaped}.*` : `(^|/)${escaped}.*`);
  }
  if (clean.includes('/')) {
    return new RegExp(anchored ? `^${escaped}($|/)` : `(^|/)${escaped}($|/)`);
  }
  return new RegExp(`(^|/)${escaped}$`);
}

function parseCodeowners(root, files) {
  let sourceFile = null;
  let raw = null;
  for (const candidate of CODEOWNERS_CANDIDATES) {
    const abs = path.join(root, candidate);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      sourceFile = candidate;
      raw = fs.readFileSync(abs, 'utf8');
      break;
    }
  }
  if (!raw) {
    return {sourceFile: null, rules: [], byFile: {}};
  }
  const rules = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length < 2) continue;
    const [pattern, ...owners] = parts;
    rules.push({pattern, owners, regex: patternToRegex(pattern)});
  }
  const byFile = {};
  for (const file of files) {
    let matchedOwners = null;
    for (const rule of rules) {
      if (rule.regex.test(file)) {
        matchedOwners = rule.owners;
      }
    }
    if (matchedOwners) {
      byFile[file] = [...matchedOwners];
    }
  }
  return {
    sourceFile,
    rules: rules.map(({pattern, owners}) => ({pattern, owners})),
    byFile,
  };
}

function buildMermaidDiagram(nodes, edges, entryPoints) {
  const entrySet = new Set(entryPoints);
  const rankedNodes = [...nodes]
    .sort((a, b) => {
      const aScore = (entrySet.has(a.id) ? 100 : 0) + a.fanIn * 3 + a.fanOut;
      const bScore = (entrySet.has(b.id) ? 100 : 0) + b.fanIn * 3 + b.fanOut;
      return bScore - aScore || a.id.localeCompare(b.id);
    })
    .slice(0, 25);

  const selectedIds = new Set(rankedNodes.map(n => n.id));
  const idMap = new Map();
  const lines = ['graph TD'];
  rankedNodes.forEach((node, idx) => {
    const key = `N${idx}`;
    idMap.set(node.id, key);
    const safeLabel = node.id.replace(/"/g, "'");
    lines.push(`  ${key}["${safeLabel}"]`);
  });

  let edgeCount = 0;
  for (const edge of edges) {
    if (edgeCount >= 40) break;
    if (!selectedIds.has(edge.from) || !selectedIds.has(edge.to)) continue;
    lines.push(`  ${idMap.get(edge.from)} --> ${idMap.get(edge.to)}`);
    edgeCount += 1;
  }
  return lines.join('\n');
}

function tokenizeIssue(issue) {
  if (typeof issue === 'string') {
    return {
      text: issue,
      labels: [],
      paths: [],
      keywords: extractKeywords(issue),
    };
  }
  if (!issue || typeof issue !== 'object') {
    throw new TypeError('issue must be a string or an object');
  }
  const title = typeof issue.title === 'string' ? issue.title : '';
  const body = typeof issue.body === 'string' ? issue.body : '';
  const labels = Array.isArray(issue.labels)
    ? issue.labels.filter(l => typeof l === 'string' && l.trim().length > 0).map(l => l.trim().toLowerCase())
    : [];
  const paths = Array.isArray(issue.paths)
    ? issue.paths.filter(p => typeof p === 'string' && p.trim().length > 0).map(p => toPosix(p.trim()))
    : [];
  const text = `${title}\n${body}`.trim();
  const keywords = extractKeywords(`${text} ${labels.join(' ')}`);
  return {text, labels, paths, keywords};
}

function extractKeywords(text) {
  const words = new Set();
  for (const match of text.toLowerCase().matchAll(/[a-z][a-z0-9_-]{2,}/g)) {
    const token = match[0];
    if (!STOP_WORDS.has(token)) {
      words.add(token);
      for (const part of token.split(/[-_]/)) {
        if (part.length >= 3 && !STOP_WORDS.has(part)) words.add(part);
      }
    }
  }
  return [...words];
}

export function filesLikelyForIssue(map, issue) {
  if (!map || typeof map !== 'object' || !map.moduleGraph || !Array.isArray(map.moduleGraph.nodes)) {
    throw new TypeError('map must be a valid code map produced by buildCodeMap');
  }
  const parsed = tokenizeIssue(issue);
  const lowerText = parsed.text.toLowerCase();
  const hotSpotByFile = new Map((map.hotSpots || []).map(h => [h.file, h]));
  const scores = new Map();

  const addReason = (file, points, reason) => {
    const cur = scores.get(file) || {file, score: 0, reasons: []};
    cur.score += points;
    if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
    scores.set(file, cur);
  };

  for (const node of map.moduleGraph.nodes) {
    const file = node.id;
    const lowerFile = file.toLowerCase();
    const pathTokens = new Set(lowerFile.split(/[\/._-]+/).filter(Boolean));

    for (const p of parsed.paths) {
      if (lowerFile === p.toLowerCase() || lowerFile.endsWith(`/${p.toLowerCase()}`)) {
        addReason(file, 10, `Explicitly listed in issue paths: ${p}`);
      }
    }
    if (lowerText.includes(lowerFile)) {
      addReason(file, 10, `Explicitly mentioned in issue text: ${file}`);
    }
    for (const kw of parsed.keywords) {
      if (pathTokens.has(kw)) {
        addReason(file, 4, `Path matches issue keyword "${kw}"`);
      }
    }
    for (const label of parsed.labels) {
      if (pathTokens.has(label) || lowerFile.includes(label)) {
        addReason(file, 3, `Path matches issue label "${label}"`);
      }
    }
    for (const sym of node.exports || []) {
      const lowerSym = sym.toLowerCase();
      for (const kw of parsed.keywords) {
        if (lowerSym === kw || (kw.length >= 4 && lowerSym.includes(kw))) {
          addReason(file, 3, `Exports symbol "${sym}" matching "${kw}"`);
          break;
        }
      }
    }
  }

  const matchedSources = new Set(scores.keys());
  const testToSource = map.testToSource || {};
  for (const [testFile, sources] of Object.entries(testToSource)) {
    for (const src of sources) {
      if (matchedSources.has(src)) {
        addReason(testFile, 2, `Tests likely-affected source file "${src}"`);
      }
    }
  }

  for (const [file, entry] of scores.entries()) {
    const hot = hotSpotByFile.get(file);
    if (hot && hot.score > 0) {
      entry.score += 1;
      entry.reasons.push(`High-activity hotspot (score ${hot.score})`);
    }
  }

  return [...scores.values()].sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
}

export function buildCodeMap(options) {
  if (!options || typeof options !== 'object') {
    throw new TypeError('options must be an object');
  }
  const {
    root,
    issue = null,
    maxFiles = 5000,
    timeBudgetMs = 4000,
    churnMap = {},
  } = options;

  const resolvedRoot = assertDirectory(root);
  assertPositiveInt(maxFiles, 'maxFiles', 100000);
  assertPositiveNumber(timeBudgetMs, 'timeBudgetMs', 300000);
  if (!churnMap || typeof churnMap !== 'object' || Array.isArray(churnMap)) {
    throw new TypeError('churnMap must be a plain object');
  }

  const startMs = performance.now();
  const files = [];
  let truncated = false;
  let truncationReason = null;

  const stack = [''];
  while (stack.length > 0) {
    if (files.length >= maxFiles) {
      truncated = true;
      truncationReason = 'maxFiles';
      break;
    }
    if (performance.now() - startMs >= timeBudgetMs) {
      truncated = true;
      truncationReason = 'timeBudget';
      break;
    }
    const relDir = stack.pop();
    const absDir = relDir ? path.join(resolvedRoot, relDir) : resolvedRoot;
    const entries = fs.readdirSync(absDir, {withFileTypes: true})
      .sort((a, b) => a.name.localeCompare(b.name));

    const subDirs = [];
    for (const dirent of entries) {
      if (dirent.isSymbolicLink()) continue;
      const relPath = relDir ? `${relDir}/${dirent.name}` : dirent.name;
      if (dirent.isDirectory()) {
        if (!SKIP_DIRS.has(dirent.name)) {
          subDirs.push(relPath);
        }
      } else if (dirent.isFile()) {
        if (files.length >= maxFiles) {
          truncated = true;
          truncationReason = 'maxFiles';
          break;
        }
        if (performance.now() - startMs >= timeBudgetMs) {
          truncated = true;
          truncationReason = 'timeBudget';
          break;
        }
        files.push(relPath);
      }
    }
    if (truncated) break;
    for (let i = subDirs.length - 1; i >= 0; i -= 1) {
      stack.push(subDirs[i]);
    }
  }

  files.sort();
  const fileSet = new Set(files);
  const rawNodes = new Map();
  const edges = [];

  for (const relPath of files) {
    const ext = path.posix.extname(relPath).toLowerCase();
    const language = EXT_TO_LANG.get(ext) || 'other';
    let imports = [];
    let exportsList = [];

    if (language !== 'other') {
      const absPath = path.join(resolvedRoot, relPath);
      const stat = fs.statSync(absPath);
      if (stat.size <= MAX_READ_BYTES) {
        const content = fs.readFileSync(absPath, 'utf8');
        const extracted = extractImportsExports(language, content);
        imports = extracted.imports;
        exportsList = extracted.exports;
      }
    }

    rawNodes.set(relPath, {
      id: relPath,
      language,
      imports,
      exports: exportsList,
      fanIn: 0,
      fanOut: 0,
    });
  }

  const edgeSeen = new Set();
  for (const node of rawNodes.values()) {
    if (node.language === 'other') continue;
    for (const spec of node.imports) {
      const target = resolveImportTarget(node.id, node.language, spec, fileSet, files);
      if (target && target !== node.id) {
        const key = `${node.id}->${target}`;
        if (!edgeSeen.has(key)) {
          edgeSeen.add(key);
          edges.push({from: node.id, to: target, specifier: spec});
          node.fanOut += 1;
          rawNodes.get(target).fanIn += 1;
        }
      }
    }
  }

  const entryPointSet = collectPackageEntryPoints(resolvedRoot, fileSet);
  for (const relPath of files) {
    if (isTestFile(relPath)) continue;
    const base = path.posix.basename(relPath).toLowerCase();
    if (ENTRY_BASENAMES.has(base)) {
      entryPointSet.add(relPath);
    }
  }
  const entryPoints = [...entryPointSet].sort();

  const nonTestFiles = files.filter(f => !isTestFile(f));
  const sourcesByStem = new Map();
  for (const src of nonTestFiles) {
    const stem = sourceStem(src);
    const list = sourcesByStem.get(stem) || [];
    list.push(src);
    sourcesByStem.set(stem, list);
  }

  const testToSource = {};
  for (const relPath of files) {
    if (!isTestFile(relPath)) continue;
    const matched = new Set();
    for (const edge of edges) {
      if (edge.from === relPath && !isTestFile(edge.to)) {
        matched.add(edge.to);
      }
    }
    const stem = testStem(relPath);
    for (const candidate of sourcesByStem.get(stem) || []) {
      matched.add(candidate);
    }
    testToSource[relPath] = [...matched].sort();
  }

  const owners = parseCodeowners(resolvedRoot, files);
  const nodes = [...rawNodes.values()];

  const hotSpots = nodes
    .map(n => {
      const rawChurn = churnMap[n.id];
      const churn = typeof rawChurn === 'number' && Number.isFinite(rawChurn) && rawChurn > 0 ? rawChurn : 0;
      const score = churn + n.fanIn * 2;
      return {file: n.id, score, churn, fanIn: n.fanIn};
    })
    .filter(h => h.score > 0)
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file))
    .slice(0, 20);

  const entrySet = new Set(entryPoints);
  const coreModules = nodes
    .filter(n => !entrySet.has(n.id) && !isTestFile(n.id) && n.language !== 'other')
    .sort((a, b) => b.fanIn - a.fanIn || a.id.localeCompare(b.id))
    .map(n => n.id);
  const testFiles = files.filter(isTestFile);
  const readingOrder = [...new Set([...entryPoints, ...coreModules, ...testFiles])];

  const diagram = buildMermaidDiagram(nodes, edges, entryPoints);
  const elapsedMs = Math.round((performance.now() - startMs) * 100) / 100;

  const map = {
    root: resolvedRoot,
    scannedFiles: files.length,
    truncated,
    truncationReason,
    elapsedMs,
    entryPoints,
    moduleGraph: {nodes, edges},
    testToSource,
    owners,
    hotSpots,
    readingOrder,
    diagram,
  };

  map.likelyFiles = issue ? filesLikelyForIssue(map, issue) : [];
  return map;
}
