# Technical reference

> Install, commands, options, input formats, scoring, limits and the local server. Everything you need to script or integrate ContribSutra.

## Requirements and install

Node.js 22 or newer. No other dependency.

```bash
npx contribsutra-ai --version
npm install --save-dev contribsutra-ai      # optional local install
```

Binaries: `contribsutra` and `contribsutra-ai` (identical).

## Commands

| Command | Required options | Optional | Output |
|---|---|---|---|
| `doctor` | none | `--root DIR` | `contribsutra.environment-doctor` |
| `scan` | `--root DIR` | `--out FILE` `--sign KEY.pem` | `contribsutra.repository-scan` |
| `issues` | `--issues FILE` | `--skills a,b` `--as-of ISO` `--out FILE` | `contribsutra.issue-shortlist` |
| `plan` | `--root` `--issues` `--issue N` | `--mode` `--skills` `--as-of` `--out` | `contribsutra.learning-plan` |
| `pr-check` | `--root DIR` | `--issue N` `--evidence FILE` `--out FILE` | `contribsutra.pr-readiness` |
| `verify` | `--report FILE` | `--root DIR` `--public-key FILE` | JSON verdict on stdout |
| `render` | `--report` `--out` | `--format md|html` | one file |
| `audit` | `--out DIR` | `--root DIR` `--issues FILE` | HTML + MD + JSON + artifacts + checksums |
| `install-skills` | `--list`, or `--ide` and `--project` | `--verify` `--update` `--uninstall` | JSON summary |
| `intel scan` | `--root DIR` | `--only a,b` `--bundle FILE` `--as-of ISO` `--ignore FILE` `--out FILE` `--fail-on LEVEL` | `contribsutra.intel` |
| `intel diff` | `--root DIR` and one of `--staged` `--worktree` `--range A...B` | `--out` `--fail-on` | `contribsutra.intel` |
| `intel history` | `--root DIR` | `--max-commits N` `--out` `--fail-on` | `contribsutra.intel` |
| `intel brief` | `--root DIR` `--previous REPORT` | `--watch` `--interval S` `--max-runs N` | `contribsutra.intel` |
| `intel sbom` | `--root DIR` `--out FILE` | | CycloneDX 1.5 JSON |
| `intel bundle-info` | none | `--bundle FILE` `--public-key FILE` | JSON on stdout |
| `intel update` | `--from FILE or https URL` `--out FILE` | `--public-key FILE` | sealed bundle (opt-in network; `github-fetch` is the other) |
| `intel build` / `sign-bundle` / `disclose` | see `intel --help` | | bundle, signed bundle, private report draft |
| `github-fetch` / `claims` / `maintainer` / `run-tests` / `diff-evidence` / `recipe` / `codemap` / `journey` / `ai-policy` / `licence` / `benchmark` / `monorepo` / `mcp` / `bridge` | see `contribsutra <cmd> --help` | opt-in network/sandbox only where noted | JSON / SARIF / Markdown (see `docs/UNIQUE_FEATURES.md`) |
| `serve` | `--report FILE` | `--port N` | local HTTP endpoint |
| `demo` | none | | regenerates `examples/reports/` |

Global flags: `--json`, `--quiet`, `--force`, `-h`/`--help`, `-v`/`--version`.

`--out` takes a stem. `--out reports/scan.json` writes `scan.json`, `scan.md` and `scan.html`. Output must be outside the inspected repository. Existing files are not overwritten without `--force`.

### Exit codes

| Code | Meaning |
|---|---|
| 0 | Success |
| 1 | `verify` failed, `audit` verdict is `ASSURANCE_FAILED`, or an `intel` finding is at or above `--fail-on` |
| 2 | Usage, input or runtime error |

`--sign` is optional. It adds an Ed25519 signature over the seal hash. The private key stays on your machine. `verify --public-key` checks that signature against a public key you already trust. A public key stored inside the report does not prove authorship, because whoever edits the file can replace the key and the signature together. Unsigned reports still verify by the SHA-256 seal alone. This is not Sigstore and it does not sign the npm package. npm provenance on publish is a separate release step.

## Input formats

Issue snapshot: a JSON array or NDJSON (one issue per line), optionally gzip-compressed. Maximum 2000 items and 8 MiB. A body longer than 4 KiB is stored as its SHA-256 plus the first 4 KiB. Fields used: `number`, `title`, `state`, `labels` (strings or `{name}`), `assignee`, `assignees`, `locked`, `pull_request`, `body`, `updated_at` (or `updatedAt`). A snapshot without `locked` is still ranked, and every issue gets a warning that a locked issue can look open.

Evidence file for `pr-check`:

```json
{"aiAssistance":"assisted","changedFiles":["README.md"],"tests":[{"name":"npm test","status":"passed","evidenceFile":"run.log"}]}
```

`aiAssistance` is `none`, `assisted` or `generated`. Any other value counts as undeclared.

## Scoring (issues)

| Signal | Effect |
|---|---|
| `good first issue`, `good-first-issue`, `beginner`, `E-easy`, `up-for-grabs`, `good-first-bug`, `newbie`, `first timers only` | +50, reason text stays `Maintainer-provided good first issue label` |
| `help wanted` label | +20 |
| `documentation` or `docs` label | +8 |
| Declared skill equals a label | +12 |
| Declared skill appears in title | +6 |
| Large-scope label or title | −25 (floor 0) |
| Stale beyond 180 days | −10. The clock is `--as-of` when you pass it, otherwise the time of the run, and that time is written on the report |
| Any decline rule | score 0, `eligible: false` |

Decline rules: not open, pull request, assigned, locked, restricted label (`security`, `private`, `blocked`, `wontfix`, `invalid`, `needs-triage`, `duplicate`), security-like title, instruction-like text. Ties are broken by issue number, so output is deterministic.

## Limits

| Limit | Value |
|---|---|
| Document size | Scan keeps the first 256 KiB and records `SOURCE_TRUNCATED`. The hash is of that prefix |
| Issue snapshot | 8 MiB, 2000 items |
| Report read | 8 MiB |
| Seal | `RFC8785-JCS-SHA-256`. Reports sealed with `SHA-256 JSON serialization` still verify |
| Unknown flag | Exit 2. `contribsutra <command> --help` prints that command |
| Documented commands | 40 |
| Policy excerpt | 140 characters |
| Probe timeout | 10 s each |

## Programmatic use

The packages are ES modules: `scanRepository`, `environmentDoctor`, `rankIssues`, `createLearningPlan`, `checkPullRequest`, `verifyReport`, `runAudit`, `renderMarkdown`, `renderHtml`. Import from `contribsutra-ai/packages/...`. The public contract is the JSON in `schemas/`; internal function signatures may change between minor versions.

## Local server

```bash
CONTRIBSUTRA_SERVER_TOKEN=<at least 16 characters> contribsutra serve --report reports/scan.json
curl -H "Authorization: Bearer $CONTRIBSUTRA_SERVER_TOKEN" http://127.0.0.1:PORT/report
```

Routes: `GET /health` (no auth), `GET /report`, `GET /report.html`. Everything else is 404/405. Wrong Host header returns 421.
