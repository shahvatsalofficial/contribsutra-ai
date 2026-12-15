// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import os from 'node:os';
import path from 'node:path';
import {mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {sanitize} from '../core/util.mjs';

const MODES = new Set(['guided', 'collaborative', 'self-directed']);

export function configDirectory(env = process.env, platform = process.platform, home = os.homedir()) {
  if (env.CONTRIBSUTRA_CONFIG_DIR) return path.resolve(env.CONTRIBSUTRA_CONFIG_DIR);
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'contribsutra');
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'contribsutra');
  const base = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return path.join(base, 'contribsutra');
}

export function assertOutsideRepo(repo, target) {
  const root = path.resolve(repo);
  const file = path.resolve(target);
  const rel = path.relative(root, file);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new Error('Config must live outside the inspected repository');
}

export function presetConfig(name) {
  if (name !== 'default' && name !== 'team') throw new Error('Unknown preset');
  return {
    version: 1,
    profile: name,
    skills: ['documentation'],
    mode: 'guided',
    outputFolder: '',
    ignore: [],
    intelPath: '',
    orgPolicy: name === 'team'
      ? {requiredFiles: ['README.md', 'CONTRIBUTING.md', 'LICENSE'], labels: ['good first issue'], slaDays: 14}
      : {requiredFiles: [], labels: [], slaDays: 0}
  };
}

export function validateConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Config must be an object');
  if (value.version !== 1) throw new Error('Config version must be 1');
  if (!MODES.has(value.mode)) throw new Error('Config mode is not allowed');
  if (!Array.isArray(value.skills) || value.skills.some(item => typeof item !== 'string')) throw new Error('Config skills must be strings');
  if (typeof value.outputFolder !== 'string') throw new Error('Config outputFolder must be a string');
  if (value.outputFolder && !path.isAbsolute(value.outputFolder)) throw new Error('Config outputFolder must be absolute');
  if (!Array.isArray(value.ignore)) throw new Error('Config ignore must be a list');
  for (const entry of value.ignore) {
    if (!entry || typeof entry.reason !== 'string' || entry.reason.length < 10 || entry.reason.length > 300) throw new Error('Ignore reason must be 10 to 300 characters');
    if (!/^\d{4}-\d{2}-\d{2}T/.test(entry.expires || '')) throw new Error('Ignore expiry must be an ISO date');
  }
  if (!value.orgPolicy || !Array.isArray(value.orgPolicy.requiredFiles) || !Number.isInteger(value.orgPolicy.slaDays)) throw new Error('Config org policy is incomplete');
  return value;
}

export function activeIgnores(config, now = Date.now()) {
  return validateConfig(config).ignore.filter(entry => Date.parse(entry.expires) > now);
}

export async function loadIgnoreIds(env = process.env, now = Date.now()) {
  try {
    const config = await readConfig(configDirectory(env));
    return activeIgnores(config, now).map(entry => entry.id).filter(id => typeof id === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(id));
  } catch (error) {
    if (String(error.message).startsWith('Config not found')) return [];
    if (error.code === 'ERR_ACCESS_DENIED' || error.code === 'EPERM' || error.code === 'ENOENT') return [];
    throw error;
  }
}

export async function writeConfig(dir, value) {
  validateConfig(value);
  await mkdir(dir, {recursive: true});
  const file = path.join(dir, 'config.json');
  await writeFile(file, JSON.stringify(value, null, 2) + '\n');
  return file;
}

export async function readConfig(dir) {
  const file = path.join(dir, 'config.json');
  let text;
  try { text = await readFile(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') throw new Error('Config not found. Run config init.'); throw error; }
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error('Config is not JSON'); }
  return validateConfig(value);
}

export const WRITTEN_FILES = [
  ['OS config directory', 'config.json after config init. Never inside the repository you inspect.'],
  ['--out path', 'The json, md, and html report you asked to write.'],
  ['Intel cache', 'Only after you run intel update.'],
  ['Journey file', 'Only after a journey command, and only outside the inspected repository.']
];

export function privacyText() {
  const lines = WRITTEN_FILES.map(([where, why]) => `${where}: ${why}`);
  lines.push('This process does not send telemetry.');
  return lines.join('\n') + '\n';
}

export async function purgeConfig(dir, {yes = false} = {}) {
  const file = path.join(dir, 'config.json');
  let exists = true;
  try { await readFile(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; exists = false; }
  if (!yes) return {deleted: false, preview: exists ? file : 'nothing to delete'};
  if (exists) await rm(dir, {recursive: true, force: true});
  return {deleted: exists, preview: exists ? file : 'nothing to delete'};
}

export function redactDiagnostic(text, extra = []) {
  let out = sanitize(String(text ?? ''));
  for (const word of extra) {
    if (typeof word === 'string' && word.length >= 3) out = out.split(word).join('[redacted]');
  }
  return out;
}

export function buildBugReport({version, platform, node, command, exitCode, error, extra = []}) {
  const body = {
    version: redactDiagnostic(version, extra),
    platform: redactDiagnostic(platform, extra),
    node: redactDiagnostic(node, extra),
    command: redactDiagnostic(command, extra),
    exitCode: Number.isInteger(exitCode) ? exitCode : null,
    error: redactDiagnostic(error, extra),
    upload: false
  };
  const preview = JSON.stringify(body, null, 2) + '\n';
  return {body, preview};
}

export function shareSafe(report, {alias = 'repository', extra = []} = {}) {
  const copy = JSON.parse(JSON.stringify(report ?? {}));
  delete copy.environment;
  delete copy.seal;
  delete copy.git;
  if (copy.subject && typeof copy.subject === 'object') copy.subject = {repository: alias};
  if (typeof copy.sourceDirectory === 'string') copy.sourceDirectory = alias;
  const text = redactDiagnostic(JSON.stringify(copy), extra);
  return JSON.parse(text);
}
