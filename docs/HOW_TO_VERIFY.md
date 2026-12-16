# How to verify a release

You do not have to trust the author.

1. Read the git tag. `v0.6.3` must point at the commit named in the GitHub release.
2. Check `package.json` `version` on that commit. The release workflow refuses a tag that does not match.
3. Install from npm and compare `npm view contribsutra-ai@0.6.3 gitHead` with that commit.
4. The publish job uses `npm publish --provenance`. The registry page for the version links a SLSA provenance attestation. Confirm the subject name is `contribsutra-ai` and the source repository is `shahvatsalofficial/contribsutra-ai`.
5. `contribsutra verify-install` prints the version inside the installed package and does not contact the network. Add `--online` when you want the registry document for that exact version: it reports whether a provenance attestation URL is present and prints the registry integrity. It does not download the tarball.
6. Reports you generate are sealed with RFC 8785 and SHA-256. `contribsutra verify --report FILE` checks that seal. It does not prove who ran the tool.

This guide is not a third-party review.
