# Known issues and limits

These limits are current for 0.6.4. They are not a security review.

- OpenSSF gold is not earned. The Best Practices badge is in progress. Scorecard is not 10.
- The default commands do not open a network connection. `intel update`, `github-fetch`, and `--online` (including `projects --online`) do, and only when you run them. `projects` without `--online` reads the saved file only.
- The command line does not post to GitHub. The audit Action posts one comment only when `comment` is true. It edits a comment it can see in the first 200 issue comments. A read-only token, including a fork pull request, writes the job summary instead. shahvatsal.com was not updated.
- `maintainer lint` does not invent a contributor list. `maintainer templates` writes a local label list and does not create those labels on GitHub. OpenSSF gold is still not earned.
- The reusable workflow does not call the network. `examples/weekly-track.yml` updates one issue only after you copy it. It is not enabled in this repository. shahvatsal.com was not updated.
- The saved project list is not the full Up-For-Grabs directory. The GitHub contents API returned 1000 names. Six of the eight sampled files had a GitHub repository URL on 2026-12-16. goodfirstissue.dev and CodeTriage had no JSON document, so they are absent. Stars are shown and are not part of the score.
- A sealed report includes the host (Node, operating system, paths). `contribsutra repro` prints a smaller hash that leaves those fields out. Two machines still will not share the full seal.
- Windows and Linux CI both run the tests. macOS is a manual workflow and is not a required check.
- The 25 skills declare read-only tools. No IDE host was started, so activation is not verified.
- `docs/proof-gallery.json` records one shallow-clone scan of 20 public repositories. Source was not copied into this repository. A `MISSING_*` id means the file was not at a supported default path. Issues, plans, and audits were not run on those repositories. There is no third-party security review and no paid bug bounty. OpenSSF gold is not earned.
- Node's permission mode on this runtime denies file reads and child processes unless `--allow-fs-read` and `--allow-child-process` are set. Node 24.15 has no `--allow-net`. A TCP connection was allowed under `--permission`. Network control remains the fetch allowlist.
- Reading 10000 one-byte files took 113631 ms on this Windows machine. That is not a 3 second result. The CI gate reads 1000 files and fails above 45 seconds. Heap use on the 1000-file run stayed under 200 MB.
- `docs/repro-golden.txt` is the repro hash of `fixtures/demo-repo` on Windows. Ubuntu CI checks the same file. macOS was not run. The full seal still includes host fields.
- A Windows executable was built with Node's single-executable tool. It printed `0.6.0` and scanned the demo fixture. Logos, schemas, and skills are in a `payload` folder beside the executable, so it is not one file. It is not Authenticode signed. SHA-256 of that local executable: `6922afe4eb912a633f1ba449681b51f28e0ea0dfe94454d0024302657209a612`. A machine with Node uninstalled was not tested. Linux is the manual `sea.yml` workflow. macOS was not built.
- `docs/i18n/ui.json` is navigation labels. Chapters and finding sentences stay English. The report shell can be English or Spanish. CLI verdict words also exist in Hindi, Portuguese, Chinese, and Arabic.
- axe reported no violations on one sample report in a DOM without a canvas, on this machine. Color contrast was not fully checked. The package keeps a single devDependency, `fast-check`, so CI skips the axe test. A screen reader was not used. `--plain` prints the same words without colour.
