// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {existsSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

const MAX_PATH_LEN = 4096;
const MAX_FILE_BYTES = 512 * 1024;
const MAX_DEPS = 10000;

export const SPDX_LICENCES = Object.freeze({
  'MIT': {
    spdx: 'MIT',
    family: 'permissive',
    summary: 'Permissive licence: allows reuse, modification, and commercial use with copyright notice.',
    patchNote: 'Your patch is contributed under MIT and can be reused freely with attribution.'
  },
  'Apache-2.0': {
    spdx: 'Apache-2.0',
    family: 'permissive',
    summary: 'Permissive licence with explicit patent grant and notice preservation.',
    patchNote: 'Your patch is contributed under Apache-2.0, including an explicit patent licence grant.'
  },
  'BSD-2-Clause': {
    spdx: 'BSD-2-Clause',
    family: 'permissive',
    summary: 'Permissive two-clause BSD licence requiring copyright and disclaimer retention.',
    patchNote: 'Your patch is contributed under BSD-2-Clause with copyright retention.'
  },
  'BSD-3-Clause': {
    spdx: 'BSD-3-Clause',
    family: 'permissive',
    summary: 'Permissive three-clause BSD licence adding a non-endorsement clause.',
    patchNote: 'Your patch is contributed under BSD-3-Clause with non-endorsement protection.'
  },
  'ISC': {
    spdx: 'ISC',
    family: 'permissive',
    summary: 'Simplified permissive licence functionally equivalent to MIT.',
    patchNote: 'Your patch is contributed under ISC and can be reused freely with attribution.'
  },
  'Unlicense': {
    spdx: 'Unlicense',
    family: 'public-domain',
    summary: 'Public-domain dedication waiving copyright restrictions.',
    patchNote: 'Your patch is dedicated to the public domain under the Unlicense.'
  },
  'CC0-1.0': {
    spdx: 'CC0-1.0',
    family: 'public-domain',
    summary: 'Creative Commons Zero public-domain waiver.',
    patchNote: 'Your patch waives copyright to the fullest extent permitted under CC0-1.0.'
  },
  'MPL-2.0': {
    spdx: 'MPL-2.0',
    family: 'weak-copyleft',
    summary: 'File-level weak copyleft: changes to MPL-covered files must stay under MPL-2.0.',
    patchNote: 'Your patch to MPL-2.0 files remains under MPL-2.0 while larger works may use another licence.'
  },
  'LGPL-2.1-only': {
    spdx: 'LGPL-2.1-only',
    family: 'weak-copyleft',
    summary: 'Library weak copyleft: linking is allowed if users can relink modified library versions.',
    patchNote: 'Your patch is contributed under LGPL-2.1-only.'
  },
  'LGPL-3.0-only': {
    spdx: 'LGPL-3.0-only',
    family: 'weak-copyleft',
    summary: 'Library weak copyleft (v3): dynamic linking permitted with relinking and notice obligations.',
    patchNote: 'Your patch is contributed under LGPL-3.0-only.'
  },
  'GPL-2.0-only': {
    spdx: 'GPL-2.0-only',
    family: 'strong-copyleft',
    summary: 'Strong copyleft (v2 only): derivative works must be distributed under GPL-2.0; incompatible with Apache-2.0.',
    patchNote: 'Your patch is contributed under GPL-2.0-only.'
  },
  'GPL-3.0-only': {
    spdx: 'GPL-3.0-only',
    family: 'strong-copyleft',
    summary: 'Strong copyleft (v3): derivative works must be distributed under GPL-3.0.',
    patchNote: 'Your patch is contributed under GPL-3.0-only.'
  },
  'AGPL-3.0-only': {
    spdx: 'AGPL-3.0-only',
    family: 'network-copyleft',
    summary: 'Network strong copyleft: running a modified version as a network service requires source disclosure.',
    patchNote: 'Your patch is contributed under AGPL-3.0-only.'
  },
  'UNLICENSED': {
    spdx: 'UNLICENSED',
    family: 'proprietary',
    summary: 'No open-source grant: all copyright rights are reserved by the author.',
    patchNote: 'No open-source outbound licence is declared; clarify contribution rights before submitting a patch.'
  },
  'Proprietary': {
    spdx: 'Proprietary',
    family: 'proprietary',
    summary: 'Proprietary licence requiring explicit commercial or private permission.',
    patchNote: 'Proprietary terms apply; confirm written contribution terms before submitting code.'
  }
});

const ALIAS_MAP = new Map([
  ['mit', 'MIT'],
  ['apache-2.0', 'Apache-2.0'],
  ['apache 2.0', 'Apache-2.0'],
  ['apache-2', 'Apache-2.0'],
  ['bsd-2-clause', 'BSD-2-Clause'],
  ['bsd-3-clause', 'BSD-3-Clause'],
  ['isc', 'ISC'],
  ['mpl-2.0', 'MPL-2.0'],
  ['lgpl-2.1', 'LGPL-2.1-only'],
  ['lgpl-2.1-only', 'LGPL-2.1-only'],
  ['lgpl-2.1-or-later', 'LGPL-2.1-only'],
  ['lgpl-3.0', 'LGPL-3.0-only'],
  ['lgpl-3.0-only', 'LGPL-3.0-only'],
  ['lgpl-3.0-or-later', 'LGPL-3.0-only'],
  ['gpl-2.0', 'GPL-2.0-only'],
  ['gpl-2.0-only', 'GPL-2.0-only'],
  ['gpl-3.0', 'GPL-3.0-only'],
  ['gpl-3.0-only', 'GPL-3.0-only'],
  ['gpl-3.0-or-later', 'GPL-3.0-only'],
  ['agpl-3.0', 'AGPL-3.0-only'],
  ['agpl-3.0-only', 'AGPL-3.0-only'],
  ['agpl-3.0-or-later', 'AGPL-3.0-only'],
  ['unlicense', 'Unlicense'],
  ['cc0-1.0', 'CC0-1.0'],
  ['unlicensed', 'UNLICENSED'],
  ['proprietary', 'Proprietary']
]);

export function normalizeSpdx(raw) {
  if (raw == null) return 'UNKNOWN';
  if (typeof raw !== 'string') return 'UNKNOWN';
  const trimmed = raw.trim();
  if (!trimmed) return 'UNKNOWN';
  if (/^see\s+license\s+in\b/i.test(trimmed) || /^proprietary\b/i.test(trimmed)) return 'Proprietary';
  const key = trimmed.toLowerCase().replace(/^\(|\)$/g, '').trim();
  if (ALIAS_MAP.has(key)) return ALIAS_MAP.get(key);
  return trimmed;
}

function readBoundedText(filePath) {
  if (!existsSync(filePath)) return null;
  const st = statSync(filePath);
  if (!st.isFile() || st.size > MAX_FILE_BYTES) return null;
  return readFileSync(filePath, 'utf8');
}

function findLine(text, regex) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (regex.test(lines[i])) return i + 1;
  }
  return 1;
}

function detectLicenceFromText(text) {
  const spdxMatch = text.match(/SPDX-License-Identifier:\s*([A-Za-z0-9.+-]+)/i);
  if (spdxMatch) {
    return {spdx: normalizeSpdx(spdxMatch[1]), line: findLine(text, /SPDX-License-Identifier:/i)};
  }
  if (/GNU AFFERO GENERAL PUBLIC LICENSE/i.test(text)) {
    return {spdx: 'AGPL-3.0-only', line: findLine(text, /GNU AFFERO GENERAL PUBLIC LICENSE/i)};
  }
  if (/GNU LESSER GENERAL PUBLIC LICENSE/i.test(text)) {
    const isV21 = /Version\s+2\.1/i.test(text);
    return {spdx: isV21 ? 'LGPL-2.1-only' : 'LGPL-3.0-only', line: findLine(text, /GNU LESSER GENERAL PUBLIC LICENSE/i)};
  }
  if (/GNU GENERAL PUBLIC LICENSE/i.test(text)) {
    const isV2 = /Version\s+2\b/i.test(text) && !/Version\s+3\b/i.test(text);
    return {spdx: isV2 ? 'GPL-2.0-only' : 'GPL-3.0-only', line: findLine(text, /GNU GENERAL PUBLIC LICENSE/i)};
  }
  if (/Apache License/i.test(text) && /Version\s+2\.0/i.test(text)) {
    return {spdx: 'Apache-2.0', line: findLine(text, /Apache License/i)};
  }
  if (/Mozilla Public License/i.test(text) && /2\.0/.test(text)) {
    return {spdx: 'MPL-2.0', line: findLine(text, /Mozilla Public License/i)};
  }
  if (/Permission is hereby granted,\s*free of charge/i.test(text) || /\bMIT License\b/i.test(text)) {
    return {spdx: 'MIT', line: findLine(text, /MIT License|Permission is hereby granted/i)};
  }
  if (/\bISC License\b/i.test(text) || /Permission to use,\s*copy,\s*modify,\s*and\/or distribute/i.test(text)) {
    return {spdx: 'ISC', line: findLine(text, /ISC License|Permission to use/i)};
  }
  if (/Redistribution and use in source and binary forms/i.test(text)) {
    const isBsd3 = /Neither the name of|endorse or promote products/i.test(text);
    return {spdx: isBsd3 ? 'BSD-3-Clause' : 'BSD-2-Clause', line: findLine(text, /Redistribution and use/i)};
  }
  if (/free and unencumbered software released into the public domain/i.test(text)) {
    return {spdx: 'Unlicense', line: findLine(text, /free and unencumbered/i)};
  }
  if (/CC0\s+1\.0\s+Universal/i.test(text)) {
    return {spdx: 'CC0-1.0', line: findLine(text, /CC0\s+1\.0/i)};
  }
  if (/All rights reserved|Proprietary/i.test(text)) {
    return {spdx: 'Proprietary', line: findLine(text, /All rights reserved|Proprietary/i)};
  }
  return {spdx: 'UNKNOWN', line: 1};
}

function detectProjectLicenceFile(root) {
  const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING', 'COPYING.md'];
  for (const name of candidates) {
    const full = path.join(root, name);
    const text = readBoundedText(full);
    if (text != null) {
      const hit = detectLicenceFromText(text);
      return {file: name, spdx: hit.spdx, source: `${name}:${hit.line}`};
    }
  }
  return null;
}

function detectPackageJsonLicence(root) {
  const full = path.join(root, 'package.json');
  const text = readBoundedText(full);
  if (text == null) return null;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !('license' in parsed)) return null;
  const raw = typeof parsed.license === 'string' ? parsed.license : String(parsed.license ?? '');
  const line = findLine(text, /"license"\s*:/);
  return {raw, spdx: normalizeSpdx(raw), source: `package.json:${line}`};
}

function detectContributionAgreement(root) {
  const candidates = ['CONTRIBUTING.md', 'CONTRIBUTING', 'README.md', 'README', 'DCO'];
  const dcoRe = /\b(?:Developer Certificate of Origin|Signed-off-by|git commit\s+-[a-z]*s\b|\bDCO\b)/i;
  const claRe = /\b(?:Contributor License Agreement|Contributor Licence Agreement|\bCLA\b|cla-assistant|EasyCLA)\b/i;

  let dco = {detected: false, source: null, excerpt: null};
  let cla = {detected: false, source: null, excerpt: null};

  for (const name of candidates) {
    const text = readBoundedText(path.join(root, name));
    if (text == null) continue;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!dco.detected && dcoRe.test(line)) {
        dco = {detected: true, source: `${name}:${i + 1}`, excerpt: line.trim().slice(0, 140)};
      }
      if (!cla.detected && claRe.test(line)) {
        cla = {detected: true, source: `${name}:${i + 1}`, excerpt: line.trim().slice(0, 140)};
      }
    }
  }

  let agreement = 'inbound=outbound';
  if (dco.detected && cla.detected) agreement = 'DCO+CLA';
  else if (dco.detected) agreement = 'DCO';
  else if (cla.detected) agreement = 'CLA';

  return {agreement, dco, cla};
}

function buildInboundOutbound(projectSpdx, agreementInfo) {
  const meta = SPDX_LICENCES[projectSpdx];
  const basePatch = meta ? meta.patchNote : 'Project licence could not be confirmed; clarify patch licensing with maintainers.';
  let agreementNote = 'Standard inbound=outbound applies: your pull request is contributed under the same licence as the repository.';
  if (agreementInfo.agreement === 'DCO') {
    agreementNote = `A Developer Certificate of Origin (DCO) is required (${agreementInfo.dco.source}); sign off every commit with "git commit -s" to certify you have the right to contribute.`;
  } else if (agreementInfo.agreement === 'CLA') {
    agreementNote = `A Contributor License Agreement (CLA) is required (${agreementInfo.cla.source}); you must sign the project CLA before your patch can be merged.`;
  } else if (agreementInfo.agreement === 'DCO+CLA') {
    agreementNote = `Both DCO (${agreementInfo.dco.source}) and CLA (${agreementInfo.cla.source}) are referenced; confirm required sign-off steps before opening a PR.`;
  }

  return {
    projectLicence: projectSpdx,
    patchLicence: projectSpdx,
    contributionAgreement: agreementInfo.agreement,
    dco: agreementInfo.dco,
    cla: agreementInfo.cla,
    summary: `${basePatch} ${agreementNote}`
  };
}

export function checkCompatibility(projectSpdx, depSpdx) {
  const proj = normalizeSpdx(projectSpdx);
  const dep = normalizeSpdx(depSpdx);
  const projMeta = SPDX_LICENCES[proj];
  const depMeta = SPDX_LICENCES[dep];
  const projFamily = projMeta ? projMeta.family : 'unknown';

  if (dep === 'UNKNOWN') {
    return {
      compatible: false,
      severity: 'high',
      code: 'MISSING_LICENCE',
      verdict: 'Dependency declares no licence; by default all copyright rights are reserved, so it is unsafe to bundle.'
    };
  }
  if (dep === 'UNLICENSED') {
    return {
      compatible: false,
      severity: 'critical',
      code: 'UNLICENSED_DEPENDENCY',
      verdict: 'Dependency is marked UNLICENSED (all rights reserved) and cannot be redistributed in an open-source project.'
    };
  }
  if (dep === 'Proprietary') {
    return {
      compatible: false,
      severity: 'critical',
      code: 'PROPRIETARY_DEPENDENCY',
      verdict: 'Proprietary dependency is incompatible with open-source distribution without explicit written permission.'
    };
  }

  if (!depMeta) {
    return {
      compatible: false,
      severity: 'high',
      code: 'UNRECOGNIZED_LICENCE',
      verdict: `Dependency uses "${dep}", which is outside the bundled offline SPDX table; verify compatibility manually.`
    };
  }

  if (depMeta.family === 'permissive' || depMeta.family === 'public-domain') {
    return {
      compatible: true,
      severity: 'ok',
      code: 'COMPATIBLE_PERMISSIVE',
      verdict: `${dep} is a permissive licence and is compatible with ${proj} projects when attribution notices are kept.`
    };
  }

  if (dep === 'MPL-2.0') {
    return {
      compatible: true,
      severity: 'warning',
      code: 'WEAK_COPYLEFT_WARNING',
      verdict: `MPL-2.0 is file-level weak copyleft: compatible with ${proj}, but any edits to MPL-2.0 files must remain under MPL-2.0.`
    };
  }

  if (dep === 'LGPL-2.1-only' || dep === 'LGPL-3.0-only') {
    return {
      compatible: true,
      severity: 'info',
      code: 'LGPL_LINKING_NOTICE',
      verdict: `${dep} is weak copyleft: allowed in ${proj} when dynamically linked or when users can relink modified versions of the library.`
    };
  }

  if (dep === 'AGPL-3.0-only') {
    if (proj === 'AGPL-3.0-only') {
      return {
        compatible: true,
        severity: 'ok',
        code: 'COMPATIBLE_SAME_COPYLEFT',
        verdict: 'AGPL-3.0-only matches the project licence.'
      };
    }
    return {
      compatible: false,
      severity: 'critical',
      code: 'NETWORK_COPYLEFT_CONFLICT',
      verdict: `AGPL-3.0-only conflicts with ${proj}: network copyleft requires full source disclosure for network services using it.`
    };
  }

  if (dep === 'GPL-2.0-only') {
    if (proj === 'Apache-2.0') {
      return {
        compatible: false,
        severity: 'critical',
        code: 'GPL2_APACHE2_INCOMPATIBLE',
        verdict: 'GPL-2.0-only is incompatible with Apache-2.0 because Apache-2.0 patent and indemnification terms conflict with GPL-2.0.'
      };
    }
    if (proj === 'GPL-2.0-only') {
      return {
        compatible: true,
        severity: 'ok',
        code: 'COMPATIBLE_SAME_COPYLEFT',
        verdict: 'GPL-2.0-only matches the project licence.'
      };
    }
    return {
      compatible: false,
      severity: 'critical',
      code: 'STRONG_COPYLEFT_CONFLICT',
      verdict: `GPL-2.0-only is strong copyleft and conflicts with ${proj}; combining them would require relicensing the whole work under GPL-2.0.`
    };
  }

  if (dep === 'GPL-3.0-only') {
    if (proj === 'GPL-3.0-only' || proj === 'AGPL-3.0-only') {
      return {
        compatible: true,
        severity: 'ok',
        code: 'COMPATIBLE_SAME_COPYLEFT',
        verdict: `GPL-3.0-only is compatible with ${proj}.`
      };
    }
    if (projFamily === 'permissive' || projFamily === 'public-domain' || projFamily === 'weak-copyleft' || proj === 'GPL-2.0-only' || proj === 'UNKNOWN') {
      return {
        compatible: false,
        severity: 'critical',
        code: 'STRONG_COPYLEFT_CONFLICT',
        verdict: `GPL-3.0-only is strong copyleft and conflicts with ${proj}; distributing them together would require the combined work to be under GPL-3.0.`
      };
    }
  }

  return {
    compatible: false,
    severity: 'high',
    code: 'LICENCE_CONFLICT',
    verdict: `${dep} conflicts with ${proj} project licensing.`
  };
}

function readDependenciesFromRepo(root) {
  const lockPath = path.join(root, 'package-lock.json');
  const lockText = readBoundedText(lockPath);
  if (lockText != null) {
    try {
      const parsed = JSON.parse(lockText);
      if (parsed && typeof parsed === 'object' && parsed.packages && typeof parsed.packages === 'object') {
        const deps = [];
        const lines = lockText.split(/\r?\n/);
        for (const [pkgKey, meta] of Object.entries(parsed.packages)) {
          if (!pkgKey || !meta || typeof meta !== 'object') continue;
          const name = pkgKey.replace(/^.*node_modules\//, '');
          const escaped = pkgKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const lineIdx = lines.findIndex(l => new RegExp(`"${escaped}"\\s*:`).test(l));
          deps.push({
            name,
            version: typeof meta.version === 'string' ? meta.version : undefined,
            license: typeof meta.license === 'string' ? meta.license : null,
            source: `package-lock.json:${lineIdx >= 0 ? lineIdx + 1 : 1}`
          });
          if (deps.length >= MAX_DEPS) break;
        }
        return deps;
      }
    } catch {
      // fall through to package.json
    }
  }

  const pkgPath = path.join(root, 'package.json');
  const pkgText = readBoundedText(pkgPath);
  if (pkgText == null) return [];
  try {
    const parsed = JSON.parse(pkgText);
    const all = {...(parsed?.dependencies || {}), ...(parsed?.devDependencies || {})};
    const lines = pkgText.split(/\r?\n/);
    return Object.entries(all).slice(0, MAX_DEPS).map(([name, version]) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const lineIdx = lines.findIndex(l => new RegExp(`"${escaped}"\\s*:`).test(l));
      return {
        name,
        version: typeof version === 'string' ? version : undefined,
        license: null,
        source: `package.json:${lineIdx >= 0 ? lineIdx + 1 : 1}`
      };
    });
  } catch {
    return [];
  }
}

export function analyzeLicences({root, dependencies = []} = {}) {
  if (typeof root !== 'string' || !root.trim() || root.length > MAX_PATH_LEN) {
    throw new Error('root must be a non-empty path string');
  }
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error('root must point to an existing directory');
  }
  if (!Array.isArray(dependencies) || dependencies.length > MAX_DEPS) {
    throw new Error(`dependencies must be an array of at most ${MAX_DEPS} items`);
  }

  const licenseFile = detectProjectLicenceFile(root);
  const packageJson = detectPackageJsonLicence(root);
  const projectSpdx = (licenseFile && licenseFile.spdx !== 'UNKNOWN')
    ? licenseFile.spdx
    : (packageJson ? packageJson.spdx : 'UNKNOWN');

  let mismatch = null;
  if (licenseFile && packageJson && licenseFile.spdx !== 'UNKNOWN' && packageJson.spdx !== 'UNKNOWN' && licenseFile.spdx !== packageJson.spdx) {
    mismatch = {
      code: 'LICENCE_MISMATCH',
      severity: 'high',
      source: `${packageJson.source} vs ${licenseFile.source}`,
      verdict: `Licence mismatch: package.json declares "${packageJson.spdx}" (${packageJson.source}) while ${licenseFile.file} contains "${licenseFile.spdx}" (${licenseFile.source}). Clarify the authoritative licence before contributing.`
    };
  }

  const agreementInfo = detectContributionAgreement(root);
  const inboundOutbound = buildInboundOutbound(projectSpdx, agreementInfo);

  const rawDeps = dependencies.length > 0 ? dependencies : readDependenciesFromRepo(root);
  const evaluated = rawDeps.map((dep, idx) => {
    if (!dep || typeof dep !== 'object' || typeof dep.name !== 'string' || !dep.name.trim()) {
      throw new Error(`dependencies[${idx}] must be an object with a non-empty name`);
    }
    const rawLic = dep.license !== undefined ? dep.license : dep.licence;
    const spdx = normalizeSpdx(rawLic);
    const check = checkCompatibility(projectSpdx, spdx);
    const source = typeof dep.source === 'string' && dep.source.trim()
      ? dep.source.trim()
      : `dependencies[${idx}]:1`;
    return {
      name: dep.name.trim(),
      version: typeof dep.version === 'string' ? dep.version : null,
      spdx,
      compatible: check.compatible,
      severity: check.severity,
      code: check.code,
      verdict: check.verdict,
      source
    };
  });

  const conflicts = evaluated.filter(d => !d.compatible);
  const notices = evaluated.filter(d => d.compatible && d.severity !== 'ok');

  return {
    schemaVersion: '1.0',
    kind: 'contribsutra.licence-analysis',
    project: {
      spdx: projectSpdx,
      licenseFile,
      packageJson,
      mismatch
    },
    inboundOutbound,
    dependencies: evaluated,
    conflicts,
    notices,
    summary: {
      totalDependencies: evaluated.length,
      compatible: evaluated.filter(d => d.compatible).length,
      conflicts: conflicts.length,
      warnings: notices.filter(d => d.severity === 'warning').length,
      notices: notices.length,
      hasMismatch: mismatch !== null
    }
  };
}
