# Implementation status — ContribSutra AI 0.6.4

| Capability | Source | Test | Status |
|---|---|---|---|
| Repository scan (policies, license, manifests, CI, signals, injection flags) | `packages/core/scan.mjs` | `tests/core.test.mjs`, `tests/features.test.mjs` | Implemented, tested |
| Setup doctor + requirement comparison | `packages/core/doctor.mjs` | `tests/features.test.mjs` | Implemented, tested |
| Issue shortlist with decline rules | `packages/core/issues.mjs` | adversarial fixtures | Implemented, tested |
| Learning plan (3 modes, lifecycle) | `packages/core/plan.mjs` | `tests/features.test.mjs` | Implemented, tested |
| PR readiness packet | `packages/core/plan.mjs` | `tests/features.test.mjs` | Implemented, tested |
| Report verify / render | `packages/core/verify.mjs`, `packages/reporting` | CLI tests | Implemented, tested |
| Audit pack (HTML + MD + JSON, SARIF, JUnit, findings CycloneDX, `--compare`) | `packages/core/audit.mjs`, `packages/reporting/` | `tests/features.test.mjs`, `tests/report-v2.test.mjs` | Implemented, tested. HTML has no script. The findings CycloneDX file is not a dependency SBOM. Compare output is not inside the seal |
| FAQ, README, and docs site | `docs/faq.json`, `documents/build.mjs` | `tests/faq.test.mjs`, `tests/docs.test.mjs` | Implemented, tested. One source feeds the README, the FAQ page, and `llms.txt`. Phone layout is the default. A service worker caches the site after one visit. Lighthouse, axe, and screenshot jobs are not in CI |
| Unique toolkit (GitHub read-only fetch, claims, maintainer mode, opt-in test runner, diff evidence, recipe, code map, journey, AI-policy gate, SPDX licence check, ranking benchmark, monorepo, read-only MCP & SARIF/Action bridges) | `packages/unique/` | `tests/unique-*.test.mjs` | Implemented, tested. Offline/read-only default. `github-fetch` and `run-tests` opt-in. Without Docker, `run-tests` is `verified_local_process` (not a sandbox). Benchmark has a synthetic gate and a recorded public corpus. CI speaks MCP stdio to the CLI; IDE hosts are not started |
| Intel: dependencies, stack, services, IaC, CI, secrets, diff, history, brief, SBOM | `packages/intel/` | `tests/intel-*.test.mjs` | Implemented, tested. Shipped bundle is a seed (23 advisories); no hosted feed |
| Skill installer (6 hosts) | `packages/core/install.mjs` | `tests/core.test.mjs` | Copy implemented and tested; **host activation not verified** |
| Localhost report server | `packages/server/index.mjs` | `tests/core.test.mjs` | Implemented, tested |
| Library import, human summary, explain, config, privacy, repro hash | `packages/index.mjs`, `packages/experience/` | `tests/experience.test.mjs` | Implemented, tested. `scanRepository` is the supported import. Config lives outside the inspected repo. IDE skill hosts are not verified |
| Project list | `packages/grabs/` | `tests/projects.test.mjs` | Implemented, tested. `projects` reads a saved Up-For-Grabs list and prints its age. `--online` fetches again. Not the full directory. goodfirstissue.dev and CodeTriage are not in the file |
| Sticky pull request comment | `packages/unique/sticky.mjs`, `.github/actions/audit` | `tests/sticky.test.mjs` | Implemented, tested. The command line does not post. The Action updates one comment only when `comment` is true. A read-only token falls back to the job summary. The first 200 issue comments are searched |
| Welcome-file lint | `packages/unique/welcome.mjs` | `tests/welcome.test.mjs` | Implemented, tested. `maintainer lint` explains each missing welcome file. `maintainer templates` writes local starter files. No names are invented. No GitHub labels are created |
| Reusable scan and weekly example | `packages/unique/reusable.mjs`, `packages/unique/weekly.mjs`, `.github/workflows/reusable-contribsutra.yml` | `tests/weekly.test.mjs` | Implemented, tested. The reusable workflow is offline. `examples/weekly-track.yml` updates one issue and is not enabled here. The command line does not open issues |

**Instruction-only:** 20 specialist agents, 25 portable skills, 8 workflow specifications, 10 rules. They are text for a host agent; they are not independent AI processes.

**Planned, not implemented:** hosted signed intel feed, EPSS data, live issue freshness on by default, clone/fork actions, patch analysis, Dev Containers support, OIDC/RBAC server, accessible web dashboard, native skill-activation proof across IDEs, draft-PR writes. Opt-in `github-fetch` and opt-in `run-tests` (Docker sandbox, or a labelled local process) are implemented.

**Cross-platform:** results are whatever the GitHub Actions matrix shows for the commit. The recorded local run is in `docs/proof/`. Symlink tests skip on hosts that forbid symlinks and execute on Linux CI. macOS is not part of automatic CI. The manual workflow passed on 2026-12-12 for the 0.4.1 branch (run 49022722979, Node 24). That run is not a required check.

**Release claim:** published only when the npm registry and GitHub show it; see `CHANGELOG.md`.
