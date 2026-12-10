// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

// Maintainer script: seal packages/intel/data/seed-source.json into packages/intel/data/bundle.json.
// Usage: node scripts/make-intel-seed.mjs [--sign KEY.pem]
import {readFileSync, writeFileSync} from 'node:fs';
import {sealBundle} from '../packages/intel/bundle.mjs';

const args = process.argv.slice(2);
const keyIndex = args.indexOf('--sign');
const privateKeyPem = keyIndex >= 0 ? readFileSync(args[keyIndex + 1], 'utf8') : undefined;
const source = JSON.parse(readFileSync(new URL('../packages/intel/data/seed-source.json', import.meta.url), 'utf8'));
const bundle = sealBundle(source, {privateKeyPem});
writeFileSync(new URL('../packages/intel/data/bundle.json', import.meta.url), JSON.stringify(bundle, null, 2) + '\n');
process.stdout.write(`Sealed ${bundle.advisories.length} advisories and ${bundle.eol.length} lifecycle rows. Hash ${bundle.seal.hash}\n`);
