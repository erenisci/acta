# Security

Please report a hole in private, not in an issue: [report a vulnerability](https://github.com/erenisci/acta/security/advisories/new). Only the newest release is looked after.

## What counts

- acta writes outside the project, for example through a link or a setting in a repository that somebody else made.
- It runs a command or a program that a repository brings along.
- A document that git ignores is quoted in `docs/index.md`.
- Text in a repository brings one of the four commands to send data away or to go around your yes.

A kind of key that the log does not recognise is an ordinary fault. Open an issue and describe its form, never a real key. A hole in Claude Code itself belongs to [Anthropic](https://code.claude.com/docs/en/security).

## What acta does on your computer

- A hook runs `scripts/acta.mjs` with Node when an agent finishes. It looks for a project with acta, and without one it does nothing.
- The script starts one other program, `git`, and makes no network connection.
- It writes to `docs/`, to the work folder, and to `CLAUDE.md` or `AGENTS.md` of that project.
- The four commands are instructions for Claude. They allow Claude to run that script without asking, and `/acta:sync` also `git log`, `git diff` and `git status`. Everything else follows your own permissions.
