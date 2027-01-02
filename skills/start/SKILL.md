---
name: start
description: Set up acta project memory in a new project, in one that already has code, or renew it after an update of acta. Use when a project has no docs/index.md from acta, or acta:check says that the rules are from another version.
argument-hint: "[what the project is]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" *)
---

# Start

Give the project a memory that stays small. Read `${CLAUDE_PLUGIN_ROOT}/format/layout.md` and `${CLAUDE_PLUGIN_ROOT}/format/documents.md` first.

The tool is `node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs"`, called `acta` below. Without Node, create the same files by hand from `${CLAUDE_PLUGIN_ROOT}/format/templates/`.

## 1. See which case it is

- `docs/index.md` begins with `acta: 1`: it is **already set up**. Run `acta init`, which renews the rules in `CLAUDE.md` and the index and keeps every setting, then `acta check`. Say what changed and what `check` found. Write no documents, skip the steps below. Only if `.claude/acta.md` is still there, or the index lists nothing but `status.md`, an earlier start was not finished: say so and offer to go on.
- `.claude/acta.md` exists: an acta 0.x project. Follow `${CLAUDE_SKILL_DIR}/upgrade.md`.
- There is code or there are documents: **existing project**.
- Neither: **new project**.

## 2. Collect

**New project.** Use what the person already said in this conversation. Ask only what would change the first documents, all at once, at most three questions: who it is for, what it will not do, what is already decided. If they told you to decide yourself, decide and note it as an open question.

**Existing project.** Read, do not ask: manifests, folder structure, routes, schemas, `.env.example`, existing documents, recent history. Never open a real `.env`. Code shows how, not why: ask at most two questions about the why.

## 3. Write

1. Run `acta init --language <language of the person>`. If `work/` is taken, add `--work jobs`.
2. Write the documents of the first group in `documents.md` for which you have content, and from the second group only what this project needs now. Three good ones are better than ten thin ones.
3. Existing documents stay where they are. Give each one a `summary` line so that the index can use it. Change nothing else in them without asking. Prices, contracts, legal drafts and personal data: `documents.md` says what to ask first.
4. Record choices that are already made with `acta decision <name>`, then fill the file. Set `status: accepted` if the person made the choice. Leave `proposed` if you did, or if you only read it from the code and cannot tell.
5. If changes in one area need a document (an API, a schema, balance values), add a rule that brings it up by itself, at most five in all:

   ```markdown
   ---
   paths: ["src/api/**"]
   ---
   Read `docs/api.md` before you change these files.
   ```

   Save it as `.claude/rules/<area>.md`.
6. Leave the rest of `CLAUDE.md` alone. If it is long, name the parts that the code already shows and offer to cut them.

## 4. Finish

Run `acta index --synced`, then `acta check`, and fix what it reports. Tell the person in a few sentences which documents exist now, what you assumed, and what is open. Do not commit unless the person asked for it.
