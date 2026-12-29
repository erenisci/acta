---
name: sync
description: Bring the project's documents up to date after finished work. Use after a feature, a fix that changed behaviour, a decision or a closed job, and before a release.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" *), Bash(git log *), Bash(git diff *), Bash(git status *)
---

# Sync

The documents show how things are now, in as few words as possible. The tool is `node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs"`, called `acta` below.

1. **What changed?** Read `docs/index.md`. Its `synced` line names the commit of the last sync: look at `git log` and `git diff --stat` from there, and at uncommitted work. Without git, use this conversation. Read closed jobs in the work folder whose `result.md` has no line `Synced:`. It has a part "For the memory". Jobs closed before the last sync need no second look.
2. **Which documents?** Pick from the index only those the change touches, and from the root of the project those in step 3. Open those, and no others.
3. **Update them in place.** Replace what is no longer true. Cut what the code shows by itself. Do not add a history.
   - Behaviour of a feature: its spec. Built: `status: built`. Taken out: `status: removed` and why.
   - A choice that is hard to undo: `acta decision <name>`, fill it, set `status: accepted` only if the person made or approved the choice. An older one it replaces gets `superseded by <number>`.
   - New or changed personal data, a new outside service: `docs/data.md`. Tell the person, because texts such as a privacy notice may need a change.
   - Something a user notices: a line under "Unreleased" in `CHANGELOG.md`, `README.md` where it is no longer true, `DESIGN.md` if the look changed. Only files that exist. Before a release, compare the README with what the project does now.
   - Something with no home yet: `${CLAUDE_PLUGIN_ROOT}/format/documents.md` says where it goes.
4. **Rewrite `docs/status.md`** as it is today: now, next, blocked, known faults, open questions. Known faults are what was noticed in this work and not fixed. Take out what is fixed.
5. **Check the summaries** of the documents you changed. Do they still say what is inside?
6. Run `acta index --synced`, then `acta check`. Fix the errors, and the warnings in files you touched. Add `Synced: <date>` at the end of each `result.md` you used.
7. Tell the person which documents changed and why, in a few lines. Name contradictions between documents and code instead of settling them yourself. Do not commit unless asked.

If nothing changed that a document mentions, say so and change nothing.
