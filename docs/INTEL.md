# Intel: what to know before you contribute

`contribsutra intel` looks at a repository you cloned and tells you what you are walking into: known-vulnerable or malicious dependencies, runtimes that are past end of life, risky cloud, container and CI settings, and keys that were committed. It is offline by default and read-only. It never prints a secret value, never sends anything, and never says a repository is "safe".

## Commands

```bash
contribsutra intel scan --root ./repo --out ./reports/intel          # everything below
contribsutra intel scan --root ./repo --only secrets,cicd           # a subset
contribsutra intel diff --root ./repo --staged                       # keys in your own change, before you push
contribsutra intel history --root ./repo --max-commits 500           # keys in git history (opt-in)
contribsutra intel brief --root ./repo --previous ./reports/intel/intel.json   # what is new since last time
contribsutra intel sbom --root ./repo --out sbom.cdx.json            # CycloneDX 1.5
contribsutra intel bundle-info                                       # date, sources, seal, signature
contribsutra intel update --from https://example.org/bundle.json --out bundle.json   # opt-in network; github-fetch is the other
contribsutra intel disclose --report intel.json --finding <fingerprint> --out draft.md
```

Run `contribsutra intel --help` for every option. Exit codes: `0` ok, `1` findings at or above `--fail-on` (default `none`) or a failed check, `2` usage or input error.

## What each area checks

| Area | Looks at | Example findings |
|---|---|---|
| `dependencies` | npm, yarn, pnpm, pip, poetry, pipenv, cargo, go, bundler and composer lockfiles | known advisory (with fixed version), known-exploited, malicious package, possible typosquat, install-script package, no lockfile |
| `stack` | `engines`, `.nvmrc`, `.tool-versions`, pyproject, composer, go.mod, Dockerfile and compose images, CI versions | runtime past end of life, end of life soon, floating `latest` image, unpinned image |
| `services` | compose files, `.env.example`, seed scripts | default passwords, exposed database ports, `.env` not ignored |
| `iac` | Terraform, CloudFormation, Kubernetes, Helm values, Dockerfile, serverless | public buckets, wildcard IAM, privileged containers, `hostPath`, root user |
| `cicd` | GitHub Actions workflows | script injection, `pull_request_target` checkout of untrusted code, unpinned actions, missing permissions, no provenance |
| `secrets` | working tree, plus `diff` and `history` | about 114 token formats, private keys, URL credentials, AWS secrets, high-entropy assignments |

## How findings are built

- Every finding has an id, severity (`critical`, `high`, `medium`, `low`, `info`), area, path and line, a plain explanation, and a fingerprint (first 16 hex characters of SHA-256 over `id|path|key`).
- Secret values are never printed or stored. Only the rule, path, line and a fingerprint are.
- Paths under tests, fixtures and examples are downgraded one severity level.
- A line that contains `contribsutra-ignore` is skipped by the secret scan.
- Suppress a finding with `.contribsutra-intel-ignore.json` in the scanned root. Each entry needs a `fingerprint`, a `reason` of 10 to 300 characters and an `expires` date. An expired entry produces `IGNORE_EXPIRED`. Suppressed findings stay listed.

## The intel bundle

Advisory, known-exploited and lifecycle data come from a dated, sealed bundle (`packages/intel/data/bundle.json`). The seal is SHA-256 over canonical JSON (RFC 8785). A bundle can also carry an Ed25519 signature that `bundle-info --public-key` and `update --public-key` check.

- A bundle older than 30 days produces an `INTEL_STALE` finding. Run `intel update`.
- The bundle shipped with the package has coverage `seed`: 23 hand-curated advisories and 65 lifecycle rows. It is not exhaustive and was not verified against OSV. A clean result from a seed bundle is never shown as "safe".
- `intel build` merges OSV, CISA KEV and endoflife.date files you downloaded yourself. `intel sign-bundle` signs the result with your key. There is no hosted, signed feed run by this project yet.
- EPSS scores are not in the seed bundle.
- `intel update` accepts a local file or an https URL (loopback http is allowed for tests). It refuses redirects, credentials in the URL and bodies over 32 MiB, and it checks the seal before saving. It runs only when you run it. The other opt-in network command is read-only `github-fetch`. Offline stays the default.

## Reports

`scan`, `diff`, `history` and `brief` write a sealed `contribsutra.intel` report as JSON, Markdown and HTML (`schemas/intel.schema.json`). `sbom` writes CycloneDX 1.5. The bundle format is `schemas/intel-bundle.schema.json`.

`brief` compares a report with the previous one and lists what is new, fixed and unchanged. `brief --watch --interval 300 --max-runs 12` repeats that on a timer. This is a polling loop in your terminal, not a background service.

## Limits

- Matching uses the lockfile versions. A package that is not in a lockfile is not checked.
- The secret scan is a pattern and entropy check. It finds many, not all. A match does not prove a key is live.
- IaC and CI rules cover common mistakes, not every misconfiguration.
- `history` reads at most `--max-commits` commits and the added lines only.
- Findings in tests and fixtures are downgraded, not removed.
- `disclose` writes a private-report draft. It never contacts anyone and never contains the secret.
- Not run on macOS. Results on other operating systems are whatever the CI matrix shows.

## For agents

Use `--json` for machine-readable output and `contribsutra serve --report FILE` for the existing read-only localhost endpoint. There is no separate MCP server.
