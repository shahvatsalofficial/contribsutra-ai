// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {phrase} from './messages.mjs';

export function colorOff({plain = false, noColor = false, env = process.env} = {}) {
  return Boolean(plain || noColor || (typeof env.NO_COLOR === 'string' && env.NO_COLOR.length > 0));
}

export function paint(text, opts) {
  if (colorOff(opts)) return text;
  return `\u001b[1m${text}\u001b[0m`;
}

export function progressLine(label, {tty = false, ...opts} = {}) {
  if (!tty || opts.plain) return '';
  return (colorOff(opts) ? label : `\u001b[2m${label}\u001b[0m`) + '\n';
}

export function verdictWord(report, locale) {
  if (report?.verdict === 'GAPS_FOUND') return phrase(locale, 'gaps');
  if (report?.verdict === 'ASSURANCE_FAILED') return phrase(locale, 'failed');
  if (report?.verdict === 'READY_FOR_HUMAN_REVIEW') return phrase(locale, 'ready');
  if ((report?.findings || []).some(item => item.id === 'SCAN_PARTIAL')) return phrase(locale, 'partial');
  return report?.kind || 'report';
}

export function humanSummary(report, {locale = 'en', written = [], ignoreIds = [], ...opts} = {}) {
  const hidden = new Set(ignoreIds);
  const visible = (report?.findings || []).filter(item => !hidden.has(item.id));
  const lines = [paint(verdictWord(report, locale), opts)];
  for (const finding of visible.slice(0, 5)) {
    lines.push(`- ${finding.id}${finding.path ? ' ' + finding.path : ''}`);
  }
  if (hidden.size) lines.push('Ignored ids stay in the sealed report.');
  if (written.length) lines.push(`Wrote ${written[0]}`);
  lines.push(`${phrase(locale, 'next')}: contribsutra explain ID`);
  return lines.join('\n') + '\n';
}

export function wizardText(version) {
  return [
    `ContribSutra AI ${version}`,
    '1. contribsutra scan --root DIR',
    '2. Read the words on screen. The same run with --json prints the machine report.',
    '3. contribsutra explain ID',
    'Pass --plain for a screen reader or a log. Colour is never the only signal.'
  ].join('\n') + '\n';
}

export function formatCliError(message) {
  let fix = 'Run the command with --help.';
  if (message.startsWith('Missing --')) fix = 'Add the missing flag. Example: --root DIR.';
  else if (message.startsWith('Unknown option')) fix = 'Remove that flag or check --help.';
  else if (/not found/i.test(message)) fix = 'Check the path. The folder must be a real directory.';
  else if (/overwrite/i.test(message)) fix = 'Pass --force or choose another --out.';
  return `ContribSutra: ${message}\nReason: ${message}\nFix: ${fix}\n`;
}
