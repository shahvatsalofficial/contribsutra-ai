# Roadmap and FAQ

> Where the project is going, which gates guard any future write capability, and quick answers to common questions.

## Roadmap

| Phase | Scope | State |
|---|---|---|
| 0 | Truthful baseline: inspect, test, fix regressions | Done |
| 1 | Robust no-key core: scan with line sources, doctor with requirement comparison, adversarial issue handling, audit pack | Done in 0.2.0 |
| 1.5 | Intel: lockfile advisories, end-of-life, IaC and CI risks, exposed keys, SBOM, brief | Done in 0.3.0 (seed bundle, no hosted feed) |
| 1.8 | Unique contributor & maintainer toolkit (13 features: read-only GitHub fetch, claims, maintainer mode, sandboxed tests, diff evidence, recipe, code map, journey, AI-policy gate, SPDX licences, ranking benchmark, monorepo, read-only MCP/SARIF/Action) | Done in 0.4.0 |
| 1.9 | One FAQ source, phone-first docs, audit report gauge, compare, SARIF, JUnit, and findings CycloneDX | Done in 0.5.0 |
| 1.10 | Human summary, explain, config outside the repo, share-safe reports, repro hash | Done in 0.6.0 |
| 1.11 | Offline Up-For-Grabs project list with age and a health rank | Done in 0.6.1 |
| 1.12 | One sticky pull request comment from the audit Action, edited in place, with a job-summary fallback | Done in 0.6.2 |
| 1.13 | Welcome-file lint and local starter templates. No invented names and no GitHub label writes | Done in 0.6.3 |
| 1.14 | Reusable offline scan workflow, plus a weekly example that updates one issue | Done in 0.6.4 |
| 2 | Developer environment: safe git change summary and Dev Container checks. Opt-in test runner shipped (Docker sandbox, or a labelled local process when Docker is absent) | Next for the remaining items |
| 3 | GitHub read-only: `github-fetch` is opt-in (ETag cache, rate-limit backoff). Live freshness on by default is not done | Partial |
| 4 | Quality and learning: richer opt-in explanations, patch review with attributable evidence | Planned |
| 5 | Multi-IDE evidence: real activation tests in each host | Planned |
| 6 | Server and dashboard: OIDC, RBAC, tenant isolation, accessible UI | Planned |
| 7 | Controlled writes: draft PRs only, behind four gates | Planned, optional |
| 8 | Open-source release hardening: signed releases, SBOM, external review | Ongoing |

The four gates for any future write: an explicit user request, a minimum-scope token, a maintainer-aligned invitation and a fresh human review of the diff and evidence. Even then the result is a draft, never a merge.

## FAQ

The questions and answers live in one file, `docs/faq.json`. The README, `llms.txt`, and the [FAQ page](faq.html) are generated from it. Change the source, then run `npm run docs:build`. Do not edit the copies by hand.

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

