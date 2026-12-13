# Contributing to ContribSutra AI

Thank you for helping make open source welcoming. Start with `README.md`, then run `npm test` and `npm run demo`. File an issue or discuss with maintainers before major changes. Never create bulk automated pull requests or use invented test evidence. Explain AI-assisted changes and keep a person accountable. Follow `CODE_OF_CONDUCT.md`. Security disclosures should follow `SECURITY.md` privately.

Major new functionality must add a test that `npm test` runs. A documentation-only change does not need a new test. `npm test` is the standard way to run the suite.

## Coding style

Program source is JavaScript in `.mjs` files, using ECMAScript modules and a two-space indent. The program has no runtime dependencies. Each `.mjs` file under `packages/`, `scripts/`, `tests/`, and `documents/` starts with:

```
// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0
```

`node scripts/style-check.mjs` fails when a source file omits either line. The quality workflow runs that check.

## FAQ

Add a question in `docs/faq.json` (`id`, `category`, `question`, `answer`, `learnMore`, `status`). Status is `shipped`, `limit`, or `planned`. A planned answer must say that it is not built. Then run `npm run docs:build`. That rewrites the README block, `llms.txt`, and the FAQ page from the same file. Do not hand-edit those copies.

## Review

`GOVERNANCE.md` states what a review checks and who may merge.

## Small tasks

Issues that a new contributor can finish in one sitting are labeled `good first issue`.

AI coding tools: read `AGENTS.md` and `steering/` first. `steering/` is local and gitignored.
