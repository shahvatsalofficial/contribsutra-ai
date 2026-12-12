# Implementation status — ContribSutra AI 0.4.1

| Capability | Source | Test | Status |
|---|---|---|---|
| Repository scan (policies, license, manifests, CI, signals, injection flags) | `packages/core/scan.mjs` | `tests/core.test.mjs`, `tests/features.test.mjs` | Implemented, tested |
| Setup doctor + requirement comparison | `packages/core/doctor.mjs` | `tests/features.test.mjs` | Implemented, tested |
| Issue shortlist with decline rules | `packages/core/issues.mjs` | adversarial fixtures | Implemented, tested |
| Learning plan (3 modes, lifecycle) | `packages/core/plan.mjs` | `tests/features.test.mjs` | Implemented, tested |
| PR readiness packet | `packages/core/plan.mjs` | `tests/features.test.mjs` | Implemented, tested |
| Report verify / render | `packages/core/verify.mjs`, `packages/reporting` | CLI tests | Implemented, tested |
| Audit pack (HTML + MD + JSON) | `packages/core/audit.mjs` | `tests/features.test.mjs` | Implemented, tested |
| Unique toolkit (GitHub read-only fetch, claims, maintainer mode, opt-in test runner, diff evidence, recipe, code map, journey, AI-policy gate, SPDX licence check, ranking benchmark, monorepo, read-only MCP & SARIF/Action bridges) | `packages/unique/` | `tests/unique-*.test.mjs` | Implemented, tested. Offline/read-only default. `github-fetch` and `run-tests` opt-in. Without Docker, `run-tests` is `verified_local_process` (not a sandbox). Benchmark has a synthetic gate and a recorded public corpus. CI speaks MCP stdio to the CLI; IDE hosts are not started |
| Intel: dependencies, stack, services, IaC, CI, secrets, diff, history, brief, SBOM | `packages/intel/` | `tests/intel-*.test.mjs` | Implemented, tested. Shipped bundle is a seed (23 advisories); no hosted feed |
| Skill installer (6 hosts) | `packages/core/install.mjs` | `tests/core.test.mjs` | Copy implemented and tested; **host activation not verified** |
| Localhost report server | `packages/server/index.mjs` | `tests/core.test.mjs` | Implemented, tested |

**Instruction-only:** 20 specialist agents, 25 portable skills, 8 workflow specifications, 10 rules. They are text for a host agent; they are not independent AI processes.

**Planned, not implemented:** hosted signed intel feed, EPSS data, live issue freshness on by default, clone/fork actions, patch analysis, Dev Containers support, OIDC/RBAC server, accessible web dashboard, native skill-activation proof across IDEs, draft-PR writes. Opt-in `github-fetch` and opt-in `run-tests` (Docker sandbox, or a labelled local process) are implemented.

**Cross-platform:** results are whatever the GitHub Actions matrix shows for the commit. The recorded local run is in `docs/proof/`. Symlink tests skip on hosts that forbid symlinks and execute on Linux CI. macOS is not part of automatic CI. The manual workflow passed on 2026-12-12 for the 0.4.1 branch (run 49022722979, Node 24). That run is not a required check.

**Release claim:** published only when the npm registry and GitHub show it; see `CHANGELOG.md`.
