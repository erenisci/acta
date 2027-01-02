# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [Semantic Versioning](https://semver.org/).

## [1.1.1] - 2027-01-02

Type `/acta:start` once in your projects: the block in `CLAUDE.md` has a new sentence.

### Fixed

- The report of an agent was lost if Claude stood in a folder outside the project when it started the agent. It now goes to the project the session was opened in.
- The log no longer holds the answers of `web-fetch`, a helper built into Claude Code.
- `/acta:start` in a project that already has acta 1.x only renews the rules and the index. Before, its guide had no case for that.
- `check` names commands that you can type, not those of the script.
- `check` no longer asks for a summary line in documents that git ignores.

### Security

- `/acta:sync` no longer allows `git log`, `git diff` and `git status` by itself. With `--output` they can write a file anywhere.
- The script works only on the project you stand in, `--root` is gone. `init` takes only a short name as the language, because it ends up in `CLAUDE.md`.
- On a computer with several accounts, the hook skips a project that belongs to somebody else, unless the session was opened in it.

### Added

- The block in `CLAUDE.md` asks Claude to tell you when the acta commands are missing. If acta was added from a folder on your computer and that folder was moved, Claude Code no longer loads it, and no report is saved.
- A [security policy](.github/SECURITY.md) that says how to report a hole in private.

## [1.1.0] - 2026-12-29

Type `/acta:start` once in projects made with 1.0: the block in `CLAUDE.md` has two new rules.

### Fixed

- `init` could delete your own text in `CLAUDE.md` if a marker of the acta block was missing. It now stops and changes nothing.
- `docs/index.md` could quote documents that git ignores. They now stay out of the index.
- The log also held texts from helpers of Claude Code itself, such as suggested prompts and summaries of the conversation. Only agents are logged now.
- In auto mode the log could hold the last words of an agent instead of its report.
- Reports of agents in a git worktree now go to the log of the main folder.
- Two reports in the same second no longer overwrite each other.
- `init --work` no longer takes over a folder that belongs to somebody else.
- `check` handles file names with spaces and links in indented code, and finds dead links in `[name]: file` and in `<img>` and `<a>`.
- `check` no longer takes an empty `result.md` for a closed job.

### Security

- The hook wrote outside the project if `work:` in `docs/index.md` or a link in the work folder said so. A repository of somebody else could use this to place text where Claude reads it in every project. If you use 1.0.0, please update.
- git runs no commands from the settings of a repository when acta calls it, and on Windows no `git.exe` that lies in the project.
- acta no longer writes through a link in the project that leads out of it, also not for `docs/` or `CLAUDE.md`.
- The index no longer follows symbolic links to files, which could quote a file outside the project.
- A crafted settings line can no longer keep the hook busy until its time limit.

### Added

- `check` tells you if git does not ignore the work folder.
- "Known faults" in `docs/status.md`, for what you notice but do not fix now.
- `/acta:sync` also brings `CHANGELOG.md`, `README.md` and `DESIGN.md` up to date.
- `/acta:check` compares the documents with each other, not only with the code.
- `check` reports a block in `AGENTS.md` that Claude Code does not read because of a `CLAUDE.md`.
- More kinds of keys, tokens and passwords are taken out of the log.
- `/acta:start` asks before prices, contracts, legal drafts or personal data go into git.

## [1.0.0] - 2026-12-25

acta does one thing now: it is the memory of a project. The name is written in lowercase everywhere.

### Added

- A place for the work of agents: `work/`, with one folder for each job and `/acta:job` to open and close it.
- An agent log that costs no tokens. A hook saves the final report of each agent and adds one line to a monthly list.
- `docs/index.md`, one generated line for each document, so that Claude opens only what it needs.
- `scripts/acta.mjs`, a tool without dependencies that builds the index, numbers decisions, opens jobs and finds dead links, empty documents and forgotten jobs. It has tests.
- Specs with the status `removed`, so that a feature taken out on purpose is not built again.
- Support for projects that use `AGENTS.md`.
- Upgrade path for projects made with 0.x. Nothing has to be moved.

### Changed

- `/acta:init`, `/acta:build` and `/acta:adopt` became `/acta:start`.
- `/acta:track` became `/acta:sync`, and `/acta:audit` became `/acta:check`.
- The block in `CLAUDE.md` holds six rules instead of a role description and a list of links.
- A document starts when there is something to write. No more sets of prepared documents with `TBD` in them.

### Removed

- The design, design-prompt, preview, business, legal and legal-brief skills. They were not about memory.
- The catalogue of 161 document types, the brief file, the registry in `.claude/acta.md` and `SCRATCH.md`.

## 0.4.0 and earlier

See the [commit history](https://github.com/erenisci/acta/commits/main). To stay on the last version before 1.0, use [commit `6101769`](https://github.com/erenisci/acta/tree/61017695c5a3c11210960fb05e0ed7b330402dce).

[1.1.1]: https://github.com/erenisci/acta/releases/tag/v1.1.1
[1.1.0]: https://github.com/erenisci/acta/releases/tag/v1.1.0
[1.0.0]: https://github.com/erenisci/acta/releases/tag/v1.0.0
