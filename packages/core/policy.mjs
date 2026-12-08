// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const policyFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../policies/permissions.json');

function relativeFileList(list) {
  return Array.isArray(list) && list.every(item => typeof item === 'string' && item.length > 0 && item.length <= 200 && !item.includes('..') && !item.includes('\\') && !item.startsWith('/') && !/^[A-Za-z]:/.test(item));
}

export function assertPolicy(policy) {
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) throw new Error('Permission policy must be an object');
  if (policy.default !== 'read-only') throw new Error('Permission policy default must be read-only');
  if (policy.externalNetwork !== 'denied') throw new Error('Permission policy must deny external network');
  if (policy.githubWrite !== 'denied') throw new Error('Permission policy must deny GitHub writes');
  if (policy.arbitraryProcessExecution !== 'denied') throw new Error('Permission policy must deny arbitrary process execution');
  for (const key of ['allowedProcessFiles', 'allowedFetchFiles', 'allowedListenFiles']) {
    if (!relativeFileList(policy[key])) throw new Error(`Permission policy ${key} must be a list of relative files`);
  }
  return policy;
}

export function loadPolicy() {
  return assertPolicy(JSON.parse(readFileSync(policyFile, 'utf8')));
}
