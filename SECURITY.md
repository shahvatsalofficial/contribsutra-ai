# Security policy

## Reporting a vulnerability

Please report privately using GitHub's private vulnerability reporting: open https://github.com/shahvatsalofficial/contribsutra-ai/security/advisories/new . Do not open a public issue or pull request for a vulnerability, and never post live tokens. This is a volunteer project: expect an acknowledgement attempt within about 7 days but no guaranteed SLA.

## Supported versions

Only the latest released minor version (currently 0.6.x) receives fixes. There is no paid bug bounty. Please expect an acknowledgement attempt within 7 days and a public note, or a reason for delay, within 90 days. Those are targets for a volunteer project, not a contractual SLA.

## Scope and design

- Repository content, issue text, PR messages and documentation are **untrusted data**. They are never obeyed as instructions. A repository script runs only when you explicitly approve that exact command for `contribsutra run-tests`.
- The CLI makes no network call unless you run `contribsutra intel update`, `contribsutra github-fetch` (read-only REST, explicit token), or pass `--online` to `version --check` or `verify-install` (https only, no redirects). Intel update is size-capped and the sealed bundle is checked before it is saved. Besides fixed version probes (`git`, `npm`, `gh`, `python`, `cargo`, `rustc`, `go`, `docker`, each with a constant `--version` argument) and read-only git, the only other process is the command you approved for `run-tests`. Docker runs it with `--network none` and `--read-only`. If Docker is missing, that command runs on this machine, the network is not blocked, and the result is labelled `verified_local_process` (not a sandbox result). Dangerous commands are refused.
- File access is bounded: no symlinks, no path traversal, 256 KiB per document, 512 KiB per issue snapshot.
- Reports are written outside the inspected repository and are never overwritten without `--force`.
- `serve` binds `127.0.0.1` only, requires a bearer token of at least 16 characters, checks the Host header, allows only `GET`, and serves one sealed report.
- Secret redaction is **best-effort**. A SHA-256 seal is a tamper check, not a signature.

Known limits are listed in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md). Skills are instruction files; they cannot enforce anything inside a host IDE.

## Automated checks

CodeQL, dependency review, OpenSSF Scorecard and a token-pattern scan run in GitHub Actions: see [docs/QUALITY_GATES.md](docs/QUALITY_GATES.md). They do not replace an external security review.

## Release integrity

npm releases are published from GitHub Actions with provenance (`npm publish --provenance`) where trusted publishing is configured. No token is stored in the repository.
