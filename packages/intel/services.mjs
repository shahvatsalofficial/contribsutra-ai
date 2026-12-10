// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Unsafe database and service setups in compose files, env examples and seed scripts.
// The point is a warning before a contributor runs `docker compose up` or a seed script.
import {finding, lineRules} from './common.mjs';

const WEAK = /^(?:postgres|password|passw0rd|admin|root|123456|12345678|changeme|secret|test|qwerty|letmein|default|example)$/i;
const DB_PORTS = new Set(['5432', '3306', '27017', '6379', '9200', '9300', '5984', '11211', '1433', '5672', '15672', '8086', '7474', '9042', '2379']);
const unquote = v => v.trim().replace(/^["']|["']$/g, '');
const COMPOSE = /(^|\/)(docker-compose[\w.-]*|compose[\w.-]*)\.ya?ml$/i;
const ENV_EXAMPLE = /(^|\/)(\.env\.(?:example|sample|template|dist|defaults)|[\w.-]*\.env\.(?:example|sample|template)|example\.env|sample\.env)$/i;
const SEED = /(^|\/)(seed[\w.-]*|init[\w.-]*|fixtures?[\w.-]*|bootstrap[\w.-]*|reset[\w.-]*|migrate[\w.-]*)\.(sql|sh|js|ts|py)$|(^|\/)(seeds?|db|database|scripts|docker-entrypoint-initdb\.d|init-db)\/[\w./-]*\.(sql|sh)$/i;

export const SEED_RULES = [
  {id: 'SEED_DROP_DATABASE', severity: 'high', title: 'Script drops a whole database', re: /\bDROP\s+(?:DATABASE|SCHEMA)\b(?!\s+IF\s+NOT)/i, remediation: 'Read the script and check the connection string before running it. Never run it against a shared or production database.'},
  {id: 'SEED_DESTRUCTIVE_SQL', severity: 'medium', title: 'Script drops or truncates tables without a guard', re: /\b(?:DROP\s+TABLE(?!\s+IF\s+EXISTS)|TRUNCATE\s+TABLE?|DELETE\s+FROM\s+\w+\s*;)/i, remediation: 'Run it only against a throwaway local database.'},
  {id: 'SEED_BROAD_GRANT', severity: 'high', title: 'Script grants every privilege to any host', re: /\bGRANT\s+ALL(?:\s+PRIVILEGES)?\b[^;]*\bTO\b[^;]*['"]%['"]/i, remediation: 'Create a least-privilege user limited to localhost.'},
  {id: 'SEED_WEAK_USER', severity: 'medium', title: 'Script creates a user with a weak password', re: /\bCREATE\s+(?:USER|ROLE)\b[^;]*\b(?:IDENTIFIED\s+BY|PASSWORD)\s+['"](?:postgres|password|admin|root|123456|changeme|secret|test)['"]/i, remediation: 'Use a generated password from the environment, never a literal in the script.'},
  {id: 'SEED_PIPE_TO_SHELL', severity: 'high', title: 'Script downloads and runs code in one step', re: /\b(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/i, remediation: 'Download, read, then run. Prefer a pinned checksum.'},
  {id: 'SEED_RM_RF', severity: 'high', title: 'Script deletes recursively with a broad path', re: /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(?:\/(?:\s|$|\*)|~\/?(?:\s|$)|\$HOME\b|\*)/i, remediation: 'Do not run it. Ask the maintainers what it is for.'}
];

/** Split a compose file into services by indentation. No YAML parser: this is a line reader and says so. */
export function composeServices(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex(l => /^services:\s*(#.*)?$/.test(l));
  if (start < 0) return [];
  const services = []; let cur = null, indent = null;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const lead = l.length - l.trimStart().length;
    if (lead === 0) break;
    if (indent === null) indent = lead;
    if (lead === indent && /^[\w.-]+:\s*(#.*)?$/.test(l.trim())) { cur = {name: l.trim().replace(/:.*$/, ''), start: i + 1, lines: []}; services.push(cur); continue; }
    cur?.lines.push({n: i + 1, text: l});
  }
  return services;
}

function analyzeCompose(rel, text) {
  const out = [];
  for (const svc of composeServices(text)) {
    const body = svc.lines.map(l => l.text).join('\n');
    const image = /^\s*image:\s*(\S+)/m.exec(body)?.[1]?.replace(/["']/g, '') ?? '';
    const short = image.split('/').pop().split(':')[0].toLowerCase();
    const at = (re, id, severity, title, remediation) => {
      const hit = svc.lines.find(l => re.test(l.text));
      if (hit) out.push(finding({id, area: 'services', severity, title: `${svc.name}: ${title}`, path: rel, line: hit.n, evidence: hit.text.trim(), remediation, confidence: 'heuristic', key: `${svc.name}:${id}:${hit.text.trim()}`}));
    };
    for (const l of svc.lines) {
      const port = /^\s*-\s*["']?(?:(\d{1,3}(?:\.\d{1,3}){3}):)?(\d+):(\d+)(?:\/\w+)?["']?\s*$/.exec(l.text);
      if (port && DB_PORTS.has(port[3]) && (!port[1] || port[1] === '0.0.0.0')) out.push(finding({id: 'SERVICE_PORT_ALL_INTERFACES', area: 'services', severity: 'medium', title: `${svc.name}: port ${port[3]} is published on every network interface`, path: rel, line: l.n, evidence: l.text.trim(), remediation: `Bind to loopback: "127.0.0.1:${port[2]}:${port[3]}".`, confidence: 'heuristic', key: `${svc.name}:${l.text.trim()}`}));
      const env = /^\s*-?\s*([A-Z0-9_]*(?:PASSWORD|PASSWD|PASS|ROOT_PASSWORD))\s*[:=]\s*(.*?)\s*$/.exec(l.text);
      if (env) {
        const value = unquote(env[2]);
        if (value === '' || WEAK.test(value)) out.push(finding({id: 'SERVICE_DEFAULT_PASSWORD', area: 'services', severity: 'high', title: `${svc.name}: ${env[1]} is ${value === '' ? 'empty' : 'a well-known default'}`, path: rel, line: l.n, evidence: `${env[1]} set to ${value === '' ? 'an empty value' : 'a default'}`, remediation: 'Read the password from an untracked .env file. Do not keep a default in the compose file.', confidence: 'heuristic', key: `${svc.name}:${env[1]}`}));
      }
    }
    at(/MYSQL_ALLOW_EMPTY_PASSWORD\s*[:=]\s*["']?(?:yes|true|1)/i, 'SERVICE_EMPTY_PASSWORD', 'high', 'MySQL allows an empty root password', 'Set a password from the environment.');
    at(/POSTGRES_HOST_AUTH_METHOD\s*[:=]\s*["']?trust/i, 'SERVICE_TRUST_AUTH', 'high', 'PostgreSQL trusts every connection (no password)', 'Remove POSTGRES_HOST_AUTH_METHOD=trust and set a password.');
    at(/--noauth|--bind_ip_all/i, 'SERVICE_MONGO_OPEN', 'high', 'MongoDB runs without authentication or listens on every interface', 'Enable --auth and bind to loopback.');
    at(/xpack\.security\.enabled\s*[:=]\s*["']?false/i, 'SERVICE_ELASTIC_NO_SECURITY', 'high', 'Elasticsearch security is disabled', 'Keep xpack.security.enabled on, even for local work.');
    at(/^\s*privileged:\s*true\b/, 'SERVICE_PRIVILEGED', 'high', 'container runs privileged', 'Drop privileged unless the maintainers explain why it is required.');
    at(/^\s*network_mode:\s*["']?host/, 'SERVICE_HOST_NETWORK', 'medium', 'container shares the host network', 'Use a bridge network and publish only the ports you need.');
    at(/^\s*-\s*["']?\/var\/run\/docker\.sock/, 'SERVICE_DOCKER_SOCKET', 'high', 'container mounts the Docker socket (root on the host)', 'Do not mount the socket unless you trust the image completely.');
    at(/^\s*user:\s*["']?(?:root|0)\b/, 'SERVICE_RUNS_AS_ROOT', 'low', 'container runs as root', 'Use a non-root user.');
    if (short === 'redis' && !/requirepass|--protected-mode\s+yes|REDIS_PASSWORD|ALLOW_EMPTY_PASSWORD/i.test(body)) {
      const hit = svc.lines.find(l => /^\s*-\s*["']?(?:\d{1,3}(?:\.\d{1,3}){3}:)?\d+:6379/.test(l.text));
      if (hit && !/127\.0\.0\.1:/.test(hit.text)) out.push(finding({id: 'SERVICE_REDIS_OPEN', area: 'services', severity: 'high', title: `${svc.name}: Redis is published without a password`, path: rel, line: hit.n, evidence: hit.text.trim(), remediation: 'Add --requirepass from the environment and bind to 127.0.0.1.', confidence: 'heuristic', key: `${svc.name}:redis`}));
    }
  }
  return out;
}

const ENV_URL = /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/([^/\s:@]+):([^@\s/]+)@([^/\s:?]+)/i;
const LOCAL_HOST = /^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\]|host\.docker\.internal|db|database|postgres|mysql|mongo|mongodb|redis|rabbitmq|[\w-]+)$/i;

function analyzeEnvExample(rel, text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = ENV_URL.exec(line);
    if (m && m[4].includes('.') && !LOCAL_HOST.test(m[4]) && !/^(?:<|\$|\{|your|example)/i.test(m[3])) {
      out.push(finding({id: 'ENV_REMOTE_CREDENTIALS', area: 'services', severity: 'high', title: `Example env file holds credentials for a remote ${m[1]} host`, path: rel, line: i + 1, evidence: `${m[1]}://${m[2]}:[REDACTED]@${m[4]}`, remediation: 'Use placeholders in example files. If these are real, treat them as leaked and rotate them.', confidence: 'heuristic', key: `${m[1]}:${m[2]}@${m[4]}`}));
    }
    const pw = /^\s*(?:export\s+)?([A-Z0-9_]*(?:PASSWORD|PASSWD))\s*=\s*(.+?)\s*$/.exec(line);
    if (pw && WEAK.test(unquote(pw[2]))) out.push(finding({id: 'ENV_DEFAULT_PASSWORD', area: 'services', severity: 'low', title: `Example env file sets ${pw[1]} to a well-known default`, path: rel, line: i + 1, evidence: `${pw[1]} is a default`, remediation: 'Fine for a throwaway local database. Never reuse it anywhere reachable from a network.', confidence: 'heuristic', key: pw[1]}));
    if (/sslmode=(?:disable|allow)/i.test(line) && m && !LOCAL_HOST.test(m[4])) out.push(finding({id: 'ENV_TLS_DISABLED', area: 'services', severity: 'medium', title: 'Connection string turns TLS off for a remote host', path: rel, line: i + 1, evidence: 'sslmode disabled', remediation: 'Use sslmode=require or verify-full.', confidence: 'heuristic', key: `tls:${i}`}));
  });
  return out;
}

export async function analyzeServices(ctx) {
  const findings = [];
  for (const rel of ctx.match(COMPOSE).slice(0, 40)) { const f = await ctx.read(rel); if (f) findings.push(...analyzeCompose(rel, f.text)); }
  for (const rel of ctx.match(ENV_EXAMPLE).slice(0, 40)) { const f = await ctx.read(rel); if (f) findings.push(...analyzeEnvExample(rel, f.text)); }
  for (const rel of ctx.match(SEED).slice(0, 80)) { const f = await ctx.read(rel); if (f) findings.push(...lineRules(f.text, rel, SEED_RULES, {area: 'services'})); }
  if (ctx.has('.env') && !(await ctx.read('.gitignore'))?.text.split(/\r?\n/).some(l => /^\/?\.env\*?$|^\.env\b/.test(l.trim()) && !l.trim().startsWith('!'))) {
    findings.push(finding({id: 'ENV_FILE_NOT_IGNORED', area: 'services', severity: 'high', title: 'A .env file exists and .gitignore does not list it', path: '.env', evidence: 'File contents were not read.', remediation: 'Add .env to .gitignore before you commit anything.', confidence: 'exact', key: '.env'}));
  }
  return {findings};
}
