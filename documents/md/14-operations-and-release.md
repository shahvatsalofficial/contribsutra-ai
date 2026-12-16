# Operations and release

> How ContribSutra is built, tested, packaged and released, and the cross-platform problems that were found and fixed along the way.

## Runtime operations

ContribSutra is a command-line tool, not a service. There is nothing to deploy, monitor or back up. The optional `serve` command is a local convenience, not a hosted API: no SLA, no TLS, no users.

| Question | Answer |
|---|---|
| Logs | Errors go to stderr, starting with `ContribSutra:`, plus a reason and a fix hint. No telemetry. |
| Diagnostics | `contribsutra doctor` and the audit's environment section |
| Rollback | `npm install contribsutra-ai@<previous version>`; reports are plain files |
| Data retention | None. Reports are files you create and delete |
| Upgrades | Reports carry `schemaVersion`; new fields are additive. `version --check` prints the installed version and does not call the network unless you also pass `--online` |

{{svg:ci}}

## Continuous integration

Workflow `.github/workflows/ci.yml` runs on every push and pull request:

| Job | What it does |
|---|---|
| `test` | `npm test`, `doctor`, `demo`, `audit` on Ubuntu (Node 22, 24, 26), and Windows (Node 22, 24); macOS only by hand; uploads the audit report as an artifact |
| `package` | `npm pack`, installs the tarball in an empty project, runs the CLI through the real npm bin shim, runs an audit and a skill install |
| `secrets-scan` | Fails if a token-shaped string is committed |

Results are whatever the Actions history shows. This document does not assert them.

## Cross-platform notes learned the hard way

| Issue | Cause | Fix |
|---|---|---|
| `npx contribsutra` printed nothing | The entry check compared `argv[1]` with the module path; npm bins are symlinks | Compare `realpath` of both |
| `node --test tests/*.test.mjs` failed on Windows | `cmd.exe` does not expand globs on Node 20 | `scripts/run-tests.mjs` lists files itself |
| `npm` probe failed on Windows | `.cmd` shims cannot be spawned directly | Run through `cmd.exe /c` with constant arguments |
| Symlink tests failed with `EPERM` | Windows without Developer Mode | Tests skip honestly and run on Linux |

## Release procedure

1. Add the version section to `CHANGELOG.md`.
2. `npm run release:prep -- X.Y.Z` bumps version fields, regenerates proof, samples and this site, and runs the tests. It never publishes.
3. Open a pull request. `main` requires the status checks and one approving review from a code owner. The author cannot approve their own pull request. Merge only after that review and a green CI run. One release is one finished set of work. Do not tag or publish while items from that set are still open, and do not cut a second version to finish the same set.
4. Tag `vX.Y.Z` only after the pull request is on `main`. The Release workflow publishes with provenance through trusted publishing.
5. Verify with `npx contribsutra-ai@X.Y.Z --version` and record the result in `steering/state.md`.

The full checklist is `docs/RELEASE_CHECKLIST.md`. Claude Code, Cursor and Antigravity all follow it through the shared `AGENTS.md`.

## Package contents

`packages`, `skills`, `agents`, `.claude/agents`, `fixtures`, `schemas`, `rules`, `policies`, `workflows`, `docs`, `examples`, README, LICENSE, NOTICE, CHANGELOG, SECURITY, `llms.txt`. The `documents/` set lives in the repository, not in the npm package.

## Supply chain

The published package has zero runtime dependencies. Tests use one development dependency, `fast-check`, and that package is not published. GitHub Actions are pinned to a commit SHA, with the version written beside the pin. No token is stored in the repository.
