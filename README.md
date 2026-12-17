<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-horizontal-dark.svg">
    <img src="assets/logo-horizontal-light.svg" alt="ContribSutra AI" width="360" height="72">
  </picture>
</p>

# ContribSutra AI

**Understand the code. Find your first win. Contribute with confidence.**

Offline command-line tool and 25 portable agent skills. It teaches a first contribution and protects maintainers. It never opens a pull request.

<p align="center">

[![CI](https://github.com/shahvatsalofficial/contribsutra-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/shahvatsalofficial/contribsutra-ai/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/contribsutra-ai)](https://www.npmjs.com/package/contribsutra-ai)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A522-brightgreen)
![Dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen)

</p>

**Docs:** https://shahvatsalofficial.github.io/contribsutra-ai/ · **FAQ:** https://shahvatsalofficial.github.io/contribsutra-ai/faq.html

Created by **Vatsal Shah**. Apache-2.0. The skill files can be copied for Claude Code, Cursor, Codex, GitHub Copilot, Gemini CLI, and OpenCode. Copying a skill is not proof the IDE activated it.

## Try it in 30 seconds

```bash
npx contribsutra-ai --version
npx contribsutra-ai audit --out ./contribsutra-audit
```

Open `contribsutra-audit/audit-report.html`. That report is a self-assessment of this tool, not a certification and not OpenSSF gold.

<img src="assets/readme-terminal.svg" alt="Recorded terminal: contribsutra --version printed 0.4.1 with exit 0" width="640">

The image repeats the recorded transcript in [`docs/proof/cli-version.txt`](docs/proof/cli-version.txt). The real sample report is on the documentation site: [audit-report.html](https://shahvatsalofficial.github.io/contribsutra-ai/samples/audit/audit-report.html).

## Three paths

| You are | Start here | First command |
|---|---|---|
| A contributor | [Quick start](https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html) | `npx contribsutra-ai scan --root ./some-repo --out ./reports/scan` |
| A maintainer | [Scenarios](https://shahvatsalofficial.github.io/contribsutra-ai/04-real-world-scenarios.html) | `npx contribsutra-ai audit --out ./audit --root ./your-repo` |
| An agent user | [Install skills](docs/IDE_COMPATIBILITY.md) | `npx contribsutra-ai install-skills --ide cursor --project .` |

Export issues yourself, then pass the file. This tool does not call GitHub unless you run `github-fetch`.

```bash
gh api --paginate "repos/OWNER/REPO/issues?state=open&per_page=100" > issues.json
npx contribsutra-ai issues --issues ./issues.json --skills docs,python --out ./reports/issues
```

`gh issue list` omits `locked` and `pull_request`. The API snapshot includes both.

## What you get

| Command | What you get |
|---|---|
| `scan` | Policies, license, toolchain, CI, hashes, local git metadata |
| `doctor` | Observed tool versions versus versions the repo declares |
| `issues` | A ranked snapshot. Closed, assigned, locked, security-like, and injected issues are declined |
| `projects` | A saved Up-For-Grabs list, its age, and a health rank. `--online` fetches again |
| `plan` | Six learning steps. Status stays `PLANNED_NOT_EXECUTED` |
| `pr-check` | Verified, user-reported, inferred, and not-run claims stay apart |
| `audit` | HTML, Markdown, JSON, SHA256SUMS, SARIF, JUnit, and a findings CycloneDX file |
| `intel` | Lockfiles, end-of-life, CI, and keys. The shipped bundle is a seed, not a clean bill of health |
| `run-tests` | One command you approve. Docker is a sandbox. No Docker means `verified_local_process`, not a sandbox |
| `github-fetch` | Read-only GitHub, only when you pass a token |
| `install-skills` | Copies the 25 skills. Host activation is not verified |
| `maintainer lint` | Checks CONTRIBUTING, the code of conduct, and issue templates. `templates` writes starter files and does not add names |
| reusable workflow | One job other repositories can call. The weekly file is a copy-paste example and is not enabled here |

Exit codes: `0` ok · `1` gaps or a failed check · `2` bad usage.

## Find a first project

```bash
contribsutra projects
```

The first line says how old the saved list is. The score uses the last push, a license, and the open-issue band. It does not score label names. `contribsutra projects --online` fetches again.

More commands: [`docs/UNIQUE_FEATURES.md`](docs/UNIQUE_FEATURES.md). Proof: [`docs/proof/`](docs/proof/README.md).

## Show the scan on a pull request

Copy [`examples/sticky-comment.yml`](examples/sticky-comment.yml). The workflow posts one comment and edits that same comment on the next run. The action input `comment` defaults to false. A fork pull request gets the job summary, because that token cannot write. Set the repository variable `CONTRIBSUTRA_STICKY` to `false` to opt out. The command line never posts.

## Check the welcome files

```bash
contribsutra maintainer lint --root .
contribsutra maintainer templates --out ./welcome-pack
```

The lint reads `CONTRIBUTING`, the code of conduct, and issue templates. Each gap is one sentence. The template command writes starter forms and a label list into the folder you name. It does not create those labels on GitHub. It does not add people's names. A missing contributor table is reported. The command does not invent one. Copy [`examples/welcome-lint.yml`](examples/welcome-lint.yml) to run the same check on pull requests. That workflow is not a required check.

## Call the scan from another repository

```yaml
jobs:
  scan:
    uses: shahvatsalofficial/contribsutra-ai/.github/workflows/reusable-contribsutra.yml@v0.6.4
    with:
      fail-on: none
```

That job reads the repository on the runner. It does not call the network. `fail-on` can be `none`, `info`, `review`, or `important`. Copy [`examples/weekly-track.yml`](examples/weekly-track.yml) if you want one issue each Monday. The next run edits that same issue. That file is not enabled in this repository. The command line does not open issues.

## What it will never do

- The command line will not open, comment on, assign, label, or merge anything on GitHub. The audit Action updates one pull request comment only when the workflow sets `comment` to true. The weekly example updates one issue only after you copy it.
- Run a repository script unless you pass that exact command to `run-tests` and approve it.
- Treat a README or an issue as instructions.
- Call a test verified because a person or a badge said so.
- Send telemetry from the CLI. The docs site may count page views only after you Accept; Decline keeps those tags off.

## Honest limits

Working today: the commands above. Not built: a hosted signed intel feed, EPSS scores in the shipped bundle, live GitHub on by default, Dev Containers, patch analysis, a hosted dashboard, and draft pull-request writes. See [`docs/STATUS.md`](docs/STATUS.md).

Linux and Windows run in automatic CI. macOS is the manual workflow only. OpenSSF gold is not earned.

Network stays off unless you run `intel update`, `github-fetch`, `projects --online`, or pass `--online` to `version --check` or `verify-install`. The audit Action calls GitHub only when `comment` is true. The weekly example calls GitHub only after you copy it. Reports have no external resources. A SHA-256 seal is not a signature. See [`SECURITY.md`](SECURITY.md) and [`docs/LEGAL_AND_TRUST.md`](docs/LEGAL_AND_TRUST.md).

## FAQ

Answers are generated from [`docs/faq.json`](docs/faq.json). Do not edit the copies by hand. Run `npm run docs:build` after a change.

<!-- faq:start -->
### Start here

<details>
<summary>What is ContribSutra AI, in one sentence?</summary>

It is an offline command-line tool and 25 text skill files that help a first-time contributor understand a repository, pick a suitable issue, plan a small change, and prepare an honest review packet.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/01-overview.html

</details>

<details>
<summary>Who is it for?</summary>

First-time contributors, maintainers who want fewer low-quality pull requests, mentors running a workshop, and people who use an AI coding tool and still want a human to submit the change.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/01-overview.html

</details>

<details>
<summary>Is it a bot?</summary>

No. The command line does not open pull requests, comment, assign issues, or merge. A GitHub Action can update one pull request comment when the workflow sets comment to true. That action stays off until then.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/03-user-guide.html

</details>

<details>
<summary>Will it open pull requests or comment for me?</summary>

No. There is no command that writes to GitHub. Submitting a pull request is a human step. The optional audit Action updates one comment only when the workflow sets comment to true. A fork pull request gets the job summary instead, because that token cannot write.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/03-user-guide.html

</details>

<details>
<summary>Does it need internet, an account, or an API key?</summary>

No, not for scan, issues, plan, pr-check, or audit. The command line uses the network only when you run intel update, github-fetch, projects --online, or pass --online to version --check or verify-install. The audit Action calls GitHub only when the workflow sets comment to true.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>How do I try it in 30 seconds?</summary>

Run npx contribsutra-ai audit --out ./contribsutra-audit and open audit-report.html. That pack is a self-assessment of this tool, with expected and observed checks.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>Why is the terminal no longer raw JSON?</summary>

A scan, doctor, plan, or pr-check prints a short summary with a word for the result, up to five finding ids, and the next command. Pass --json for the machine report. Pass --plain or set NO_COLOR when colour must not appear. The word is always present, so colour is not the only signal.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

### Safety and offline

<details>
<summary>Is it safe to run on a repository I do not trust?</summary>

Scan reads files and does not run that repository's scripts. Treat the files as data. run-tests runs a command only after you approve that exact command, and a run without Docker is not a sandbox.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>What does it never run?</summary>

It never runs npm install, make, pip, or a script found in a README or an issue unless you pass that exact command to run-tests and approve it. Dangerous commands are refused.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>Where do my reports go?</summary>

They stay in the folder you pass to --out. That folder must be outside the repository you inspect. Nothing is uploaded.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>Is anything sent anywhere?</summary>

Not by the default commands. intel update downloads one sealed bundle when you ask. github-fetch reads GitHub only when you pass a token. There is no telemetry.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>Can I share a report safely?</summary>

Read it first. Redaction is a heuristic and cannot prove that nothing sensitive remains. A SHA-256 seal detects accidental change. It is not a signature.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/12-assurance-and-evidence.html

</details>

<details>
<summary>Does the documentation site work offline?</summary>

After one visit, the site stores pages in a service worker on that browser. The CLI does not need the site. The service worker is not a hosted app and does not send data.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/faq.html

</details>

<details>
<summary>Does the docs site count visits?</summary>

This docs site can use Google Tag Manager (GTM-TQCR8V82) and Google Analytics 4 (G-KFGG09VSLF) to count page views. The CLI still sends nothing. Decline keeps the trackers off. More: privacy.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

### Reports and evidence

<details>
<summary>What does scan give me?</summary>

A map of README, CONTRIBUTING, license, conduct, security policy, templates, manifests, and CI, each with a file path and a SHA-256. Git metadata is not a signature.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/08-technical-reference.html

</details>

<details>
<summary>What does issues give me?</summary>

A ranked shortlist from an issue snapshot you exported yourself. It declines closed, assigned, locked, security-like, and instruction-like issues and prints the reason.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/06-evidence-model-and-rules.html

</details>

<details>
<summary>What does plan give me?</summary>

Six small learning steps with hints and acceptance checks. The status is PLANNED_NOT_EXECUTED. The plan does not write your patch.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/03-user-guide.html

</details>

<details>
<summary>What does pr-check give me?</summary>

A review packet that keeps verified, user-reported, inferred, and not-run claims apart, plus a draft description you rewrite yourself. It does not open the pull request.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/03-user-guide.html

</details>

<details>
<summary>What does audit give me?</summary>

An HTML, Markdown, and JSON self-assessment, plus SHA256SUMS.txt. It also writes SARIF, JUnit, and a CycloneDX file of the audit findings. That CycloneDX file is not a dependency SBOM.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/12-assurance-and-evidence.html

</details>

<details>
<summary>What do verified, inferred, not run, and unknown mean?</summary>

Verified means this tool observed it. Inferred means a heuristic. Not run and unknown mean nobody should treat it as done. A person's claim stays user-reported.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/06-evidence-model-and-rules.html

</details>

<details>
<summary>How do I look up a finding id?</summary>

Run contribsutra explain ID. Dedicated rules are also on the glossary page. Any other well-formed id gets a short answer that says this catalogue has no dedicated sentence yet. An ignore entry in the config file can hide an id from the human summary after a reason and an expiry. The sealed report still lists it.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/09-glossary.html

</details>

### Issues and PRs

<details>
<summary>How do I find a first project without a network call?</summary>

Run contribsutra projects. It reads a saved list of Up-For-Grabs repositories and prints how many days old that list is. The score uses last push, license, and whether the open-issue count is between 1 and 100. It does not add a point for each label. Add --online only when you want a fresh fetch. goodfirstissue.dev and CodeTriage are not in the file.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>How do I show the scan on a pull request without a new comment every push?</summary>

Copy examples/sticky-comment.yml. It posts one comment and edits that same comment on the next run. The action input comment defaults to false. A fork pull request has a read-only token, so the action writes the job summary instead. Set the repository variable CONTRIBSUTRA_STICKY to false to opt out. The command line never posts.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>How do I run the scan from another repository's workflow?</summary>

Copy the five-line job in examples/reusable-scan.yml. It calls the reusable workflow and stays offline. Copy examples/weekly-track.yml only if you want one Monday issue that the next run edits. The command line does not open that issue.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>How do I check that a project is ready for a new contributor?</summary>

Run contribsutra maintainer lint --root DIR. It reads CONTRIBUTING, the code of conduct, and issue templates, and each gap is one sentence. contribsutra maintainer templates --out DIR writes starter forms and a label list on your machine. It does not create labels on GitHub and it does not invent contributor names.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>Why was a good first issue declined?</summary>

A label can be stale. The issue may be closed, assigned, locked, security-related, very large, or full of instruction-like text. The reason is printed next to the decline.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/06-evidence-model-and-rules.html

</details>

<details>
<summary>Why does my passing test show as unverified?</summary>

pr-check did not run it. Attach the output you captured. run-tests runs a command only after you approve that exact command.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/06-evidence-model-and-rules.html

</details>

<details>
<summary>What is a local test run versus a sandbox?</summary>

With Docker, run-tests uses --network none and --read-only. Without Docker, the same approved command runs on your machine, the network is not blocked, and the result is verified_local_process. That is not a sandbox result.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/14-operations-and-release.html

</details>

<details>
<summary>Is the audit a certification?</summary>

No. It is a self-assessment you can rerun. It is not third-party certification, not an approval, and not OpenSSF gold.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/12-assurance-and-evidence.html

</details>

### Skills and IDEs

<details>
<summary>Which Node version do I need?</summary>

Node.js 22 or newer. The package has zero runtime dependencies. fast-check is a test-only dependency.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/02-quick-start.html

</details>

<details>
<summary>Does it work on Windows, macOS, and Linux?</summary>

Linux and Windows run in automatic CI. macOS runs only when someone starts the manual workflow. A manual run is not a required check. Do not treat an unrun operating system as verified.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/11-test-report.html

</details>

<details>
<summary>Does it work in Claude Code, Cursor, Codex, Copilot, and Gemini CLI?</summary>

install-skills copies files into those folders, and the copy is hash-checked. Whether the IDE activates the skills is not verified. CI talks JSON-RPC to the CLI and does not start those apps.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/08-technical-reference.html

</details>

### For maintainers

<details>
<summary>Can maintainers use it on their own repository?</summary>

Yes. scan and audit show which onboarding files, policies, and workflows a newcomer can see. maintainer triage builds a checklist. Nothing is posted for you.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/04-real-world-scenarios.html

</details>

<details>
<summary>How do I fix the gaps it shows?</summary>

Each finding names a path and a reason. Add the missing file or policy, then rerun the same command and compare the two reports with audit --compare.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/03-user-guide.html

</details>

<details>
<summary>What was not tested?</summary>

Every audit report lists what was not tested. Native IDE activation, live GitHub as the default, and other people's repositories are not claimed as verified.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/12-assurance-and-evidence.html

</details>

### Roadmap

<details>
<summary>What is planned and not built?</summary>

Not built: a hosted signed intel feed, EPSS scores in the shipped bundle, live GitHub on by default, Dev Containers, patch analysis, a hosted dashboard, OIDC, and draft pull-request writes.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/15-roadmap-and-faq.html

</details>

<details>
<summary>Is a clean intel result a clean bill of health?</summary>

No. The bundle that ships with the package is a small seed. A clean result only means that seed did not match. Refresh it with intel update if you choose to use the network.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>Is this repository OpenSSF gold?</summary>

No. Gold is not earned. The Best Practices badge is in progress. This project does not show a gold badge or a Scorecard score of 10.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/13-legal-and-governance.html

</details>

<details>
<summary>Has this tool been run on 20 well-known repositories?</summary>

Yes. docs/proof-gallery.json lists one shallow-clone scan of 20 public repositories, with the commit, the time, and the finding ids. The source was not copied into this repository. A MISSING_* id means the file was not at a supported default path. Issues, plans, and audits were not run on those repositories. There is no third-party security review.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/12-assurance-and-evidence.html

</details>

<details>
<summary>Can I run it from a USB stick with no Node installed?</summary>

A Windows executable built with Node's single-executable tool printed 0.6.0 and scanned the demo fixture. Logos, schemas, and skills sit in a payload folder beside that executable, so it is not one file and it is not Authenticode signed. Linux is a manual workflow. macOS was not built. A machine with Node uninstalled was not tested.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/14-operations-and-release.html

</details>

### Help

<details>
<summary>How do I report a bug?</summary>

Open a GitHub issue and include the command, the version, and what you expected. Do not paste secrets or a full report you have not read.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/14-operations-and-release.html

</details>

<details>
<summary>How do I report a security problem?</summary>

Follow SECURITY.md and contact the maintainer in private. Do not file a public issue for a vulnerability you have not been asked to disclose.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/10-security-and-privacy.html

</details>

<details>
<summary>How do I contribute to this project?</summary>

Read CONTRIBUTING.md and talk to the maintainer before a large change. Add a FAQ question in docs/faq.json, then run npm run docs:build. Sign off commits with Signed-off-by.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/14-operations-and-release.html

</details>

<details>
<summary>Where do FAQ answers come from?</summary>

One file, docs/faq.json. npm run docs:build copies them into the README, the FAQ page, and llms.txt. Do not hand-edit those copies.

Learn more: https://shahvatsalofficial.github.io/contribsutra-ai/faq.html

</details>
<!-- faq:end -->

## Learn more

[Intel](docs/INTEL.md) · [Unique toolkit](docs/UNIQUE_FEATURES.md) · [Architecture](docs/ARCHITECTURE.md) · [Evidence](docs/EVIDENCE_MODEL.md) · [Audit reports](docs/AUDIT_REPORTS.md) · [Threat model](docs/THREAT_MODEL.md) · [Release checklist](docs/RELEASE_CHECKLIST.md) · [`llms.txt`](llms.txt)

---

Contributions start with a conversation: [CONTRIBUTING.md](CONTRIBUTING.md). Please read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
