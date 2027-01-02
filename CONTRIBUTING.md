# Contributing

Useful here: faults with the steps to repeat them, documents that `/acta:start` or `/acta:sync` got wrong, and sentences in the guides that you had to read twice. For a larger change, [open an issue](https://github.com/erenisci/acta/issues) first.

Not wanted: commands that are not about memory. Design, legal and business commands were [taken out in 1.0](CHANGELOG.md#100---2026-12-25).

## How the parts fit together

| Path | What it is |
| - | - |
| `skills/<name>/SKILL.md` | What Claude does. Judgement belongs here. |
| `scripts/acta.mjs` | What a script can do reliably. No dependencies, Node 18 or newer. |
| `format/` | The layout and the templates. Skills and script both read them. |
| `hooks/hooks.json` | Calls the script when an agent finishes. |

## Try your copy

```bash
git clone https://github.com/erenisci/acta.git
cd acta
node --test tests/acta.test.mjs
claude plugin validate .
```

Then start Claude Code in another project with `claude --plugin-dir /path/to/acta`. That loads your copy for this session only.

You can also add the folder as a marketplace. Claude Code then reads acta straight from it, and if the folder is moved or renamed, acta stops loading. `claude plugin list` shows it as "failed to load". For daily use, install from GitHub as the README says: that makes a copy of its own.

## Rules for changes

- A fault gets a test that fails without the fix.
- Every line in `format/templates/brain.md` is loaded in every session of every project. It needs a very good reason.
- A new document type needs a project that has content for it.
- If a script can do it, do not ask the model to do it.
- The script deletes none of the person's files, and never writes over text that acta did not make.
- The name is written `acta`, also at the start of a sentence.

Each pull request is tested on Linux, Windows and macOS with Node 18 and 24. macOS runs apart from the others, because GitHub sometimes has no free machine for it and cancels the run after 15 minutes. That is not your fault.
