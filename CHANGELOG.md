# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-25

acta does one thing now: it is the memory of a project. The name is written in lowercase everywhere.

### Added

- A place for the work of agents: `work/`, with one folder for each job and `/acta:job` to open and close it.
- An agent log that costs no tokens. A hook saves the final report of every agent and adds one line to a monthly list.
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

[1.0.0]: https://github.com/erenisci/acta/releases/tag/v1.0.0
