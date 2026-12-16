// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {lintWelcome, renderWelcome} from '../packages/unique/welcome.mjs';

const result = await lintWelcome(process.cwd());
process.stdout.write(renderWelcome(result));
process.exit(result.ok ? 0 : 1);
