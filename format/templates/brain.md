## Project memory

- `docs/index.md` lists every document in one line. Before you change something, read the index and open only the documents that match.
- Decisions in force are settled. Ask before you go against one, then record the new one.
- Where a document and the code disagree about how things are done, follow the code and name the difference in your answer. Do not rewrite working code to match a document.
- `{{work}}/` is the workshop: one folder per job, plus the agent log. Open it only when a job sends you there. An agent with a job writes its notes into that job's folder, and finished work where the project keeps such things.
- A fault you notice but do not fix now goes under "Known faults" in `docs/status.md`.
- Decisions and status belong in `docs/`, not in your own memory.
- After a finished piece of work, run `/acta:sync`. If the acta commands are missing in the main conversation, tell the person: the plugin is not loaded (`claude plugin list` shows why), and no agent report is being saved.
- Write documents in {{language}}.
