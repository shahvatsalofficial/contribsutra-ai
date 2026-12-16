# Roadmap

- **Done in 0.2.0:** deterministic offline scan with line-level sources, setup doctor with requirement comparison, adversarially tested issue shortlist, learning modes, PR evidence channels, audit pack (HTML + MD + JSON), proof pipeline.
- **Done in 0.3.0:** `intel` (lockfile advisories, end-of-life, IaC and CI risks, exposed keys, SBOM, brief). Hosted signed feed and EPSS are not done.
- **Done in 0.4.0:** opt-in read-only GitHub REST adapter, claim detector, maintainer audit & PR triage, Docker-sandboxed test runner, diff evidence, project recipe, static code map, contribution journey & programme packs, AI-policy gate & skill hash-lock, offline SPDX licence check, 500-issue ranking benchmark, monorepo workspaces, read-only MCP server & SARIF/Action/hook bridges.
- **Done in 0.6.4:** a reusable workflow runs the offline scan with typed inputs and outputs. `examples/weekly-track.yml` is a Monday cron that opens or updates one issue. It is not enabled in this repository. The command line does not open issues. shahvatsal.com was not updated.
- **Done in 0.6.3:** `maintainer lint` checks CONTRIBUTING, the code of conduct, and issue templates, and explains each gap in one sentence. `maintainer templates` writes starter forms, a local label list, and an empty contributors file. It does not invent names and it does not create GitHub labels. shahvatsal.com was not updated.
- **Done in 0.6.2:** the audit Action updates one pull request comment when `comment` is true. A later run edits that comment. A fork token falls back to the job summary. The command line does not post. shahvatsal.com was not updated.
- **Done in 0.6.1:** `contribsutra projects` reads a saved Up-For-Grabs list, prints its age, and ranks by last push, license, and open-issue band. Not the full directory. goodfirstissue.dev and CodeTriage are not in the file.
- **Done in 0.6.0:** human summary, explain, config outside the repo, share-safe reports, repro hash. Twenty external repositories, a third-party review, and signed single-file binaries are not done.
- **Done in 0.5.0:** one FAQ source, phone-first docs, audit report gauge and compare, SARIF/JUnit/findings CycloneDX.
- **Done in 0.4.1:** recorded public-issue ranking corpus with a measured baseline, MCP stdio check against the real CLI (IDE hosts not started), and an honest local-process result when `run-tests` has no Docker.
- **Next:** safe `git` change summary and source-linked diff evidence for PR packets; CI annotations for `audit`; more manifest detectors (Gradle, Maven, Ruby, PHP); localization of report text.
- **Then:** read-only GitHub adapter (explicit token scope, ETag cache, rate-limit aware); Dev Container checks; sandboxed opt-in test runner with captured, hashed output.
- **Later:** real activation tests per IDE host; accessible local dashboard; signed releases; optional draft-PR flow behind four gates (explicit request, minimum-scope token, maintainer-aligned invitation, fresh human diff review).
- **Never:** unattended or bulk PR/issue creation; vanity metrics.

## Through 2027-12-08

The program stays an offline, read-only local CLI with no runtime dependencies. Releases stay a git tag that runs `.github/workflows/release.yml`.

It will not add a hosted service, an automatic pull request or issue from the command line, or its own vulnerability database. The command line does not comment. A workflow you add can update one pull request comment. Network calls stay opt-in: `intel update` fetches a sealed bundle you choose, `github-fetch` reads GitHub only when you pass a token, and the audit Action posts only when `comment` is true.
