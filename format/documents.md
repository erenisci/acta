# Which document holds what

Start with the first group. Add one from the second only when you have content for it now. If a small thing fits into an existing document, put it there.

| Document | Holds | Start it when |
| - | - | - |
| `status.md` | Now, next, blocked, known faults, open questions. A snapshot of at most 60 lines, not a diary. | always |
| `product.md` | What it is, for whom, what it must do, what it will not do | always |
| `architecture.md` | Parts, data flow, folders, main tools, commands to run and test | there is code, or it is about to start |
| `decisions/` | One file for each choice that is hard to undo | the first such choice |
| `specs/` | One file for each feature with rules somebody could get wrong | the first such feature |
| `research/` | Findings with sources | research was done |

| Document | Holds | Typical for |
| - | - | - |
| `api.md` | Endpoints, sign-in, errors | servers, libraries |
| `data.md` | Tables or files, and **personal data**: which, why, where it goes, how long it is kept | anything that stores data |
| `deploy.md` | Environments, names of variables, release, rollback, backup | anything that runs somewhere |
| `testing.md` | How to test, what must be tested by hand | larger projects |
| `security.md` | Who may do what, what is protected, known risks | accounts, payments, uploads |
| `game-design.md` | Core loop, rules, balance values, feeling to reach | games |
| `sound.md`, `art.md` | Style, sources and licences, list of assets | games, video |
| `model.md` | Data and its splits, baseline, measures, limits, versions | machine learning |
| `experiments.md` | One line for each run: change, settings, result | machine learning |
| `prompts.md` | Prompts in use, how they are tested | applications built on a language model |
| `hardware.md` | Board, pins, power, parts, flashing | embedded, IoT |
| `glossary.md` | Words with a special meaning here, fixed translations | several languages, special fields |

At the root of the project, because other tools look for them there: `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE`, `DESIGN.md` (colours, type and components). The index does not list them. `/acta:sync` keeps them true.

Prices, margins, contracts, legal drafts and personal data are often not meant for everybody who sees the repository. Ask before such a text goes into git. If it should not, put it in `docs/private/` and add that folder to `.gitignore`. acta leaves documents that git ignores out of the index.
