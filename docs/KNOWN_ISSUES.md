# Known issues and limits

These limits are current for 0.6.0. They are not a security review.

- OpenSSF gold is not earned. The Best Practices badge is in progress. Scorecard is not 10.
- The default commands do not open a network connection. `intel update`, `github-fetch`, and `--online` do, and only when you run them.
- A sealed report includes the host (Node, operating system, paths). `contribsutra repro` prints a smaller hash that leaves those fields out. Two machines still will not share the full seal.
- Windows and Linux CI both run the tests. macOS is a manual workflow and is not a required check.
- The 25 skills declare read-only tools. No IDE host was started, so activation is not verified.
- Twenty well-known repositories were not scanned. There is no third-party security review and no paid bug bounty.
- Signed single-file binaries are not published. The distroless Dockerfile is a recipe. It was not built or run here.
- `docs/i18n/ui.json` is navigation labels. Chapters stay English. CLI verdict words exist in English, Hindi, Spanish, Portuguese, Chinese, and Arabic. That is not a full translation.
- A screen reader was not used. `--plain` prints the same words without colour.
