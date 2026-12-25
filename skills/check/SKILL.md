---
name: check
description: Check whether the project's documents are still true - dead links, empty files, forgotten jobs, and statements that no longer match the code. Changes nothing. Not a security or code review.
argument-hint: "[document or area]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" check *), Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" check)
---

# Check

Read only. Report, do not repair.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/acta.mjs" check`. It finds dead links, an old index, empty or oversized documents, double numbers and jobs that were never closed. Do not check those things again by hand.
2. Compare statements with the code. With an area or a document given, do that one. Otherwise take the documents in this order: `status.md`, `architecture.md`, specs with `status: built`, then those whose files changed most since the last sync.
3. Test what can be tested: commands, paths, names of functions and variables, endpoints, default values, versions, limits. Open the file that proves or disproves each one. Compare names of environment variables with `.env.example` only, never with a real `.env`.
4. Look for decisions that the code no longer follows. That is either a mistake in the code or a decision that was never written down. You cannot know which: ask.

Report each finding in one line: document, what it says, what the code shows, with file and line. Sort by harm: first what would lead somebody to build the wrong thing. Say which documents you did not get to. End with one suggestion, usually `/acta:sync`.

No findings is a good result. Say what you compared.
