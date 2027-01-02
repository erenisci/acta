<img src=".claude-plugin/icon.png" width="72" height="72" alt="">

# acta

Persistent project memory for Claude Code, kept as Markdown files in your own repository.

[![tests on Linux and Windows](https://github.com/erenisci/acta/actions/workflows/test.yml/badge.svg)](https://github.com/erenisci/acta/actions/workflows/test.yml)

A new session may not know why you chose Postgres, or that you took a feature out last month on purpose. acta is a plugin that writes such things down: what was decided and why, how each feature behaves, what is in progress, and what your agents reported.

Before Claude changes something, acta has it read an index with one line for each document, and open only those that match. Two lines from [a real one](https://github.com/erenisci/agent-kit/blob/d799587/docs/index.md):

> - [One reviewer instead of four](https://github.com/erenisci/agent-kit/blob/d799587/docs/decisions/0002-one-reviewer.md): One reviewer for every kind of work instead of four, because separate ones were not proved to find more.
> - [The scanner is a tool of `security`](https://github.com/erenisci/agent-kit/blob/d799587/docs/decisions/0003-scanner-inside-security.md): The web scanner is a tool of security, not an agent, because it works only for web pages.

## Install

You need [Node.js](https://nodejs.org) 18 or newer. In Claude Code:

```
/plugin marketplace add erenisci/acta
/plugin install acta@acta
```

Start a new session in your project and type `/acta:start`. It reads what is there, asks you a few questions at most, and writes the first documents. It also adds eight short rules to your `CLAUDE.md`, or to `AGENTS.md` if you have only that one. Documents you already have stay where they are and get one line at the top, a summary for the index. Nothing is committed.

To update, run `claude plugin update acta@acta` in a terminal. If the [changelog](CHANGELOG.md) says that the rules changed, type `/acta:start` once more in your projects.

## Four commands

| Command | When | What it does |
| - | - | - |
| `/acta:start` | once in a project | Sets up the memory, for a new project or from existing code |
| `/acta:sync` | after finished work | Brings the documents that the work touched up to date |
| `/acta:check` | when you doubt them | Compares the documents with the code and with each other. Changes nothing. |
| `/acta:job` | before work for agents | Opens a folder with a brief, and closes it with a result |

Claude can also call them by itself when they fit.

## If you work with Claude alone

`/acta:start` once and `/acta:sync` after finished work are enough. You get documents that you can read, correct and review like code:

```text
docs/
├─ index.md         one line for each document, generated
├─ status.md        now, next, blocked, known faults, open questions
├─ product.md       what it is, and what it will not be
├─ architecture.md  the parts, and how they talk
├─ specs/           how each feature behaves, also those removed on purpose
├─ decisions/       one file for each decision: why, and what was not chosen
└─ research/        findings that later work builds on
```

A document starts when there is something to write, so a small project can do with three. All rules stand in [`format/layout.md`](format/layout.md).

There is also a folder `work/`. Claude starts agents by itself too, and their reports are kept there.

## If you work with many agents

An agent sees neither your conversation nor the work of the others. With acta they hand work over in files:

```text
work/
├─ 2026-12-25-login-screen/
│  ├─ brief.md      what was asked, what is settled, when it is done
│  ├─ researcher.md notes of one agent, for the next one
│  ├─ review-1.md   each round of review
│  └─ result.md     what was made, and what nobody checked
└─ log/             the final report of every agent, and a list of them
```

The log needs no agent to remember it. When one finishes, a hook saves its report, also if it worked in its own git worktree. Built-in helpers such as `Explore` and `Plan` are left out. What must outlive a job is moved to `docs/` by `/acta:sync`.

## What it costs

| Loaded | Tokens |
| - | -: |
| In every session: the rules in `CLAUDE.md` | 260 |
| In every session: the descriptions of the four commands | 250 |
| Before a change: the index of [agent-kit](https://github.com/erenisci/agent-kit/tree/d799587/docs), 25 documents | 1,340 |
| For comparison: all 25 documents | 15,900 |

The second line is the estimate of `claude plugin details acta`. The others count 4 characters as one token. A command costs more when it runs, because it reads your documents and code.

Building the index, numbering decisions, finding dead links and writing the log is the work of a script, not of the model.

## What stays private

- acta makes no network connection. It writes files into your project, and only in projects that have acta, also if somebody else set it up.
- Git ignores everything in `work/` except `work/.gitignore`. Commit that file, so that this is true in every clone. To share the notes, delete it.
- Known kinds of keys and passwords are taken out of the log. No such filter is complete.
- Documents that git ignores are not quoted in the index.

## What it does not do

- It does not make Claude obey. Rules in `CLAUDE.md` are advice. If something must never happen, use a [hook](https://code.claude.com/docs/en/hooks) or a permission rule.
- It does not know whether a document is true. `/acta:check` compares, you decide.
- It is not proved to make Claude's work better. Nobody has measured that for acta. [One study](https://arxiv.org/abs/2602.11988) found that context files in general raised the cost by over 20% and did not help agents to solve more tasks. That is why acta loads so little by itself.
- It does not replace [Claude's own memory](https://code.claude.com/docs/en/memory#auto-memory), which lies on your computer, outside the project. That is a good place for how you like to work. What the project decided belongs in `docs/`, where git keeps it and others can read it.

## Remove it

Run `claude plugin uninstall acta@acta` and delete the part between the two `acta:index` comments in `CLAUDE.md`. The documents are ordinary Markdown and stay yours.

## Help, and how to help

Something is wrong or unclear: [open an issue](https://github.com/erenisci/acta/issues). A security hole: [report it in private](.github/SECURITY.md). To change something: [CONTRIBUTING.md](CONTRIBUTING.md).

Projects made with acta 0.x: type `/acta:start`, it asks before anything is deleted. [What changed](CHANGELOG.md#100---2026-12-25).

acta shares two ideas with [source-of-truth](https://github.com/ngocquang/source-of-truth): reading a catalogue before a change and updating it afterwards, and keeping a record of removed features.

## License

[MIT](LICENSE)
