#!/usr/bin/env node
// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scanRepository} from '../core/scan.mjs';
import {environmentDoctor} from '../core/doctor.mjs';
import {loadIssueSnapshot, rankIssues} from '../core/issues.mjs';
import {createLearningPlan, checkPullRequest} from '../core/plan.mjs';
import {readReport, verifyReport} from '../core/verify.mjs';
import {assertSchema} from '../core/schema.mjs';
import {loadPolicy} from '../core/policy.mjs';
import {enforceOutputOutside, existingRoot, parsedJSON, sha256, checkSeal, reportSeal, signReport} from '../core/util.mjs';
import {asFileFormats, renderMarkdown, renderHtml} from '../reporting/index.mjs';
import {compareReports, renderCompareMarkdown} from '../reporting/compare.mjs';
import {findingsToSarif, findingsToJunit, findingsToCycloneDx} from '../reporting/formats.mjs';
import {installSkills, listSkillNames, verifySkills, updateSkills, uninstallSkills} from '../core/install.mjs';
import {runAudit} from '../core/audit.mjs';
import {startServer} from '../server/index.mjs';
import {intelCommand, INTEL_OPTIONS, INTEL_BOOLEAN, INTEL_HELP} from '../intel/cli.mjs';
import {runIntel} from '../intel/index.mjs';
import {uniqueCommand, UNIQUE_OPTIONS, UNIQUE_BOOLEAN, UNIQUE_HELP} from '../unique/cli.mjs';
import {VERSION} from '../core/version.mjs';
import {experienceCommand, EXPERIENCE_COMMANDS} from '../experience/cli.mjs';
import {humanSummary, formatCliError, progressLine, colorOff, wizardText} from '../experience/summary.mjs';
import {recordedNow} from '../experience/repro.mjs';
import {loadIgnoreIds} from '../experience/config.mjs';
import {registryVersion} from '../experience/online.mjs';
import {projectsCommand} from '../grabs/cli.mjs';

const SELF = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const UNIQUE_CMDS = new Set([
  'github-fetch', 'claims', 'maintainer', 'run-tests', 'diff-evidence', 'recipe',
  'codemap', 'journey', 'ai-policy', 'licence', 'benchmark', 'monorepo', 'mcp', 'bridge'
]);
const BOOLEAN = new Set(['json', 'quiet', 'force', 'help', 'version', 'list', 'verify', 'update', 'uninstall', 'plain', 'no-color', 'online', 'yes', 'check', ...INTEL_BOOLEAN, ...UNIQUE_BOOLEAN]);
const HUMAN = ['plain', 'no-color', 'locale'];
const ALLOWED = {
  doctor: ['root', 'json', 'quiet', 'sign', 'help', 'version', ...HUMAN],
  scan: ['root', 'out', 'json', 'quiet', 'force', 'sign', 'help', 'version', 'concurrency', 'max-files', 'time-budget', ...HUMAN],
  issues: ['issues', 'skills', 'as-of', 'out', 'json', 'quiet', 'force', 'sign', 'help', 'version', ...HUMAN],
  projects: ['as-of', 'online', 'json', 'quiet', 'help', 'version', ...HUMAN],
  plan: ['root', 'issues', 'issue', 'mode', 'skills', 'as-of', 'out', 'json', 'quiet', 'force', 'sign', 'help', 'version', ...HUMAN],
  'pr-check': ['root', 'issue', 'evidence', 'out', 'json', 'quiet', 'force', 'sign', 'help', 'version', ...HUMAN],
  verify: ['report', 'root', 'public-key', 'json', 'quiet', 'help', 'version', ...HUMAN],
  render: ['report', 'format', 'out', 'force', 'quiet', 'help', 'version', ...HUMAN],
  audit: ['out', 'root', 'issues', 'compare', 'as-of', 'json', 'quiet', 'force', 'help', 'version', ...HUMAN],
  version: ['version', 'help', 'json', 'quiet', 'check', 'online', 'plain', 'no-color'],
  explain: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  next: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  status: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  config: ['root', 'preset', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  privacy: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  purge: ['yes', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  'bug-report': ['command', 'error', 'exit', 'canary', 'yes', 'out', 'force', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  'share-safe': ['report', 'canary', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  'verify-install': ['online', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  docs: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  completions: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  repro: ['report', 'text', 'as-of', ...HUMAN, 'json', 'quiet', 'help', 'version'],
  skills: [...HUMAN, 'json', 'quiet', 'help', 'version'],
  'install-skills': ['ide', 'project', 'list', 'verify', 'update', 'uninstall', 'json', 'quiet', 'help', 'version'],
  serve: ['report', 'port', 'json', 'quiet', 'help', 'version'],
  intel: INTEL_OPTIONS,
  demo: ['json', 'quiet', 'help', 'version'],
  ...Object.fromEntries([...UNIQUE_CMDS].map(c => [c, UNIQUE_OPTIONS]))
};
export function rejectUnknown(cmd, opts) {
  const allow = ALLOWED[cmd];
  if (!allow) return;
  for (const key of Object.keys(opts)) if (!allow.includes(key)) throw new Error(`Unknown option --${key}`);
}
export function parse(args) {
  const opts = {}, pos = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-h') { opts.help = true; continue; }
    if (arg === '-v') { opts.version = true; continue; }
    if (!arg.startsWith('--')) { pos.push(arg); continue; }
    const key = arg.slice(2);
    if (!key) throw new Error('Unexpected option: --');
    if (BOOLEAN.has(key)) { opts[key] = true; continue; }
    if (args[i + 1] === undefined || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${arg}`);
    opts[key] = args[++i];
  }
  return {opts, pos};
}
const needed = (opts, k) => { if (!opts[k]) throw new Error(`Missing --${k}`); return opts[k]; };
const skillsOf = opts => (opts.skills || '').split(',').map(s => s.trim()).filter(Boolean);
const num = (v, name) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 1) throw new Error(`--${name} must be a positive integer`); return n; };

async function writeAll(dir, name, report, {force = false} = {}) {
  assertSchema(report);
  const files = asFileFormats(report);
  await mkdir(dir, {recursive: true});
  const flag = force ? 'w' : 'wx';
  const written = [];
  for (const [ext, data] of Object.entries(files)) {
    const f = path.join(dir, `${name}.${ext}`);
    try { await writeFile(f, data, {flag}); } catch (e) { if (e.code === 'EEXIST') throw new Error(`Refusing to overwrite ${f}; pass --force or choose another --out`); throw e; }
    written.push(f);
  }
  return written;
}
async function persist(out, report, force) {
  const p = path.resolve(out);
  const stem = p.replace(/\.(json|md|html)$/i, '');
  return writeAll(path.dirname(stem), path.basename(stem), report, {force});
}

export function versionText({tty, noColor, version}) {
  if (!tty) return version + '\n';
  const title = noColor ? `ContribSutra AI ${version}` : `\u001b[1mContribSutra AI\u001b[0m ${version}`;
  return `${title}\nUnderstand the Code. Find Your First Win. Contribute with Confidence.\n`;
}
export const HELP = `ContribSutra AI ${VERSION} — Understand the Code. Find Your First Win. Contribute with Confidence.
Created by Vatsal Shah · Apache-2.0 · offline, no API keys, read-only by default

Usage: contribsutra <command> [options]

Commands
  doctor [--root DIR]                         check installed tools (and compare with a repo's declared needs)
  scan --root DIR [--out FILE] [--sign KEY]   map a local repository: policies, license, toolchain, source hashes
  issues --issues FILE [--skills a,b] [--as-of ISO] [--out FILE]
                                              rank a local issue snapshot with reasons and warnings
  projects [--as-of ISO] [--online]           rank the saved project list and print its age. --online fetches again
  plan --root DIR --issues FILE --issue N [--mode guided|collaborative|self-directed] [--out FILE]
  pr-check --root DIR --issue N [--evidence FILE] [--out FILE]
                                              draft a PR packet; test claims stay unverified
  verify --report FILE [--root DIR] [--public-key FILE]
                                              check the seal; --public-key checks Ed25519 against a key you trust
  render --report FILE --format md|html --out FILE
  audit --out DIR [--root DIR] [--issues FILE]   independent audit: JSON + Markdown + HTML + SHA256SUMS
  install-skills --ide NAME --project DIR    copy the 25 skills; refuses to overwrite
  install-skills --list                       print the skill pack
  install-skills --verify --ide NAME --project DIR
  install-skills --update --ide NAME --project DIR
  install-skills --uninstall --ide NAME --project DIR
                                              remove only the pack directories, never the rest of the project
  serve --report FILE [--port N]              localhost-only report endpoint (needs CONTRIBSUTRA_SERVER_TOKEN)
  intel <scan|diff|history|brief|sbom|bundle-info|update|build|sign-bundle|disclose>
                                              dependency, end-of-life, service, cloud, CI and secret intel (run: contribsutra intel)
  github-fetch | claims | maintainer | run-tests | diff-evidence | recipe | codemap | journey | ai-policy | licence | benchmark | monorepo | mcp | bridge
                                              contributor & maintainer toolkit (run: contribsutra <cmd> --help)
  demo                                        regenerate examples/reports from the bundled fixture
  explain ID                                  why a finding id exists, how to fix it, how a summary can hide it
  next | status | config init|show|validate | privacy | purge | bug-report | share-safe --report FILE
  verify-install [--online] | docs | completions bash|zsh|fish|powershell | repro --report FILE | skills
  version [--check] [--online]                --check asks the registry only with --online

Flags: --json (print JSON even with --out) · --quiet · --force (overwrite outputs) · --sign KEY (Ed25519 PEM, optional) · -h/--help · -v/--version
--out writes FILE.json + FILE.md + FILE.html. Output must be outside the inspected repository.
Exit codes: 0 ok · 1 audit gaps/failed verification · 2 usage or input error.`;

const COMMAND_HELP = {
  doctor: 'doctor [--root DIR]\nCompare installed tools with a repository engines field when --root is set. Read-only.',
  scan: 'scan --root DIR [--out FILE] [--sign KEY.pem]\nMap a local repository. --sign adds an Ed25519 signature over the seal hash. The private key is not stored. Unknown flags exit 2.',
  issues: 'issues --issues FILE [--skills a,b] [--as-of ISO] [--out FILE]\nRank an offline snapshot. --as-of defaults to now and is printed on the report.',
  projects: 'projects [--as-of ISO] [--online]\nRank the saved Up-For-Grabs list. The first line is the snapshot age. --online fetches again. Label names are not scored.',
  plan: 'plan --root DIR --issues FILE --issue N [--mode guided|collaborative|self-directed] [--out FILE]',
  'pr-check': 'pr-check --root DIR --issue N [--evidence FILE] [--out FILE]\nDraft a review packet. Test claims stay unverified.',
  verify: 'verify --report FILE [--root DIR] [--public-key FILE]\nCheck the seal. --public-key checks the Ed25519 signature against a key you already trust. Exit 1 when the seal, signature, or source hashes fail.',
  render: 'render --report FILE --format md|html|sarif|junit|cyclonedx --out FILE\nRefuse a report whose seal does not verify. cyclonedx here lists findings. It is not a dependency SBOM.',
  audit: 'audit --out DIR [--root DIR] [--issues FILE] [--compare FILE]\nWrite JSON, Markdown, HTML, SARIF, JUnit, a findings CycloneDX file, and SHA256SUMS.txt. --compare writes what changed. It does not change the seal.',
  'install-skills': 'install-skills --ide claude|cursor|codex|gemini|copilot|opencode --project DIR\n--list prints the pack. --verify compares hashes. --update overwrites pack directories. --uninstall removes only those directories.',
  intel: INTEL_HELP,
  serve: 'serve --report FILE [--port N]\nLocalhost only. Requires CONTRIBSUTRA_SERVER_TOKEN. The token is not printed.',
  demo: 'demo\nRegenerate examples/reports from the bundled fixture.',
  ...Object.fromEntries([...UNIQUE_CMDS].map(c => [c, UNIQUE_HELP]))
};

export async function main(argv = process.argv.slice(2)) {
  loadPolicy();
  const cmd = argv[0] && !argv[0].startsWith('-') ? argv[0] : null;
  const {opts, pos} = parse(cmd ? argv.slice(1) : argv);
  if (cmd) rejectUnknown(cmd, opts);
  const out = s => process.stdout.write(s);
  if (!cmd && opts.version || cmd === 'version') {
    const noColor = colorOff({plain: opts.plain, noColor: opts['no-color']});
    if (opts.check && !opts.online) return out(`${VERSION}\nNetwork update check was not run.\n`);
    if (opts.check && opts.online) {
      const latest = await registryVersion();
      return out(`Installed ${VERSION}. Registry latest ${latest}.\n`);
    }
    return out(versionText({tty: Boolean(process.stdout.isTTY), noColor, version: VERSION}));
  }
  if (!cmd || cmd === 'help') {
    if (!cmd && process.stdout.isTTY) out(wizardText(VERSION));
    else out(HELP + '\n');
    return;
  }
  if (opts.help) { out((COMMAND_HELP[cmd] || HELP) + '\n'); return; }
  let report;

  switch (cmd) {
    case 'doctor': {
      const requirements = opts.root ? (await scanRepository(await existingRoot(opts.root))).runtimeRequirements : [];
      report = environmentDoctor({requirements}); break;
    }
    case 'scan': {
      const root = await existingRoot(needed(opts, 'root'));
      if (opts.out) enforceOutputOutside(root, opts.out);
      const note = progressLine('Reading default paths', {tty: Boolean(process.stderr.isTTY), plain: opts.plain, noColor: opts['no-color']});
      if (note) process.stderr.write(note);
      report = await scanRepository(root, {
        concurrency: opts.concurrency ? num(opts.concurrency, 'concurrency') : 1,
        maxFiles: opts['max-files'] ? num(opts['max-files'], 'max-files') : undefined,
        timeBudgetMs: opts['time-budget'] ? num(opts['time-budget'], 'time-budget') : undefined
      }); break;
    }
    case 'projects': {
      await projectsCommand(opts, {root: SELF, out});
      return;
    }
    case 'issues': {
      const snap = await loadIssueSnapshot(needed(opts, 'issues'));
      report = rankIssues(snap.issues, {skills: skillsOf(opts), sourceHash: snap.sourceHash, asOf: opts['as-of'] || null}); break;
    }
    case 'plan': {
      const root = await existingRoot(needed(opts, 'root'));
      if (opts.out) enforceOutputOutside(root, opts.out);
      const snap = await loadIssueSnapshot(needed(opts, 'issues'));
      const scan = await scanRepository(root);
      const ranked = rankIssues(snap.issues, {skills: skillsOf(opts), sourceHash: snap.sourceHash, asOf: opts['as-of'] || null});
      report = createLearningPlan(scan, ranked, num(needed(opts, 'issue'), 'issue'), {mode: opts.mode || 'guided'}); break;
    }
    case 'pr-check': {
      const root = await existingRoot(needed(opts, 'root'));
      if (opts.out) enforceOutputOutside(root, opts.out);
      const scan = await scanRepository(root);
      const evidence = opts.evidence ? parsedJSON(await readFile(opts.evidence, 'utf8'), 'Evidence') : {};
      report = checkPullRequest({scan, evidence, issueNumber: opts.issue ? num(opts.issue, 'issue') : undefined}); break;
    }
    case 'verify': {
      const publicKey = opts['public-key'] ? await readFile(opts['public-key'], 'utf8') : undefined;
      const result = await verifyReport(await readReport(needed(opts, 'report')), opts.root, {publicKey});
      out(JSON.stringify(result, null, 2) + '\n');
      if (!result.verified) process.exitCode = 1;
      return;
    }
    case 'render': {
      const input = await readReport(needed(opts, 'report'));
      assertSchema(input);
      if (!checkSeal(input)) throw new Error('Report integrity check failed; refusing to render');
      const format = opts.format || 'md';
      const formats = {
        md: () => renderMarkdown(input),
        html: () => renderHtml(input),
        sarif: () => JSON.stringify(findingsToSarif(input), null, 2) + '\n',
        junit: () => findingsToJunit(input),
        cyclonedx: () => JSON.stringify(findingsToCycloneDx(input), null, 2) + '\n'
      };
      if (!Object.hasOwn(formats, format)) throw new Error('--format must be md, html, sarif, junit or cyclonedx');
      const target = path.resolve(needed(opts, 'out'));
      await mkdir(path.dirname(target), {recursive: true});
      await writeFile(target, formats[format](), {flag: opts.force ? 'w' : 'wx'});
      if (!opts.quiet) out(`Wrote ${target}\n`);
      return;
    }
    case 'audit': {
      const dir = path.resolve(needed(opts, 'out'));
      const root = opts.root ? await existingRoot(opts.root) : undefined;
      if (root) enforceOutputOutside(root, dir);
      const {summary, artifacts} = await runAudit({root, issuesFile: opts.issues, now: recordedNow(opts['as-of'])});
      await mkdir(dir, {recursive: true});
      const sums = [];
      const put = async (name, text) => { await writeFile(path.join(dir, name), text); sums.push(`${sha256(Buffer.from(text))}  ${name}`); };
      for (const [name, art] of Object.entries(artifacts)) { assertSchema(art); await put(name, JSON.stringify(art, null, 2) + '\n'); }
      const withHashes = {...summary, artifacts: Object.fromEntries(sums.map(l => { const [h, n] = l.split('  '); return [n, h]; }))};
      const final = reportSeal(withHashes); // artifact hashes added after sealing: re-seal so the file is self-consistent
      assertSchema(final);
      await put('audit-report.json', JSON.stringify(final, null, 2) + '\n');
      await put('audit-report.md', renderMarkdown(final));
      await put('audit-report.html', renderHtml(final));
      await writeFile(path.join(dir, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
      const extras = [
        ['audit-findings.sarif.json', JSON.stringify(findingsToSarif(final), null, 2) + '\n'],
        ['audit-findings.junit.xml', findingsToJunit(final)],
        ['audit-findings.cdx.json', JSON.stringify(findingsToCycloneDx(final), null, 2) + '\n']
      ];
      if (opts.compare) {
        const older = parsedJSON(await readFile(opts.compare, 'utf8'), 'Compare report');
        const diff = compareReports(older, final);
        extras.push(['audit-compare.json', JSON.stringify(diff, null, 2) + '\n'], ['audit-compare.md', renderCompareMarkdown(diff)]);
      }
      for (const [name, text] of extras) await writeFile(path.join(dir, name), text);
      const result = {verdict: final.verdict, assurance: `${final.assurance.passed} passed, ${final.assurance.failed} failed, ${final.assurance.skipped} skipped`, outputDirectory: dir, files: [...Object.keys(artifacts), 'audit-report.json', 'audit-report.md', 'audit-report.html', 'SHA256SUMS.txt', ...extras.map(([name]) => name)]};
      if (!opts.quiet) out(JSON.stringify(result, null, 2) + '\n');
      if (final.verdict === 'ASSURANCE_FAILED') process.exitCode = 1;
      return;
    }
    case 'install-skills': {
      if (opts.list) { out(JSON.stringify({skills: await listSkillNames()}, null, 2) + '\n'); return; }
      const ide = needed(opts, 'ide'), project = needed(opts, 'project');
      const result = opts.verify ? await verifySkills(project, ide) : opts.update ? await updateSkills(project, ide) : opts.uninstall ? await uninstallSkills(project, ide) : await installSkills(project, ide);
      out(JSON.stringify(result, null, 2) + '\n');
      if (opts.verify && !result.verified) process.exitCode = 1;
      return;
    }
    case 'serve': {
      const token = process.env.CONTRIBSUTRA_SERVER_TOKEN;
      if (!token) throw new Error('CONTRIBSUTRA_SERVER_TOKEN must be set');
      const started = await startServer({reportFile: needed(opts, 'report'), token, port: opts.port ? Number(opts.port) : 0});
      out(`ContribSutra localhost API on http://127.0.0.1:${started.address.port}/report ; token not printed\n`); return;
    }
    case 'intel':
      return intelCommand(pos[0], opts, {out});
    case 'github-fetch':
    case 'claims':
    case 'maintainer':
    case 'run-tests':
    case 'diff-evidence':
    case 'recipe':
    case 'codemap':
    case 'journey':
    case 'ai-policy':
    case 'licence':
    case 'benchmark':
    case 'monorepo':
    case 'mcp':
    case 'bridge': {
      const code = await uniqueCommand(cmd, pos[0], opts, {out});
      if (code) process.exitCode = code;
      return;
    }
    case 'explain':
    case 'next':
    case 'status':
    case 'config':
    case 'privacy':
    case 'purge':
    case 'bug-report':
    case 'share-safe':
    case 'verify-install':
    case 'docs':
    case 'completions':
    case 'repro':
    case 'skills': {
      if (!EXPERIENCE_COMMANDS.includes(cmd)) break;
      await experienceCommand(cmd, opts, pos, {out, root: SELF});
      return;
    }
    case 'demo': {
      const root = path.join(SELF, 'fixtures/demo-repo');
      const dest = path.join(SELF, 'examples/reports');
      const scan = await scanRepository(root);
      const snap = await loadIssueSnapshot(path.join(SELF, 'fixtures/issues.json'));
      const issues = rankIssues(snap.issues, {skills: ['documentation', 'javascript'], sourceHash: snap.sourceHash, asOf: '2026-11-16T00:00:00Z'});
      const plan = createLearningPlan(scan, issues, 101);
      const evidence = parsedJSON(await readFile(path.join(SELF, 'fixtures/pr-evidence.json'), 'utf8'), 'Evidence');
      const pr = checkPullRequest({scan, evidence, issueNumber: 101});
      const intel = (await runIntel({root, asOf: '2026-12-10T00:00:00Z'})).report;
      for (const [n, v] of Object.entries({scan, issues, plan, pr, intel})) await writeAll(dest, n, v, {force: true});
      out('Demo completed; see examples/reports/*.json, *.md, *.html\n'); return;
    }
    default:
      out(HELP + '\n'); process.exitCode = 2; return;
  }
  if (opts.sign) report = signReport(report, await readFile(opts.sign, 'utf8'));
  const plainOpts = {plain: opts.plain, noColor: opts['no-color'], locale: opts.locale || 'en', ignoreIds: await loadIgnoreIds()};
  if (opts.out) {
    const written = await persist(opts.out, report, !!opts.force);
    if (!opts.quiet) out(humanSummary(report, {...plainOpts, written}));
    if (opts.json) out(JSON.stringify(report, null, 2) + '\n');
  } else if (opts.json) out(JSON.stringify(report, null, 2) + '\n');
  else out(humanSummary(report, plainOpts));
}

// argv[1] can be a symlink created by npm (node_modules/.bin/contribsutra); compare real paths.
function isMain() {
  try {
    const exe = process.execPath.replaceAll('\\', '/').toLowerCase();
    if (exe.endsWith('/contribsutra.exe') || exe.endsWith('/contribsutra')) return true;
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch { return false; }
}
if (isMain()) main().catch(e => { process.stderr.write(formatCliError(e.message)); process.exitCode = 2; });
