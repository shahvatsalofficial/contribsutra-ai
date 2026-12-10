// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {safeText, sha256} from '../core/util.mjs';
import {VERSION, PRODUCT} from '../core/version.mjs';

const SARIF_SCHEMA = 'https://json.schemastore.org/sarif-2.1.0.json';
const INFORMATION_URI = 'https://github.com/shahvatsalofficial/contribsutra-ai';
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];
const MAX_SUMMARY_FINDINGS = 25;
const MAX_SUMMARY_CHARS = 16000;

function mapSeverityToSarifLevel(severity) {
  if (severity === 'critical' || severity === 'high') return 'error';
  if (severity === 'medium') return 'warning';
  return 'note';
}

function normalizeSarifUri(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) return '.';
  return relPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function assertIntelReport(intelReport) {
  if (!intelReport || typeof intelReport !== 'object' || !Array.isArray(intelReport.findings)) {
    throw new TypeError('intelReport must be an object with a findings array');
  }
}

export function toSarif(intelReport) {
  assertIntelReport(intelReport);

  const ruleMap = new Map();
  const results = [];

  for (const item of intelReport.findings) {
    if (!item || typeof item !== 'object') continue;
    const ruleId = safeText(item.id || 'UNKNOWN_RULE', 80);
    const title = safeText(item.title || ruleId, 200);
    const remediation = safeText(item.remediation || 'Review this finding in repository context.', 300);
    const severity = typeof item.severity === 'string' ? item.severity : 'info';
    const area = typeof item.area === 'string' ? item.area : 'general';

    if (!ruleMap.has(ruleId)) {
      ruleMap.set(ruleId, {
        id: ruleId,
        name: ruleId,
        shortDescription: {text: title},
        help: {text: remediation},
        properties: {area, severity}
      });
    }

    const uri = normalizeSarifUri(item.path);
    const physicalLocation = {
      artifactLocation: {uri},
      ...(Number.isInteger(item.line) && item.line > 0 ? {region: {startLine: item.line}} : {})
    };

    const fingerprint = typeof item.fingerprint === 'string' && item.fingerprint.trim()
      ? item.fingerprint.trim()
      : sha256(`${ruleId}|${uri}|${item.line ?? ''}`).slice(0, 16);

    const messageText = item.remediation
      ? safeText(`${title} — ${remediation}`, 500)
      : title;

    results.push({
      ruleId,
      level: mapSeverityToSarifLevel(severity),
      message: {text: messageText},
      locations: [{physicalLocation}],
      fingerprints: {'contribsutra/v1': fingerprint},
      properties: {
        severity,
        area,
        confidence: typeof item.confidence === 'string' ? item.confidence : 'heuristic'
      }
    });
  }

  return {
    $schema: SARIF_SCHEMA,
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: PRODUCT,
            version: intelReport.intel?.toolVersion || VERSION,
            informationUri: INFORMATION_URI,
            rules: [...ruleMap.values()]
          }
        },
        results
      }
    ]
  };
}

function escapeMarkdownCell(value) {
  return safeText(value, 200).replace(/\|/g, '\\|');
}

export function toJobSummary(intelReport) {
  assertIntelReport(intelReport);

  const findings = intelReport.findings.filter(f => f && typeof f === 'object');
  const counts = Object.fromEntries(SEVERITY_ORDER.map(s => [s, 0]));
  for (const f of findings) {
    const sev = SEVERITY_ORDER.includes(f.severity) ? f.severity : 'info';
    counts[sev]++;
  }

  const repoName = escapeMarkdownCell(intelReport.sourceDirectory || 'repository');
  const mode = escapeMarkdownCell(intelReport.mode || 'scan');
  const suppressed = Number.isInteger(intelReport.summary?.suppressed) ? intelReport.summary.suppressed : 0;
  const asOf = typeof intelReport.asOf === 'string' ? safeText(intelReport.asOf, 40) : null;

  const lines = [
    `## ${PRODUCT} Intel Summary`,
    '',
    `- **Repository:** \`${repoName}\``,
    `- **Mode:** \`${mode}\``,
    `- **Findings:** ${findings.length} (${suppressed} suppressed)`
  ];
  if (asOf) lines.push(`- **As of:** ${asOf}`);

  lines.push(
    '',
    '| Critical | High | Medium | Low | Info |',
    '| ---: | ---: | ---: | ---: | ---: |',
    `| ${counts.critical} | ${counts.high} | ${counts.medium} | ${counts.low} | ${counts.info} |`,
    ''
  );

  if (findings.length === 0) {
    lines.push('No findings matched the current offline intel bundle.');
  } else {
    lines.push('### Top Findings', '');
    lines.push('| Severity | Rule | Location | Summary |');
    lines.push('| --- | --- | --- | --- |');
    const shown = findings.slice(0, MAX_SUMMARY_FINDINGS);
    for (const f of shown) {
      const sev = escapeMarkdownCell((f.severity || 'info').toUpperCase());
      const id = escapeMarkdownCell(f.id || 'UNKNOWN');
      const where = f.path
        ? `${escapeMarkdownCell(normalizeSarifUri(f.path))}${Number.isInteger(f.line) && f.line > 0 ? `:${f.line}` : ''}`
        : '-';
      const title = escapeMarkdownCell(f.title || id);
      lines.push(`| ${sev} | \`${id}\` | \`${where}\` | ${title} |`);
    }
    if (findings.length > MAX_SUMMARY_FINDINGS) {
      lines.push('', `_Showing ${MAX_SUMMARY_FINDINGS} of ${findings.length} findings. Review the SARIF artifact for the complete list._`);
    }
  }

  lines.push('', '_Read-only offline analysis. Heuristic findings do not replace maintainer review._');

  const summary = `${lines.join('\n')}\n`;
  if (summary.length <= MAX_SUMMARY_CHARS) return summary;
  return `${summary.slice(0, MAX_SUMMARY_CHARS - 32)}\n\n_Summary truncated._\n`;
}

export function generateGitHook(kind = 'pre-commit') {
  if (kind !== 'pre-commit' && kind !== 'pre-push') {
    throw new Error(`Unsupported git hook kind: ${String(kind)}. Use "pre-commit" or "pre-push".`);
  }
  const flag = kind === 'pre-commit' ? '--staged' : '--worktree';
  return [
    '#!/usr/bin/env sh',
    `# ContribSutra AI ${kind} hook (read-only offline secret and diff check)`,
    'set -eu',
    '',
    'if ! command -v contribsutra >/dev/null 2>&1; then',
    '  echo "ContribSutra AI CLI (contribsutra) is not on PATH. Install contribsutra-ai or skip with --no-verify." >&2',
    '  exit 1',
    'fi',
    '',
    `exec contribsutra intel diff --root . ${flag} --fail-on high`,
    ''
  ].join('\n');
}

export function generateIdeBridgeConfig(host = 'vscode') {
  if (host !== 'vscode' && host !== 'jetbrains') {
    throw new Error(`Unsupported IDE host: ${String(host)}. Use "vscode" or "jetbrains".`);
  }

  if (host === 'vscode') {
    return {
      host: 'vscode',
      readOnly: true,
      mcp: {
        servers: {
          contribsutra: {
            type: 'stdio',
            command: 'contribsutra',
            args: ['mcp', '--root', '${workspaceFolder}']
          }
        }
      },
      tasks: {
        version: '2.0.0',
        tasks: [
          {
            label: 'ContribSutra: Intel Scan (Read-Only)',
            type: 'shell',
            command: 'contribsutra',
            args: ['intel', 'scan', '--root', '${workspaceFolder}', '--json'],
            presentation: {
              reveal: 'always',
              panel: 'dedicated',
              clear: true
            },
            problemMatcher: []
          }
        ]
      }
    };
  }

  return {
    host: 'jetbrains',
    readOnly: true,
    mcp: {
      mcpServers: {
        contribsutra: {
          command: 'contribsutra',
          args: ['mcp', '--root', '$PROJECT_DIR$']
        }
      }
    },
    externalTools: [
      {
        name: 'ContribSutra: Intel Scan (Read-Only)',
        description: 'Run read-only ContribSutra AI offline intel scan on the current project',
        program: 'contribsutra',
        arguments: 'intel scan --root "$ProjectFileDir$" --json',
        workingDirectory: '$ProjectFileDir$',
        synchronizeAfterRun: false
      }
    ]
  };
}
