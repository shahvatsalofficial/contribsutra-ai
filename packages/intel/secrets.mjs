// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Exposed key scanner. A match is reported by rule, place and length. The value itself is never printed,
// stored or sent anywhere, and no key is ever tested against a live service.
import {createHash} from 'node:crypto';
import {TOKEN_RULES} from '../core/tokens.mjs';
import {finding, shannon} from './common.mjs';

const RULES = TOKEN_RULES.map(r => ({...r, re: new RegExp(r.source)}));
const PRIVATE_KEY = /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/;
const CRED_URL = /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|ftp|https?):\/\/([^/\s:@'"]+):([^@\s/'"]+)@([^/\s:?'"]+)/i;
const GENERIC = /\b([A-Za-z0-9_.-]*(?:password|passwd|secret|api[_-]?key|access[_-]?key|auth[_-]?token|private[_-]?key|client[_-]?secret)[A-Za-z0-9_.-]*)\s*[:=]\s*["']?([^\s"',;]{8,})/i;
const AWS_SECRET = /\baws_secret_access_key\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})\b/i;
const PLACEHOLDER = /^(?:x+|\*+|\.+|<[^>]*>|\$\{[^}]*\}|\$[A-Z_]+|\{\{[^}]*\}\}|%[^%]+%|your[_-].*|change[_-]?me.*|example.*|dummy.*|sample.*|placeholder.*|todo.*|fixme.*|secret|password|passwd|null|none|undefined|true|false|env\.\w+|process\.env\.\w+|os\.environ.*|getenv.*|[A-Z_]+_HERE|redacted|\[redacted.*)$/i;
const LOCAL_URL_HOST = /^(?:localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|host\.docker\.internal|example\.(?:com|org|net)|[\w-]+)$/i;
const SKIP_FILES = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|Pipfile\.lock|composer\.lock|Gemfile\.lock|go\.sum)$|\.(?:min\.js|map|svg|lock|snap)$/i;

export const SECRET_RULE_COUNT = RULES.length + 4;

const where = (rel, rev) => (rev ? `${rel}@${rev}` : rel);

/** Scan one line. Returns hits as {rule, label, severity, length}. Nothing here keeps the secret text. */
export function scanLine(line) {
  if (line.length > 4000 || /contribsutra-ignore/.test(line)) return [];
  const hits = [];
  for (const r of RULES) {
    const m = r.re.exec(line);
    if (m) hits.push({rule: r.id, label: `${r.provider} credential (${r.id})`, severity: 'high', length: m[0].length, rotate: r.rotate, exact: true});
  }
  if (PRIVATE_KEY.test(line)) hits.push({rule: 'private-key', label: 'Private key block', severity: 'critical', length: 0, rotate: null, exact: true});
  const url = CRED_URL.exec(line);
  if (url && !PLACEHOLDER.test(url[3]) && !LOCAL_URL_HOST.test(url[4]) && url[4].includes('.')) hits.push({rule: 'url-credentials', label: `${url[1]} URL with an embedded password`, severity: 'high', length: url[3].length, rotate: null, exact: false});
  const aws = AWS_SECRET.exec(line);
  if (aws && !PLACEHOLDER.test(aws[1])) hits.push({rule: 'aws-secret-key', label: 'AWS secret access key', severity: 'high', length: 40, rotate: 'https://console.aws.amazon.com/iam/home#/security_credentials', exact: false});
  const gen = GENERIC.exec(line);
  if (gen && !hits.length) {
    const value = gen[2].replace(/["']+$/, '');
    if (value.length >= 8 && !PLACEHOLDER.test(value) && /\d/.test(value) && /[A-Za-z]/.test(value) && !/[()[\]\\^$*?+{}|<>]/.test(value) && shannon(value) >= 3) {
      hits.push({rule: 'generic-secret', label: `Value assigned to ${gen[1]} looks like a secret`, severity: 'medium', length: value.length, rotate: null, exact: false});
    }
  }
  return hits;
}

const TEST_PATH = /(^|\/)(?:tests?|__tests__|specs?|fixtures?|examples?|testdata|mocks?)\//i;
const LOWER = {critical: 'medium', high: 'low', medium: 'info', low: 'info', info: 'info'};

export function secretFinding(hit, {rel, line, revision = null, lineText = ''}) {
  const inTest = TEST_PATH.test(rel);
  const kind = hit.exact ? 'pattern match, not tested against the service' : 'heuristic';
  const own = revision ? 'This is in git history: removing the line is not enough, the key must be revoked.' : 'Revoke or rotate it, then remove it from the repository.';
  return finding({
    id: `SECRET_${hit.rule.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`.slice(0, 60), area: 'secrets', severity: inTest ? LOWER[hit.severity] : hit.severity, title: `${hit.label} found${inTest ? ' in a test or fixture path (often a fake value)' : ''}`,
    path: where(rel, revision), line,
    evidence: `${hit.rule}${hit.length ? `, ${hit.length} characters` : ''}; value not shown`,
    remediation: `${own}${hit.rotate ? ` Rotate at ${hit.rotate}.` : ''} If it is not yours, report it privately: contribsutra intel disclose.`,
    confidence: hit.exact ? 'exact' : 'heuristic', key: `${hit.rule}|${shannonKey(lineText)}`,
    intel: {source: kind}
  });
}
// Short one-way digest so the same finding keeps its fingerprint when the line moves. It is not the value.
function shannonKey(line) { return createHash('sha256').update(line.trim()).digest('hex').slice(0, 8); }

/** Scan the files of a repository tree. */
export async function analyzeSecrets(ctx) {
  const findings = [];
  let scanned = 0;
  for (const rel of ctx.files) {
    if (SKIP_FILES.test(rel) || ctx.protectedName(rel)) continue;
    const f = await ctx.read(rel);
    if (!f) continue;
    scanned++;
    f.text.split(/\r?\n/).forEach((text, i) => {
      for (const hit of scanLine(text)) findings.push(secretFinding(hit, {rel, line: i + 1, lineText: text}));
    });
  }
  return {findings, data: {filesScanned: scanned, rules: SECRET_RULE_COUNT}};
}
