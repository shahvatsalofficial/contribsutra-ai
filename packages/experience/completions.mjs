// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export const COMMANDS = [
  'doctor', 'scan', 'issues', 'plan', 'pr-check', 'verify', 'render', 'audit',
  'install-skills', 'serve', 'intel', 'demo', 'explain', 'next', 'status', 'config',
  'privacy', 'purge', 'bug-report', 'share-safe', 'verify-install', 'docs', 'completions', 'repro', 'version'
];

export function completionScript(shell) {
  const words = COMMANDS.join(' ');
  if (shell === 'bash') return `# ContribSutra bash completion\ncomplete -W "${words}" contribsutra\n`;
  if (shell === 'zsh') return `#compdef contribsutra\n_contribsutra() { compadd ${words} }\ncompdef _contribsutra contribsutra\n`;
  if (shell === 'fish') return `complete -c contribsutra -a "${words}"\n`;
  if (shell === 'powershell') return `Register-ArgumentCompleter -CommandName contribsutra -ScriptBlock { param($word) @('${COMMANDS.join("','")}') | Where-Object { $_ -like "$word*" } }\n`;
  throw new Error('Unknown shell');
}
