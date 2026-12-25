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

test("names from any language become plain file names", () => {
  assert.equal(slugify("  Şifre Sıfırlama / İĞÜŞÖÇ  "), "sifre-sifirlama-igusoc");
  assert.equal(slugify("Café déjà"), "cafe-deja");
});
