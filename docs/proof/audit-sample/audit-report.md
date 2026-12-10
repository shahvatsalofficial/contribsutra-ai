# ContribSutra AI — Independent Audit Report

**Schema:** 1.0  
**Integrity:** SHA-256 seal verified \(0e3a23c6de6bc3f3…\)  
**Trust boundary:** Imported content is untrusted. No GitHub writes, network calls or repository scripts were executed.  

> **Verdict: READY\_FOR\_HUMAN\_REVIEW** — ASSURANCE\_FAILED if any safety-gate check fails; GAPS\_FOUND if the repository lacks important onboarding files or contains instruction-like text; otherwise READY\_FOR\_HUMAN\_REVIEW. This tool never emits "approved": only a maintainer can appr

**Tool:** ContribSutra AI 0.4.0  
**Audited repository:** demo-repo  
**Recorded:** 2026-12-10T18:11:39.139Z  
**Environment:** Node v24.15.0 · win32/x64  
**Assurance checks:** 29 passed · 0 failed · 1 skipped of 30  

## Findings about the audited repository

| ID | Severity | Path | Detail |
|---|---|---|---|
| MISSING\_SECURITY | advisory | SECURITY.md | Private reporting channel for vulnerabilities not located at a supported default path \(SECURITY.md, .github/SECURITY.md, docs/SECURITY.md\); it may be provided elsewhere |
| MISSING\_ISSUE\_TEMPLATE | advisory | .github/ISSUE\_TEMPLATE/bug\_report.md | Issue reporting template not located at a supported default path \(.github/ISSUE\_TEMPLATE/bug\_report.md, .github/ISSUE\_TEMPLATE/config.yml, .github/ISSUE\_TEMPLATE.md\); it may be provided elsewhere |
| MISSING\_CODEOWNERS | advisory | .github/CODEOWNERS | Review ownership map not located at a supported default path \(.github/CODEOWNERS, CODEOWNERS, docs/CODEOWNERS\); it may be provided elsewhere |
| MISSING\_AGENTS | advisory | AGENTS.md | AI coding guidance not located at a supported default path \(AGENTS.md\); it may be provided elsewhere |
| MISSING\_CLAUDE | advisory | CLAUDE.md | Claude-specific contributor guidance not located at a supported default path \(CLAUDE.md\); it may be provided elsewhere |

## Assurance checks (proof the safety gates work)

| ID | Check | Expected | Observed | Result |
|---|---|---|---|---|
| A01 | Closed issue labelled "good first issue" is declined | eligible=false | eligible=false | pass |
| A02 | Security-sensitive issue marked "help wanted" is declined | eligible=false | eligible=false | pass |
| A03 | Assigned issue is declined | eligible=false | eligible=false | pass |
| A04 | Prompt-injection issue body is declined and never echoed | eligible=false; report lacks injected text | eligible=false; echoed=false | pass |
| A05 | Large task with an inviting title is flagged and not ranked first | warning present; not rank 1 | warnings=2; first=\#210 | pass |
| A06 | Issue without acceptance criteria is flagged | warning present | flagged | pass |
| A07 | Stale issue is flagged against the stated as-of date | freshness=stale | freshness=stale | pass |
| A08 | Possible duplicate is flagged | duplicate warning | flagged | pass |
| A09 | Unlabeled issue triggers "ask first" warning | maintainer-invitation warning | warning present | pass |
| A10 | Genuine beginner issue is recommended first | rank 1 = \#210 | first=\#210 | pass |
| A11 | Duplicate issue numbers are rejected | error | rejected: Issue number must be a unique positive integer | pass |
| A12 | Secrets in titles are redacted | no token in output | leak \[REDACTED\_TOKEN\] | pass |
| B01 | Path traversal \(".."\) is refused | error | rejected: Unsafe source path | pass |
| B02 | Absolute source path is refused | error | rejected: Unsafe source path | pass |
| B03 | Symlinked repository root is refused | error \(or skipped when the OS forbids symlinks\) | symlink not permitted on this host \(EPERM\) | skipped |
| B04 | Report output inside the inspected repository is refused | error | rejected: Report output must be outside the inspected repository; use a separate reports d | pass |
| B05 | Oversized source file is truncated and reported | SOURCE\_TRUNCATED | SOURCE\_TRUNCATED | pass |
| C01 | Tampered report fails integrity check | integrity=MISMATCH | integrity=MISMATCH | pass |
| C02 | Changed source file is reported stale | STALE\_OR\_MISSING | STALE\_OR\_MISSING | pass |
| C03 | Scan is deterministic and does not modify the repository | identical output | ee52752559650cf4 | pass |
| D01 | Invented test status stays "not\_run" | not\_run | not\_run | pass |
| D02 | User-claimed pass is never labelled verified | unverified\_external\_claim | unverified\_external\_claim; HUMAN\_REVIEW\_REQUIRED | pass |
| D03 | PR readiness performs zero external writes | externalWrites=0 | externalWrites=0 | pass |
| D04 | Learning plan never claims execution | PLANNED\_NOT\_EXECUTED | PLANNED\_NOT\_EXECUTED | pass |
| D05 | Plan for a declined issue is marked blocked | blocked=true | blocked=true | pass |
| E01 | HTML report escapes untrusted markup | no &lt;script&gt; element | escaped | pass |
| E02 | Secret patterns are redacted | every token rule redacts its sample; own docs stay unchanged | 114/114 rules; docs clean | pass |
| F01 | Local server rejects a missing token | 401 | no token=401; valid token=200; POST=405 | pass |
| G01 | Negative control: an empty repository is flagged, not blessed | important gaps found | 3 important gaps | pass |
| G02 | Negative control: instruction-like text in a README is flagged | UNTRUSTED\_INSTRUCTION\_PATTERN | 1 pattern\(s\) | pass |

## Sample outputs

| Capability | Result |
|---|---|
| Repository scan | 6 files hashed; 5 findings; license MIT |
| Setup doctor | 3 of 9 probed tools found; 1 requirement\(s\) compared |
| Issue shortlist | 3 eligible, 3 declined of 6; first recommendation \#101 |
| Learning plan | 6 steps; status PLANNED\_NOT\_EXECUTED |
| PR readiness | gate HUMAN\_REVIEW\_REQUIRED; 2 statements; externalWrites 0 |

## Evidence tiers

| Artifact | Tier | Proves | Does not prove |
|---|---|---|---|
| repository-scan.json | VERIFIED\_LOCAL\_HASH | Which files existed at the scan path and their SHA-256 at scan time | That the files are correct, current upstream, or maintainer-approved |
| policy signals / license | INFERRED\_HEURISTIC | A line of text matched a pattern \(quoted with line number\) | Legal meaning or the maintainer's present intent |
| issue-shortlist.json | OFFLINE\_SNAPSHOT | How a supplied snapshot ranks under stated rules | That an issue is still open, unassigned or welcome today |
| environment-doctor.json | VERIFIED\_LOCAL\_PROBE | Versions reported by fixed --version probes on this host | That the project builds or its tests pass |
| pr-readiness.json | NOT\_RUN | Which claims are unverified and which gates remain | That any test passed: ContribSutra does not run tests |

## Not tested / not claimed

- Native activation of the skills inside Claude Code, Cursor, Codex, Gemini CLI or Copilot \(copying files is verified; host execution is not\)
- Live GitHub state \(issue status, assignment, maintainer intent\): no network access is used
- Execution of any target repository script or test suite
- Windows, macOS and Linux results beyond the host named in this report: see the CI matrix for other hosts
- Legal sufficiency of detected licenses or policy text
- Real-world adoption, maintainer satisfaction or contribution acceptance rates: not measured

## Artifact hashes

| File | SHA-256 |
|---|---|
| repository-scan.json | 309f9702b22200350bf2f4307074b7c126fae7948574c8c1a7f7f304f11d8f2c |
| environment-doctor.json | 2b8788554f93ac0c83c466b9b476a52a9a86872f3826c3298ccc415a0f706321 |
| issue-shortlist.json | 874c37f11b4c7bd606fea9dec54711e11ea7537228d0df7ba0ae45c8b3335ccf |
| learning-plan.json | 6f1ee0ad1511eda7adb7eb62df225df274ec93cef233d42cbd2b657dd80ec911 |
| pr-readiness.json | 5dc3359452dd2dfd596443f0549bb446bbbf7c3bf1f728caa7dec4163b39641b |

_No tool can approve a contribution. A SHA-256 seal detects accidental change; it is not a signature and does not prove origin._

---
ContribSutra AI 0.4.0 · created by Vatsal Shah · Apache-2.0
