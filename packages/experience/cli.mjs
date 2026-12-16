// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {VERSION} from '../core/version.mjs';
import {explainText} from './catalogue.mjs';
import {completionScript} from './completions.mjs';
import {configDirectory, presetConfig, writeConfig, readConfig, privacyText, purgeConfig, buildBugReport, shareSafe, assertOutsideRepo} from './config.mjs';
import {registryVersion, registryRelease} from './online.mjs';
import {packageSbom} from './sbom.mjs';
import {recordedNow, lineEndingHashes, reproHash} from './repro.mjs';
import {skillCards, skillTable} from './skills.mjs';
import {wizardText} from './summary.mjs';

export const EXPERIENCE_COMMANDS = ['explain', 'next', 'status', 'config', 'privacy', 'purge', 'bug-report', 'share-safe', 'verify-install', 'docs', 'completions', 'repro', 'skills'];

async function packageJson(root) {
  return JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
}

export async function experienceCommand(cmd, opts, pos, {out, root, env = process.env}) {
  if (cmd === 'explain') {
    out(explainText(pos[0] || ''));
    return;
  }
  if (cmd === 'next') {
    out('Next step: contribsutra scan --root DIR\nThen: contribsutra explain ID\n');
    return;
  }
  if (cmd === 'status') {
    out(`ContribSutra AI ${VERSION}\nOffline by default. Network runs only for intel update, github-fetch, or an explicit --online check.\n`);
    return;
  }
  if (cmd === 'config') {
    const dir = configDirectory(env);
    if (opts.root) assertOutsideRepo(opts.root, dir);
    const sub = pos[0] || 'show';
    if (sub === 'init') {
      const file = await writeConfig(dir, presetConfig(opts.preset || 'default'));
      out(`Wrote ${file}\n`);
      return;
    }
    if (sub === 'validate' || sub === 'show') {
      const value = await readConfig(dir);
      out(sub === 'validate' ? 'Config is valid.\n' : JSON.stringify(value, null, 2) + '\n');
      return;
    }
    throw new Error('Unknown config command');
  }
  if (cmd === 'privacy') { out(privacyText()); return; }
  if (cmd === 'purge') {
    const result = await purgeConfig(configDirectory(env), {yes: Boolean(opts.yes)});
    out(`${result.deleted ? 'Deleted' : 'Preview'}: ${result.preview}\n`);
    return;
  }
  if (cmd === 'bug-report') {
    const built = buildBugReport({
      version: VERSION,
      platform: process.platform,
      node: process.version,
      command: opts.command || '',
      exitCode: opts.exit ? Number(opts.exit) : null,
      error: opts.error || '',
      extra: opts.canary ? [opts.canary] : []
    });
    if (!opts.yes) { out(built.preview); return; }
    if (!opts.out) throw new Error('Missing --out');
    const target = path.resolve(opts.out);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, built.preview, {flag: opts.force ? 'w' : 'wx'});
    out(`Wrote ${target}\nNothing was uploaded.\n`);
    return;
  }
  if (cmd === 'share-safe') {
    if (!opts.report) throw new Error('Missing --report');
    const input = JSON.parse(await readFile(path.resolve(opts.report), 'utf8'));
    const safe = shareSafe(input, {extra: opts.canary ? [opts.canary] : []});
    out(JSON.stringify(safe, null, 2) + '\n');
    return;
  }
  if (cmd === 'verify-install') {
    const pkg = await packageJson(root);
    if (!opts.online) {
      out(`Installed ${pkg.name}@${pkg.version}. Network update check was not run.\n`);
      return;
    }
    const latest = await registryVersion(pkg.name);
    const release = await registryRelease(pkg.name, pkg.version);
    const provenance = !release.published ? 'not published' : release.provenance ? 'present' : 'absent';
    out(`Installed ${pkg.version}. Registry latest ${latest}. Provenance ${provenance}. Integrity ${release.integrity || 'none'}. Components ${packageSbom(pkg).components.length}.\n`);
    return;
  }
  if (cmd === 'docs') {
    out(`Man page: ${path.join(root, 'docs', 'contribsutra.1')}\nOffline docs: ${path.join(root, 'documents', 'html', 'index.html')}\n`);
    return;
  }
  if (cmd === 'completions') {
    out(completionScript(pos[0] || 'bash'));
    return;
  }
  if (cmd === 'repro') {
    const input = JSON.parse(await readFile(path.resolve(opts.report), 'utf8'));
    const endings = opts.text ? lineEndingHashes(await readFile(path.resolve(opts.text))) : null;
    out(JSON.stringify({repro: reproHash(input), recordedAt: input.recordedAt || recordedNow(opts['as-of'], env.SOURCE_DATE_EPOCH), lineEndings: endings}, null, 2) + '\n');
    return;
  }
  if (cmd === 'skills') {
    out(skillTable(await skillCards(root)));
    return;
  }
  if (cmd === 'wizard') { out(wizardText(VERSION)); return; }
  throw new Error('Unknown experience command');
}
