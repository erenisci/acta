#!/usr/bin/env node
// acta: the mechanical part of project memory. Node 18+, no dependencies.
// Everything a script can do reliably lives here, so that no tokens are spent on it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const FORMAT = path.join(here, "..", "format");
const START = "<!-- acta:index:start -->";
const END = "<!-- acta:index:end -->";
const LIMITS = { document: 200, status: 60, brain: 200, summary: 160 };
const STALE_JOB_DAYS = 14;
const QUIET_AGENTS = new Set(["Explore", "Plan", "claude-code-guide", "statusline-setup"]);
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
    const pair = /^([A-Za-z][\w-]*):\s*(.*?)\s*$/.exec(line);
    if (pair) data[pair[1]] = pair[2].replace(/^(["'])(.*)\1$/, "$2");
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
      return keep(entry.name) ? [full] : [];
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

function git(root, ...args) {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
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

function settings(root) {
  const data = exists(indexFile(root)) ? frontmatter(read(indexFile(root))).data : {};
  return { language: data.language || "English", work: data.work || "work", synced: data.synced || "" };
}

const workDir = (root) => path.join(root, settings(root).work);

// The rule file is the one thing in the work folder that git keeps. Without it, a clone would commit the notes.
const IGNORE = "# Working notes and agent logs stay on this computer. Keep this file in git, so that this is true in every clone.\n# Delete it to keep the notes in git as well.\n*\n!.gitignore\n";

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
const isDecision = (doc) => /(^|\/)(decisions|adr)\/\d{4}-/.test(doc.rel);
const isSpec = (doc) => doc.rel.startsWith("specs/");
const state = (doc) => (doc.data.status || "").toLowerCase();

export function buildIndex(root, { synced } = {}) {
  const now = settings(root);
  const docs = documents(root).filter(listed);
  const row = (d) => `- [${d.title}](${d.rel})${d.summary ? `: ${d.summary}` : ""}`;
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

export function brainFile(root) {
  // Claude Code reads AGENTS.md only while there is no CLAUDE.md, so never create a second file next to it.
  const candidates = ["CLAUDE.md", path.join(".claude", "CLAUDE.md"), "AGENTS.md"].map((f) => path.join(root, f));
  return candidates.find((f) => exists(f) && read(f).includes(START)) || candidates.find(exists) || candidates[0];
}

export function brainBlock(root) {
  const { language, work } = settings(root);
  return `${START}\n${fill(template("brain.md"), { language, work }).trim()}\n${END}`;
}

function writeBrain(root) {
  const file = brainFile(root);
  const current = exists(file) ? read(file) : `# ${path.basename(path.resolve(root))}\n`;
  const block = brainBlock(root);
  const from = current.indexOf(START);
  const to = current.indexOf(END);
  const next =
    from >= 0 && to > from
      ? current.slice(0, from) + block + current.slice(to + END.length)
      : `${current.trimEnd()}\n\n${block}\n`;
  if (next !== current || !exists(file)) write(file, next);
  return file;
}

// ---------- commands ----------

export function init(root, { language, work } = {}) {
  const made = [];
  const now = settings(root);
  const folder = work || now.work;
  if (!/^[\w.-]+$/.test(folder) || folder === ".." || folder === ".") throw new Error(`Not a folder name: ${folder}`);
  const known = exists(indexFile(root)) && frontmatter(read(indexFile(root))).data.acta;
  if (!known && exists(path.join(root, folder)) && fs.readdirSync(path.join(root, folder)).length) {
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
  if (!known && !exists(ignore)) {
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
  write(file, fill(template("decision.md"), { name, summary: yaml(name), date: today(now) }));
  return posix(path.relative(root, file));
}

const SECRET = /(AKIA[0-9A-Z]{16}|AIza[\w-]{35}|gh[pousr]_\w{36,}|github_pat_\w{50,}|sk-[\w-]{20,}|xox[abprs]-[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$))/g;
const redact = (text) => text.replace(SECRET, "[secret removed]");

export function log(root, { agent, text, id = "" }, now = new Date()) {
  openWork(root);
  const clean = redact(text || "").trim();
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const stamp = `${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const dir = path.join(workDir(root), "log");
  const name = `${stamp}-${slugify(agent) || "agent"}${id ? `-${slugify(id).slice(-6)}` : ""}.md`;
  const first = clean.split("\n").map((l) => l.replace(/^[#>*\-\s]+/, "").replace(/[*|]/g, "").trim()).find(Boolean) || "(no report)";
  const work = settings(root).work.replace(/[.]/g, "\\.");
  const job = new RegExp(`${work}/(\\d{4}-\\d{2}-\\d{2}-[a-z0-9-]+)`).exec(posix(clean).replace(/\\/g, "/"))?.[1] || "-";
  write(path.join(dir, month, name), `# ${agent}, ${today(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}\n\nJob: ${job}\n\n${clean || "(no report)"}\n`);
  const list = path.join(dir, `${month}.md`);
  if (!exists(list)) write(list, `# Agent log ${month}\n\nOldest first. Each line links to the full report.\n\n`);
  const short = first.length > 140 ? `${first.slice(0, 139)}…` : first;
  fs.appendFileSync(list, `- ${today(now)} ${pad(now.getHours())}:${pad(now.getMinutes())} · ${agent} · ${job} · [${short.replace(/[[\]]/g, "")}](${month}/${name})\n`);
  return posix(path.relative(root, path.join(dir, month, name)));
}

export function logFromHook(input) {
  const agent = input.agent_type || "agent";
  if (QUIET_AGENTS.has(agent)) return null;
  const root = findRoot(input.cwd || process.cwd());
  return root ? log(root, { agent, text: input.last_assistant_message, id: input.agent_id }) : null;
}

function withoutCode(text) {
  return text.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, "").replace(/<!--[\s\S]*?-->/g, "");
}

export function check(root, now = new Date()) {
  const found = [];
  const add = (level, file, message) => found.push({ level, file: posix(path.relative(root, file)), message });
  const { work, synced } = settings(root);
  const docs = documents(root);

  // The index and the block in CLAUDE.md
  if (read(indexFile(root)) !== buildIndex(root)) add("error", indexFile(root), "index is out of date, run: acta index");
  const brain = brainFile(root);
  const brainText = exists(brain) ? read(brain) : "";
  if (brainText.split(START).length !== 2 || brainText.split(END).length !== 2) add("error", brain, "the acta block is missing or doubled, run: acta init");
  else if (!brainText.includes(brainBlock(root))) add("error", brain, "the acta block is from another version, run: acta init");
  const brainLines = brainText.split("\n").length;
  if (brainLines > LIMITS.brain) add("warning", brain, `${brainLines} lines are loaded in every session, aim for less than ${LIMITS.brain}`);

  // Links, in documents, in the block and in path rules
  const rules = walk(path.join(root, ".claude", "rules"), markdown);
  for (const file of [...docs.map((d) => d.file), indexFile(root), ...(exists(brain) ? [brain] : []), ...rules]) {
    const text = withoutCode(read(file));
    for (const match of text.replace(/`[^`\n]*`/g, "").matchAll(/\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)) {
      const target = match[1];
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
  const numbers = new Map();
  for (const doc of docs.filter(listed)) {
    const body = withoutCode(doc.body).split("\n").filter((l) => l.trim() && !l.startsWith("#"));
    const empty = body.filter((l) => /\bTBD\b|\{\{\w+\}\}/.test(l)).length;
    if (doc.rel !== "status.md" && (!body.length || empty / body.length >= 0.4)) add("warning", doc.file, "mostly empty: fill it or delete it");
    if (!doc.data.summary) add("warning", doc.file, "no summary line, so the index can only guess when to open it");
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

  // Jobs that were never closed
  const jobs = path.join(root, work);
  if (exists(jobs)) {
    for (const name of fs.readdirSync(jobs).filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n)).sort()) {
      const age = Math.floor((now - new Date(`${name.slice(0, 10)}T00:00:00`)) / 86400000);
      if (!exists(path.join(jobs, name, "result.md")) && age >= STALE_JOB_DAYS) add("warning", path.join(jobs, name), `open for ${age} days without result.md`);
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

  --root <folder>                          work on another folder than the current one`;

export function main(argv) {
  const options = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    if (["--root", "--language", "--work"].includes(argv[i])) options[argv[i].slice(2)] = argv[++i];
    else if (argv[i].startsWith("--")) options[argv[i].slice(2)] = true;
    else words.push(argv[i]);
  }
  const [command, ...rest] = words;
  if (!command || options.help) return console.log(HELP);
  const base = path.resolve(options.root || ".");
  if (command === "init") return console.log(init(base, options).join("\n"));
  const root = findRoot(base);
  if (!root) throw new Error("This project has no acta memory yet. Run: init");
  if (command === "index") {
    const synced = options.synced ? git(root, "rev-parse", "--short=12", "HEAD") || undefined : undefined;
    write(indexFile(root), buildIndex(root, { synced }));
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
