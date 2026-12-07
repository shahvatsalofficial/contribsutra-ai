# Governance

This is the decision model for ContribSutra AI. It describes the roles that exist today.

## Roles

| Role | Who | Responsibility |
|---|---|---|
| Maintainer | `shahvatsalofficial` (admin) | Merge to `main`, push release tags, publish npm through the release workflow, and accept private vulnerability reports. |
| Reviewer | `vatsalshah-ai` (write) | Review pull requests. Listed in `.github/CODEOWNERS` with the maintainer. |

Release tags and the npm trusted-publishing workflow are available to the maintainer account. This document does not claim that a second person can publish a release if the maintainer is unavailable.

## Decisions

Changes to `main` go through a pull request. A repository ruleset on `main` blocks force-push and branch deletion, requires the status checks named in `docs/QUALITY_GATES.md`, and has no bypass actors, so administrators follow the same rules. The classic branch protection rule stays in place with the same status checks.

One approving review is required. `vatsalshah-ai` is the reviewer in `.github/CODEOWNERS`. The author of the pull request does not satisfy that review.

Two required reviews and last-push approval are off. This project has two logins and one maintainer. Turning both of those on can make a merge impossible.

## Code review

A review checks three things:

1. The change matches the stated scope and does not add a network call, a runtime dependency, or an automatic pull request, issue, or comment.
2. Tests cover the changed behavior, and `npm test` is the suite that must pass.
3. Generated files under `documents/` and `examples/` are rebuilt when their sources change.

Acceptable means those three checks hold and the required GitHub Actions checks are green. The author does not merge without `vatsalshah-ai`'s approval. The rule applies to pull requests opened after the ruleset. It does not add reviews to pull requests that already merged, and it is not a claim that half the project's history was reviewed by a second person.

## Security reports

Private reports use GitHub advisories, as `SECURITY.md` describes. The maintainer attempts an acknowledgement within about 7 days. There is no guaranteed fix time.

## What this project will not do

The CLI stays offline and read-only. It does not open pull requests, issues, or comments. Details for the next year are in `ROADMAP.md`.
