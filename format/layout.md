# The layout

Four levels, from always loaded to never loaded. A level points to the next one, so nobody has to read more than the task needs.

```text
CLAUDE.md                     level 1, every session: a few rules and the way to the index
.claude/rules/<area>.md       level 1, only while matching files are open: "read docs/api.md first"
docs/
  index.md                    level 2: one line for each document. Generated.
  status.md                   level 2: now, next, blocked, known faults, open questions
  product.md                  level 3: what it is, for whom, what it will not be
  architecture.md             level 3: the parts, how they talk, where things live
  specs/<feature>.md          level 3: how one feature behaves, and how to check it
  decisions/0001-<name>.md    level 3: one decision, why, and what was not chosen
  research/<topic>.md         level 3: findings that later jobs build on
  <other>.md                  level 3: only with real content, see documents.md
work/                         level 4: the workshop. Not in git, not memory.
  2026-12-25-login-screen/    one folder for each job
    brief.md                  what was asked, what is settled, where to write
    <agent>.md                notes of one agent, named after it
    review-1.md               each review round
    result.md                 what was made, where it is, what nobody checked
  log/
    2026-12.md                one line for each finished agent. Written by a hook.
    2026-12/                  the full reports behind those lines
```

## Rules

1. **One fact, one place.** Other documents link to it.
2. **No empty documents.** A document starts when there is something to write. What is unknown is a line under "Open questions" in `status.md`.
3. **Each document starts with a `summary` line** that says what it answers and when to open it. The index is made of these lines. Use the words somebody would search for.
4. **Documents show how things are now.** Replace old text. History is in git, in decisions, and in the changelog.
5. **Decisions stay.** To change one, write a new one and set the old one to `superseded by 0007`.
6. **Removed features keep their spec** with `status: removed` and the reason, so that nobody builds them again or wonders where they went.
7. **Products do not live in `work/`.** Code, pictures, sounds and texts go where the project keeps them. The job only says where.
8. **What must outlive a job moves to `docs/`** at the next sync. After that, `work/` can be deleted without losing knowledge.
9. **No secrets** in either folder. Name a variable, never its value.
10. **File names** are lowercase English with hyphens. The content is in the language of the project.
