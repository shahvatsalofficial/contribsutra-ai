---
name: clean-tree
description: Delete scratch files after use so the ContribSutra repository stays free of leftovers. Use when creating a file, finishing a task, cleaning the tree, or before any commit. Claude Code, Cursor, Antigravity, Gemini CLI, and Kiro.
license: Apache-2.0
metadata:
  author: Vatsal Shah
  project: ContribSutra AI
---

# Clean tree

The rule lives in `AGENTS.md` under "Clean tree". If this skill and that section disagree, `AGENTS.md` wins. Do not copy this skill into another folder.

## Do this before you stop

1. List every file this session created.
2. Delete a file when the task that needed it is finished and the file is not part of the product. Scratch scripts, one-off exports, downloaded pages, logs, duplicate reports, and a second copy of a rule or logo are deleted in the same session.
3. Keep a file only when it is source, a test, a schema, a fixture, a document the site builds from, or output that `npm run proof`, `npm run demo`, `npm run audit`, or `npm run docs:build` owns.
4. `steering/` stays local. It is gitignored. Do not commit it and do not paste it into the public tree or into ClickUp.
5. Run `git status`. Every new path is either required or already deleted. Name the deleted paths in the session note.
6. Do not add a 26th folder under `skills/`. That directory is the product pack. Tests require exactly 25.
