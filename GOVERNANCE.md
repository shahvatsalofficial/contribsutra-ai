# Governance

This is the decision model for ContribSutra AI. It describes the roles that exist today.

## Roles

| Role | Who | Responsibility |
|---|---|---|
| Maintainer | `shahvatsalofficial` (admin) | Merge to `main`, push release tags, publish npm through the release workflow, and accept private vulnerability reports. |
| Reviewer | `vatsalshah-ai` (write) | Review pull requests. Listed in `.github/CODEOWNERS` with the maintainer. |

Release tags and the npm trusted-publishing workflow are available to the maintainer account. This document does not claim that a second person can publish a release if the maintainer is unavailable.

## Decisions

Changes to `main` go through a pull request. Branch protection requires the status checks named in `docs/QUALITY_GATES.md`, includes administrators, and blocks force-push and branch deletion. A pull request does not require a second approving review.

The maintainer decides what merges. A review from `vatsalshah-ai` is requested by `CODEOWNERS` and is not a second required approval.

## Code review

A review checks three things:

1. The change matches the stated scope and does not add a network call, a runtime dependency, or an automatic pull request, issue, or comment.
2. Tests cover the changed behavior, and `npm test` is the suite that must pass.
3. Generated files under `documents/` and `examples/` are rebuilt when their sources change.

Acceptable means those three checks hold and the required GitHub Actions checks are green. The author may merge their own pull request. That is the current rule. It is not a two-person review rule.

## Security reports

Private reports use GitHub advisories, as `SECURITY.md` describes. The maintainer attempts an acknowledgement within about 7 days. There is no guaranteed fix time.

## What this project will not do

The CLI stays offline and read-only. It does not open pull requests, issues, or comments. Details for the next year are in `ROADMAP.md`.
