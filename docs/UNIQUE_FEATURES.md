# Unique Contributor & Maintainer Toolkit (0.4.1)

Version 0.4.0 adds 13 contributor and maintainer capabilities while keeping **offline, read-only** as the default for every command. Version 0.4.1 records a public ranking corpus, speaks MCP over stdio in CI, and labels a Docker-less test run as a local process.

## Commands

| Command | Purpose | Network / Process |
|---|---|---|
| `github-fetch --repo OWNER/REPO --token TOKEN` | Read-only REST fetch (ETag cache, rate-limit backoff, locked/PR/CODEOWNERS). Never writes | Explicit opt-in (`github.com read-only`) |
| `claims --issues FILE --issue N` | Detects assignees, fresh/stale (>14d) claims, and open PRs; drafts a polite comment. Never posts | Offline |
| `maintainer audit --issues FILE` | Scores good-first-issues for scope, acceptance criteria, repro, file hints, labels; outputs top 5 fixes | Offline |
| `maintainer triage --packet FILE [--root DIR]` | Pasteable maintainer checklist: linked issue, size, AI disclosure, verified vs claimed tests, secrets, CI touches | Offline |
| `maintainer lint --root DIR` | Reads CONTRIBUTING, the code of conduct, and issue templates. Each gap is one sentence. A missing contributor file is reported and is not invented | Offline |
| `maintainer templates --out DIR [--force]` | Writes starter issue forms, a local label list, and an empty contributors file. Does not create GitHub labels and does not add names | Offline |
| `run-tests --root DIR --command CMD --approved --approved-command CMD` | Opt-in. Docker sandbox (`--network none --read-only`) when Docker exists. Without Docker the approved command runs on this machine and is labelled `verified_local_process` (`sandbox: none`, `network: not_isolated`). Not a sandbox result. SHA-256 hashed output | Explicit approval. Dangerous commands refused |
| `diff-evidence --root DIR [--base HEAD]` | Safe read-only git diff summary: scope bar, risky files, DCO/signed commits, secret scan over added lines | Local read-only git |
| `recipe --root DIR` | Fence-aware Markdown parser for CONTRIBUTING/PR templates, linters, pre-commit, risk-labelled commands; unknown parts say `"ask a maintainer"` | Offline |
| `codemap --root DIR [--issues FILE --issue N]` | Static import graph (JS/TS/Py/Go/Rust), test-to-source map, CODEOWNERS, explainable issue file hints, Mermaid diagram | Offline |
| `journey --file FILE [record\|summary\|export\|programmes]` | Private log (enforced outside inspected repos), CV export (evidenced only), Hacktoberfest/GSoC/Outreachy/LFX packs | Offline |
| `ai-policy --root DIR [--override-reason TEXT] [--verify-skills]` | Hard stop when AI help is banned (unless written override); disclosure text; SHA-256 hash-lock over the 25 skills | Offline |
| `licence --root DIR` | Offline SPDX inbound=outbound, DCO/CLA fit, dependency licence conflicts, `package.json` vs `LICENSE` mismatch | Offline |
| `benchmark [--weights FILE] [--corpus FILE] [--min-precision 0.75] [--max-false-decline 0.10] [--fail-on-threshold]` | Synthetic 500-issue / 50-repo gate, or `--corpus` against a recorded public snapshot. CI fails if that snapshot drops below its measured baseline | Offline |
| `monorepo --root DIR [--issues FILE --issue N]` | Workspace detection (npm/pnpm/yarn, Cargo, `go.work`, Maven, Gradle, Nx, Turborepo, Bazel), closest-file-wins policy merge | Offline |
| `mcp --root DIR` | Zero-dep read-only MCP JSON-RPC 2.0 server (`scan`, `issues`, `intel`, `secrets`), path allow-list, `untrusted: true` wrapping | Local stdio |
| `bridge [sarif\|summary\|hook\|ide]` | SARIF 2.1.0, GitHub job summary, `pre-commit`/`pre-push` hooks, VS Code/JetBrains read-only config + `.github/actions/audit/action.yml` | Offline |

## Honest limits

- `github-fetch` and `intel update` stay opt-in. Every other command stays offline by default. `github-fetch` is read-only and never writes to GitHub. The command line does not post. `.github/actions/audit` updates one pull request comment only when `comment` is true, and a read-only token falls back to the job summary.
- `maintainer lint` and `maintainer templates` stay on disk. They do not invent contributor names and they do not create labels on GitHub. `.github/workflows/welcome.yml` runs the lint and is not a required check.
- `.github/workflows/reusable-contribsutra.yml` is an offline scan other repositories can call. Inputs are `fail-on` and `root`. Outputs are `verdict`, `finding-count`, and `summary`. `examples/weekly-track.yml` opens or updates one issue on a Monday cron. It is not enabled here. The command line does not open issues.
- `run-tests` does nothing until you approve the exact command. With Docker the run is `verified_sandbox_run`. Without Docker the same command is `verified_local_process`: the network was not blocked, and the report says it is not a sandbox result. Unapproved commands stay `not_run`.
- `benchmark` without `--corpus` still uses the synthetic 500-issue corpus (Precision@5 at least 0.75, false-decline at most 0.10). `--corpus packages/unique/data/ranking-corpus.json` scores 46 recorded public issues (retrieved 2026-12-12). Outcomes are GitHub close reasons, not a judgement of patch quality. The recorded baseline is Precision@5 0.9667 and false-decline 0.1556. A drop fails CI. `sindresorhus/got` and `lodash/lodash` returned no `good first issue` rows in that search.
- `mcp` exposes only read-only tools and labels repository data `untrusted: true`. CI speaks JSON-RPC to the real CLI (`scripts/mcp-protocol-check.mjs`). That check does not start Cursor, Claude Code, or Copilot. Native IDE activation is still not verified.
- macOS stays a manual workflow (`macOS (manual)`) and is not an automatic required check. Run [49022722979](https://github.com/shahvatsalofficial/contribsutra-ai/actions/runs/49022722979) passed on the 0.4.1 branch (Node 24, `npm test` and `npm run demo`).
