# Five-minute tutorials

> Three short paths with commands you can run. Each one tells you what the command does not prove.

For a first-time reader on a phone. The recorded transcripts for this repository live in `docs/proof/`. Those files are the real output of a recorded run, not a mock-up.

## Tutorial 1. See the version

```bash
npx contribsutra-ai --version
```

You should see a version and exit code 0. That proves the package ran. It does not prove an IDE loaded a skill.

## Tutorial 2. Read one repository

Clone a project you are allowed to read, then:

```bash
npx contribsutra-ai scan --root ./the-repo --out ./reports/scan
npx contribsutra-ai doctor --root ./the-repo
```

The output folder must be outside `the-repo`. Scan does not run the repository's scripts. Doctor prints tool versions it observed.

## Tutorial 3. Audit this tool, then compare

```bash
npx contribsutra-ai audit --out ./contribsutra-audit
npx contribsutra-ai audit --out ./contribsutra-audit-2 --compare ./contribsutra-audit/audit-report.json
```

Open `audit-report.html`. The verdict is a self-assessment, not a certification and not OpenSSF gold. `audit-findings.cdx.json` lists audit findings. It is not a dependency SBOM. `intel sbom` is the dependency SBOM.

The second command writes `audit-compare.md` with finding ids that appeared or disappeared. A match is not an approval.
