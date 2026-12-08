# Security and quality gates

Every check below is a GitHub Actions workflow in `.github/workflows/`. A workflow file shows what is checked; only the Actions history shows whether it passed.

| Workflow | When | What it checks |
|---|---|---|
| `ci.yml` | push, pull request | Tests, doctor, demo and audit on Linux and Windows; clean install of the packed tarball; token-pattern scan |
| `quality.yml` | push, pull request | actionlint; every module parses; coverage floors; generated files are current; npm package contents and zero runtime dependencies |
| `codeql.yml` | push, pull request, weekly | CodeQL `security-extended` for JavaScript and for the workflows themselves |
| `dependency-review.yml` | pull request | Blocks a newly added dependency with a known vulnerability |
| `scorecard.yml` | push to `main`, weekly | OpenSSF Scorecard; results go to code scanning |
| `macos.yml` | manual only | Tests and demo on macOS; not part of any merge requirement |
| `pages.yml` | push to `main` touching `documents/` | Publishes the documentation site |
| `release.yml` | version tag | Tests, tag/version match, publish with provenance |

`dependabot.yml` proposes weekly updates of the pinned actions and of `fast-check`.

## Workflow rules (enforced by `tests/workflows.test.mjs`)

- Every action is pinned to a full commit SHA with its version in a comment.
- Workflows are read-only at the top level; write permissions are granted per job.
- No `pull_request_target`, no `@latest`, and every job has a time limit.

## Coverage floors

`npm run coverage` fails below 95% lines, 80% branches or 95% functions for `packages/`. The floors sit just under the measured values so that coverage cannot quietly fall. Coverage shows which code ran, not that it is correct.

## Repository settings (not files)

Secret scanning, push protection, Dependabot alerts and branch protection are switched on by the owner in the repository settings. This document does not assert their state; check Settings.

## Scorecard items left open

The public Scorecard run on 2026-12-08T19:24:41Z scored 7.7. That is not 10. Fuzzing is 10 because `tests/fuzz.test.js` imports `fast-check`. Branch-Protection is 4: ruleset 28970049 is public, and a 10 still needs two approving reviews plus last-push approval, which stay off so the only maintainer can merge after the one required review. Code-Review is 1. SAST is 9. CII-Best-Practices is 2 because badge 17685 is still in progress (passing 76%, silver 73%, gold 65% on 2026-12-07T20:16:58Z). Gold is not earned. Maintained is 0 until 2027-02-13. Contributors is 0. The packed CLI is run from the tarball, with no `npm install`.

## Not covered

External security review, penetration testing, accessibility testing with assistive technology, and any check of whether an IDE actually loads the skills.
