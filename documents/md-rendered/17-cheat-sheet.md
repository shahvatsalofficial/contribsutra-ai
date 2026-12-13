# Cheat sheet

> One page of commands. Print this page from the browser if you want a PDF. There is no separate PDF file in the repository.

For someone who already knows the idea. Chapters stay in English. `docs/i18n/ui.json` holds navigation labels in Hindi, Spanish, Portuguese, and Chinese. It is not a translation of these chapters.

## Commands

| Command | Does | Does not |
|---|---|---|
| `scan --root DIR --out DIR` | Map files, hashes, policy signals | Run scripts or call GitHub |
| `doctor --root DIR` | Compare declared tools with installed versions | Install anything |
| `issues --issues FILE` | Rank an offline snapshot and decline risky issues | Read live GitHub |
| `plan --root DIR --issues FILE --issue N` | Write six learning steps | Write your patch |
| `pr-check --root DIR --issue N` | Separate verified from claimed | Open a pull request |
| `audit --out DIR` | Self-assessment plus SARIF, JUnit, findings CycloneDX | Certify the repository |
| `audit --out DIR --compare OLD.json` | List finding ids that changed | Change the report seal |
| `intel scan --root DIR` | Match the local tree to the intel bundle | Prove the tree is safe |
| `intel update` | Download one sealed bundle, only when you run it | Run by itself |
| `github-fetch` | Read-only GitHub REST, only with your token | Write to GitHub |
| `run-tests` | Run one command you approved | Count a Docker-less run as a sandbox |
| `install-skills --ide cursor --project .` | Copy skill files and check hashes | Prove the IDE activated them |

Exit codes: `0` ok, `1` gaps or a failed check, `2` bad usage.

## Words in one line

Verified means the tool saw it. Inferred means a heuristic. Not run means do not treat it as done. A SHA-256 seal is not a signature. Gold is not claimed.
