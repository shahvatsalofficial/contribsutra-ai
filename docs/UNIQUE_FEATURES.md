# Unique Contributor & Maintainer Toolkit (0.4.0)

Version 0.4.0 adds 13 contributor and maintainer capabilities while keeping **offline, read-only** as the default for every command.

## Commands

| Command | Purpose | Network / Process |
|---|---|---|
| `github-fetch --repo OWNER/REPO --token TOKEN` | Read-only REST fetch (ETag cache, rate-limit backoff, locked/PR/CODEOWNERS). Never writes | Explicit opt-in (`github.com read-only`) |
| `claims --issues FILE --issue N` | Detects assignees, fresh/stale (>14d) claims, and open PRs; drafts a polite comment. Never posts | Offline |
| `maintainer audit --issues FILE` | Scores good-first-issues for scope, acceptance criteria, repro, file hints, labels; outputs top 5 fixes | Offline |
| `maintainer triage --packet FILE [--root DIR]` | Pasteable maintainer checklist: linked issue, size, AI disclosure, verified vs claimed tests, secrets, CI touches | Offline |
| `run-tests --root DIR --command CMD --approved --approved-command CMD` | Opt-in Docker sandbox (`--network none --read-only`), SHA-256 hashed output; honest `not_run` fallback when Docker absent | Explicit approval + sandbox |
| `diff-evidence --root DIR [--base HEAD]` | Safe read-only git diff summary: scope bar, risky files, DCO/signed commits, secret scan over added lines | Local read-only git |
| `recipe --root DIR` | Fence-aware Markdown parser for CONTRIBUTING/PR templates, linters, pre-commit, risk-labelled commands; unknown parts say `"ask a maintainer"` | Offline |
| `codemap --root DIR [--issues FILE --issue N]` | Static import graph (JS/TS/Py/Go/Rust), test-to-source map, CODEOWNERS, explainable issue file hints, Mermaid diagram | Offline |
| `journey --file FILE [record\|summary\|export\|programmes]` | Private log (enforced outside inspected repos), CV export (evidenced only), Hacktoberfest/GSoC/Outreachy/LFX packs | Offline |
| `ai-policy --root DIR [--override-reason TEXT] [--verify-skills]` | Hard stop when AI help is banned (unless written override); disclosure text; SHA-256 hash-lock over the 25 skills | Offline |
| `licence --root DIR` | Offline SPDX inbound=outbound, DCO/CLA fit, dependency licence conflicts, `package.json` vs `LICENSE` mismatch | Offline |
| `benchmark [--weights FILE] [--fail-on-threshold]` | Deterministic 500-issue / 50-repo offline ranking benchmark (Precision@5, false-decline rate, ASCII factor bars) | Offline |
| `monorepo --root DIR [--issues FILE --issue N]` | Workspace detection (npm/pnpm/yarn, Cargo, `go.work`, Maven, Gradle, Nx, Turborepo, Bazel), closest-file-wins policy merge | Offline |
| `mcp --root DIR` | Zero-dep read-only MCP JSON-RPC 2.0 server (`scan`, `issues`, `intel`, `secrets`), path allow-list, `untrusted: true` wrapping | Local stdio |
| `bridge [sarif\|summary\|hook\|ide]` | SARIF 2.1.0, GitHub job summary, `pre-commit`/`pre-push` hooks, VS Code/JetBrains read-only config + `.github/actions/audit/action.yml` | Offline |

## Honest limits

- `github-fetch` is read-only and never writes to GitHub; every other command stays offline by default.
- `run-tests` never claims tests passed when no Docker sandbox is available; it reports `not_run`.
- `benchmark` measures precision on a deterministic synthetic offline corpus (500 issues, 50 repos); real-world maintainer acceptance still varies.
- `mcp` exposes only read-only tools and labels all repository data `untrusted: true`; native host activation inside each IDE is still not verified in CI.
- macOS remains manual and unverified.
