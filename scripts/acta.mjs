#!/usr/bin/env node
// acta: the mechanical part of project memory. Node 18+, no dependencies.
// Everything a script can do reliably lives here, so that no tokens are spent on it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const FORMAT = path.join(here, "..", "format");
const START = "<!-- acta:index:start -->";
const END = "<!-- acta:index:end -->";
const LIMITS = { document: 200, status: 60, brain: 200, summary: 160 };
const STALE_JOB_DAYS = 14;
const QUIET_AGENTS = new Set(["Explore", "Plan", "claude-code-guide", "statusline-setup", "web-fetch"]);
const DECISION_STATES = ["proposed", "accepted", "superseded", "rejected", "deprecated"];

// ---------- small helpers ----------

const read = (file) => fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
const exists = (file) => fs.existsSync(file);
const posix = (file) => file.split(path.sep).join("/");
const pad = (n, width = 2) => String(n).padStart(width, "0");

function write(file, content) {
  // Keep the line endings of an existing file, so that a small change stays a small diff.
  const crlf = exists(file) && fs.readFileSync(file, "utf8").includes("\r\n");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, crlf ? content.replace(/\n/g, "\r\n") : content);
}

export function today(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function slugify(text) {
  const letters = { ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ü: "u", Ü: "u", ö: "o", Ö: "o", ç: "c", Ç: "c", ß: "ss" };
  return text
    .replace(/[ıİşŞğĞüÜöÖçÇß]/g, (c) => letters[c])
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

export function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!match) return { data: {}, body: text };
  const data = {};
  for (const line of match[1].split("\n")) {
    const pair = /^([A-Za-z][\w-]*):(.*)$/.exec(line);
    if (pair) data[pair[1]] = pair[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { data, body: text.slice(match[0].length) };
}

function walk(dir, keep) {
  if (!exists(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "node_modules" ? [] : walk(full, keep);
      // Not a symbolic link: it could point at a file outside the project, and the index would quote it.
      return entry.isFile() && keep(entry.name) ? [full] : [];
    });
}

function group(list, key) {
  const groups = new Map();
  for (const item of list) groups.set(key(item), [...(groups.get(key(item)) || []), item]);
  return groups;
}

const markdown = (name) => name.endsWith(".md");
const template = (name) => read(path.join(FORMAT, "templates", name));
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (all, key) => values[key] ?? all);

const yaml = (text) => (/[:#"'[\]{}&*!|>%@`]/.test(text) ? `"${text.replace(/["\\]/g, "'")}"` : text);

// Windows would start a git.exe that lies in the current folder before the real one. The variable stops that only from
// Node 22 on, so git is also started from acta's own folder, and gets the project with -C.
process.env.NoDefaultCurrentDirectoryInExePath = "1";
// A repository from somebody else can name commands in its settings. Git must not run them for acta.
const CAREFUL = ["-c", "core.fsmonitor=false", "-c", "safe.bareRepository=explicit"];

function git(root, ...args) {
  try {
    return execFileSync("git", [...CAREFUL, "-C", path.resolve(root), ...args], { cwd: here, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

const inGit = (dir) => exists(path.join(dir, ".git")) || (path.dirname(dir) !== dir && inGit(path.dirname(dir)));

// Asks git in one folder. Returns null if git gave no answer.
function askIgnored(dir, files) {
  const names = files.map((f) => posix(path.relative(dir, f)));
  try {
    const out = execFileSync("git", [...CAREFUL, "-C", path.resolve(dir), "check-ignore", "-z", "--stdin"], { cwd: here, input: names.join("\0"), encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] });
    const hit = new Set(out.split("\0"));
    return files.filter((_, i) => hit.has(names[i]));
  } catch (error) {
    return error.status === 1 ? [] : null; // 1 means: none of them is ignored
  }
}

// Files that git ignores. What stays on this computer must not be quoted in a file that others get,
// so without an answer from git it is better to stop than to guess.
function ignored(root, files) {
  if (!files.length || !inGit(path.resolve(root))) return new Set();
  const all = askIgnored(root, files);
  if (all) return new Set(all);
  // One file in a submodule makes git refuse the whole list. Ask again for each folder: the project first, because
  // a private folder can be a repository of its own that knows nothing of the rule, then the folder itself.
  const hidden = [];
  for (const [dir, list] of group(files, (f) => path.dirname(f))) {
    const some = askIgnored(root, list) ?? askIgnored(dir, list);
    if (!some) throw new Error(`git does not say which documents it ignores, so private ones could end up in the index. Look at what "git status" says in ${dir}`);
    hidden.push(...some);
  }
  return new Set(hidden);
}

// ---------- the project ----------

const indexFile = (root) => path.join(root, "docs", "index.md");

export function findRoot(from) {
  let dir = path.resolve(from);
  for (;;) {
    if (exists(indexFile(dir)) && frontmatter(read(indexFile(dir))).data.acta) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// One plain folder in the project. The setting can come from a repository of somebody else.
function folderName(name) {
  if (!/^\.?[\w-][\w.-]*$/.test(name) || /\.$|^(docs|\.git|\.claude)$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) throw new Error(`Not a folder name for the work folder: ${name}`);
  return name;
}

function settings(root) {
  const data = exists(indexFile(root)) ? frontmatter(read(indexFile(root))).data : {};
  if (data.work) folderName(data.work);
  return { language: data.language || "English", work: data.work || "work", synced: data.synced || "" };
}

// Everything acta writes goes through here: no link in a repository may lead it out of the project.
function inside(root, ...parts) {
  const file = path.join(root, ...parts);
  let there = file;
  while (!fs.lstatSync(there, { throwIfNoEntry: false })) there = path.dirname(there);
  const real = (f) => { try { return fs.realpathSync.native(f); } catch { return ""; } }; // "": a link to nothing
  const rel = real(there) && path.relative(real(root), real(there));
  if (!real(there) || rel.split(path.sep)[0] === ".." || path.isAbsolute(rel)) throw new Error(`${posix(path.relative(root, there))} is a link that leads out of the project`);
  return file;
}

const workDir = (root, ...parts) => inside(root, settings(root).work, ...parts);

// The rule file is the one thing in the work folder that git keeps. Without it, a clone would commit the notes.
const IGNORE = "# Working notes and agent logs stay on this computer. Keep this file in git, so that this is true in every clone.\n# Delete it to keep the notes in git as well.\n*\n!.gitignore\n";

const ours = (dir) => exists(path.join(dir, ".gitignore")) && read(path.join(dir, ".gitignore")).startsWith("# Working notes and agent logs");

function openWork(root) {
  // Only for a folder that is not there yet: somebody who deleted the rule wants to share the notes.
  if (!exists(workDir(root))) write(path.join(workDir(root), ".gitignore"), IGNORE);
}

function describe(root, file) {
  const { data, body } = frontmatter(read(file));
  const heading = /^#\s+(.+)$/m.exec(body);
  const rel = posix(path.relative(path.join(root, "docs"), file));
  // Without a summary line, fall back to the first plain paragraph.
  let summary =
    data.summary ||
    withoutCode(body)
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !/^(#|[-*+] |\d+\. |[|>]|!\[|\[!|---)/.test(p)) ||
    "";
  // Links would point from the wrong folder once they stand in the index.
  summary = summary.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
  if (summary.length > LIMITS.summary) summary = `${summary.slice(0, LIMITS.summary - 1).trimEnd()}…`;
  return { file, rel, data, body, title: (heading?.[1] || data.title || rel).trim(), summary };
}

function documents(root) {
  return walk(path.join(root, "docs"), markdown)
    .filter((f) => path.resolve(f) !== path.resolve(indexFile(root)))
    .map((f) => describe(root, f));
}

// A README inside a docs folder is that folder's own index, not a document.
const listed = (doc) => path.posix.basename(doc.rel) !== "README.md";
const localOnly = (root, docs) => {
  const hidden = ignored(root, [indexFile(root), ...docs.map((d) => d.file)]);
  // An index that stays on this computer may name everything.
  return hidden.has(indexFile(root)) ? [] : docs.filter((d) => hidden.has(d.file));
};
const isDecision = (doc) => /(^|\/)(decisions|adr)\/\d{4}-/.test(doc.rel);
const isSpec = (doc) => doc.rel.startsWith("specs/");
const state = (doc) => (doc.data.status || "").toLowerCase();

export function buildIndex(root, { synced } = {}) {
  const now = settings(root);
  const all = documents(root).filter(listed);
  const local = new Set(localOnly(root, all));
  const docs = all.filter((d) => !local.has(d));
  const link = (rel) => (/[\s()]/.test(rel) ? `<${rel}>` : rel);
  const row = (d) => `- [${d.title}](${link(d.rel)})${d.summary ? `: ${d.summary}` : ""}`;
  const groups = [
    ["Documents", docs.filter((d) => !isDecision(d) && !isSpec(d) && !d.rel.startsWith("research/"))],
    ["Features", docs.filter((d) => isSpec(d) && state(d) !== "removed")],
    ["Decisions in force", docs.filter((d) => isDecision(d) && !/^(proposed|superseded|rejected|deprecated)/.test(state(d)))],
    ["Decisions still open", docs.filter((d) => isDecision(d) && state(d).startsWith("proposed"))],
    ["Research", docs.filter((d) => d.rel.startsWith("research/"))],
    ["Removed on purpose", docs.filter((d) => isSpec(d) && state(d) === "removed")],
  ];
  const head = ["---", "acta: 1", `language: ${now.language}`, `work: ${now.work}`];
  const commit = synced ?? now.synced;
  if (commit) head.push(`synced: ${commit}`);
  head.push("---", "", "# Index", "", "Generated by acta. Change the `summary` line in a document, not this file.", "");
  const body = groups.filter(([, list]) => list.length).flatMap(([name, list]) => [`## ${name}`, "", ...list.map(row), ""]);
  return [...head, ...body].join("\n").trimEnd() + "\n";
}

// ---------- the block in CLAUDE.md ----------

const CLAUDE_FILES = ["CLAUDE.md", path.join(".claude", "CLAUDE.md"), "CLAUDE.local.md"];
const AGENTS_FILES = ["AGENTS.md", path.join(".claude", "AGENTS.md")];

export function brainFile(root) {
  // Claude Code reads AGENTS.md only while there is no CLAUDE.md, so never create a second file next to it.
  const candidates = [...CLAUDE_FILES.slice(0, 2), ...AGENTS_FILES].map((f) => path.join(root, f));
  return candidates.find((f) => exists(f) && read(f).includes(START)) || candidates.find(exists) || candidates[0];
}

export function brainBlock(root) {
  const { language, work } = settings(root);
  return `${START}\n${fill(template("brain.md"), { language, work }).trim()}\n${END}`;
}

// The file that keeps Claude Code from reading the AGENTS.md with the block, if there is one.
function shadow(root, brain) {
  if (!AGENTS_FILES.some((f) => path.join(root, f) === brain)) return null;
  const here = CLAUDE_FILES.map((f) => path.join(root, f)).filter(exists);
  if (here.some((f) => /(^|\s)@\S*AGENTS\.md/m.test(withoutCode(read(f))))) return null;
  const personal = path.join(os.homedir(), ".claude", "CLAUDE.md"); // loaded in addition, it replaces nothing
  for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
    const found = CLAUDE_FILES.map((f) => path.join(dir, f)).find((f) => exists(f) && path.relative(f, personal) !== "");
    if (found) return found;
    if (path.dirname(dir) === dir) return null;
  }
}

// "none", "one" or "broken". Only a single pair in the right order says for certain what belongs to acta.
function blockState(text) {
  const starts = text.split(START).length - 1;
  const ends = text.split(END).length - 1;
  if (!starts && !ends) return "none";
  return starts === 1 && ends === 1 && text.indexOf(START) < text.indexOf(END) ? "one" : "broken";
}

const REPAIR = `the acta block has a missing or doubled marker. Repair it by hand, so that ${START} and ${END} each stand there once and only acta's own text is between them. Then type /acta:start`;

function writeBrain(root) {
  const file = inside(root, path.relative(root, brainFile(root)));
  const current = exists(file) ? read(file) : `# ${path.basename(path.resolve(root))}\n`;
  const block = brainBlock(root);
  const next =
    blockState(current) === "one"
      ? current.slice(0, current.indexOf(START)) + block + current.slice(current.indexOf(END) + END.length)
      : `${current.trimEnd()}\n\n${block}\n`;
  if (next !== current || !exists(file)) write(file, next);
  return file;
}

// ---------- commands ----------

export function init(root, { language, work } = {}) {
  const made = [];
  const now = settings(root);
  const folder = work || now.work;
  folderName(folder);
  // It is written into CLAUDE.md, so it has to be a name and not a sentence.
  if (language && !/^[\p{L}\p{M} ()-]{2,40}$/u.test(language)) throw new Error(`Not the name of a language: ${language}`);
  const known = exists(indexFile(root)) && frontmatter(read(indexFile(root))).data.acta;
  const brain = brainFile(root);
  if (exists(brain) && blockState(read(brain)) === "broken") throw new Error(`${posix(path.relative(root, brain))}: ${REPAIR}. Nothing was changed.`);
  ignored(root, [indexFile(root)]); // stops here, before anything is written, if git gives no answer
  for (const file of [folder, "docs/index.md", "docs/status.md", path.relative(root, brain)]) inside(root, file);
  const fresh = !known || folder !== now.work;
  if (fresh && exists(path.join(root, folder)) && fs.readdirSync(path.join(root, folder)).length && !ours(path.join(root, folder))) {
    throw new Error(`${folder}/ already exists and is not from acta. Choose another name: init --work jobs`);
  }
  if (!exists(indexFile(root)) || known) {
    // Settings live in the index, so write them before anything reads them.
    write(indexFile(root), `---\nacta: 1\nlanguage: ${language || now.language}\nwork: ${folder}\n${now.synced ? `synced: ${now.synced}\n` : ""}---\n`);
  } else {
    throw new Error("docs/index.md exists and is not from acta. Rename it first, then run init again.");
  }
  const status = path.join(root, "docs", "status.md");
  if (!exists(status)) {
    write(status, fill(template("status.md"), { date: today() }));
    made.push("docs/status.md");
  }
  const ignore = path.join(root, folder, ".gitignore");
  if (fresh && !exists(ignore)) {
    write(ignore, IGNORE);
    made.push(`${folder}/`);
  }
  write(indexFile(root), buildIndex(root));
  made.push("docs/index.md", posix(path.relative(root, writeBrain(root))));
  return made;
}

export function newJob(root, name, now = new Date()) {
  const slug = slugify(name);
  if (!slug) throw new Error("Give the job a name: job <name>");
  openWork(root);
  const base = `${today(now)}-${slug}`;
  let folder = base;
  for (let n = 2; exists(path.join(workDir(root), folder)); n++) folder = `${base}-${n}`;
  write(path.join(workDir(root), folder, "brief.md"), fill(template("brief.md"), { name, date: today(now) }));
  return posix(path.join(settings(root).work, folder));
}

export function newDecision(root, name, now = new Date()) {
  const slug = slugify(name);
  if (!slug) throw new Error("Give the decision a name: decision <name>");
  // Projects from acta 0.x keep their decisions in docs/architecture/adr. Stay with what is there.
  const old = path.join(root, "docs", "architecture", "adr");
  const dir = exists(old) ? old : path.join(root, "docs", "decisions");
  const numbers = walk(dir, (n) => /^\d{4}-.*\.md$/.test(n)).map((f) => Number(path.basename(f).slice(0, 4)));
  const file = path.join(dir, `${pad(Math.max(0, ...numbers) + 1, 4)}-${slug}.md`);
  inside(root, path.relative(root, file));
  write(file, fill(template("decision.md"), { name, summary: yaml(name), date: today(now) }));
  return posix(path.relative(root, file));
}

const GONE = "[secret removed]";
const SECRETS = [
  // Keys that can be known by their first letters
  [/\b(?:(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[\w-]{35}|gh[pousr]_\w{36,}|github_pat_\w{50,}|glpat-[\w-]{20,}|npm_\w{36,}|hf_\w{30,}|pypi-[\w-]{50,}|sk-[\w-]{20,}|[rs]k_(?:live|test)_\w{16,}|whsec_[\w+/=]{16,}|xox[abeoprs]-[\w-]{10,}|ya29\.[\w-]{20,}|GOCSPX-[\w-]{20,}|SG\.[\w-]{16,}\.[\w-]{16,}|eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,})/g, GONE],
  [/https:\/\/(?:hooks\.slack\.com\/services|discord(?:app)?\.com\/api\/webhooks)\/[^\s)"'`]+/g, GONE],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, GONE],
  // The password in an address: postgres://user:password@host
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@]*:)[^\s@/]+(?=@)/gi, `$1${GONE}`],
  // DB_PASSWORD=value, "DB_PASSWORD": "value", DB_PASSWORD: value1. Plain numbers, references such as process.env.X or $X,
  // and an ordinary word after a colon are not secrets.
  [/\b((?:[A-Z0-9]+_)*(?:SECRET|PASSWORD|PASSWD|TOKEN|APIKEY|API_KEY|ACCESS_KEY|PRIVATE_KEY)(?:_[A-Z0-9]+)*["'`]?(?:\s*=\s*["'`]?|\s*:\s*["']|\s*:\s*`?(?=[^\s"'`,;]*\d)))(?!process\.|os\.|import\.|env\.|\d+\.?(?:[\s"'`,;]|$)|[$<{[(])[^\s"'`,;]{8,}/g, `$1${GONE}`],
];
const redact = (text) => SECRETS.reduce((all, [pattern, instead]) => all.replace(pattern, instead), text);

export function log(root, { agent, text, id = "" }, now = new Date()) {
  openWork(root);
  const clean = redact(text || "").trim();
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const stamp = `${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  agent = agent.replace(/\s+/g, " ");
  const dir = workDir(root, "log");
  workDir(root, "log", month);
  const base = `${stamp}-${slugify(agent) || "agent"}${id ? `-${slugify(id).slice(-6)}` : ""}`;
  const first = clean.split("\n").map((l) => l.replace(/^[#>*\-\s]+/, "").replace(/[*|]/g, "").trim()).find(Boolean) || "(no report)";
  const work = settings(root).work.replace(/[.]/g, "\\.");
  const job = new RegExp(`${work}/(\\d{4}-\\d{2}-\\d{2}-[a-z0-9-]+)`).exec(posix(clean).replace(/\\/g, "/"))?.[1] || "-";
  const report = `# ${agent}, ${today(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}\n\nJob: ${job}\n\n${clean || "(no report)"}\n`;
  fs.mkdirSync(path.join(dir, month), { recursive: true });
  let name;
  for (let n = 1; ; n++) {
    name = `${base}${n > 1 ? `-${n}` : ""}.md`;
    // "wx" fails if the file exists, so two agents that finish together never overwrite each other.
    try { fs.writeFileSync(path.join(dir, month, name), report, { flag: "wx" }); break; } catch (error) { if (error.code !== "EEXIST") throw error; }
  }
  const list = workDir(root, "log", `${month}.md`);
  if (!exists(list)) write(list, `# Agent log ${month}\n\nOldest first. Each line links to the full report.\n\n`);
  const short = first.length > 140 ? `${first.slice(0, 139)}…` : first;
  fs.appendFileSync(list, `- ${today(now)} ${pad(now.getHours())}:${pad(now.getMinutes())} · ${agent} · ${job} · [${short.replace(/[[\]]/g, "")}](${month}/${name})\n`);
  return posix(path.relative(root, path.join(dir, month, name)));
}

// An agent in its own git worktree has its own copy of docs/, but that copy is deleted with its work folder.
// Its report belongs to the main checkout.
function mainFolder(cwd) {
  const [own, common, inside = ""] = git(cwd, "rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir", "--show-prefix").split("\n");
  if (!common || own === common || path.basename(common) !== ".git") return null;
  return path.join(path.dirname(common), inside);
}

// On a computer with several accounts somebody else could put a docs/index.md above a shared folder such as /tmp and
// collect reports there. Windows has no such numbers, and the folder the session was opened in was chosen by the person.
function trusted(root) {
  const me = process.getuid?.();
  const opened = process.env.CLAUDE_PROJECT_DIR;
  if (!me || (opened && path.resolve(opened) === root)) return true;
  // Not through links: one could point at a file of the person.
  return [path.join(root, "docs"), indexFile(root)].every((file) => [0, me].includes(fs.lstatSync(file).uid));
}

export function logFromHook(input) {
  const agent = input.agent_type;
  // Without a name it is not an agent but a helper of Claude Code itself, such as the one that suggests the next prompt.
  if (!agent || QUIET_AGENTS.has(agent)) return null;
  // An agent starts where Claude stands at that moment, and that can be a folder for temporary files. Then the report
  // belongs to the project the session was opened in. Claude Code names it in CLAUDE_PROJECT_DIR.
  const project = (dir) => {
    const main = dir && mainFolder(dir);
    const root = (main && findRoot(main)) || (dir && findRoot(dir)) || null;
    return root && trusted(root) ? root : null;
  };
  const root = project(input.cwd || process.cwd()) || project(process.env.CLAUDE_PROJECT_DIR);
  if (!root) return null;
  // In auto mode an agent hands its report over with a tool call, and its last message can be only a goodbye.
  // Remember the call, so that nothing is logged twice. It has to be PreToolUse: SubagentStop fires while the call runs.
  const handed = workDir(root, "log", ".handed", slugify(input.agent_id || "") || "agent");
  if (input.hook_event_name === "PreToolUse") {
    if (input.tool_name !== "SubagentHandback" || !input.tool_input?.message) return null;
    const file = log(root, { agent, text: input.tool_input.message, id: input.agent_id });
    write(handed, "");
    return file;
  }
  if (exists(handed)) {
    fs.rmSync(handed, { force: true });
    return null;
  }
  return log(root, { agent, text: input.last_assistant_message, id: input.agent_id });
}

function withoutCode(text) {
  // A fence ends with at least as many signs as it began with. It may be indented, quoted or stand in a list.
  return text.replace(/^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+|>[ \t]?)*(`{3,}|~{3,})[^\n`]*\n(?:[\s\S]*?^[ \t>]*\1[`~]*[ \t]*$|[\s\S]*)/gm, "").replace(/<!--[\s\S]*?-->/g, "");
}

function links(text) {
  const plain = text.replace(/`[^`\n]*`/g, "");
  const found = [
    ...plain.matchAll(/\]\(\s*(?:<([^>\n]+)>|((?:[^\s()]|\([^\s()]*\))+))[^)\n]*\)/g), // [text](file) and [text](<my file>)
    // [name]: file "title". Without a dot or a slash it is a note such as "[TODO]: later".
    ...plain.matchAll(/^ {0,3}\[[^\]^\n][^\]\n]*\]:[ \t]*(?:<([^>\n]+)>|(?=\S*[./])(\S+))[ \t]*(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\))?[ \t]*$/gm),
    ...plain.matchAll(/<(?:img|a)\b[^>]*?\s(?:src|href)=(?:"([^"\n]+)"|'([^'\n]+)')/gi),
  ];
  return found.map((m) => m[1] ?? m[2]);
}

// A result.md that is still the empty template does not close a job.
const closed = (file) => exists(file) && withoutCode(read(file)).split("\n").some((l) => l.trim() && !l.startsWith("#"));

export function check(root, now = new Date()) {
  const found = [];
  const add = (level, file, message) => found.push({ level, file: posix(path.relative(root, file)), message });
  const { work, synced } = settings(root);
  const docs = documents(root);

  // The index and the block in CLAUDE.md
  if (read(indexFile(root)) !== buildIndex(root)) add("error", indexFile(root), "index is out of date, /acta:sync renews it");
  const brain = brainFile(root);
  const brainText = exists(brain) ? read(brain) : "";
  const block = blockState(brainText);
  if (block === "none") add("error", brain, "the acta block is missing, /acta:start writes it");
  else if (block === "broken") add("error", brain, REPAIR);
  else if (!brainText.includes(brainBlock(root))) add("error", brain, "the acta block is from another version. Update acta first if it is older than the block, then /acta:start renews it");
  const hiding = shadow(root, brain);
  if (hiding) add("error", brain, `Claude Code does not read this file while ${posix(path.relative(root, hiding))} exists. Add a line with @${posix(path.relative(root, brain))} to a CLAUDE.md in this folder`);
  const brainLines = brainText.split("\n").length;
  if (brainLines > LIMITS.brain) add("warning", brain, `${brainLines} lines are loaded in every session, aim for less than ${LIMITS.brain}`);

  // Links, in documents, in the block and in path rules
  const rules = walk(path.join(root, ".claude", "rules"), markdown);
  for (const file of [...docs.map((d) => d.file), indexFile(root), ...(exists(brain) ? [brain] : []), ...rules]) {
    const text = withoutCode(read(file));
    for (const target of links(text)) {
      if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue;
      let clean = target.split("#")[0].split("?")[0];
      try { clean = decodeURIComponent(clean); } catch { /* keep the raw text */ }
      if (clean && !exists(path.resolve(path.dirname(file), clean))) add("error", file, `dead link: ${target}`);
    }
    if (file !== brain && !rules.includes(file)) continue;
    for (const match of text.matchAll(/`(docs\/[\w./-]+\.md)`/g)) {
      if (!exists(path.join(root, match[1]))) add("error", file, `names a document that does not exist: ${match[1]}`);
    }
  }

  // Documents
  const hidden = new Set(localOnly(root, docs.filter(listed)));
  for (const doc of hidden) add("info", doc.file, "ignored by git, so it is not in the index");
  const numbers = new Map();
  for (const doc of docs.filter(listed)) {
    const body = withoutCode(doc.body).split("\n").filter((l) => l.trim() && !l.startsWith("#"));
    const empty = body.filter((l) => /\bTBD\b|\{\{\w+\}\}/.test(l)).length;
    if (doc.rel !== "status.md" && (!body.length || empty / body.length >= 0.4)) add("warning", doc.file, "mostly empty: fill it or delete it");
    if (!doc.data.summary && !hidden.has(doc)) add("warning", doc.file, "no summary line, so the index can only guess when to open it");
    const lines = doc.body.trimEnd().split("\n").length;
    const limit = doc.rel === "status.md" ? LIMITS.status : LIMITS.document;
    if (lines > limit && !doc.rel.startsWith("research/")) add("warning", doc.file, `${lines} lines, split it or cut it below ${limit}`);
    if (isDecision(doc)) {
      const key = path.posix.join(path.posix.dirname(doc.rel), path.posix.basename(doc.rel).slice(0, 4));
      if (numbers.has(key)) add("error", doc.file, `same number as ${numbers.get(key)}`);
      else numbers.set(key, doc.rel);
      if (!DECISION_STATES.some((s) => state(doc).startsWith(s))) add("warning", doc.file, `status should be one of: ${DECISION_STATES.join(", ")}`);
    }
  }

  // Notes and reports that others could get
  const shared = () => { try { return !ignored(root, [path.join(root, work, "log", "report.md")]).size; } catch { return false; } };
  if (exists(path.join(root, work)) && inGit(path.resolve(root)) && shared()) {
    add("info", path.join(root, work), "git does not ignore this folder, so the notes and reports in it can be committed");
  }

  // Jobs that were never closed
  const jobs = path.join(root, work);
  if (exists(jobs)) {
    for (const name of fs.readdirSync(jobs).filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n)).sort()) {
      const age = Math.floor((now - new Date(`${name.slice(0, 10)}T00:00:00`)) / 86400000);
      if (!closed(path.join(jobs, name, "result.md")) && age >= STALE_JOB_DAYS) add("warning", path.join(jobs, name), `open for ${age} days without a filled result.md`);
    }
  }

  // How far the code has moved on since the last sync
  if (synced && git(root, "cat-file", "-t", synced) === "commit") {
    const behind = Number(git(root, "rev-list", "--count", `${synced}..HEAD`)) || 0;
    if (behind) add("info", indexFile(root), `${behind} commit(s) since the last sync`);
  } else if (synced && git(root, "rev-parse", "--git-dir")) {
    add("info", indexFile(root), "the commit of the last sync is not in this history");
  }
  return found;
}

// ---------- command line ----------

const HELP = `acta, project memory for Claude Code

  init [--language Turkish] [--work jobs]  create or refresh docs/index.md, docs/status.md, the work folder and the block in CLAUDE.md
  index [--synced]                         rebuild docs/index.md (--synced also stores the current commit)
  job <name>                               open a job folder with a brief
  decision <name>                          create the next numbered decision
  log <agent> <text>                       add a report to the log by hand
  check [--json]                           find dead links, empty or oversized documents and forgotten jobs

It works on the project you stand in.`;

export function main(argv) {
  const options = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    if (["--language", "--work"].includes(argv[i])) options[argv[i].slice(2)] = argv[++i];
    else if (argv[i].startsWith("--")) options[argv[i].slice(2)] = true;
    else words.push(argv[i]);
  }
  const [command, ...rest] = words;
  if (!command || options.help) return console.log(HELP);
  // The skills may run this script without a question, so it must not reach into another folder.
  if (options.root) throw new Error("--root is gone since 1.1.1. Go to the folder first.");
  const base = process.cwd();
  if (command === "init") return console.log(init(base, options).join("\n"));
  const root = findRoot(base);
  if (!root) throw new Error("This project has no acta memory yet. Run: init");
  if (command === "index") {
    const synced = options.synced ? git(root, "rev-parse", "--short=12", "HEAD") || undefined : undefined;
    write(inside(root, "docs", "index.md"), buildIndex(root, { synced }));
    return console.log("docs/index.md");
  }
  if (command === "job") return console.log(newJob(root, rest.join(" ")));
  if (command === "decision") return console.log(newDecision(root, rest.join(" ")));
  if (command === "log") return console.log(log(root, { agent: rest[0] || "agent", text: rest.slice(1).join(" ") }));
  if (command === "check") {
    const found = check(root);
    if (options.json) console.log(JSON.stringify(found, null, 2));
    else if (!found.length) console.log("No problems found.");
    else for (const level of ["error", "warning", "info"]) {
      const list = found.filter((f) => f.level === level);
      if (!list.length) continue;
      console.log(`${level} (${list.length})`);
      // One line for a fault that many files share.
      const byMessage = group(list, (f) => f.message);
      for (const [message, files] of byMessage) {
        if (files.length > 5) console.log(`  ${files.length} files: ${message}\n    ${files.map((f) => f.file).join(", ")}`);
        else for (const f of files) console.log(`  ${f.file}: ${message}`);
      }
    }
    if (found.some((f) => f.level === "error")) process.exitCode = 1;
    return;
  }
  throw new Error(`Unknown command: ${command}\n\n${HELP}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  if (process.argv[2] === "hook") {
    // Runs whenever an agent finishes. It must never disturb the session, so every failure is silent.
    try { logFromHook(JSON.parse(fs.readFileSync(0, "utf8"))); } catch { /* nothing to report */ }
  } else {
    try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 2; }
  }
}
