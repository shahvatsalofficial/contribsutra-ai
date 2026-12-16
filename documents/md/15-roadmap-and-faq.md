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

{{faq}}
