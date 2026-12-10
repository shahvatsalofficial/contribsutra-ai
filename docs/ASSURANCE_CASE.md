# Assurance case

This argument covers the security requirements in `SECURITY.md` for the program on `main`. It is a project-member argument. It is not an independent laboratory evaluation, and it does not claim the absence of every defect.

## Security requirements

- Repository text is data. The program must not execute it and must not obey it.
- The program must not make network calls except the explicit `intel update`, which accepts only https (or loopback for tests), caps the size, refuses redirects and credentials in the URL, and checks the bundle seal before saving it. Version probes pass a constant `--version` argument.
- A read must stay inside the repository root the user named. Symlinks and paths outside that root are refused. A document read stops at 256 KiB.
- Reports are written outside the inspected repository.
- `serve` listens on `127.0.0.1` only, allows `GET` only, checks the Host header, and requires a bearer token of at least 16 characters.

## Threat model and trust boundaries

The threat model, the controls, and the tests that exercise them are in `docs/THREAT_MODEL.md`.

Trust boundaries:

- Untrusted: files, issue text, and skills inside the repository being scanned.
- Trusted for this run: the ContribSutra program itself, the Node.js runtime, and the probe binaries resolved from `PATH`.
- The local `serve` process is not a multi-user service. It has no accounts and no TLS.

## Secure design, where it applies

- The attack surface is the local process. There is no listening socket except `serve`, and that socket is bound to loopback in `packages/server/index.mjs`.
- File reads go through `within()` in `packages/core/util.mjs`, which rejects `..` and absolute paths, refuses symlinks, and caps the read.
- `serve` checks the method, the Host header, and the bearer token before it returns the report. The token comparison uses `timingSafeEqual` on a SHA-256 digest.
- Repository commands found by the scanner are quoted and labelled as not run. The threat-model table names the tests.

These points do not show that every Saltzer and Schroeder principle is implemented. Separation of privilege is not claimed. Report seals on this branch are SHA-256 checksums, not signatures.

## Common implementation weaknesses

- Path traversal is rejected by `within()` and covered by audit checks B01 and B02.
- The local report page is escaped, and the response sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY` in `packages/server/index.mjs`.
- The program does not build SQL, does not fetch URLs from repository text, and does not pass repository text to `eval` or `new Function`.
- Secret redaction is a heuristic. `SECURITY.md` and the threat model both say it can miss a secret.

## Residual risk

A poisoned `PATH` can change which probe binary runs. The checksum does not prove who wrote a report. Heuristic redaction can miss a token. This argument does not close those risks.
