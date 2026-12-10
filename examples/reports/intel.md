# ContribSutra AI — Intel Report

**Schema:** 1.0  
**Integrity:** SHA-256 seal verified \(d4f642747d300315…\)  
**Trust boundary:** Imported content is untrusted. No GitHub writes, network calls or repository scripts were executed.  

**Mode:** scan  
**Repository:** demo-repo  
**As of:** 2026-12-10T00:00:00.000Z  
**Intel date:** 2026-12-10T00:00:00Z \(0 days old, limit 30, coverage seed\)  
**Findings:** 3 \(critical 0, high 0, medium 0, low 1, info 2\)  
**Suppressed by ignore file:** 0  

_This intel is the small bundled seed. A clean result is not a clean bill of health. Refresh it with intel update or intel build._

## Findings

| Severity | Area | Finding | Where | Evidence | What to do | Fingerprint |
|---|---|---|---|---|---|---|
| low | stack | node 20 reached end of life on 2026-04-30 \(224 days before 2026-12-10\) | package.json | declared range \(lowest allowed\) | The declared range still allows an unsupported release. Ask the maintainers whether the floor should rise. | 26ff087ef4a8621a |
| info | dependencies | Dependency manifest found but no lockfile: exact versions are unknown, so advisories cannot be matched |  |  | Ask the maintainers whether a lockfile exists. This tool does not resolve versions or install anything. | 090a168716331a2e |
| info | cicd | sample-fixture is publishable but no publish workflow signs provenance | package.json | no publish workflow found | Publish from CI with --provenance \(needs id-token: write\). | 526d6f66f22c933e |

## Stack and end of life

| Product | Version | State | End of life | Seen in |
|---|---|---|---|---|
| node | 20 | eol | 2026-04-30 | package.json |

## Dependencies

**Locked components:** 0  
**Ecosystems:** none  
**Lockfiles:** none  
**Versions not understood:** 0  

## Intel sources

| Source | Retrieved |
|---|---|
| Hand-curated seed of well-known advisories and malicious-package incidents. Not exhaustive. Replace it with intel update. | 2026-12-10T00:00:00Z |
| Lifecycle dates for common runtimes, databases and operating systems, following endoflife.date and vendor policy. Refresh with intel update. | 2026-12-10T00:00:00Z |

## Limits you should know about

- Intel is a dated snapshot. A clean result means "nothing in this bundle matched", not "safe".
- A product or package missing from the bundle is reported as unchecked, never as safe.
- Dependency matching needs a lockfile. Without one, exact versions are unknown and nothing is matched.
- Version comparison is not a full semver, PEP 440 or Maven resolver; an unparsable version is counted and skipped.
- Secret rules match known token shapes plus entropy heuristics. A match is not proof the key is live; no key is tested against any service.
- Infrastructure and service checks are line and block heuristics, not a policy engine. They flag patterns for a human to read.
- Nothing was installed, built or executed. Repository scripts were not run. No GitHub write was made.
- This is not a penetration test, a legal opinion on licences, or a substitute for the maintainers' own security process.

---
ContribSutra AI 0.3.0 · created by Vatsal Shah · Apache-2.0
