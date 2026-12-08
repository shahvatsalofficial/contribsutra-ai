# Release process

The same steps for a person or any AI tool. Steps marked **Owner OK** change something public: do them only when the owner asks.

## 0. Before you start

- `git status` is clean and `git pull --ff-only` succeeded.
- You are on a branch (`<tool>/release-X.Y.Z`).
- On Windows, remove `WindowsApps` from `PATH` (see `AGENTS.md`, traps).

## 1. Prepare

1. Add `## X.Y.Z — YYYY-MM-DD` to `CHANGELOG.md` and describe what changed.
2. Run `npm run release:prep -- X.Y.Z`. It updates the version in `package.json`, `.claude-plugin/plugin.json`, `CITATION.cff` and `docs/STATUS.md`, then runs proof, demo, audit sample, documentation build and tests. It does not commit or publish.
3. Check `docs/proof/environment.json`: `fail` is 0 and `exitCode` is 0. Note the skipped count.
4. `npm pack --dry-run`: only intended files, no secrets.
5. If the site changed, open it locally and check desktop and 375px, light and dark.

## 2. Review and merge (**Owner OK**)

1. Commit, push the branch, open a pull request. Claude Code, Cursor and Antigravity use the same branch prefixes (`claude/`, `cursor/`, `antigravity/`) and this checklist.
2. Wait for CI. Every required job must pass. macOS is not part of CI; the `macOS (manual)` workflow can be started by hand. If it was not run, say macOS is not verified.
3. `main` requires one approving review from a code owner. The account that opened the pull request cannot approve it. Do not merge, tag, or publish until that review exists and the required checks are green. One release plan stays one version: do not bump or tag while other tasks in that plan are still open, unless the owner narrowed the release.

## 3. Publish (**Owner OK**, cannot be cleanly undone)

1. `git checkout main && git pull --ff-only`
2. `git tag -a vX.Y.Z -m "ContribSutra AI X.Y.Z" && git push origin vX.Y.Z`
3. The `Release` workflow tests, checks that tag and version match, skips if the version is already on npm, and otherwise publishes with provenance through trusted publishing. No token is stored.
4. If trusted publishing fails, stop and tell the owner. A manual `npm publish --access public --provenance=false` needs the owner's 2FA code.

## 4. Verify

1. `npm view contribsutra-ai version` shows X.Y.Z (allow a few minutes).
2. From an empty folder: `npx contribsutra-ai@X.Y.Z --version`.
3. `gh release create vX.Y.Z --verify-tag --latest --title "ContribSutra AI X.Y.Z" --notes "..."`
4. The documentation site shows the new version.

## 5. Record

Update `steering/state.md` and `steering/log.md`: state table, open items, one log line, and everything you did not verify. Do not commit `steering/`.

## Roll back

npm versions cannot be reused. Publish a fixed patch version. If a version is harmful, the owner can `npm deprecate contribsutra-ai@X.Y.Z "reason"`.
