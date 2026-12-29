---
name: job
description: Open a job folder with a brief before handing work to one or more agents, or close it with a result. Use for work that needs an agent, a review, or more than one session. Not for small edits.
argument-hint: "[what the job is]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" *)
---

# Job

An agent sees neither this conversation nor the work of other agents. The job folder is how they hand work to each other.

## Open

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" job <short name>`. It prints the folder.
2. Fill `brief.md`: the request in the person's own words, the goal, what is settled and what was rejected, which documents to read, where to write, and when it is done. Take the documents from `docs/index.md`. Name them, do not copy them.

## Hand over

Give each agent the path of the folder and say:

> Read `<folder>/brief.md` first. Write your notes to `<folder>/<your name>.md`, and finished work to the place named in the brief. End with a short report: what you made, where it is, what you could not check.

- The next agent gets the path of the previous notes, not your retelling of them.
- An agent in its own git worktree does not see the job folder. Put the text of the brief into its prompt, and ask for its notes in the final report. The hook brings the report to the main folder.
- A reviewer writes `review-1.md`, then `review-2.md`. It gets the brief and the work, not your opinion.
- A hook saves every final report to the `log/` folder next to the jobs. Do not write reports down again. It leaves out the search agents built into Claude Code (`Explore`, `Plan`). If another agent has finished and nothing appeared there, the hook is not running: say so once, and add reports with `node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" log <agent> <report>`.

## Close

Write `result.md` from `${CLAUDE_PLUGIN_ROOT}/format/templates/result.md`. Then run `/acta:sync` if the job changed the project or settled something.

If the job was dropped, close it too, with one line on why.
