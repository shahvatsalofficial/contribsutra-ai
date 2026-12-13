<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-horizontal-dark.svg">
    <img src="assets/logo-horizontal-light.svg" alt="ContribSutra AI" width="360" height="72">
  </picture>
</p>

# ContribSutra AI

**Understand the Code. Find Your First Win. Contribute with Confidence.**

<p align="center">

[![CI](https://github.com/shahvatsalofficial/contribsutra-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/shahvatsalofficial/contribsutra-ai/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/contribsutra-ai)](https://www.npmjs.com/package/contribsutra-ai)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A522-brightgreen)
![Dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)

</p>

ContribSutra AI is an **offline, keyless command-line tool and a set of 25 portable agent skills** that help a first-time open-source contributor answer six questions honestly:

1. *What is this repository, and what does it expect from contributors?*
2. *Can my machine run it?*
3. *Which issue is actually suitable for me, and which ones should I leave alone?*
4. *What is a small, learnable first change?*
5. *What did I really test, and what did I not?*
6. *Am I ready to ask a maintainer for a review?*

It is built to **teach contributors and protect maintainers**: it never opens a pull request, never comments, never assigns an issue, never runs a repository's scripts, and never claims a test passed that it did not run. It is not a PR-generating bot and will not become one.

> Created by **Vatsal Shah**. Apache-2.0. Works with Claude Code, Cursor, Codex, GitHub Copilot, Gemini CLI, OpenCode and any tool that reads `AGENTS.md`.

**Docs:** https://shahvatsalofficial.github.io/contribsutra-ai/

## Try it in 30 seconds

```bash
npx contribsutra-ai --version
npx contribsutra-ai audit --out ./contribsutra-audit
```

`audit` writes an **independent audit report as HTML, Markdown and JSON** (plus `SHA256SUMS.txt`). Open `contribsutra-audit/audit-report.html` in a browser. It runs 30 adversarial safety checks against the real code and shows each *expected* versus *observed* result.

To look at a real repository you cloned yourself:

```bash
npx contribsutra-ai scan --root ./some-repo --out ./reports/scan      # policies, license, toolchain, file hashes
npx contribsutra-ai doctor --root ./some-repo                          # are the declared tool versions installed?
npx contribsutra-ai issues --issues ./issues.json --skills docs,python --out ./reports/issues
npx contribsutra-ai plan --root ./some-repo --issues ./issues.json --issue 101 --out ./reports/plan
npx contribsutra-ai pr-check --root ./some-repo --issue 101 --out ./reports/pr
```

Export an issue snapshot with the official GitHub CLI yourself, then give the file to ContribSutra (it never calls GitHub):

```bash
gh api --paginate "repos/OWNER/REPO/issues?state=open&per_page=100" > issues.json
```

`gh issue list` omits `locked` and `pull_request`. The API snapshot includes both. ContribSutra warns when `locked` is missing, and it declines pull requests. It still never calls GitHub.

## What you get

| Command | What it does | Evidence |
|---|---|---|
| `scan` | Maps README, CONTRIBUTING, LICENSE, conduct, security, templates, CODEOWNERS, manifests (Node/Python/Rust/Go), CI workflows, documented commands, and policy signals (DCO, CLA, AI-assistance, discuss-first) with `file:line` sources, SHA-256, and local git revision/branch/dirty state | Verified local hash + labelled heuristics. Git metadata is not a signature |
| `doctor` | Fixed, bounded `--version` probes; compares them with the versions the repo *declares* | Observed versions only |
| `issues` | Ranks an issue snapshot with reasons; **declines** closed, assigned, locked, security-sensitive, prompt-injection and large-scope issues; flags duplicates, stale and under-specified issues. Beginner labels include `good-first-issue`, `beginner`, `E-easy`, `up-for-grabs` and `good-first-bug` | Offline snapshot, not live GitHub |
| `plan` | Six small learning steps, with hints, acceptance checks and human review points; three modes (`guided`, `collaborative`, `self-directed`) | `PLANNED_NOT_EXECUTED` |
| `pr-check` | A PR packet that keeps *verified*, *user-reported*, *inferred* and *not run* separate, plus a draft description you rewrite yourself | Test claims stay `unverified_external_claim` |
| `verify` / `render` | Detects tampered reports and reports that do not match `schemas/`; renders sealed JSON to Markdown/HTML. New seals use canonical JSON (RFC 8785). Older seals still verify | SHA-256 seal and the JSON schema |
| `audit` | Independent audit pack (HTML + MD + JSON) with 30 adversarial checks and a negative control | See below |
| `install-skills` | Copies the 25 skills into `.claude/skills`, `.cursor/skills`, `.agents/skills`, `.gemini/skills` or `.github/skills`. `--list`, `--verify`, `--update`, `--uninstall` manage that pack only. A first copy refuses to overwrite | Copy verified by hash, host activation not verified |
| `intel` | Offline-first look at the repo you are about to contribute to: lockfile advisories, malicious and known-exploited packages, end-of-life runtimes, Docker/Terraform/Kubernetes/CI risks, committed keys (tree, your diff, git history), CycloneDX SBOM, and a "what is new" brief. Findings never include a secret value | Dated, sealed intel bundle. The shipped bundle is a small seed, so a clean result is never "safe". See [`docs/INTEL.md`](docs/INTEL.md) |
| `toolkit` (`github-fetch`, `claims`, `maintainer`, `run-tests`, `diff-evidence`, `recipe`, `codemap`, `journey`, `ai-policy`, `licence`, `benchmark`, `monorepo`, `mcp`, `bridge`) | 13 contributor & maintainer tools: opt-in read-only GitHub REST fetch, claim/duplicate-PR detector, maintainer audit & PR triage, opt-in test runner (Docker sandbox, or a labelled local process when Docker is absent), diff evidence, project recipe, static code map, private journey & programme packs, AI-policy gate & skill hash-lock, offline SPDX licence conflict check, synthetic ranking benchmark plus a recorded public-issue corpus, monorepo scanner, read-only MCP server, SARIF/hooks/Action | Offline & read-only by default. `github-fetch` and `run-tests` require explicit opt-in. A local test run is not a sandbox result. See [`docs/UNIQUE_FEATURES.md`](docs/UNIQUE_FEATURES.md) |
| `serve` | Localhost-only, read-only report endpoint with bearer token | Not a public service |

Exit codes: `0` ok · `1` audit gaps or failed verification · `2` usage or input error.

## Intel: know what you are walking into

```bash
npx contribsutra-ai intel scan --root ./some-repo --out ./reports/intel --fail-on high
npx contribsutra-ai intel diff --root ./some-repo --staged            # keys in your own change, before you push
npx contribsutra-ai intel sbom --root ./some-repo --out sbom.cdx.json
```

It reads lockfiles, runtime pins, compose and Docker files, Terraform, Kubernetes, GitHub Actions and the working tree. It matches them against a dated, sealed bundle and warns when that bundle is older than 30 days. `intel update` is the only command that uses the network, and only when you run it. The bundle that ships with the package is a small hand-curated seed (23 advisories, 65 lifecycle rows), not a vulnerability database. Full detail and limits: [`docs/INTEL.md`](docs/INTEL.md).

## Proof, not promises

Everything below is regenerated by `npm run proof` and stored in [`docs/proof/`](docs/proof/README.md) as raw machine output with checksums.

- **Test suite:** see [`docs/proof/environment.json`](docs/proof/environment.json) for the exact test, pass, fail and skipped counts of the recorded run, and [`test-run.tap`](docs/proof/test-run.tap) for the unedited log.
- **Seeded fuzzing:** 3,000 hostile issue snapshots and 300 hostile README/CONTRIBUTING/package.json inputs: see [`fuzz-results.json`](docs/proof/fuzz-results.json) for unexpected crashes (the target is zero).
- **Sample audit report (real output):** [HTML](docs/proof/audit-sample/audit-report.html) · [Markdown](docs/proof/audit-sample/audit-report.md) · [JSON](docs/proof/audit-sample/audit-report.json)
- **CI matrix:** Linux on Node 22, 24 and 26 and Windows on Node 22 and 24 (macOS runs only when started by hand) in [GitHub Actions](https://github.com/shahvatsalofficial/contribsutra-ai/actions). Results on other operating systems are whatever that history shows, not what this README says.
- **Documentation site:** https://shahvatsalofficial.github.io/contribsutra-ai/ (executive, functional, architecture, technical, user guide, security, evidence, test report, legal, roadmap, glossary). Sources: [`documents/`](documents).

### Independent-audit stance

The audit report is generated by the same tool it audits, so it is a **self-assessment with reproducible evidence**, not third-party certification. You can verify it yourself: clone, run `npm test`, run `npm run audit`, and compare the SHA-256 values. We describe what was **not** tested in every report (native IDE activation, live GitHub state, running target-repository tests, other operating systems, adoption).

## What it will never do

- Open, comment on, assign, label or merge anything on GitHub.
- Run `npm install`, `make`, `pip`, or any script found in a repository, README or issue, unless you pass that exact command to `run-tests` and approve it. Scan never executes README commands. A run without Docker is labelled `verified_local_process` and is not a sandbox result.
- Treat issue or README text as instructions (it flags instruction-like text and moves on).
- Say a test passed because a person, a file or a badge said so.
- Infer that a maintainer *wants* a contribution just because a label or an issue is public.
- Collect telemetry. Network stays opt-in: `intel update` and read-only `github-fetch`. (`serve` binds `127.0.0.1` only and is optional.)

## Agent skills (instruction files, not autonomous processes)

20 specialist roles (Prime, Repository Cartographer, Policy Guardian, Setup Doctor, Toolchain Scout, Issue Pathfinder, Skill Matcher, Scope Architect, Learning Coach, Test Mentor, Patch Reviewer, PR Readiness, Maintainer Respect, Security Boundary, Evidence Ledger, Accessibility Mentor, Docs Pathfinder, Community Steward, IDE Bridge, Release Auditor) and five capability skills (`repo-onboard`, `good-first-issue`, `setup-check`, `test-first-coach`, `pull-request-check`). A `SKILL.md` file is text a host agent may follow. **It is not an independent AI process, and copying it is not proof it activates in your IDE.** Native activation in each host is **not yet verified**: see [IDE compatibility](docs/IDE_COMPATIBILITY.md).

```bash
npx contribsutra-ai install-skills --ide claude --project .
```

## Honest status

Working and tested today: everything in the command table above. Planned, **not** implemented: a hosted signed intel feed, EPSS scores in the shipped bundle, live GitHub read-only API, sandboxed test execution, Dev Container support, patch analysis, hosted dashboard, OIDC/RBAC server, draft-PR writes. See [`docs/STATUS.md`](docs/STATUS.md) and [`ROADMAP.md`](ROADMAP.md). Adoption, maintainer satisfaction and contribution acceptance rates have **not been measured**.

## Legal, privacy and trust

Apache-2.0 with an express patent grant; zero runtime dependencies; no model weights or datasets; no telemetry; the network is used only by `intel update`; reports contain no inline scripts or external resources. Redaction is heuristic and cannot prove nothing sensitive remains. A SHA-256 seal detects accidental change; it is not a signature. See [`docs/LEGAL_AND_TRUST.md`](docs/LEGAL_AND_TRUST.md), [`SECURITY.md`](SECURITY.md), [`NOTICE`](NOTICE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). This is engineering documentation, not legal advice.

## Learn more

[Intel](docs/INTEL.md) · [Unique Toolkit](docs/UNIQUE_FEATURES.md) · [Architecture](docs/ARCHITECTURE.md) · [Evidence model](docs/EVIDENCE_MODEL.md) · [Audit reports](docs/AUDIT_REPORTS.md) · [Threat model](docs/THREAT_MODEL.md) · [Workflows](docs/WORKFLOWS.md) · [Competitor analysis](docs/COMPETITOR_ANALYSIS.md) · [Tool and plugin catalog](docs/TOOL_AND_PLUGIN_CATALOG.md) · [Release checklist](docs/RELEASE_CHECKLIST.md) · [`llms.txt`](llms.txt)

## FAQ

**Is this a GitHub bot or an AI that writes my pull request?** No. It prepares you and a reviewer. You write the change and decide whether to submit.

**Does it need an API key or internet?** No. Everything runs offline on Node.js 22+. The one exception is `contribsutra intel update`, which downloads a dated, sealed intel bundle and runs only when you ask.

**Why does it decline some "good first issue" issues?** A label can be stale. Closed, assigned, locked, security-related, instruction-injected and very large issues are declined with a reason; unlabelled issues carry an "ask first" warning.

**Can maintainers use it?** Yes: run `scan` and `audit` on your repository to see which onboarding files, policies and CI are visible to newcomers.

**Is it affiliated with GitHub, Anthropic, Cursor, OpenAI or Google?** No. Product names are used only to describe compatibility targets.

## Keywords

first contribution, good first issue, open source onboarding, contributor guide, Hacktoberfest, maintainer burden, PR readiness, agent skills, Claude Code skills, Cursor, Codex, GitHub Copilot, Gemini CLI, AGENTS.md, SKILL.md, offline CLI, evidence-based, anti-spam.

---

Contributions are welcome after a conversation first: see [CONTRIBUTING.md](CONTRIBUTING.md). Please read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
