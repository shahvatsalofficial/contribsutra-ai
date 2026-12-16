// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {existingRoot, parsedJSON} from '../core/util.mjs';
import {loadIssueSnapshot} from '../core/issues.mjs';
import {runIntel} from '../intel/index.mjs';
import {fetchGitHubIssues} from './github.mjs';
import {detectClaims} from './claims.mjs';
import {auditGoodFirstIssues, triagePrPacket} from './maintainer.mjs';
import {runSandboxedTests} from './sandbox.mjs';
import {analyzeDiffEvidence} from './diff-evidence.mjs';
import {buildProjectRecipe} from './recipe.mjs';
import {buildCodeMap} from './codemap.mjs';
import {loadJourney, recordJourneyEntry, summarizeJourney, exportJourneyProfile, getProgrammePack, listProgrammes} from './journey.mjs';
import {detectAiPolicy, evaluateAiGate, generateAiDisclosure, computeSkillManifest, verifySkillIntegrity} from './ai-policy.mjs';
import {analyzeLicences} from './licence.mjs';
import {DEFAULT_WEIGHTS, loadWeightsConfig, runRankingBenchmark, generateBenchmarkDataset, loadRankingCorpus} from './benchmark.mjs';
import {scanMonorepo} from './monorepo.mjs';
import {startMcpServer} from './mcp.mjs';
import {toSarif, toJobSummary, generateGitHook, generateIdeBridgeConfig} from './bridges.mjs';
import {lintWelcome, renderWelcome, writeWelcomeTemplates} from './welcome.mjs';
import {VERSION} from '../core/version.mjs';

export const UNIQUE_BOOLEAN = [
  'approved', 'fail-on-threshold', 'verify-skills', 'export-profile', 'include-details',
  'summary', 'sarif'
];

export const UNIQUE_OPTIONS = [
  'root', 'repo', 'token', 'cache-dir', 'api-base', 'issues', 'issue', 'as-of', 'stale-days',
  'packet', 'command', 'approved', 'approved-command', 'image', 'timeout', 'base', 'range',
  'file', 'type', 'ref', 'date', 'evidence-url', 'skills', 'programme', 'override-reason',
  'manifest', 'verify-skills', 'weights', 'corpus', 'min-precision', 'max-false-decline', 'fail-on-threshold',
  'export-profile', 'include-details', 'kind', 'host', 'out', 'json', 'quiet', 'help', 'version',
  'summary', 'sarif', 'max-files', 'max-packages'
];

export const UNIQUE_HELP = `contribsutra <command> — contributor & maintainer toolkit (${VERSION})
  github-fetch --repo OWNER/REPO --token TOKEN [--cache-dir DIR] [--out FILE]
  claims --issues FILE --issue N [--as-of ISO] [--stale-days 14]
  maintainer audit --issues FILE  |  maintainer triage --packet FILE [--root DIR]
  maintainer lint --root DIR [--json]  |  maintainer templates --out DIR [--force]
  run-tests --root DIR --command CMD [--approved --approved-command CMD]
  diff-evidence --root DIR [--base HEAD | --range A..B]
  recipe --root DIR
  codemap --root DIR [--issues FILE --issue N]
  journey --file FILE [record|summary|export|programmes] [--programme NAME]
  ai-policy --root DIR [--override-reason TEXT] [--verify-skills --manifest FILE]
  licence --root DIR
  benchmark [--weights FILE] [--corpus FILE] [--min-precision 0.75] [--max-false-decline 0.10] [--fail-on-threshold]
  monorepo --root DIR [--issues FILE --issue N]
  mcp --root DIR
  bridge [sarif|summary|hook|ide] [--root DIR] [--kind pre-commit|pre-push] [--host vscode|jetbrains] [--out FILE]`;

const need = (opts, k) => { if (!opts[k]) throw new Error(`Missing --${k}`); return opts[k]; };

async function writeOut(outPath, text) {
  const full = path.resolve(outPath);
  await mkdir(path.dirname(full), {recursive: true});
  await writeFile(full, text, 'utf8');
  return full;
}

async function emit(data, opts, io) {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n';
  if (opts.out) await writeOut(opts.out, text);
  if (!opts.quiet) io.out(text);
  return 0;
}

export async function uniqueCommand(cmd, sub, opts, io) {
  if (opts.help) { io.out(UNIQUE_HELP + '\n'); return 0; }

  if (cmd === 'github-fetch') {
    const token = opts.token || process.env.GITHUB_TOKEN || '';
    const res = await fetchGitHubIssues({
      repo: need(opts, 'repo'),
      token,
      cacheDir: opts['cache-dir'],
      apiBase: opts['api-base'],
      includeDetails: Boolean(opts['include-details'])
    });
    return emit(res, opts, io);
  }

  if (cmd === 'claims') {
    const snap = await loadIssueSnapshot(need(opts, 'issues'));
    const num = Number(need(opts, 'issue'));
    const issue = snap.issues.find(i => Number(i.number) === num);
    if (!issue) throw new Error(`Issue #${num} not found in snapshot`);
    const res = detectClaims({
      issue,
      comments: issue.comments || [],
      openPullRequests: snap.openPullRequests || [],
      asOf: opts['as-of'],
      staleDays: opts['stale-days'] ? Number(opts['stale-days']) : 14
    });
    return emit(res, opts, io);
  }

  if (cmd === 'maintainer') {
    if (sub === 'audit') {
      const snap = await loadIssueSnapshot(need(opts, 'issues'));
      return emit(auditGoodFirstIssues(snap.issues), opts, io);
    }
    if (sub === 'triage') {
      const raw = await readFile(path.resolve(need(opts, 'packet')), 'utf8');
      const packet = parsedJSON(raw, opts.packet);
      const diffEvidence = opts.root ? analyzeDiffEvidence({root: await existingRoot(opts.root)}) : undefined;
      return emit(triagePrPacket(packet, {diffEvidence}), opts, io);
    }
    if (sub === 'lint') {
      const result = await lintWelcome(await existingRoot(need(opts, 'root')));
      if (opts.json) await emit(result, opts, io);
      else {
        const text = renderWelcome(result);
        if (opts.out) await writeOut(opts.out, text);
        if (!opts.quiet) io.out(text);
      }
      return result.ok ? 0 : 1;
    }
    if (sub === 'templates') {
      const written = await writeWelcomeTemplates(need(opts, 'out'), {force: Boolean(opts.force)});
      if (opts.json) return emit(written, {...opts, out: undefined}, io);
      if (!opts.quiet) io.out(`Wrote ${written.wrote.length} files. Skipped ${written.skipped.length} that already existed.\n${written.note}\n`);
      return 0;
    }
    throw new Error('maintainer requires subcommand: audit, triage, lint, or templates');
  }

  if (cmd === 'run-tests') {
    const root = await existingRoot(need(opts, 'root'));
    const res = runSandboxedTests({
      root,
      command: need(opts, 'command'),
      approved: Boolean(opts.approved),
      approvedCommand: opts['approved-command'],
      image: opts.image,
      timeoutMs: opts.timeout ? Number(opts.timeout) : undefined
    });
    await emit(res, opts, io);
    return res.status === 'verified_pass' ? 0 : 1;
  }

  if (cmd === 'diff-evidence') {
    const root = await existingRoot(need(opts, 'root'));
    const res = analyzeDiffEvidence({root, base: opts.base, range: opts.range});
    return emit(res, opts, io);
  }

  if (cmd === 'recipe') {
    const root = await existingRoot(need(opts, 'root'));
    return emit(await buildProjectRecipe(root), opts, io);
  }

  if (cmd === 'codemap') {
    const root = await existingRoot(need(opts, 'root'));
    let issue;
    if (opts.issues && opts.issue) {
      const snap = await loadIssueSnapshot(opts.issues);
      issue = snap.issues.find(i => Number(i.number) === Number(opts.issue));
    }
    const res = await buildCodeMap({
      root,
      issue,
      maxFiles: opts['max-files'] ? Number(opts['max-files']) : undefined
    });
    return emit(res, opts, io);
  }

  if (cmd === 'journey') {
    if (sub === 'programmes') {
      return emit(opts.programme ? getProgrammePack(opts.programme) : listProgrammes(), opts, io);
    }
    const file = need(opts, 'file');
    if (sub === 'record') {
      const entry = {
        type: need(opts, 'type'),
        repo: need(opts, 'repo'),
        ref: opts.ref || '',
        date: opts.date || new Date().toISOString().slice(0, 10),
        evidenceUrl: opts['evidence-url'] || '',
        skills: (opts.skills || '').split(',').map(s => s.trim()).filter(Boolean)
      };
      const {journey: updated} = recordJourneyEntry(file, entry, {repoRoot: opts.root});
      return emit(summarizeJourney(updated), opts, io);
    }
    const j = await loadJourney(file);
    if (sub === 'export' || opts['export-profile']) return emit(exportJourneyProfile(j), opts, io);
    return emit(summarizeJourney(j), opts, io);
  }

  if (cmd === 'ai-policy') {
    const root = await existingRoot(need(opts, 'root'));
    const policy = await detectAiPolicy(root);
    const gate = evaluateAiGate(policy, {overrideReason: opts['override-reason']});
    const disclosure = generateAiDisclosure(policy);
    let skillIntegrity = null;
    if (opts['verify-skills']) {
      if (opts.manifest) {
        const expected = parsedJSON(await readFile(path.resolve(opts.manifest), 'utf8'), opts.manifest);
        skillIntegrity = await verifySkillIntegrity(root, expected);
      } else {
        skillIntegrity = await computeSkillManifest(root);
      }
    }
    await emit({policy, gate, disclosure, skillIntegrity}, opts, io);
    if (!gate.allowed || (skillIntegrity && skillIntegrity.supplyChainRisk)) return 1;
    return 0;
  }

  if (cmd === 'licence') {
    const root = await existingRoot(need(opts, 'root'));
    return emit(await analyzeLicences({root}), opts, io);
  }

  if (cmd === 'benchmark') {
    const weights = opts.weights ? await loadWeightsConfig(opts.weights) : DEFAULT_WEIGHTS;
    const corpus = opts.corpus ? loadRankingCorpus(opts.corpus) : null;
    const dataset = corpus ? corpus.issues : generateBenchmarkDataset();
    const minPrecisionAt5 = opts['min-precision']
      ? Number(opts['min-precision'])
      : (typeof corpus?.baselinePrecisionAt5 === 'number' ? corpus.baselinePrecisionAt5 : 0.75);
    const maxFalseDeclineRate = opts['max-false-decline']
      ? Number(opts['max-false-decline'])
      : (typeof corpus?.baselineFalseDeclineRate === 'number' ? corpus.baselineFalseDeclineRate : 0.10);
    const res = runRankingBenchmark({
      dataset,
      weights,
      minPrecisionAt5,
      maxFalseDeclineRate,
      limitsNote: corpus?.limits
    });
    if (corpus) res.corpus = {source: corpus.source, retrievedAt: corpus.retrievedAt, issues: corpus.issues.length};
    await emit(res, opts, io);
    return opts['fail-on-threshold'] && !res.passed ? 1 : 0;
  }

  if (cmd === 'monorepo') {
    const root = await existingRoot(need(opts, 'root'));
    let issue;
    if (opts.issues && opts.issue) {
      const snap = await loadIssueSnapshot(opts.issues);
      issue = snap.issues.find(i => Number(i.number) === Number(opts.issue));
    }
    const res = await scanMonorepo({
      root,
      issue,
      maxPackages: opts['max-packages'] ? Number(opts['max-packages']) : undefined
    });
    return emit(res, opts, io);
  }

  if (cmd === 'mcp') {
    const root = await existingRoot(need(opts, 'root'));
    startMcpServer({allowedRoots: [root]});
    return 0;
  }

  if (cmd === 'bridge') {
    if (sub === 'hook') return emit(generateGitHook(opts.kind || 'pre-commit'), opts, io);
    if (sub === 'ide') return emit(generateIdeBridgeConfig(opts.host || 'vscode'), opts, io);
    if (sub === 'sarif' || sub === 'summary') {
      const root = await existingRoot(need(opts, 'root'));
      const {report} = await runIntel({root, asOf: opts['as-of']});
      return emit(sub === 'sarif' ? toSarif(report) : toJobSummary(report), opts, io);
    }
    throw new Error('bridge requires subcommand: sarif, summary, hook, or ide');
  }

  throw new Error(`Unknown command: ${cmd}`);
}
