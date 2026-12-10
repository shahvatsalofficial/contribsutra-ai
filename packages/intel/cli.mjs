// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// `contribsutra intel <subcommand>`. Subcommands are listed in INTEL_HELP.
import {readFile, writeFile, mkdir, readdir} from 'node:fs/promises';
import path from 'node:path';
import {assertSchema} from '../core/schema.mjs';
import {enforceOutputOutside, existingRoot, signReport, parsedJSON} from '../core/util.mjs';
import {asFileFormats} from '../reporting/index.mjs';
import {AREAS, SEVERITIES, severityRank} from './common.mjs';
import {runIntel} from './index.mjs';
import {runBrief, watchBrief} from './brief.mjs';
import {loadBundle, freshness, fetchBundleText, parseBundle, sealBundle, osvToAdvisories, kevIds, endoflifeToRows, mergeIntoBundle, DEFAULT_BUNDLE} from './bundle.mjs';
import {readIntelReport, findFinding, disclosureDraft} from './disclosure.mjs';

export const INTEL_OPTIONS = ['root', 'only', 'bundle', 'public-key', 'as-of', 'ignore', 'out', 'sign', 'force', 'fail-on', 'json', 'quiet', 'staged', 'worktree', 'range', 'max-commits', 'previous', 'watch', 'interval', 'max-runs', 'from', 'base', 'osv', 'kev', 'eol-dir', 'generated-at', 'report', 'finding', 'repo', 'own-key', 'help', 'version'];
export const INTEL_BOOLEAN = ['staged', 'worktree', 'watch', 'own-key'];

export const INTEL_HELP = `contribsutra intel <subcommand>   offline-first intel for the repo you are about to contribute to
  scan --root DIR [--only dependencies,stack,services,iac,cicd,secrets] [--bundle FILE] [--as-of ISO] [--ignore FILE] [--out FILE] [--fail-on LEVEL]
  diff --root DIR [--staged | --worktree | --range A...B]     secrets in your own change before you push
  history --root DIR [--max-commits N]                        secrets in git history (opt-in, read-only)
  brief --root DIR --previous REPORT [--watch --interval SECONDS --max-runs N]   what is new since you last looked
  sbom --root DIR --out FILE                                  CycloneDX 1.5 list of every locked dependency
  bundle-info [--bundle FILE] [--public-key FILE]             show the intel date, sources, seal and signature
  update --from FILE|https-URL --out FILE [--public-key FILE] fetch a sealed bundle. Only runs when you run it
  build --base FILE --out FILE [--osv PATH] [--kev FILE] [--eol-dir DIR] [--sign KEY]   merge downloaded OSV, KEV and endoflife.date files
  sign-bundle --bundle FILE --sign KEY --out FILE             add an Ed25519 signature to a bundle
  disclose --report FILE --finding FINGERPRINT --out FILE [--repo owner/name] [--own-key]   private report draft, never sent
Exit codes: 0 ok · 1 findings at or above --fail-on, or a failed check · 2 usage or input error.`;

const list = v => (v ? String(v).split(',').map(s => s.trim()).filter(Boolean) : null);
const needed = (opts, k) => { if (!opts[k]) throw new Error(`Missing --${k}`); return opts[k]; };

async function writeReport(out, report, {force, quiet, say}) {
  assertSchema(report);
  const p = path.resolve(out);
  const stem = p.replace(/\.(json|md|html)$/i, '');
  await mkdir(path.dirname(stem), {recursive: true});
  const written = [];
  for (const [ext, data] of Object.entries(asFileFormats(report))) {
    const f = `${stem}.${ext}`;
    try { await writeFile(f, data, {flag: force ? 'w' : 'wx'}); } catch (e) { if (e.code === 'EEXIST') throw new Error(`Refusing to overwrite ${f}; pass --force or choose another --out`); throw e; }
    written.push(f);
  }
  if (!quiet) say(`Report written: ${written[0]} (+ .md, .html)\n`);
}

async function writeText(out, text, force) {
  const p = path.resolve(out);
  await mkdir(path.dirname(p), {recursive: true});
  try { await writeFile(p, text, {flag: force ? 'w' : 'wx'}); } catch (e) { if (e.code === 'EEXIST') throw new Error(`Refusing to overwrite ${p}; pass --force or choose another --out`); throw e; }
  return p;
}

function exitFor(report, failOn) {
  if (!failOn) return 0;
  if (!SEVERITIES.includes(failOn)) throw new Error(`--fail-on must be one of ${SEVERITIES.join(', ')}`);
  return report.findings.some(f => severityRank(f.severity) >= severityRank(failOn)) ? 1 : 0;
}

function common(opts) {
  return {
    bundleFile: opts.bundle ?? process.env.CONTRIBSUTRA_INTEL_BUNDLE ?? DEFAULT_BUNDLE,
    asOf: opts['as-of'],
    ...(opts.only ? {only: list(opts.only)} : {}),
    ignoreFile: opts.ignore ?? null
  };
}

async function keyOf(opts) { return opts['public-key'] ? readFile(opts['public-key'], 'utf8') : undefined; }

export async function intelCommand(sub, opts, io) {
  const say = io.out;
  switch (sub) {
    case 'scan': case 'diff': case 'history': {
      const root = await existingRoot(needed(opts, 'root'));
      if (opts.out) enforceOutputOutside(root, opts.out);
      const diff = sub === 'diff' ? {mode: opts.range ? 'range' : opts.worktree ? 'worktree' : 'staged', range: opts.range} : {maxCommits: opts['max-commits'] ? Number(opts['max-commits']) : undefined};
      const {report} = await runIntel({root, mode: sub, publicKey: await keyOf(opts), ...common(opts), diff});
      return finish(report, opts, io);
    }
    case 'brief': {
      const root = await existingRoot(needed(opts, 'root'));
      if (opts.out) enforceOutputOutside(root, opts.out);
      const base = {root, previousFile: needed(opts, 'previous'), publicKey: await keyOf(opts), ...common(opts)};
      if (opts.watch) {
        const intervalMs = Number(opts.interval ?? 3600) * 1000;
        const maxRuns = opts['max-runs'] ? Number(opts['max-runs']) : Infinity;
        const last = await watchBrief({...base, intervalMs, maxRuns, onRun: (r, n) => say(`[run ${n}] ${r.brief.headline}\n`)});
        return finish(last, {...opts, quiet: true}, io);
      }
      const {report} = await runBrief(base);
      return finish(report, opts, io);
    }
    case 'sbom': {
      const root = await existingRoot(needed(opts, 'root'));
      const out = enforceOutputOutside(root, needed(opts, 'out'));
      const {sbom} = await runIntel({root, only: ['dependencies'], ...common(opts), ignores: false});
      const bom = sbom();
      const file = await writeText(out, JSON.stringify(bom, null, 2) + '\n', opts.force);
      if (!opts.quiet) say(`SBOM written: ${file} (${bom.components.length} components, CycloneDX ${bom.specVersion})\n`);
      return;
    }
    case 'bundle-info': {
      const file = opts.bundle ?? DEFAULT_BUNDLE;
      const {bundle, sha256, signed} = await loadBundle(file, {publicKey: await keyOf(opts)});
      const fresh = freshness(bundle, opts['as-of'] ?? new Date());
      say(JSON.stringify({file: path.basename(file), sha256, sealed: true, signed, signatureChecked: Boolean(opts['public-key']), ...fresh, advisories: bundle.advisories.length, lifecycleRows: bundle.eol.length, sources: bundle.sources}, null, 2) + '\n');
      if (fresh.stale) process.exitCode = 1;
      return;
    }
    case 'update': {
      const text = await fetchBundleText(needed(opts, 'from'));
      const bundle = parseBundle(text, {publicKey: await keyOf(opts)});
      const file = await writeText(needed(opts, 'out'), JSON.stringify(bundle, null, 2) + '\n', opts.force);
      say(`Intel bundle saved: ${file}\nGenerated ${bundle.generatedAt}, ${bundle.advisories.length} advisories, ${bundle.eol.length} lifecycle rows, signature ${bundle.seal.signature ? 'present' : 'absent'}${opts['public-key'] ? ' and checked' : ''}.\nUse it with --bundle ${file} or CONTRIBSUTRA_INTEL_BUNDLE.\n`);
      return;
    }
    case 'build': {
      const base = (await loadBundle(needed(opts, 'base'))).bundle;
      let advisories = [], skipped = 0;
      if (opts.osv) {
        const records = [];
        const target = path.resolve(opts.osv);
        const names = target.endsWith('.json') ? [target] : (await readdir(target)).filter(n => n.endsWith('.json')).map(n => path.join(target, n));
        for (const n of names.slice(0, 200000)) records.push(parsedJSON(await readFile(n, 'utf8'), `OSV file ${path.basename(n)}`));
        ({advisories, skipped} = osvToAdvisories(records.flat()));
      }
      const kev = opts.kev ? kevIds(parsedJSON(await readFile(opts.kev, 'utf8'), 'KEV file')) : null;
      const eol = [];
      if (opts['eol-dir']) for (const n of (await readdir(opts['eol-dir'])).filter(f => f.endsWith('.json'))) eol.push(...endoflifeToRows(n.replace(/\.json$/, ''), parsedJSON(await readFile(path.join(opts['eol-dir'], n), 'utf8'), n)));
      const generatedAt = opts['generated-at'] ?? new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      const retrievedAt = generatedAt;
      const sources = [opts.osv && {id: 'osv-import', name: 'OSV records supplied by the person who ran build', retrievedAt}, opts.kev && {id: 'cisa-kev', name: 'CISA Known Exploited Vulnerabilities catalogue file', retrievedAt}, opts['eol-dir'] && {id: 'endoflife-import', name: 'endoflife.date product files supplied by the person who ran build', retrievedAt}].filter(Boolean);
      const merged = mergeIntoBundle(base, {advisories, kev, eol, sources, generatedAt});
      const sealed = sealBundle(merged, {privateKeyPem: opts.sign ? await readFile(opts.sign, 'utf8') : undefined});
      const file = await writeText(needed(opts, 'out'), JSON.stringify(sealed, null, 2) + '\n', opts.force);
      say(`Bundle written: ${file}\n${sealed.advisories.length} advisories (${advisories.length} imported, ${skipped} skipped), ${sealed.eol.length} lifecycle rows, coverage ${sealed.coverage}.\n`);
      return;
    }
    case 'sign-bundle': {
      const {bundle} = await loadBundle(needed(opts, 'bundle'));
      const {seal, ...rest} = bundle;
      const signed = sealBundle(rest, {privateKeyPem: await readFile(needed(opts, 'sign'), 'utf8')});
      const file = await writeText(needed(opts, 'out'), JSON.stringify(signed, null, 2) + '\n', opts.force);
      say(`Signed bundle written: ${file}. Verify with --public-key.\n`);
      return;
    }
    case 'disclose': {
      const report = await readIntelReport(needed(opts, 'report'));
      const finding = findFinding(report, needed(opts, 'finding'));
      const draft = disclosureDraft(report, finding, {repo: opts.repo ?? null, own: Boolean(opts['own-key'])});
      const file = await writeText(needed(opts, 'out'), draft, opts.force);
      say(`Private report draft written: ${file}\nNothing was sent. Review it, then use the private channel it names.\n`);
      return;
    }
    default:
      say(INTEL_HELP + '\n');
      process.exitCode = 2;
  }
}

async function finish(report, opts, io) {
  const signed = opts.sign ? signReport(report, await readFile(opts.sign, 'utf8')) : report;
  if (opts.out) {
    await writeReport(opts.out, signed, {force: opts.force, quiet: opts.quiet, say: io.out});
    if (opts.json) io.out(JSON.stringify(signed, null, 2) + '\n');
  } else io.out(JSON.stringify(signed, null, 2) + '\n');
  const code = exitFor(report, opts['fail-on']);
  if (code) process.exitCode = code;
}

export {AREAS};
