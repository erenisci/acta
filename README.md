<div align="center">

<img src=".claude-plugin/icon.png" width="96" height="96" alt="">

# acta

**Project memory for Claude Code.**

Claude knows what was decided, opens only the documents it needs,<br>
and keeps everything your agents produce in one place.

[![test](https://github.com/erenisci/acta/actions/workflows/test.yml/badge.svg)](https://github.com/erenisci/acta/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)

</div>

---

A new session has forgotten why you chose Postgres. It rebuilds the feature you took out last month. And if you work with several agents, their findings are scattered over chats that nobody can open again.

acta gives a project a memory in plain Markdown files, inside your repository.

## Install

In Claude Code:

```
/plugin marketplace add erenisci/acta
/plugin install acta@acta
```

Start a new session, then type `/acta:start` in your project. Needs [Node.js](https://nodejs.org) 18 or newer.

## Four commands

| Command | When | What happens |
| - | - | - |
| `/acta:start` | once | Sets up the memory, for a new project or from existing code |
| `/acta:job` | before you hand work to agents | Opens a folder with a brief, and closes it with a result |
| `/acta:sync` | after finished work | Brings the documents it affects up to date |
| `/acta:check` | whenever you doubt them | Compares documents with the code. Changes nothing. |

You rarely have to type them. Claude calls them when they fit.

## What it looks like

```text
CLAUDE.md                     eight short rules, loaded in every session
docs/
├─ index.md                   one line for each document, generated
├─ status.md                  now, next, blocked, known faults
├─ product.md                 what it is, and what it will not be
├─ architecture.md            the parts, and how they talk
├─ specs/chat.md              how one feature behaves
├─ decisions/0001-godot.md    one decision, why, and what was not chosen
└─ research/room-tone.md      findings that later work builds on
work/                         the workshop, not in git
├─ 2026-12-25-login-screen/
│  ├─ brief.md                what was asked, what is settled
│  ├─ researcher.md           notes of one agent
│  ├─ review-1.md             each review round
│  └─ result.md               what was made, and where it is
└─ log/
   ├─ 2026-12.md              one line for each finished agent
   └─ 2026-12/                their full reports
```

Documents appear when there is something to write. The complete rules are in [`format/layout.md`](format/layout.md).

## Why it stays small

Long instruction files do not help. In [one study](https://arxiv.org/abs/2602.11988), generated context files raised the cost by more than 20% without making agents more successful. So acta loads as little as possible, and one level leads to the next:

```mermaid
flowchart LR
    A["CLAUDE.md<br/>always"] --> B["docs/index.md<br/>before a change"]
    B --> C["the one or two<br/>documents that match"]
    D["work/"] -. "/acta:sync moves<br/>what must last" .-> C
```

Measured on a real project with 45 documents, first made with acta 0.4 (1 token counted as 4 characters):

| | Tokens |
| - | -: |
| All documents | 90,700 |
| The index | 1,900 |
| The block in `CLAUDE.md`, 0.4 | 771 |
| The block in `CLAUDE.md`, 1.1 | 232 |

Whatever a script can do is done by a script: building the index, numbering decisions, finding dead links, writing the agent log.

## Working with agents

An agent does not see your conversation, and it does not see other agents. With acta they hand work to each other through the job folder: the brief says what to do, notes carry the findings, reviews say what is missing.

The log needs no agent to remember it. When one finishes, a hook saves its report under `work/log/`, also from an agent in its own git worktree. The search agents built into Claude Code, such as `Explore`, are left out. Known kinds of access keys and passwords are taken out first, but no such filter is complete. The log is a file on your computer. acta sends nothing anywhere.

Git ignores everything in `work/` except `work/.gitignore`. Commit that file, so that the notes stay private in every clone. To share them, delete it. In a project of somebody else, `/acta:check` tells you if the notes are shared.

## What stays private

Documents that git ignores stay out of `docs/index.md`, so nothing of them reaches the repository. `/acta:check` names them for you.

## Next to Claude's own memory

Claude Code also keeps [notes of its own](https://code.claude.com/docs/en/memory#auto-memory), on your computer and outside the project. They are good for how you like to work. What the project decided belongs in `docs/`, where git keeps it and other people and agents can read it.

## What it does not do

- It does not make Claude obey. Rules in `CLAUDE.md` are advice. If something must never happen, use a [hook](https://code.claude.com/docs/en/hooks) or a permission rule.
- It does not know whether a document is true. `/acta:check` compares, you decide.
- It does not design, review code, or give legal advice.

## Coming from 0.x

Type `/acta:start`. It finds the old files, keeps your documents where they are, and asks before anything is deleted.

| Before | Now |
| - | - |
| `init`, `build`, `adopt` | `start` |
| `track` | `sync` |
| `audit` | `check` |
| `design`, `design-prompt`, `preview`, `business`, `legal`, `legal-brief` | removed |

To stay on the old version, use [commit `6101769`](https://github.com/erenisci/acta/tree/61017695c5a3c11210960fb05e0ed7b330402dce).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

Reading a catalogue before a change and updating it afterwards, and keeping a record of removed features, are ideas acta shares with [source-of-truth](https://github.com/ngocquang/source-of-truth).

## License

[MIT](LICENSE)
