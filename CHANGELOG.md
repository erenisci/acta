# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-29

Run `/acta:start` or `acta init` once in projects made with 1.0: the block in `CLAUDE.md` has two new rules.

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

See the [commit history](https://github.com/erenisci/acta/commits/main).

[1.1.0]: https://github.com/erenisci/acta/releases/tag/v1.1.0
[1.0.0]: https://github.com/erenisci/acta/releases/tag/v1.0.0
