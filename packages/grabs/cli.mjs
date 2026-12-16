// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {loadSnapshot} from './load.mjs';
import {buildSnapshot} from './fetch.mjs';
import {rankProjects, renderProjects} from './rank.mjs';

export async function projectsCommand(opts, {root, out, doFetch} = {}) {
  const asOf = opts['as-of'] || new Date().toISOString();
  const snapshot = opts.online
    ? await buildSnapshot({doFetch, now: asOf, token: process.env.GITHUB_TOKEN || ''})
    : loadSnapshot(await readFile(path.join(root, 'packages/grabs/data/snapshot.json'), 'utf8'));
  const ranked = rankProjects(snapshot, asOf);
  out(opts.json ? JSON.stringify(ranked, null, 2) + '\n' : renderProjects(ranked));
}
