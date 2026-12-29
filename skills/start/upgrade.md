# From acta 0.x to 1.0

The old version made many documents, kept a registry in `.claude/acta.md` and a scratchpad in `SCRATCH.md`. The new one needs none of that. Old documents keep working where they are, so nothing has to move.

1. The project must be in git with nothing uncommitted. If not, say so and wait.
2. If the root `CLAUDE.md` holds the old block, `acta init` replaces everything in it. **Save the rules first:** move each line that is not about the old documents or commands out of the block, below it, word for word. Such as rules on licences, secrets or the code, and from the old standard text "never auto-commit; leave pushing to me" and "talk to me in the language I use". Then run `acta init`. The language is in the registry. Tell the person which rules you moved.
3. Move the notes of `SCRATCH.md` into `docs/status.md`. Merge `docs/progress.md` into it, short.
4. Run `acta check`. It names documents that are mostly empty or have no `summary`.
5. Add a `summary` line to each document that is worth keeping.
6. Show one list of what could go: empty documents, texts that repeat the code or general advice, `docs/README.md`, `.claude/acta.md`, `SCRATCH.md`. **Delete only what the person approves.** Keep every decision.
7. `docs/design/`, `docs/business/` and `docs/legal/` belong to the person. They get a summary line and stay. Some of them may be ignored by git. Those stay private: acta leaves them out of the index, and `acta check` names them. Say so. If prices or legal texts are in git and the repository is public, say that too.
8. Remove the block between `acta:gitignore:start` and `acta:gitignore:end` only if the person wants those folders in git.
9. Run `acta index --synced` and `acta check`.

| Before | Now |
| - | - |
| `/acta:init`, `/acta:build`, `/acta:adopt` | `/acta:start` |
| `/acta:track` | `/acta:sync` |
| `/acta:audit` | `/acta:check` |
| `/acta:design`, `design-prompt`, `preview`, `legal`, `legal-brief`, `business` | removed |
