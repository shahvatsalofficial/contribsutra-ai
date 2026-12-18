# Changelog

## Unreleased

- **Docs site analytics:** GitHub Pages shows a consent bar. Accept loads Google Tag Manager `GTM-TQCR8V82` and Google Analytics 4 `G-KFGG09VSLF` (stream ContribSutra AI, stream ID `16573907997`). Decline keeps them off. Choice is `cs-docs-analytics` in local storage. Footer Cookie settings reopens the bar. The CLI still has no telemetry. See `PRIVACY.md`. No npm republish for this docs change.
- **Docs hero lockups:** `.lockup` no longer sets `display`, so `.dark-only` stays hidden on light and auto. Mix and dark auto show the dark lockup only. Fixes the stacked double logo on Pages.
- **Docs layout:** phone-first scenario grid (no four-column squeeze), FAQ answers as tappable cards, one short hero entrance, and the install bar hides while the consent bar is open.

## 0.6.4 — 2026-12-17
- **Reusable workflow:** `.github/workflows/reusable-contribsutra.yml` runs the offline scan. Inputs are `fail-on` (`none`, `info`, `review`, `important`) and `root`. Outputs are `verdict`, `finding-count`, and `summary`. It also runs on pull requests in this repository and is not a required check. It does not call the network.
- **Weekly example:** `examples/weekly-track.yml` is a Monday 09:00 UTC cron. It calls the reusable workflow, then opens one tracking issue or edits that same issue. It is not enabled in this repository. A fork or a missing token prints a reason and does not fail the job. The command line does not open issues. shahvatsal.com was not updated.

## 0.6.3 — 2026-12-17
- **Welcome files:** `contribsutra maintainer lint --root DIR` reads CONTRIBUTING, the code of conduct, and issue templates. Each gap is one sentence. A missing `.all-contributorsrc` is reported. The command does not invent names. If that file exists, logins and help kinds are checked, and an email address is rejected. `contribsutra maintainer templates --out DIR` writes starter issue forms, a local label list, and an empty `CONTRIBUTORS.md`. It skips files that already exist unless `--force` is set. It does not create labels on GitHub. `.github/workflows/welcome.yml` runs the lint in this repository and is not a required check. `examples/welcome-lint.yml` is the copy-paste workflow. shahvatsal.com was not updated.

## 0.6.2 — 2026-12-16
- **Sticky comment:** `.github/actions/audit` writes one pull request comment and edits that same comment on the next run when the workflow sets `comment` to true. The input defaults to false. A fork pull request, or any token that cannot write, keeps the job summary and does not fail the job. The comment is size-capped, drops token-shaped text, and links to the Actions run. `.github/workflows/sticky.yml` runs that path in this repository and is not a required check. `examples/sticky-comment.yml` is the copy-paste workflow. The command line still never posts. The update looks through the first 200 issue comments. The job token needs `issues: write` because the conversation comment uses the issues API. shahvatsal.com was not updated.

## 0.6.1 — 2026-12-16
- **Projects:** `contribsutra projects` ranks a saved Up-For-Grabs list and prints how old that list is. The score uses last push, SPDX license, and an open-issue band of 1 to 100. Label names are stored and are not scored. `--online` fetches again. The saved file holds the projects the fetch returned (six on 2026-12-16) from even gaps in the first 1000 directory names. Two files were skipped because the site was not a GitHub repository URL. goodfirstissue.dev and CodeTriage had no JSON document, so they are absent. The manual workflow `.github/workflows/projects.yml` rebuilds a snapshot and uploads it. It is not a required check and it does not push. shahvatsal.com was not updated.

## 0.6.0 — 2026-12-15
- **Human summary:** `scan`, `doctor`, `plan`, and `pr-check` print a short result with a word, up to five finding ids, and the next command. `--json` prints the machine report. `--plain` and `NO_COLOR` remove colour. Colour is never the only signal.
- **Explain:** `contribsutra explain ID` prints why, how to fix, and how a summary can hide the id. Dedicated rules are generated into the glossary. Any other well-formed id gets a short answer that says the catalogue has no dedicated sentence yet.
- **Config:** `config init|show|validate` writes outside the inspected repository. A team preset lists required files. Ignore entries need a reason and an expiry. An unexpired ignore id is left out of the human summary. The sealed report still contains it.
- **Privacy:** `privacy` lists files the tool can write and states that this process sends no telemetry. `purge` previews, then deletes the config directory only with `--yes`. `share-safe` drops host fields. `bug-report` previews a redacted diagnostic and uploads nothing.
- **Library:** `import {scanRepository} from 'contribsutra-ai'` plus a hand-written `packages/index.d.ts`. Breaking changes still need a major version.
- **Repro:** `SOURCE_DATE_EPOCH` and `--as-of` set the audit clock. `repro` hashes kind, time, verdict, and finding ids, and also prints raw and line-ending-normalised hashes. The full seal still includes the host, so it differs across operating systems.
- **Skills:** each of the 25 skills declares `allowed-tools: Read`. Trigger checks are keyword overlap, not a model. Host activation stays not verified. Overlapping skills were not merged.
- **Scan bounds:** `--concurrency` (1–8), `--max-files`, and `--time-budget` read the same default paths. A reached budget adds `SCAN_PARTIAL`.
- **Offline proof:** `verify-install --online` reads the registry document for the installed version and reports whether a provenance attestation URL is present. It does not download the tarball. `docs/package.cdx.json` is a CycloneDX file with no runtime dependencies. Node's `--permission` mode denies file reads and child processes in a test. Node 24.15 has no `--allow-net`; a TCP connection was still allowed, so the fetch allowlist remains the network control.
- **Gallery:** `docs/proof-gallery.json` is one shallow-clone scan of 20 public repositories. Source is not vendored. Issues, plans, and audits were not run on them.
- **Scale:** 10000 one-byte files took 113631 ms on the Windows machine used for this change. The checked gate is 1000 files in under 45 seconds and under 200 MB of heap. A 3 second result is not claimed.
- **Repro:** `docs/repro-golden.txt` is the demo-fixture repro hash. Ubuntu CI compares it. macOS was not run. The full seal still includes the host.
- **Report shell:** English and Spanish shells, plus an Arabic `dir`. axe reported no violations on one sample report on the maintainer machine. Color contrast was not fully checked. CI skips that test because `fast-check` stays the only devDependency. A screen reader was not used. Finding sentences stay English.
- **Windows executable:** `node scripts/sea.mjs --out DIR` builds an executable that printed `0.6.0` and scanned the demo fixture. A `payload` folder must sit beside it. It is not Authenticode signed. Linux is the manual `sea.yml` workflow. A machine with Node uninstalled was not tested.
- **Not in this release:** OpenSSF gold, a Scorecard score of 10, a third-party security review, a paid bug bounty, an Authenticode signature, a USB test on a machine with no Node, a screen reader pass, a measured 3 second scan of 10000 files, and full chapter translations. macOS stays a manual workflow. The recorded proof file is still the 0.4.1 run.

## 0.5.0 — 2026-12-13
- **One FAQ source:** `docs/faq.json` holds 35 answers. `npm run docs:build` copies them into the README, the FAQ page, and `llms.txt`. A test fails if a copy drifts or a planned answer pretends to be shipped.
- **README:** shorter page, three paths (contributor, maintainer, agent user), light and dark lockup, and a terminal image taken from `docs/proof/cli-version.txt`. The lockup bytes match the Drive brand kit.
- **Documentation site:** phone layout is the default and wider screens add columns. New pages: FAQ (search, one open answer, FAQPage JSON-LD), five-minute tutorials, cheat sheet, and a local report playground. A service worker caches the site after one visit. It does not upload anything.
- **Audit report:** verdict gauge, severity filters with no script, phone cards, print CSS, and a text box you can copy into a GitHub comment. `audit` also writes SARIF, JUnit, and a CycloneDX file of findings. That CycloneDX file is not a dependency SBOM. `audit --compare OLD.json` lists finding ids that appeared or disappeared. Those extra files are outside the seal.
- **Docs check:** `.github/workflows/docs-check.yml` runs the FAQ and report tests on pull requests.
- **Not in this release:** OpenSSF gold, a Scorecard score of 10, Lighthouse or axe scores, screenshot regression, full chapter translations, and a measured 95 performance gate. `docs/i18n/ui.json` is navigation labels only. Chapters stay English. macOS stays the manual workflow. The GitHub social-preview image is in `assets/` for a manual upload. The settings API has not been changed.
- **Scan:** `git status` waits up to 45 seconds so a busy disk still records whether the tree is dirty.

## 0.4.1 — 2026-12-12
- **run-tests:** when Docker is missing, an explicitly approved command runs on this machine and is labelled `verified_local_process` with `network: not_isolated` and `sandbox: none`. That result is not a sandbox pass. Approval of the exact command and refusal of dangerous commands are unchanged. Nothing runs without that approval.
- **benchmark:** `--corpus FILE` scores a recorded snapshot of public GitHub issues (`packages/unique/data/ranking-corpus.json`, retrieved 2026-12-12, 46 issues, 6 repositories). Outcomes are GitHub `state_reason` values and stale-open status. Closed issues are stored as `state: open` with `rankingView: before_close`. CI fails if Precision@5 or the false-decline rate moves off the recorded baseline (0.9667 and 0.1556). The synthetic 500-issue gate (0.75 / 0.10) still runs on its own. Three credential-shaped strings in copied issue bodies were replaced with `[redacted]` before commit. The measured baseline did not change.
- **MCP:** `quality.yml` speaks JSON-RPC to the real `contribsutra mcp` process (initialize, tools/list, tools/call `contribsutra_scan`). That check does not start Cursor, Claude Code, or Copilot. Native IDE activation remains unverified.
- **Unchanged on purpose:** `github-fetch` and `intel update` stay opt-in. Offline and read-only stay the default. macOS stays the manual `macOS (manual)` workflow and is not an automatic required check.
- **macOS:** manual run [49022722979](https://github.com/shahvatsalofficial/contribsutra-ai/actions/runs/49022722979) passed on this branch (Node 24, `npm ci`, `npm test`, `npm run demo`). That run is not a required status check.
- **Scan:** local git metadata probes wait up to 20 seconds, so a slow disk records the revision instead of a false null.

## 0.4.0 — 2026-12-10
- **Unique Contributor & Maintainer Toolkit (new, epic `14yh2xk1v6d`, 13 features):**
  - `github-fetch`: opt-in read-only GitHub REST adapter with explicit fine-grained token, ETag disk cache, rate-limit backoff, `locked`/`pull_request`/`CODEOWNERS` support. Never writes; offline stays the default.
  - `claims`: detects assignees, fresh and stale (>14d) claims, and open PRs closing `#N`; drafts a polite question for the human to post. Never posts.
  - `maintainer audit` & `maintainer triage`: scores good-first-issues (top 5 fixes + improved draft) and builds a pasteable PR triage checklist (linked issue, size, AI disclosure, verified vs claimed tests, secrets, CI touches).
  - `run-tests`: opt-in Docker sandbox (`--network none --read-only`, CPU/memory/time limits, SHA-256 hashed output) requiring explicit approval of the exact command; refuses dangerous commands; honest `not_run` fallback when Docker is absent.
  - `diff-evidence`: safe read-only git diff summary with scope bar, risky file flags (`.github/workflows`, lockfiles, `.env`, `LICENSE`), DCO/signed commit check, and secret scan over added lines.
  - `recipe`: fence-aware Markdown parser for `CONTRIBUTING.md`, PR templates, `.editorconfig`, linters/formatters, pre-commit, risk-labelled commands; unknown parts say `"ask a maintainer"`.
  - `codemap`: bounded static import graph (JS/TS, Python, Go, Rust), entry points, test-to-source map, `CODEOWNERS`, explainable issue file suggestions, reading order, Mermaid diagram.
  - `journey`: private contribution log (enforced outside inspected repos), honest CV export (evidenced items only), Hacktoberfest/GSoC/Outreachy/LFX programme packs.
  - `ai-policy`: hard stop when a repo bans AI help (unless written override >=15 chars), disclosure text generator, and SHA-256 skill/agent hash-lock tamper check.
  - `licence`: offline SPDX inbound=outbound explanation, DCO/CLA fit, dependency licence conflict detector, and `package.json` vs `LICENSE` mismatch check.
  - `benchmark`: deterministic 500-issue / 50-repo offline ranking benchmark (Precision@5, false-decline rate, ASCII factor bars) wired into `quality.yml` as a CI precision gate.
  - `monorepo`: workspace detector for npm/pnpm/yarn, Cargo, `go.work`, Maven, Gradle, Nx, Turborepo, and Bazel with closest-file-wins policy merging and `--package` hints.
  - `mcp` & `bridge`: zero-dep read-only MCP JSON-RPC 2.0 server (`scan`, `issues`, `intel`, `secrets`, path allow-list, `untrusted: true` wrapping), SARIF 2.1.0, GitHub job summary, `pre-commit`/`pre-push` hooks, VS Code/JetBrains bridge config, and composite `.github/actions/audit/action.yml`.
- **Policy & CI:** `policies/permissions.json` adds `packages/unique/github.mjs` to `allowedFetchFiles` and `packages/unique/sandbox.mjs` + `packages/unique/diff-evidence.mjs` to `allowedProcessFiles`. `quality.yml` runs `benchmark --fail-on-threshold`.

## 0.3.0 — 2026-12-10
- **Intel (new):** `contribsutra intel` with `scan`, `diff`, `history`, `brief`, `sbom`, `bundle-info`, `update`, `build`, `sign-bundle` and `disclose`. It reads npm, yarn, pnpm, pip, poetry, pipenv, cargo, go, bundler and composer lockfiles; runtime pins, Docker and compose images; Terraform, CloudFormation, Kubernetes, Helm values and serverless files; GitHub Actions workflows; and about 114 token formats plus private keys, URL credentials and high-entropy assignments. Secret values are never printed. Reports are sealed `contribsutra.intel` JSON, Markdown and HTML. SBOM output is CycloneDX 1.5. See `docs/INTEL.md`.
- **Intel bundle:** a dated, sealed bundle (RFC 8785 + SHA-256, optional Ed25519). It warns with `INTEL_STALE` after 30 days. The shipped bundle is a hand-curated seed of 23 advisories and 65 lifecycle rows and is labelled `seed`; a clean result is never shown as safe. `intel update` is the only network path: https only (loopback for tests), no redirects, no credentials in the URL, 32 MiB cap, seal checked before saving. There is no hosted signed feed and the seed has no EPSS data.
- **Suppression:** `.contribsutra-intel-ignore.json` needs a reason of 10 to 300 characters and an expiry. Expired entries produce `IGNORE_EXPIRED`. Suppressed findings stay listed.
- **Schemas and policy:** `schemas/intel.schema.json` and `schemas/intel-bundle.schema.json`. `policies/permissions.json` lists `packages/intel/bundle.mjs` for `fetch` and `packages/intel/diff.mjs` for read-only git.
- **Workflows:** a DCO sign-off check (`dco.yml`) and an `intel self-check and SBOM` job in `quality.yml` that scans this repository, scans recent history for critical findings and uploads the SBOM.
- **Docs:** the offline wording in the README, `SECURITY.md`, `AGENTS.md`, `llms.txt` and the documentation site now names `intel update` as the single, explicit network path.
- **Tests:** four new intel test files. Coverage floors unchanged (lines 95, branches 80, functions 95).

- **Proof:** `docs/proof/` and the documentation site homepage were regenerated on 2026-12-09. The recorded Windows run is 149 tests, 145 pass, 0 fail, 4 skipped. That replaces the older 124-pass figure.
- **Brand kit:** `docs/brand/` publishes the approved graphite and win-lime kit. The documentation site adds `/brand.html`, a web manifest, Open Graph and Twitter card images, and apple-touch / PWA icons. The GitHub social-preview API returned 404, so the preview PNG is in `assets/` for a manual upload.
- **Logo:** README, the documentation site, report HTML, and the package use the approved graphite and win-lime mark. `assets/logo.svg` is the square mark. The README uses the light and dark lockups. The favicon is the small C-and-dot drawing.
- **Scan no longer crashes** on a README over 256 KiB or a `package.json` that is not an object. The report records `SOURCE_TRUNCATED` or `MANIFEST_UNPARSABLE` and stays sealed. The hash of a truncated file covers the scanned prefix.
- **Reports:** new seals use canonical JSON (RFC 8785). Seals made with `SHA-256 JSON serialization` still verify. Markdown output escapes untrusted titles so raw HTML tags and Markdown links do not render. A scan records local git revision, branch, dirty state and origin URL. That metadata is not a signature.
- **Secrets:** one tested prefix table covers 100+ token rules (GitHub, GitLab, Stripe, Slack, cloud keys, and others). URL userinfo is redacted for database and HTTP schemes, and `git@host:path` stays intact. This is a prefix match, not a proof that a value is live, and it is not a complete catalog of every vendor.
- **Issues:** beginner label aliases score with the existing reason string. A title that only says "security documentation" stays eligible; a `security` label still declines. Stale detection runs when `--as-of` is omitted and prints the clock it used. A snapshot without `locked` warns. Instruction-like text is folded (hidden marks, `0`/`1` lookalikes) and the matched line is not copied. Snapshots may be JSON, NDJSON, or gzip, and a body over 4 KiB keeps a hash plus a 4 KiB prefix.
- **CLI:** an unknown flag exits 2. `contribsutra <command> --help` prints that command. `install-skills` can `--list`, `--verify`, `--update` and `--uninstall` the 25-skill pack only. Optional `--sign KEY.pem` adds an Ed25519 signature over the seal hash. `verify --public-key` checks a key you already trust. The private key is not written into the report.
- **Docs:** issue export example is `gh api --paginate`, which includes `locked` and `pull_request`. Limits in the technical reference match the code. `docs/QUALITY_GATES.md` records the public Scorecard run of 2026-12-09T18:11:07Z: aggregate 7.8. Gold is not earned.
- **Schemas and permissions:** reports are checked against `schemas/` on write, verify, and render. A missing field, an extra field, or a wrong boolean, integer, string, or array fails verify. `policies/permissions.json` is loaded at startup and a test fails if `packages/` exceeds it. `packages/core/scan.mjs` is on the process allowlist because a repository-root scan reads local git metadata.
- **Docs accuracy:** the published package has zero runtime dependencies. `fast-check` is a test dependency and is not published. Actions are pinned to commit SHAs. The release steps name the one code-owner review.
- **Branch rules:** `main` has a repository ruleset. One approving review is required. Two required reviews and last-push approval stay off.
- **Property tests:** `tests/fuzz.test.js` uses `fast-check` to check `safeText` and token redaction. It is a development dependency. The published package still has zero runtime dependencies.
- **Governance and assurance:** `GOVERNANCE.md` records the current roles and review rule. `docs/ASSURANCE_CASE.md` and `docs/SECURITY_REVIEW.md` record the security argument and the 2026-12-08 code reading. Neither document claims a second release key.
- **Source notices:** each `.mjs` file carries a copyright line and `SPDX-License-Identifier: Apache-2.0`. `scripts/style-check.mjs` enforces that in the quality workflow.
## 0.2.3 — 2026-12-04
- **Logo:** `assets/logo.svg` is used by the README, the documentation site header, footer and favicon, and is included in the npm package.
- **Clean-tree rule:** scratch files are deleted in the session that made them (`AGENTS.md`, `.agents/skills/clean-tree`, Kiro pointer). The Node badge reads 22+.
- **macOS:** removed from automatic CI because hosted runners often never started; it remains as a manual workflow. macOS is not verified unless that workflow is run.
- **Release job:** runs on Node 24, whose bundled npm supports trusted publishing, so no package is installed before publishing.
- **CodeQL findings fixed:** documents are opened once and read through the same handle with a hard byte cap; the setup doctor reads probe output through one descriptor; diagram labels escape quotes; the docs tests strip script elements completely.
- **Security and quality workflows:** CodeQL, OpenSSF Scorecard, dependency review, actionlint, coverage floors, generated-file drift check, package-contents check, Dependabot and CODEOWNERS. See `docs/QUALITY_GATES.md`.
- **Least privilege:** write permissions moved from workflow level to the job that needs them; the release job no longer installs a floating npm version.
- **Shared AI-tool setup:** `AGENTS.md` is the single rule file for Claude Code, Cursor and Antigravity; other tool files only point to it. Session notes live in a local, gitignored `steering/` folder.
- **Release:** `npm run release:prep -- X.Y.Z` bumps version fields, regenerates proof, samples and the site, and runs tests without committing or publishing. Checklist rewritten.
- **Fixes:** stale version and placeholder homepage in `.claude-plugin/plugin.json`; stale version heading in `docs/STATUS.md`.

## 0.2.2 — 2026-11-25
- **Documentation site rebuilt:** a real website at https://shahvatsalofficial.github.io/contribsutra-ai/ with a landing page, light theme by default plus a remembered dark toggle, responsive desktop and mobile layouts, search, and 15 pages.
- **Visuals:** 9 theme-aware diagrams (pipeline, lifecycle, trust boundaries, evidence channels, issue triage, audit, architecture, CI gate, skills), charts generated from real runs, and 9 step-by-step real-world scenario flowcharts.
- **New pages:** Overview, Quick start, Real-world scenarios, Architecture (diagram-led).
- **Fix:** the setup doctor could hang for minutes when a tool launcher spawned a child process (seen with the Windows Store python alias). Probe output now goes to a temporary file with a hard 10-second timeout per tool, and results are cached per run.
- **Tests:** documentation tests check link integrity, placeholders, diagram roles, light default and claim honesty.

## 0.2.1 — 2026-11-17
- **Runtime:** requires Node.js 22+ (Node 20 is end-of-life). CI matrix: Node 22, 24, 26 on Linux; 22 and 24 on Windows; 24 on macOS.
- **CI supply chain:** GitHub Actions pinned to commit SHAs of the latest majors (checkout v7.0.1, setup-node v7.1.0, upload-artifact v7.0.2).
- **Docs site:** GitHub Pages workflow publishes the documentation set at https://shahvatsalofficial.github.io/contribsutra-ai/.
- **Fixes:** caret range (`^0.x`) matching in the setup doctor; simplified audit output writer.
- **Environment:** tests that need symlinks skip (never fail) on hosts that forbid them.

## 0.2.0 — 2026-11-16
- **Audit reports:** new `audit` command writes `audit-report.html`, `.md` and `.json` plus `SHA256SUMS.txt`: 30 adversarial safety checks with expected vs observed results, a negative control, evidence tiers and an explicit "not tested" list. All reports now render as real tables (not a `<pre>` dump) in Markdown and HTML.
- **Scanner:** alternate default locations, license detection, CODEOWNERS, CI workflow inventory, Python/Rust/Go manifests and version pins, `file:line` policy signals (DCO, CLA, AI-assistance, discuss-first), documented commands (quoted, never run), instruction-injection detection in repository docs.
- **Setup doctor:** probes git, npm, gh, python, cargo, rustc, go, docker; compares declared requirements with installed versions (`satisfied`, `not_satisfied`, `tool_missing`, `cannot_determine`).
- **Issues:** declines locked, security-sensitive, prompt-injection and closed/assigned issues; flags large scope, missing acceptance criteria, duplicates and staleness (`--as-of`).
- **Plan / PR:** learning modes, lifecycle state machine, policy reminders; PR packet with four evidence channels and a draft description; AI-assistance disclosure.
- **CLI:** `--version`, `--json`, `--quiet`, `--force`, `render`, `doctor --root`; stable exit codes; refuses to overwrite outputs.
- **Fixes:** the CLI did nothing when launched through an npm bin symlink (`npx`); the `npm` probe failed on Windows; symlink tests failed with EPERM on Windows (they now skip honestly); CI used a shell glob that `cmd.exe` does not expand (now a cross-platform runner); server hardened (Host check, security headers, connection caps).
- **Distribution:** published as `contribsutra-ai` (bins `contribsutra`, `contribsutra-ai`), `llms.txt`, `CITATION.cff`, `NOTICE`, legal/trust docs, complete `documents/` set.

## 0.1.0 — Starter
- Offline read-only repo scan, issue ranking, learning plan, PR readiness and environment doctor.
- Portable skills, Claude role definitions, docs, plugin catalog, CI configuration, security controls and tests.
