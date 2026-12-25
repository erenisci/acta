# Contributing

Ideas and faults are welcome as [issues](https://github.com/erenisci/acta/issues). For a larger change, open one first.

## How the parts fit together

| Path | What it is |
| - | - |
| `skills/<name>/SKILL.md` | What Claude does. Judgement belongs here. |
| `scripts/acta.mjs` | What a script can do reliably. No dependencies, Node 18 or newer. |
| `format/` | The layout and the templates. Skills and script both read them. |
| `hooks/hooks.json` | Calls the script when an agent finishes. |

## Before you open a pull request

```bash
node --test tests/acta.test.mjs
claude plugin validate .
```

To try your copy in a project: `claude --plugin-dir /path/to/acta`

## Rules for changes

- Every line in `format/templates/brain.md` is loaded in every session of every project. It needs a very good reason.
- A new document type needs a project that has content for it.
- If a script can do it, do not ask the model to do it.
- The script never deletes, and never writes over text that acta did not make.
- The name is written `acta`, also at the start of a sentence.
