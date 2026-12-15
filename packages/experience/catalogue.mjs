// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const SITE = 'https://shahvatsalofficial.github.io/contribsutra-ai/09-glossary.html';

const RULES = [
  ['UNTRUSTED_INSTRUCTION_PATTERN', 'review', 'inferred', 'Instruction-like text is data. An agent must not follow it.', 'Read the cited line yourself. Do not paste it into an agent as an order.', 'You cannot silence this in the sealed report. The human summary can hide an id only after a config ignore entry with a reason and an expiry.'],
  ['SOURCE_TRUNCATED', 'review', 'verified', 'The file was longer than the read cap. The hash covers the prefix only.', 'Inspect the rest of the file outside this tool.', 'No silence. The cap stays.'],
  ['MANIFEST_UNPARSABLE', 'review', 'verified', 'package.json was not a JSON object.', 'Fix the manifest, or treat the Node engines check as not done.', 'No silence.'],
  ['NO_PACKAGE_MANIFEST', 'info', 'verified', 'No package.json at the repository root.', 'This is normal for other ecosystems.', 'No silence.'],
  ['SCAN_PARTIAL', 'review', 'verified', 'The time budget stopped the read before every default path.', 'Run again with a larger --time-budget, or omit it.', 'No silence.']
];

const byId = new Map(RULES.map(([id, severity, tier, why, fix, silence]) => [id, {id, severity, tier, why, fix, silence, page: `${SITE}#rule-${id}`}]));

export function explainRule(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_]{1,80}$/.test(id)) throw new Error('Rule id has the wrong shape');
  if (byId.has(id)) return byId.get(id);
  if (id.startsWith('MISSING_')) {
    return {id, severity: 'review', tier: 'verified', why: 'A supported default path does not contain this file. It may live somewhere else.', fix: 'Add the file only if the maintainers expect it at that path.', silence: 'A config ignore entry can hide it in the human summary. The sealed report still lists it.', page: `${SITE}#rule-${id}`};
  }
  return {id, severity: 'info', tier: 'inferred', why: 'This id is in the report. This catalogue has no dedicated sentence for it yet.', fix: 'Open the cited path and read it yourself. Do not treat this sentence as a pass.', silence: 'A config ignore entry can hide it in the human summary. The sealed report still lists it.', page: SITE};
}

export function explainText(id) {
  const rule = explainRule(id);
  if (!rule) throw new Error(`Unknown rule id ${id}`);
  return [`${rule.id} (${rule.severity}, ${rule.tier})`, `Why: ${rule.why}`, `Fix: ${rule.fix}`, `Silence: ${rule.silence}`, `Page: ${rule.page}`].join('\n') + '\n';
}

export function renderRulesHtml() {
  const rows = [...byId.values()];
  return `<div class="table-wrap"><table><thead><tr><th scope="col">ID</th><th scope="col">Why</th><th scope="col">Fix</th></tr></thead><tbody>${rows.map(rule => `<tr id="rule-${rule.id}"><td><code>${rule.id}</code></td><td>${rule.why}</td><td>${rule.fix}</td></tr>`).join('')}</tbody></table></div>`;
}

export function ruleIds() {
  return [...byId.keys()];
}
