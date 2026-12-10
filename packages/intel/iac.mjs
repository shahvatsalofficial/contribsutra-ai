// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Cloud and infrastructure-as-code checks: Terraform, CloudFormation, Kubernetes, Helm, Dockerfile, serverless.
// Line and block heuristics. They flag patterns that deserve a human look; they are not a policy engine.
import {finding, lineRules} from './common.mjs';

const R = (id, severity, title, re, remediation, skip) => ({id, severity, title, re, remediation, skip});

const TERRAFORM = [
  R('TF_PUBLIC_ACL', 'high', 'Storage bucket ACL is public', /\bacl\s*=\s*"public-read(?:-write)?"/, 'Use private ACLs and an explicit bucket policy.'),
  R('TF_PUBLIC_DB', 'high', 'Database is publicly accessible', /\bpublicly_accessible\s*=\s*true\b/, 'Keep databases in private subnets.'),
  R('TF_UNENCRYPTED', 'medium', 'Storage encryption is switched off', /\b(?:storage_encrypted|encrypted|enable_encryption)\s*=\s*false\b/, 'Enable encryption at rest.'),
  R('TF_BLOCK_PUBLIC_OFF', 'high', 'S3 public-access block is disabled', /\b(?:block_public_acls|block_public_policy|ignore_public_acls|restrict_public_buckets)\s*=\s*false\b/, 'Turn the four public-access blocks on.'),
  R('TF_IAM_WILDCARD', 'high', 'IAM statement allows every action', /\b(?:Action|actions)\s*[:=]\s*(?:\[\s*)?"\*"/, 'Grant only the actions the workload needs.'),
  R('TF_OPEN_CIDR', 'medium', 'Network rule is open to the whole internet', /0\.0\.0\.0\/0|::\/0/, 'Restrict the CIDR range, especially for SSH and database ports.'),
  R('TF_LITERAL_PASSWORD', 'high', 'Password is a literal in the configuration', /^\s*(?:master_|admin_)?password\s*=\s*"(?!\$\{|var\.)[^"]{4,}"/, 'Read it from a secret store or a sensitive variable.'),
  R('TF_SKIP_SNAPSHOT', 'low', 'Database is deleted without a final snapshot', /\bskip_final_snapshot\s*=\s*true\b/, 'Keep a final snapshot outside throwaway environments.')
];
const CLOUDFORMATION = [
  R('CFN_PUBLIC_ACL', 'high', 'Bucket access control is public', /\bAccessControl:\s*["']?PublicRead(?:Write)?/i, 'Use private ACLs.'),
  R('CFN_PUBLIC_DB', 'high', 'Database is publicly accessible', /\bPubliclyAccessible:\s*["']?true/i, 'Keep databases private.'),
  R('CFN_OPEN_CIDR', 'medium', 'Security group is open to the internet', /\bCidrIpv?6?:\s*["']?(?:0\.0\.0\.0\/0|::\/0)/i, 'Restrict the CIDR range.'),
  R('CFN_UNENCRYPTED', 'medium', 'Encryption at rest is off', /\b(?:StorageEncrypted|Encrypted):\s*["']?false/i, 'Enable encryption.'),
  R('CFN_IAM_WILDCARD', 'high', 'IAM statement allows every action', /\bAction:\s*(?:\[\s*)?["']\*["']/, 'Grant specific actions.')
];
const KUBERNETES = [
  R('K8S_PRIVILEGED', 'high', 'Container runs privileged', /^\s*privileged:\s*true\b/, 'Remove privileged.'),
  R('K8S_HOST_NETWORK', 'high', 'Pod uses the host network, PID or IPC namespace', /^\s*host(?:Network|PID|IPC):\s*true\b/, 'Use the pod network.'),
  R('K8S_RUN_AS_ROOT', 'medium', 'Container runs as root', /^\s*runAsUser:\s*0\b/, 'Set runAsNonRoot: true and a non-zero runAsUser.'),
  R('K8S_PRIV_ESCALATION', 'medium', 'Privilege escalation is allowed', /^\s*allowPrivilegeEscalation:\s*true\b/, 'Set allowPrivilegeEscalation: false.'),
  R('K8S_HOST_PATH', 'medium', 'Pod mounts a host path', /^\s*(?:-\s*)?hostPath:/, 'Use a PersistentVolumeClaim or emptyDir.'),
  R('K8S_LATEST_IMAGE', 'low', 'Image uses the latest tag or no tag', /^\s*-?\s*image:\s*["']?[\w./-]+(?::latest)?["']?\s*$/, 'Pin a version tag or digest.')
];
const HELM_VALUES = [
  R('HELM_LATEST_TAG', 'low', 'Chart values pin the image tag to latest', /^\s*tag:\s*["']?latest["']?/, 'Pin a version.'),
  R('HELM_PRIVILEGED', 'high', 'Chart values run privileged', /^\s*privileged:\s*true\b/, 'Remove privileged.'),
  R('HELM_LITERAL_PASSWORD', 'high', 'Chart values hold a literal password', /^\s*(?:\w*[Pp]assword|\w*[Ss]ecret(?:Key)?):\s*["']?(?!\s*$|["']{2}|\{\{|changeme|<|\$)[^\s"'#]{4,}/, 'Reference an existing Secret instead.')
];
const DOCKERFILE = [
  R('DOCKER_PIPE_TO_SHELL', 'high', 'Dockerfile downloads and runs code in one step', /\b(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/i, 'Download, verify a checksum, then run.'),
  R('DOCKER_ADD_URL', 'medium', 'ADD fetches a remote URL', /^\s*ADD\s+https?:\/\//i, 'Use curl with a checksum, or COPY a vendored file.'),
  R('DOCKER_CHMOD_777', 'medium', 'World-writable permissions', /\bchmod\s+(?:-R\s+)?0?777\b/, 'Use the narrowest mode that works.'),
  R('DOCKER_SECRET_ENV', 'high', 'Secret baked into the image through ENV or ARG', /^\s*(?:ENV|ARG)\s+\w*(?:PASSWORD|SECRET|TOKEN|API_?KEY|PRIVATE_KEY)\w*[= ]\s*["']?(?!\$|["']?\s*$)[^\s"']{4,}/i, 'Pass secrets at run time or with BuildKit secrets.'),
  R('DOCKER_SUDO', 'low', 'Dockerfile uses sudo', /^\s*RUN\b.*\bsudo\b/, 'Build steps already run as root; switch USER later instead.')
];
const SERVERLESS = [
  R('SLS_IAM_WILDCARD', 'high', 'Function role allows every action', /\bAction:\s*(?:\[\s*)?["']?\*["']?\s*$/, 'Grant only what the function calls.'),
  R('SLS_CORS_ANY', 'low', 'CORS is open to every origin', /\borigin(?:s)?:\s*(?:\[\s*)?["']\*["']/, 'List the origins that need access.'),
  R('SLS_DEPRECATED_RUNTIME', 'high', 'Function runtime is deprecated by the cloud provider', /\bruntime:\s*["']?(?:nodejs(?:4\.3|6\.10|8\.10|10|12|14|16|18)\.x|python(?:2\.7|3\.[0-8])|ruby2\.[0-7]|dotnetcore(?:2\.1|3\.1)|go1\.x)["']?/, 'Move to a supported runtime after the maintainers agree.')
];

const text = f => f.text;
const isDockerfile = rel => /(^|\/)(Dockerfile[\w.-]*|[\w.-]*\.dockerfile)$/i.test(rel);

function dockerBlock(rel, body) {
  const out = lineRules(body, rel, DOCKERFILE, {area: 'iac'});
  const lines = body.split(/\r?\n/);
  const froms = lines.map((l, i) => ({l, i})).filter(x => /^\s*FROM\s/i.test(x.l));
  if (froms.length) {
    const last = froms[froms.length - 1].i;
    const user = lines.slice(last).map(l => /^\s*USER\s+(\S+)/i.exec(l)).filter(Boolean).pop();
    if (!user || /^(?:root|0)(?::|$)/.test(user[1])) out.push(finding({id: 'DOCKER_RUNS_AS_ROOT', area: 'iac', severity: 'low', title: 'Final image stage runs as root', path: rel, line: last + 1, evidence: user ? `USER ${user[1]}` : 'no USER instruction in the final stage', remediation: 'Add a non-root USER before the entrypoint.', confidence: 'heuristic', key: 'user'}));
  }
  return out;
}

export async function analyzeIac(ctx) {
  const findings = [];
  const each = async (re, rules, filter = () => true) => {
    for (const rel of ctx.match(re).slice(0, 200)) { const f = await ctx.read(rel); if (f && filter(f)) findings.push(...lineRules(text(f), rel, rules, {area: 'iac'})); }
  };
  await each(/\.tf$/, TERRAFORM);
  await each(/\.(?:ya?ml|json|template)$/i, CLOUDFORMATION, f => /AWSTemplateFormatVersion|"Resources"\s*:|^Resources:/m.test(f.text));
  await each(/\.ya?ml$/i, KUBERNETES, f => /^kind:\s*(?:Pod|Deployment|StatefulSet|DaemonSet|Job|CronJob|ReplicaSet)\b/m.test(f.text) && /^apiVersion:/m.test(f.text));
  await each(/(^|\/)values[\w.-]*\.ya?ml$/i, HELM_VALUES, () => true);
  for (const rel of ctx.match(/(^|\/)serverless\.ya?ml$/i)) { const f = await ctx.read(rel); if (f) findings.push(...lineRules(f.text, rel, SERVERLESS, {area: 'iac'})); }
  for (const rel of ctx.match(/./).filter(isDockerfile).slice(0, 80)) { const f = await ctx.read(rel); if (f) findings.push(...dockerBlock(rel, f.text)); }
  const kinds = {
    terraform: ctx.match(/\.tf$/).length,
    helm: ctx.match(/(^|\/)Chart\.ya?ml$/i).length,
    serverless: ctx.match(/(^|\/)serverless\.ya?ml$/i).length,
    dockerfiles: ctx.match(/./).filter(isDockerfile).length
  };
  return {findings, data: kinds};
}
