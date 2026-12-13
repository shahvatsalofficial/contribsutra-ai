// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const SARIF_SCHEMA = 'https://json.schemastore.org/sarif-2.1.0.json';
const MAX_FINDINGS = 5000;

function assertReport(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) throw new TypeError('report must be an object');
}

function findingsOf(report) {
  assertReport(report);
  const list = Array.isArray(report.findings) ? report.findings : [];
  if (list.length > MAX_FINDINGS) throw new RangeError(`findings exceed ${MAX_FINDINGS}`);
  return list.filter(item => item && typeof item === 'object');
}

function text(value, max) {
  const raw = typeof value === 'string' ? value : '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, max);
}

function xml(value) {
  return text(value, 2000).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function level(severity) {
  if (severity === 'critical' || severity === 'high' || severity === 'important' || severity === 'fail') return 'error';
  if (severity === 'medium' || severity === 'warn' || severity === 'warning') return 'warning';
  return 'note';
}

export function findingsToSarif(report) {
  const findings = findingsOf(report);
  const rules = new Map();
  const results = [];
  for (const item of findings) {
    const ruleId = text(item.id || 'UNKNOWN', 80) || 'UNKNOWN';
    const title = text(item.title || item.detail || ruleId, 200) || ruleId;
    if (!rules.has(ruleId)) rules.set(ruleId, {id: ruleId, shortDescription: {text: title}});
    const uri = text(item.path || '.', 300).replace(/\\/g, '/') || '.';
    results.push({
      ruleId,
      level: level(typeof item.severity === 'string' ? item.severity : 'info'),
      message: {text: title},
      locations: [{physicalLocation: {artifactLocation: {uri}}}]
    });
  }
  return {
    $schema: SARIF_SCHEMA,
    version: '2.1.0',
    runs: [{
      tool: {driver: {name: 'ContribSutra AI', informationUri: 'https://github.com/shahvatsalofficial/contribsutra-ai', rules: [...rules.values()]}},
      results,
      properties: {note: 'Audit or report findings. Not a dependency SBOM and not a certification.'}
    }]
  };
}

export function findingsToJunit(report) {
  const checks = report && report.assurance && Array.isArray(report.assurance.checks) ? report.assurance.checks : [];
  const cases = checks.length ? checks : findingsOf(report).map(item => ({id: item.id || 'finding', title: item.detail || item.title || item.id || 'finding', result: item.severity === 'fail' || item.severity === 'high' || item.severity === 'critical' ? 'fail' : 'pass'}));
  const used = cases.length ? cases : [{id: 'none', title: 'no checks in this report', result: 'skipped'}];
  if (used.length > MAX_FINDINGS) throw new RangeError(`checks exceed ${MAX_FINDINGS}`);
  let failed = 0;
  let skipped = 0;
  const body = used.map(item => {
    const name = xml(item.title || item.id || 'check');
    const id = xml(item.id || name);
    if (item.result === 'fail') { failed += 1; return `<testcase name="${name}" classname="${id}"><failure message="fail">${name}</failure></testcase>`; }
    if (item.result === 'skipped') { skipped += 1; return `<testcase name="${name}" classname="${id}"><skipped/></testcase>`; }
    return `<testcase name="${name}" classname="${id}"/>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><testsuite name="contribsutra" tests="${used.length}" failures="${failed}" skipped="${skipped}">${body}</testsuite>\n`;
}

export function findingsToCycloneDx(report) {
  const findings = findingsOf(report);
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      component: {type: 'application', name: 'contribsutra-audit-findings', version: text(report.toolVersion || '0', 40) || '0'}
    },
    vulnerabilities: findings.map(item => ({
      id: text(item.id || 'UNKNOWN', 80) || 'UNKNOWN',
      description: text(item.detail || item.title || '', 500),
      ratings: [{severity: text(item.severity || 'info', 20) || 'info'}]
    })),
    properties: [{name: 'contribsutra:kind', value: 'audit-findings'}, {name: 'contribsutra:not', value: 'dependency-sbom'}]
  };
}
