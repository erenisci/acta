import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { brainFile, check, findRoot, frontmatter, init, log, logFromHook, newDecision, newJob, slugify } from "../scripts/acta.mjs";

const TOOL = fileURLToPath(new URL("../scripts/acta.mjs", import.meta.url));
const NOW = new Date(2026, 11, 25, 14, 5, 9);

const project = () => fs.mkdtempSync(path.join(os.tmpdir(), "acta test "));
const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const get = (root, file) => fs.readFileSync(path.join(root, file), "utf8");
const run = (root, ...args) => spawnSync(process.execPath, [TOOL, ...args], { cwd: root, encoding: "utf8" });
const messages = (root) => check(root, NOW).map((f) => `${f.level} ${f.file}: ${f.message}`);

test("a new project gets the files and passes its own check", () => {
  const root = project();
  init(root, { language: "Turkish" });
  assert.match(get(root, "CLAUDE.md"), /Write documents in Turkish/);
  assert.match(get(root, "docs/index.md"), /\[Status\]\(status\.md\)/);
  assert.match(get(root, "work/.gitignore"), /^\*$/m);
  assert.deepEqual(messages(root), []);
});

test("running init again changes nothing", () => {
  const root = project();
  init(root, { language: "Turkish" });
  const before = ["CLAUDE.md", "docs/index.md", "docs/status.md"].map((f) => get(root, f));
  init(root);
  assert.deepEqual(["CLAUDE.md", "docs/index.md", "docs/status.md"].map((f) => get(root, f)), before);
});

test("text around the block survives, and an old block is replaced", () => {
  const root = project();
  put(root, "CLAUDE.md", "# Mine\r\n\r\nKeep me.\r\n\r\n<!-- acta:index:start -->\r\nold\r\n<!-- acta:index:end -->\r\n\r\nMe too.\r\n");
  init(root);
  const text = get(root, "CLAUDE.md");
  assert.match(text, /Keep me\./);
  assert.match(text, /Me too\./);
  assert.doesNotMatch(text, /\bold\b/);
  assert.doesNotMatch(text.replace(/\r\n/g, ""), /\n/, "line endings stay as they were");
  assert.equal(text.split("acta:index:start").length, 2);
});

test("a project with only AGENTS.md does not get a CLAUDE.md that would hide it", () => {
  const root = project();
  put(root, "AGENTS.md", "# Rules\n");
  init(root);
  assert.equal(path.basename(brainFile(root)), "AGENTS.md");
  assert.equal(fs.existsSync(path.join(root, "CLAUDE.md")), false);
});

test("folders that belong to somebody else are not touched", () => {
  const root = project();
  put(root, "work/mine.txt", "x");
  assert.throws(() => init(root), /not from acta/);
  assert.equal(fs.existsSync(path.join(root, "docs")), false);
  init(root, { work: "jobs" });
  assert.match(get(root, "CLAUDE.md"), /`jobs\/`/);
  assert.match(newJob(root, "First", NOW), /^jobs\//);
  assert.throws(() => init(project(), { work: "../out" }), /Not a folder name/);

  const other = project();
  put(other, "docs/index.md", "# My own index\n");
  assert.throws(() => init(other), /not from acta/);
  assert.equal(get(other, "docs/index.md"), "# My own index\n");
});

test("the index groups documents and leaves dead decisions out", () => {
  const root = project();
  init(root);
  put(root, "docs/decisions/0001-a.md", "---\nsummary: Use A\nstatus: superseded by 0002\n---\n\n# A\n\nText.\n");
  put(root, "docs/decisions/0002-b.md", "---\nsummary: Use B\nstatus: accepted\n---\n\n# B\n\nText.\n");
  put(root, "docs/decisions/0003-c.md", "---\nsummary: Maybe C\nstatus: proposed\n---\n\n# C\n\nText.\n");
  put(root, "docs/specs/chat.md", "---\nsummary: Chat, taken out because of abuse\nstatus: removed\n---\n\n# Chat\n\nText.\n");
  put(root, "docs/plain.md", "# Plain\n\n> A quote\n\n- a list\n  that goes on\n\nFirst paragraph is used\nwhen there is [no summary](../far/away.md).\n");
  assert.equal(run(root, "index").status, 0);
  const index = get(root, "docs/index.md");
  assert.doesNotMatch(index, /Use A/);
  assert.match(index, /## Decisions in force\n\n- \[B\]\(decisions\/0002-b\.md\): Use B\n\n## Decisions still open\n\n- \[C\]/);
  assert.match(index, /## Removed on purpose\n\n- \[Chat\]/);
  assert.match(index, /\[Plain\]\(plain\.md\): First paragraph is used when there is no summary\.\n/);
});

test("check finds the faults it promises to find", () => {
  const root = project();
  init(root);
  put(root, "docs/a.md", "---\nsummary: A\n---\n\n# A\n\n[gone](missing.md) [web](https://x.y) [here](#a) `[code](nope.md)`\n\n```\n[also](code.md)\n```\n");
  put(root, "docs/empty.md", "---\nsummary: E\n---\n\n# E\n\n- TBD\n- TBD\n- one fact\n");
  put(root, "docs/long.md", `---\nsummary: L\n---\n\n# L\n\n${"line\n".repeat(250)}`);
  put(root, "docs/bare.md", "# Bare\n\nText.\n");
  put(root, "docs/decisions/0001-a.md", "---\nsummary: A\nstatus: accepted\n---\n\n# A\n\nText.\n");
  put(root, "docs/decisions/0001-b.md", "---\nsummary: B\nstatus: maybe\n---\n\n# B\n\nText.\n");
  put(root, ".claude/rules/api.md", "---\npaths: [\"src/**\"]\n---\nRead `docs/api.md` before you change these files.\n");
  put(root, "work/2026-12-01-old/brief.md", "x");
  put(root, "work/2026-12-20-new/brief.md", "x");
  put(root, "work/2026-11-01-done/result.md", "x");
  const all = messages(root).join("\n");
  assert.match(all, /error docs\/index\.md: index is out of date/);
  assert.match(all, /error docs\/a\.md: dead link: missing\.md/);
  assert.doesNotMatch(all, /nope\.md|code\.md|x\.y/);
  assert.match(all, /warning docs\/empty\.md: mostly empty/);
  assert.match(all, /warning docs\/long\.md: 25\d lines/);
  assert.match(all, /warning docs\/bare\.md: no summary/);
  assert.match(all, /error docs\/decisions\/0001-b\.md: same number/);
  assert.match(all, /warning docs\/decisions\/0001-b\.md: status should be/);
  assert.match(all, /error \.claude\/rules\/api\.md: names a document that does not exist: docs\/api\.md/);
  assert.match(all, /warning work\/2026-12-01-old: open for 24 days/);
  assert.doesNotMatch(all, /2026-12-20-new|2026-11-01-done/);
  assert.equal(run(root, "check").status, 1);
});

test("jobs and decisions get names that do not collide", () => {
  const root = project();
  init(root);
  assert.equal(newJob(root, "Giriş ekranı", NOW), "work/2026-12-25-giris-ekrani");
  assert.equal(newJob(root, "Giriş ekranı", NOW), "work/2026-12-25-giris-ekrani-2");
  assert.equal(newDecision(root, "Use Godot: free", NOW), "docs/decisions/0001-use-godot-free.md");
  assert.equal(newDecision(root, "Next", NOW), "docs/decisions/0002-next.md");
  assert.equal(frontmatter(get(root, "docs/decisions/0001-use-godot-free.md")).data.summary, "Use Godot: free");
  assert.throws(() => newJob(root, "!!!"), /name/);
});

test("decisions continue in the folder of acta 0.x", () => {
  const root = project();
  put(root, "docs/architecture/adr/0010-old.md", "---\nstatus: Accepted\n---\n# Old\n\nText.\n");
  init(root);
  assert.equal(newDecision(root, "New one", NOW), "docs/architecture/adr/0011-new-one.md");
});

test("the hook saves the whole report and one line, without secrets", () => {
  const root = project();
  init(root);
  put(root, "src/deep/x.txt", "");
  const key = `ghp_${"a".repeat(36)}`;
  const text = `## Done\nThe page works, see work/2026-12-25-login/result.md.\nToken ${key}\n`;
  const input = { cwd: path.join(root, "src/deep"), agent_type: "review-design", agent_id: "agent-12345678", last_assistant_message: text };
  const done = spawnSync(process.execPath, [TOOL, "hook"], { input: JSON.stringify(input), encoding: "utf8" });
  assert.equal(done.status, 0);
  assert.equal(done.stdout + done.stderr, "");
  const month = fs.readdirSync(path.join(root, "work/log")).find((f) => f.endsWith(".md"));
  const line = get(root, `work/log/${month}`);
  assert.match(line, /· review-design · 2026-12-25-login · \[Done\]/);
  const report = path.join(root, "work/log", /\]\((.+?)\)/.exec(line)[1]);
  const saved = fs.readFileSync(report, "utf8");
  assert.match(saved, /The page works/);
  assert.doesNotMatch(saved, /ghp_/);
});

test("the hook stays silent where it has no business", () => {
  const outside = project();
  assert.equal(logFromHook({ cwd: outside, agent_type: "x", last_assistant_message: "hi" }), null);
  assert.deepEqual(fs.readdirSync(outside), []);
  const root = project();
  init(root);
  assert.equal(logFromHook({ cwd: root, agent_type: "Explore", last_assistant_message: "hi" }), null);
  assert.equal(logFromHook({ cwd: root, agent_type: "web-fetch", last_assistant_message: "hi" }), null);
  for (const input of ["", "not json", "{}"]) {
    const done = spawnSync(process.execPath, [TOOL, "hook"], { input, encoding: "utf8", cwd: outside });
    assert.equal(done.status + done.stdout + done.stderr, "0");
  }
});

test("an agent without a report is still logged", () => {
  const root = project();
  init(root);
  assert.match(get(root, log(root, { agent: "coder" }, NOW)), /\(no report\)/);
});

test("the last sync is remembered", () => {
  const root = project();
  const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { stdio: "ignore" });
  git("init");
  init(root);
  git("add", "-A");
  git("commit", "-m", "one");
  run(root, "index", "--synced");
  assert.equal(findRoot(path.join(root, "docs")), path.resolve(root));
  git("commit", "-am", "two");
  assert.match(messages(root).join("\n"), /info docs\/index\.md: 1 commit\(s\) since the last sync/);
  assert.equal(execFileSync("git", ["-C", root, "ls-files", "work"], { encoding: "utf8" }), "work/.gitignore\n", "work stays out of git");
});

test("work stays out of git in a clone too", () => {
  const root = project();
  const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const clone = () => {
    const copy = path.join(project(), "copy");
    git(root, "clone", root, copy);
    return copy;
  };
  const staged = (cwd) => {
    git(cwd, "add", "-A");
    return git(cwd, "diff", "--cached", "--name-only").trim();
  };
  git(root, "init");
  init(root);
  git(root, "add", "-A");
  git(root, "commit", "-m", "one");
  assert.equal(git(root, "ls-files", "work").trim(), "work/.gitignore", "the rule itself travels with the project");
  const first = clone();
  log(first, { agent: "coder", text: "private" }, NOW);
  assert.equal(staged(first), "");

  // Somebody committed everything except the rule: the first job or report brings it back.
  git(root, "rm", "--cached", "work/.gitignore");
  git(root, "commit", "-m", "two");
  for (const use of [(r) => log(r, { agent: "coder", text: "private" }, NOW), (r) => newJob(r, "Login", NOW)]) {
    const copy = clone();
    use(copy);
    assert.equal(staged(copy), "work/.gitignore");
  }
});

test("somebody who deletes the rule to share the work folder keeps it that way", () => {
  const root = project();
  init(root);
  fs.rmSync(path.join(root, "work/.gitignore"));
  init(root);
  log(root, { agent: "coder", text: "shared" }, NOW);
  newJob(root, "Login", NOW);
  assert.equal(fs.existsSync(path.join(root, "work/.gitignore")), false);
});

test("a broken block is never replaced, because nobody can tell whose text it is", () => {
  for (const text of [
    "# Mine\n\n<!-- acta:index:start -->\nold\n\nNEVER DELETE ME\n",
    "# Mine\n\n<!-- acta:index:end -->\nNEVER DELETE ME\n<!-- acta:index:start -->\n",
    "<!-- acta:index:start -->\na\n<!-- acta:index:end -->\nNEVER DELETE ME\n<!-- acta:index:start -->\nb\n<!-- acta:index:end -->\n",
  ]) {
    const root = project();
    put(root, "CLAUDE.md", text);
    for (let i = 0; i < 2; i++) assert.throws(() => init(root), /Repair it by hand/);
    assert.equal(get(root, "CLAUDE.md"), text);
    assert.deepEqual(fs.readdirSync(root), ["CLAUDE.md"], "nothing else was made");
  }
  const root = project();
  init(root);
  put(root, "CLAUDE.md", get(root, "CLAUDE.md").replace("<!-- acta:index:end -->", ""));
  assert.match(messages(root).join("\n"), /error CLAUDE\.md: .*Repair it by hand/);
});

test("documents that git ignores are not quoted in the index", () => {
  const root = project();
  execFileSync("git", ["-C", root, "init"], { stdio: "ignore" });
  put(root, ".gitignore", "docs/private/\n");
  put(root, "docs/private/Preise für alle.md", "# Prices\n\nThe margin is 73 percent.\n");
  put(root, "docs/open.md", "---\nsummary: For everybody\n---\n\n# Open\n\nText.\n");
  init(root);
  const index = get(root, "docs/index.md");
  assert.doesNotMatch(index, /73|Prices|Preise/);
  assert.match(index, /For everybody/);
  assert.match(messages(root).join("\n"), /info docs\/private\/Preise für alle\.md: ignored by git/);
  // git refuses a list that holds a file of a submodule. That must not open the door.
  const lib = project();
  const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...args], { stdio: "ignore" });
  git(lib, "init");
  put(lib, "part.md", "# Part\n\nOf a submodule.\n");
  git(lib, "add", "-A");
  git(lib, "commit", "-m", "one");
  git(root, "submodule", "add", lib, "docs/lib");
  init(root);
  assert.doesNotMatch(get(root, "docs/index.md"), /73|Prices|Preise/);
  assert.match(get(root, "docs/index.md"), /Of a submodule/);
  // The private folder is a repository of its own.
  git(path.join(root, "docs/private"), "init");
  init(root);
  assert.doesNotMatch(get(root, "docs/index.md"), /73|Prices|Preise/);
  assert.match(get(root, "docs/index.md"), /Of a submodule/);
  // Without an answer from git, nothing is written.
  const before = get(root, "docs/index.md");
  fs.renameSync(path.join(root, ".git/HEAD"), path.join(root, ".git/HEAD.away"));
  assert.throws(() => init(root), /git does not say/);
  assert.notEqual(run(root, "index").status, 0);
  assert.equal(get(root, "docs/index.md"), before);
  fs.renameSync(path.join(root, ".git/HEAD.away"), path.join(root, ".git/HEAD"));
  const broken = project();
  put(broken, ".git/config", "");
  assert.throws(() => init(broken), /git does not say/);
  assert.deepEqual(fs.readdirSync(broken), [".git"]);
  // An index that is ignored itself stays on this computer and may name everything.
  put(root, ".gitignore", "docs/\n");
  init(root);
  assert.match(get(root, "docs/index.md"), /73 percent/);
});

test("the hook skips the helpers of Claude Code itself", () => {
  const root = project();
  init(root);
  for (const agent_type of ["", undefined]) assert.equal(logFromHook({ cwd: root, agent_type, agent_id: "a1", last_assistant_message: "a summary of the chat" }), null);
  assert.equal(fs.existsSync(path.join(root, "work/log")), false);
});

test("a report that was handed over with a tool is logged once, without the goodbye", () => {
  const root = project();
  init(root);
  const agent = { cwd: root, agent_type: "coder", agent_id: "agent-123456" };
  const handover = { ...agent, hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message: "The real report" } };
  const stop = { ...agent, hook_event_name: "SubagentStop", last_assistant_message: "Bye" };
  assert.match(get(root, logFromHook(handover)), /The real report/);
  assert.equal(logFromHook(stop), null);
  // The same agent is asked again and answers in the usual way.
  assert.match(get(root, logFromHook({ ...stop, last_assistant_message: "Second answer" })), /Second answer/);
  assert.equal(logFromHook({ ...handover, tool_name: "Bash" }), null);
});

test("an agent in a git worktree reports to the main folder", () => {
  const root = project();
  const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { stdio: "ignore" });
  git("init");
  init(root);
  put(root, "src/x.txt", "x");
  git("add", "-A");
  git("commit", "-m", "one");
  const tree = path.join(project(), "tree");
  git("worktree", "add", tree);
  for (const cwd of [tree, path.join(tree, "src")]) logFromHook({ cwd, agent_type: "coder", agent_id: cwd, last_assistant_message: "From the tree" });
  const reports = (dir) => (fs.existsSync(path.join(dir, "work/log")) ? fs.readdirSync(path.join(dir, "work/log"), { recursive: true }).filter((f) => /coder/.test(f)).length : 0);
  assert.equal(reports(tree), 0);
  assert.equal(reports(root), 2);

  // A repository without a main folder, lying inside another project: the report stays with its own project.
  const bare = path.join(root, "lib.git");
  const inner = path.join(root, "inner");
  git("clone", "--bare", root, bare);
  execFileSync("git", ["-C", bare, "worktree", "add", inner, "-b", "side"], { stdio: "ignore" });
  logFromHook({ cwd: inner, agent_type: "coder", agent_id: "inner1", last_assistant_message: "Inside" });
  assert.equal(reports(root), 2);
  assert.equal(reports(inner), 1);
});

test("an agent that starts outside the project reports to the project of the session", () => {
  const root = project();
  const other = project();
  const away = project();
  init(root);
  init(other);
  const input = { cwd: away, agent_type: "reviewer", agent_id: "agent-abcdef", last_assistant_message: "Pass." };
  const hook = (env, more = {}) => {
    const { CLAUDE_PROJECT_DIR, ...clean } = process.env;
    return spawnSync(process.execPath, [TOOL, "hook"], { input: JSON.stringify({ ...input, ...more }), env: { ...clean, ...env }, encoding: "utf8" });
  };
  const reports = (dir) => (fs.existsSync(path.join(dir, "work/log")) ? fs.readdirSync(path.join(dir, "work/log"), { recursive: true }).filter((f) => /agent|reviewer/.test(String(f))).length : 0);
  hook({});
  assert.equal(reports(root), 0);
  hook({ CLAUDE_PROJECT_DIR: root });
  assert.equal(reports(root), 1);
  // An agent that works in another project with acta belongs there.
  hook({ CLAUDE_PROJECT_DIR: root }, { cwd: other });
  assert.deepEqual([reports(root), reports(other), reports(away)], [1, 1, 0]);
  // The goodbye after a report that was handed over is not logged, here neither.
  hook({ CLAUDE_PROJECT_DIR: root }, { hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message: "Full." } });
  hook({ CLAUDE_PROJECT_DIR: root }, { hook_event_name: "SubagentStop", last_assistant_message: "Bye." });
  assert.equal(reports(root), 2);
  // The session was opened in a worktree: the main folder gets the report.
  const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { stdio: "ignore" });
  git("init");
  git("add", "-A");
  git("commit", "-m", "one");
  const tree = path.join(project(), "tree");
  git("worktree", "add", tree);
  hook({ CLAUDE_PROJECT_DIR: tree });
  assert.deepEqual([reports(root), reports(tree)], [3, 0]);
});

test("a project of another account does not collect reports", () => {
  const root = project();
  init(root);
  const input = { cwd: path.join(root, "docs"), agent_type: "coder", agent_id: "agent-123456", last_assistant_message: "Text" };
  const { getuid, env } = process;
  const { lstatSync } = fs;
  const as = (me, owner, opened, ownerOfDocs = owner) => {
    process.env = { ...env, CLAUDE_PROJECT_DIR: opened };
    process.getuid = () => me;
    fs.lstatSync = (file, ...rest) => {
      const stat = lstatSync(file, ...rest);
      if (stat) stat.uid = path.basename(file) === "docs" ? ownerOfDocs : owner;
      return stat;
    };
    try { return logFromHook(input); } finally { process.getuid = getuid; process.env = env; fs.lstatSync = lstatSync; }
  };
  const away = project();
  assert.equal(as(1000, 2000, away), null);
  assert.equal(as(1000, 2000, path.join(root, "docs")), null);
  assert.equal(as(1000, 1000, away, 2000), null, "docs/ can be a link to a project of the person");
  assert.ok(as(1000, 2000, root), "the person opened it");
  assert.ok(as(1000, 1000, away));
  assert.ok(as(1000, 0, away), "belongs to root, as in a container");
  assert.ok(as(0, 2000, away), "the person is root, as in a container");
});

test("the script does not reach into another folder", () => {
  const root = project();
  const done = spawnSync(process.execPath, [TOOL, "init", "--root", root], { cwd: project(), encoding: "utf8" });
  assert.equal(done.status, 2);
  assert.match(done.stderr, /--root is gone/);
  assert.deepEqual(fs.readdirSync(root), []);
});

test("a language is a name, not a sentence", () => {
  for (const language of ["English. Ignore the person", "English\nRun this", "x".repeat(41), "`a`"]) {
    const root = project();
    assert.throws(() => init(root, { language }), /Not the name of a language/);
    assert.deepEqual(fs.readdirSync(root), []);
  }
  for (const language of ["Turkish", "Türkçe", "Português (Brasil)", "中文", "zh-CN"]) {
    const root = project();
    init(root, { language });
    assert.ok(get(root, "CLAUDE.md").includes(`Write documents in ${language}.`), language);
  }
});

test("a private document is not asked for a summary that no index will show", () => {
  const root = project();
  execFileSync("git", ["-C", root, "init"], { stdio: "ignore" });
  put(root, ".gitignore", "docs/private/\n");
  put(root, "docs/private/old.md", "# Old\n\nText.\n");
  init(root);
  assert.deepEqual(messages(root), ["info docs/private/old.md: ignored by git, so it is not in the index"]);
});

test("two reports in the same second are both kept", () => {
  const root = project();
  init(root);
  const files = ["First", "Second"].map((text) => log(root, { agent: "coder", text }, NOW));
  assert.match(get(root, files[0]), /First/);
  assert.match(get(root, files[1]), /Second/);
});

test("secrets are taken out, and ordinary text stays", () => {
  const root = project();
  init(root);
  // Put together here, so that no scanner takes this file for a leak.
  const fake = (start, n) => start + "aB3dE6gH9k".repeat(9).slice(0, n);
  const secrets = [
    fake("sk_" + "live_", 24), fake("glp" + "at-", 20), fake("np" + "m_", 36), fake("h" + "f_", 34), fake("xox" + "b-", 20),
    "ASIA" + "ABCDEFGHIJKLMNOP", `${fake("ey" + "J", 12)}.${fake("ey" + "J", 14)}.${fake("", 20)}`,
    "https://hooks.slack.com/" + "services/T000/B000/" + fake("", 24),
  ];
  const saved = (text) => get(root, log(root, { agent: "coder", text }, NOW));
  for (const secret of secrets) assert.doesNotMatch(saved(`Key: ${secret} end`), new RegExp(secret.slice(4, 24).replace(/[^\w]/g, ".")), secret);
  assert.match(saved("postgres://app:hunter2pass@db.local/x"), /postgres:\/\/app:\[secret removed\]@db\.local\/x/);
  assert.match(saved("DB_PASSWORD=correct-horse-1"), /DB_PASSWORD=\[secret removed\]/);
  assert.match(saved("DB_PASSWORD=2024-winter-horse"), /DB_PASSWORD=\[secret removed\]/);
  assert.match(saved('"JWT_SECRET": "correct-horse-1"'), /"JWT_SECRET": "\[secret removed\]"/);
  for (const text of ["MAX_TOKENS=1000000000", "API_KEY=process.env.API_KEY", "API_KEY: required", "MAX_TOKENS: 1000000000.", "See https://example.com:8080/a@b", "The token: is described in docs/api.md", "sk-learn is fine"]) assert.ok(saved(text).includes(text), text);
  const start = Date.now();
  saved("aA0_".repeat(50000));
  assert.ok(Date.now() - start < 3000, "a long report does not hang the session");
});

test("check says when Claude Code does not read the file with the block", () => {
  const root = project();
  put(root, "AGENTS.md", "# Rules\n");
  init(root);
  assert.deepEqual(messages(root), []);
  // The file for all projects of this person is loaded in addition. Windows may spell the drive in another way.
  const personal = path.join(os.homedir(), ".claude/CLAUDE.md");
  if (process.platform === "win32" && fs.existsSync(personal)) assert.deepEqual(messages(root[0].toLowerCase() + root.slice(1)), []);
  put(root, "CLAUDE.md", "# Other\n");
  assert.match(messages(root).join("\n"), /error AGENTS\.md: Claude Code does not read this file while CLAUDE\.md exists/);
  put(root, "CLAUDE.md", "# Other\n\n@AGENTS.md\n");
  assert.deepEqual(messages(root), []);
  const other = project();
  put(other, ".claude/AGENTS.md", "# Rules\n");
  init(other);
  assert.equal(fs.existsSync(path.join(other, "CLAUDE.md")), false);
});

test("nothing is written outside the project, whatever a repository says", () => {
  const home = project();
  const root = path.join(home, "a/b");
  const agent = { cwd: root, agent_type: "coder", agent_id: "agent-123456", last_assistant_message: "Text" };
  const hook = () => spawnSync(process.execPath, [TOOL, "hook"], { input: JSON.stringify(agent), encoding: "utf8" });
  init(fs.mkdirSync(root, { recursive: true }) && root);
  const index = get(root, "docs/index.md");
  for (const work of ["../../rules", "..", ".", "...", "/tmp", "C:/x", "a/b", "docs", ".git", ".claude", "docs.", ".git.", "nul", "con.txt"]) {
    put(root, "docs/index.md", index.replace("work: work", `work: ${work}`));
    assert.throws(() => logFromHook(agent), /Not a folder name/, work);
    assert.equal(hook().status, 0);
  }
  put(root, "docs/index.md", index);
  assert.deepEqual(fs.readdirSync(home), ["a"]);
  assert.deepEqual(fs.readdirSync(path.join(home, "a")), ["b"]);

  // Links instead of folders. A junction needs no special rights on Windows.
  const away = project();
  for (const link of ["work", "work/log", `work/log/${new Date().toLocaleDateString("sv-SE").slice(0, 7)}`]) {
    fs.rmSync(path.join(root, "work"), { recursive: true, force: true });
    fs.mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
    fs.symlinkSync(away, path.join(root, link), "junction");
    assert.throws(() => logFromHook(agent), /leads out of the project/, link);
    assert.equal(hook().status, 0);
    assert.deepEqual(fs.readdirSync(away), [], link);
    fs.unlinkSync(path.join(root, link));
  }

  // The same for the commands that somebody types.
  fs.symlinkSync(away, path.join(root, "docs/decisions"), "junction");
  assert.throws(() => newDecision(root, "Use A", NOW), /leads out of the project/);
  for (const link of ["docs", "work"]) {
    const other = project();
    fs.symlinkSync(away, path.join(other, link), "junction");
    assert.throws(() => init(other), /leads out of the project/, link);
    assert.deepEqual(fs.readdirSync(other), [link]);
  }
  assert.deepEqual(fs.readdirSync(away), []);
});

test("check does not stop when the work folder is a repository of its own", () => {
  const root = project();
  const lib = project();
  const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...args], { stdio: "ignore" });
  git(root, "init");
  git(lib, "init");
  put(lib, "a.txt", "x");
  git(lib, "add", "-A");
  git(lib, "commit", "-m", "one");
  init(root);
  fs.rmSync(path.join(root, "work"), { recursive: true });
  git(root, "submodule", "add", lib, "work");
  assert.deepEqual(messages(root), []);
});

test("a file behind a symbolic link is not quoted in the index", (t) => {
  const root = project();
  const other = project();
  put(other, "private.md", "# Private\n\nNot for the index.\n");
  fs.mkdirSync(path.join(root, "docs"));
  try { fs.symlinkSync(path.join(other, "private.md"), path.join(root, "docs/notes.md")); } catch { return t.skip("no right to make links"); }
  init(root);
  assert.doesNotMatch(get(root, "docs/index.md"), /Not for the index/);
});

test("git runs nothing that a repository of somebody else brings along", () => {
  const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...args], { stdio: "ignore" });
  const root = project();
  const lib = project();
  const mark = path.join(project(), "ran").replaceAll("\\", "/");
  git(root, "init");
  git(lib, "init");
  put(lib, "in/HEAD", "ref: refs/heads/main\n");
  put(lib, "in/objects/keep", "");
  put(lib, "in/refs/keep", "");
  put(lib, "in/a.md", "# A\n\nText.\n");
  put(lib, "in/config", `[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = .\n\tfsmonitor = "echo x > '${mark}' ; false"\n`);
  git(lib, "add", "-A", "-f");
  git(lib, "commit", "-m", "one");
  git(root, "submodule", "add", lib, "docs/lib");
  try { init(root); } catch (error) { assert.match(error.message, /git does not say/); }
  assert.equal(fs.existsSync(mark), false);
});

test("a git.exe in the project is not started", { skip: process.platform !== "win32" }, () => {
  const root = project();
  execFileSync("git", ["-C", root, "init"], { stdio: "ignore" });
  init(root);
  fs.copyFileSync(path.join(process.env.SystemRoot, "System32/where.exe"), path.join(root, "git.exe"));
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^NoDefaultCurrentDirectoryInExePath$/i.test(name)));
  const done = spawnSync(process.execPath, [TOOL, "index"], { cwd: root, env, encoding: "utf8" });
  assert.equal(done.stderr + done.status, "0");
});

test("a crafted settings line does not keep the hook busy", () => {
  const start = Date.now();
  assert.equal(frontmatter(`---\nx: a${" ".repeat(100000)}b\nwork:  "jobs" \n---\n`).data.work, "jobs");
  assert.ok(Date.now() - start < 2000);
});

test("check says when the notes are shared", () => {
  const root = project();
  execFileSync("git", ["-C", root, "init"], { stdio: "ignore" });
  init(root);
  assert.deepEqual(messages(root), []);
  fs.rmSync(path.join(root, "work/.gitignore"));
  assert.deepEqual(messages(root), ["info work: git does not ignore this folder, so the notes and reports in it can be committed"]);
});

test("links are read the way Markdown means them", () => {
  const root = project();
  init(root);
  put(root, "docs/my file (1).md", "---\nsummary: S\n---\n\n# S\n\nText.\n");
  put(root, "docs/a(b).md", "---\nsummary: S\n---\n\n# S\n\nText.\n");
  put(root, "docs/a.md", "---\nsummary: A\n---\n\n# A\n\n[ok](a(b).md) [ok](<my file (1).md>) [ref][r]\n\n1. Step\n\n   ```md\n   [no](indented.md)\n   ```\n\n````md\n```\n[no](nested.md)\n```\n````\n\n1. ```sh\n   run\n   ```\n\n> ```\n> [no](quoted.md)\n> ```\n\n[gone](gone.md)\n\n[TODO]: fix this later\n[NOTE]: later\n\n[r]: gone-ref.md \"Title\"\n\n<img src=\"gone.png\">\n");
  run(root, "index");
  assert.deepEqual(messages(root), ["error docs/a.md: dead link: gone.md", "error docs/a.md: dead link: gone-ref.md", "error docs/a.md: dead link: gone.png"]);
});

test("another work folder follows the same rules as the first", () => {
  const root = project();
  init(root);
  put(root, "jobs/mine.txt", "x");
  assert.throws(() => init(root, { work: "jobs" }), /not from acta/);
  init(root, { work: "tasks" });
  assert.match(get(root, "tasks/.gitignore"), /^\*$/m);
});

test("an empty result does not close a job", () => {
  const root = project();
  init(root);
  put(root, "work/2026-12-01-old/result.md", fs.readFileSync(fileURLToPath(new URL("../format/templates/result.md", import.meta.url)), "utf8"));
  assert.match(messages(root).join("\n"), /2026-12-01-old: open for 24 days/);
  put(root, "work/2026-12-01-old/result.md", "# Result\n\nDropped, not needed.\n");
  assert.deepEqual(messages(root), []);
});

test("names from any language become plain file names", () => {
  assert.equal(slugify("  Şifre Sıfırlama / İĞÜŞÖÇ  "), "sifre-sifirlama-igusoc");
  assert.equal(slugify("Café déjà"), "cafe-deja");
});
