// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Stack and end-of-life inventory: runtimes, frameworks, databases and engines named in repo files.
import {finding} from './common.mjs';
import {lowerBound} from './versions.mjs';

const day = 86400000;
const SOON_DAYS = 180;
// Container image name to lifecycle product. Anything else is reported as "not in the intel", never as safe.
const IMAGE_PRODUCT = {node: 'node', python: 'python', postgres: 'postgresql', postgresql: 'postgresql', mysql: 'mysql', mariadb: 'mariadb', mongo: 'mongodb', php: 'php', ruby: 'ruby', ubuntu: 'ubuntu', debian: 'debian'};
const TOOL_PRODUCT = {nodejs: 'node', node: 'node', python: 'python', ruby: 'ruby', php: 'php', postgres: 'postgresql', mysql: 'mysql', mariadb: 'mariadb', mongodb: 'mongodb'};
const WORKFLOW_PRODUCT = {'node-version': 'node', 'python-version': 'python', 'ruby-version': 'ruby', 'php-version': 'php'};
const KNOWN_DATABASES = new Set(['postgresql', 'mysql', 'mariadb', 'mongodb', 'redis', 'elasticsearch', 'opensearch', 'cassandra', 'couchdb', 'sqlserver', 'oracle', 'clickhouse', 'influxdb', 'neo4j', 'rabbitmq', 'memcached']);

function pushUnique(list, item) { if (!list.some(x => x.product === item.product && x.version === item.version && x.source === item.source)) list.push(item); }

/** Evidence of every product and version the repo names, with where it was seen. */
export async function detectStack(ctx) {
  const found = [];
  const add = (product, version, source, how) => { if (version) pushUnique(found, {product, version: String(version), source, how}); };

  for (const rel of ctx.match(/(^|\/)package\.json$/).slice(0, 20)) {
    const f = await ctx.read(rel);
    let pkg = null;
    try { pkg = f && JSON.parse(f.text); } catch { pkg = null; }
    if (pkg?.engines?.node) add('node', lowerBound(pkg.engines.node), rel, 'declared range (lowest allowed)');
  }
  for (const [pattern, product] of [[/(^|\/)\.nvmrc$/, 'node'], [/(^|\/)\.node-version$/, 'node'], [/(^|\/)\.python-version$/, 'python'], [/(^|\/)\.ruby-version$/, 'ruby']]) {
    for (const rel of ctx.match(pattern).slice(0, 10)) {
      const f = await ctx.read(rel);
      const v = f && f.text.trim().split(/\s+/)[0].replace(/^v/, '').replace(/^ruby-/, '');
      if (v && /^\d/.test(v)) add(product, v, rel, 'pinned');
    }
  }
  for (const rel of ctx.match(/(^|\/)\.tool-versions$/).slice(0, 10)) {
    const f = await ctx.read(rel);
    if (f) for (const line of f.text.split(/\r?\n/)) { const m = /^\s*([a-z]+)\s+(\d[^\s#]*)/.exec(line); if (m && TOOL_PRODUCT[m[1]]) add(TOOL_PRODUCT[m[1]], m[2], rel, 'pinned'); }
  }
  for (const rel of ctx.match(/(^|\/)pyproject\.toml$/).slice(0, 10)) {
    const f = await ctx.read(rel);
    const m = f && /requires-python\s*=\s*["']([^"']+)["']/.exec(f.text);
    if (m) add('python', lowerBound(m[1]), rel, 'declared range (lowest allowed)');
  }
  for (const rel of ctx.match(/(^|\/)composer\.json$/).slice(0, 10)) {
    const f = await ctx.read(rel);
    let c = null;
    try { c = f && JSON.parse(f.text); } catch { c = null; }
    if (c?.require?.php) add('php', lowerBound(c.require.php), rel, 'declared range (lowest allowed)');
  }
  for (const rel of ctx.match(/(^|\/)go\.mod$/).slice(0, 10)) {
    const f = await ctx.read(rel);
    const m = f && /^go\s+(\d+\.\d+)/m.exec(f.text);
    if (m) add('go', m[1], rel, 'declared minimum');
  }
  const images = [];
  for (const rel of ctx.match(/(^|\/)(Dockerfile[\w.-]*|[\w.-]*\.dockerfile|docker-compose[\w.-]*\.ya?ml|compose[\w.-]*\.ya?ml)$/i).slice(0, 40)) {
    const f = await ctx.read(rel);
    if (!f) continue;
    const stages = new Set();
    f.text.split(/\r?\n/).forEach((line, i) => {
      const m = /^\s*(?:FROM\s+(?:--platform=\S+\s+)?|-?\s*image:\s*)["']?([a-z0-9][\w./-]*)(?::([\w][\w.-]*))?(?:@sha256:[a-f0-9]+)?["']?/i.exec(line);
      const alias = /^\s*FROM\s+.*\sAS\s+([\w.-]+)\s*$/i.exec(line);
      if (m && !stages.has(m[1].toLowerCase()) && m[1].toLowerCase() !== 'scratch') images.push({rel, line: i + 1, name: m[1], tag: m[2] ?? null, digest: /@sha256:/.test(line)});
      if (alias) stages.add(alias[1].toLowerCase());
    });
  }
  for (const img of images) {
    const short = img.name.split('/').pop().toLowerCase();
    const product = IMAGE_PRODUCT[short];
    if (product && img.tag && /^\d/.test(img.tag)) add(product, img.tag.replace(/[-_].*$/, ''), `${img.rel}:${img.line}`, `image ${img.name}:${img.tag}`);
    else if (!product && KNOWN_DATABASES.has(short)) add(short, img.tag ?? 'unpinned', `${img.rel}:${img.line}`, `image ${img.name}:${img.tag ?? '(no tag)'}`);
  }
  for (const rel of ctx.match(/^\.github\/workflows\/[^/]+\.ya?ml$/).slice(0, 30)) {
    const f = await ctx.read(rel);
    if (!f) continue;
    f.text.split(/\r?\n/).forEach((line, i) => {
      const m = /^\s*(node|python|ruby|php)-version:\s*["']?(\d[^\s"'#\],]*)/.exec(line);
      if (m) add(WORKFLOW_PRODUCT[`${m[1]}-version`], m[2], `${rel}:${i + 1}`, 'CI matrix or setup value');
    });
  }
  return {found, images};
}

function cycleFor(rows, version) {
  const parts = String(version).split('.');
  for (const take of [3, 2, 1]) {
    const key = parts.slice(0, take).join('.');
    const row = rows.find(r => r.cycle === key);
    if (row) return row;
  }
  return null;
}

export function lifecycle(row, asOf) {
  if (!row) return {state: 'unknown'};
  if (row.eol === false) return {state: 'supported'};
  const days = Math.floor((new Date(row.eol).getTime() - new Date(asOf).getTime()) / day);
  if (days < 0) return {state: 'eol', eol: row.eol, daysAgo: -days};
  return {state: days <= SOON_DAYS ? 'eol-soon' : 'supported', eol: row.eol, daysLeft: days};
}

export async function analyzeStack(ctx, intel, {asOf}) {
  const {bundle} = intel;
  const {found, images} = await detectStack(ctx);
  const date = bundle.generatedAt.slice(0, 10);
  const findings = [], inventory = [];
  for (const item of found) {
    const rows = bundle.eol.filter(e => e.product === item.product);
    const row = item.version === 'unpinned' ? null : cycleFor(rows, item.version);
    const life = lifecycle(row, asOf);
    const pinned = item.how !== 'declared range (lowest allowed)' && item.how !== 'declared minimum';
    inventory.push({product: item.product, version: item.version, cycle: row?.cycle ?? null, source: item.source, how: item.how, ...life});
    const where = item.source.replace(/:\d+$/, ''), line = /:(\d+)$/.exec(item.source)?.[1];
    const base = {area: 'stack', path: where, line: line ? Number(line) : null, confidence: 'exact', key: `${item.product}@${item.version}`, intel: {source: 'lifecycle dates in the intel bundle', bundleDate: date}};
    if (life.state === 'eol') findings.push(finding({...base, id: pinned ? 'EOL_PINNED' : 'EOL_ALLOWED', severity: pinned ? 'high' : 'low', title: `${item.product} ${item.version} reached end of life on ${life.eol} (${life.daysAgo} days before ${asOf.slice(0, 10)})`, evidence: item.how, remediation: pinned ? 'Ask the maintainers before moving to a supported release. Security fixes no longer ship for this one.' : 'The declared range still allows an unsupported release. Ask the maintainers whether the floor should rise.'}));
    else if (life.state === 'eol-soon') findings.push(finding({...base, id: 'EOL_SOON', severity: 'low', title: `${item.product} ${item.version} reaches end of life on ${life.eol} (${life.daysLeft} days left)`, evidence: item.how, remediation: 'Plan the upgrade with the maintainers.'}));
    else if (life.state === 'unknown') findings.push(finding({...base, id: item.version === 'unpinned' ? 'IMAGE_UNPINNED' : 'EOL_UNKNOWN', severity: 'info', title: item.version === 'unpinned' ? `${item.product} image has no tag, so its version is unknown` : `${item.product} ${item.version} is not in this intel; its lifecycle is unchecked`, evidence: item.how, remediation: 'Run intel update for a fuller table, or check the vendor lifecycle page.', confidence: 'exact'}));
  }
  for (const img of images) {
    if ((img.tag === null && !img.digest) || img.tag === 'latest') findings.push(finding({id: 'IMAGE_LATEST', area: 'stack', severity: 'low', title: `${img.name} uses ${img.tag ?? 'no tag'}: builds change without a diff`, path: img.rel, line: img.line, evidence: `${img.name}:${img.tag ?? '(none)'}`, remediation: 'Pin a version tag or a digest.', confidence: 'exact', key: `${img.name}:${img.tag}`}));
  }
  return {findings, data: {products: inventory}};
}

