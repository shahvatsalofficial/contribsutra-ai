# Security review

Date: 2026-12-08. Scope: the program on `main` at the commit that added this file. Reviewer: the maintainer, reading the code below. This is not an external audit.

## Boundary

The requirements and the trust boundary are the ones in `docs/ASSURANCE_CASE.md` and `docs/THREAT_MODEL.md`.

## What was read

- `packages/core/util.mjs` `within()`: rejects `..` and absolute paths, opens the file, then checks that the opened handle is the same file and is not a symlink, then reads at most the cap.
- `packages/server/index.mjs`: binds `127.0.0.1`, allows `GET` only, checks Host, compares the bearer token with `timingSafeEqual`, and sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`.
- `packages/cli/index.mjs` `parse()`: accepts any `--name` that is given a value. Unknown flags are not rejected. That is a product gap, not a network or execution bug.
- A search of `packages/` found no `eval(` and no `new Function`.

## Result

The controls named in the threat-model table match the code that was read. The residual risks in that table still stand: heuristic redaction, an unauthenticated SHA-256 seal, and probe binaries taken from `PATH`.

CodeQL is configured in `.github/workflows/codeql.yml`. This review did not treat a green CodeQL run as proof that the design is free of defects.
