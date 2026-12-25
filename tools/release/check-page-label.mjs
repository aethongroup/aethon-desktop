#!/usr/bin/env node
/* PAGE BYTES MOVE WITH A LABEL, IN THE SAME COMMIT.
 *
 * Twice tonight a lane changed the room's page bytes and left app/version.json alone, so the tree derived a new build
 * under a label the site was already serving: 754713f81 swapped three brand PNGs at 1.5.225, and 78ff6f8 changed app.js
 * at 1.5.227. Both were caught by the deploy's bytes guard, which is the right guard in the wrong place - by then the
 * work is committed, announced and waiting on someone to notice. This is that guard's own reasoning one step earlier.
 *
 * The rule: a commit that touches a file the room's page loads must move alhayat-room/app/version.json in the same
 * commit. Not the push, not the series - the commit, because that is the unit that gets reverted, cherry-picked and
 * blamed. A commit that moves the label and nothing else is fine (that is a cut). A commit that moves both is fine.
 *
 * What counts as page bytes: anything under alhayat-room/app/ that the page can load, by extension, minus version.json
 * itself (it is the label) and minus files git does not track.
 *
 *   node tools/release/check-page-label.mjs --range origin/main..HEAD     (what a push would add)
 *   node tools/release/check-page-label.mjs --range <base>..<tip>
 *   node tools/release/check-page-label.mjs --rev HEAD                    (one commit)
 *   node tools/release/check-page-label.mjs --self-test
 *
 * Exit 0 when every commit is labelled, 1 when one is not (naming the files and the label that did not move), 2 on a
 * usage or git error, so a hook can tell "refused" from "broken".
 */
import { execFileSync } from "node:child_process";

const APP = "alhayat-room/app";
const LABEL = `${APP}/version.json`;
/* What the page loads. Deliberately by extension and not by a hand-kept list: a new stylesheet or a new icon is page
   bytes the moment it lands, and a list someone forgets to extend is how this defect gets back in. */
const PAGE_EXT = new Set([
  ".html", ".htm", ".js", ".mjs", ".css", ".json", ".webmanifest",
  ".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".ico",
  ".woff", ".woff2", ".ttf", ".otf",
]);

const git = (args, opts = {}) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, ...opts }).trim();

function extOf(p) {
  const base = p.slice(p.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot).toLowerCase();
}

function isPageByte(p) {
  if (!p.startsWith(APP + "/")) return false;
  if (p === LABEL) return false;
  return PAGE_EXT.has(extOf(p));
}

/* A commit's own change, against its first parent. A root commit is compared with the empty tree, and a merge is
   compared with its first parent - a merge that resolves a conflict into page bytes without a label is the same
   defect, and skipping merges is how a check grows a hole. */
function filesOf(rev) {
  const parents = git(["rev-list", "--parents", "-n", "1", rev]).split(/\s+/).slice(1);
  const base = parents.length ? parents[0] : git(["hash-object", "-t", "tree", "/dev/null"]).trim();
  const out = git(["diff", "--name-status", "--no-renames", base, rev]);
  return out ? out.split("\n").map((l) => l.split("\t")) : [];
}

function labelOf(rev) {
  try {
    const doc = JSON.parse(git(["show", `${rev}:${LABEL}`]));
    return doc.version || "(no version field)";
  } catch {
    return "(no version.json)";
  }
}

function checkCommit(rev) {
  const rows = filesOf(rev);
  const page = rows.filter(([, p]) => isPageByte(p)).map(([st, p]) => `${st} ${p}`);
  const movedLabel = rows.some(([, p]) => p === LABEL);
  if (!page.length || movedLabel) return null;
  return { rev, short: rev.slice(0, 9), subject: git(["log", "-1", "--format=%s", rev]), page, label: labelOf(rev) };
}

function checkRange(spec) {
  const commits = git(["rev-list", spec]).split("\n").filter(Boolean);
  const bad = [];
  for (const rev of commits) {
    const r = checkCommit(rev);
    if (r) bad.push(r);
  }
  return bad;
}

function report(bad) {
  for (const b of bad) {
    console.error(`REFUSED: ${b.short} "${b.subject}" changes page bytes without moving the label.`);
    for (const f of b.page.slice(0, 12)) console.error(`    ${f}`);
    if (b.page.length > 12) console.error(`    ... and ${b.page.length - 12} more`);
    console.error(`  the label this commit leaves in place: ${b.label} (${LABEL} is not in the diff)`);
    console.error(`  a tree that derives a new build under a label the site already serves is refused at deploy; move the label in this commit.`);
  }
  console.error(`REFUSED: ${bad.length} commit(s) change what the page loads without a new label.`);
}

/* ---------------- self-test: the rule, the exception, and the case that catches tonight ---------------- */
function selfTest() {
  const tmp = execFileSync("mktemp", ["-d"], { encoding: "utf8" }).trim();
  const run = (args, cwd = tmp) => execFileSync(process.execPath, [new URL(import.meta.url).pathname, ...args], { cwd, encoding: "utf8", stdio: "pipe" });
  const sh = (args) => git(args, { cwd: tmp });
  let pass = 0, total = 0;
  const caseOf = (name, want, fn) => {
    total++;
    let got = 0, out = "";
    try { fn(); } catch (e) { got = e.status ?? 1; out = `${e.stderr || ""}${e.stdout || ""}`; }
    if (got === want) { pass++; console.log(`PASS self-test: ${name} (exit ${got})`); }
    else console.log(`FAIL self-test: ${name}: exit ${got}, wanted ${want}\n${out.split("\n").slice(0, 6).map((l) => "    " + l).join("\n")}`);
    return out;
  };
  try {
    sh(["init", "-q"]);
    sh(["config", "user.email", "t@example.com"]);
    sh(["config", "user.name", "t"]);
    execFileSync("mkdir", ["-p", `${tmp}/${APP}/lib`]);
    execFileSync("sh", ["-c", `printf '{"version":"1.5.1"}\\n' > "${tmp}/${LABEL}"`]);
    execFileSync("sh", ["-c", `printf 'body{}\\n' > "${tmp}/${APP}/styles.css"`]);
    execFileSync("sh", ["-c", `printf 'x\\n' > "${tmp}/README.md"`]);
    sh(["add", "-A"]); sh(["commit", "-qm", "base"]);
    const base = sh(["rev-parse", "HEAD"]);

    caseOf("page bytes and the label together", 0, () => {
      execFileSync("sh", ["-c", `printf 'body{color:red}\\n' > "${tmp}/${APP}/styles.css"`]);
      execFileSync("sh", ["-c", `printf '{"version":"1.5.2"}\\n' > "${tmp}/${LABEL}"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "both"]);
      run(["--range", `${base}..HEAD`]);
    });

    const afterBoth = sh(["rev-parse", "HEAD"]);
    const out = caseOf("page bytes alone - tonight's defect", 1, () => {
      execFileSync("sh", ["-c", `printf 'body{color:blue}\\n' > "${tmp}/${APP}/styles.css"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "css only"]);
      run(["--range", `${afterBoth}..HEAD`]);
    });
    if (!/styles\.css/.test(out)) console.log("FAIL self-test: the refusal did not name the file that moved");
    if (!/1\.5\.2/.test(out)) console.log("FAIL self-test: the refusal did not name the label left in place");

    const afterBad = sh(["rev-parse", "HEAD"]);
    caseOf("a label-only cut", 0, () => {
      execFileSync("sh", ["-c", `printf '{"version":"1.5.3"}\\n' > "${tmp}/${LABEL}"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "cut"]);
      run(["--range", `${afterBad}..HEAD`]);
    });

    const afterCut = sh(["rev-parse", "HEAD"]);
    caseOf("a file the page does not load", 0, () => {
      execFileSync("sh", ["-c", `printf 'more\\n' > "${tmp}/README.md"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "docs"]);
      run(["--range", `${afterCut}..HEAD`]);
    });

    caseOf("a page byte outside the app directory", 0, () => {
      execFileSync("sh", ["-c", `mkdir -p "${tmp}/alhayat-room/check" && printf 'x\\n' > "${tmp}/alhayat-room/check/a.js"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "a check script"]);
      run(["--range", `HEAD~1..HEAD`]);
    });

    /* The case a range check would miss if it only looked at the tip: the label moves in the second commit of the
       series, so the series as a whole is labelled and the first commit alone is not. That is the commit that gets
       reverted on its own, so it is refused by itself. */
    const tip = sh(["rev-parse", "HEAD"]);
    caseOf("a series whose label moves in the last commit", 1, () => {
      execFileSync("sh", ["-c", `printf 'a{}\\n' > "${tmp}/${APP}/a.css"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "a.css without label"]);
      execFileSync("sh", ["-c", `printf '{"version":"1.5.4"}\\n' > "${tmp}/${LABEL}"`]);
      sh(["add", "-A"]); sh(["commit", "-qm", "cut after the fact"]);
      run(["--range", `${tip}..HEAD`]);
    });

    console.log(`self-test: ${pass}/${total}`);
    return pass === total ? 0 : 1;
  } finally {
    execFileSync("rm", ["-rf", tmp]);
  }
}

const args = process.argv.slice(2);
const val = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null; };

if (args.includes("--self-test")) process.exit(selfTest());

try {
  const range = val("range");
  const rev = val("rev");
  let bad = [];
  if (range) {
    /* A new branch: the remote side is all zeros, so there is no base. Check the tip and say so rather than silently
       passing everything. */
    const [a, b] = range.split("..");
    if (a && /^0+$/.test(a)) { const r = checkCommit(b); if (r) bad = [r]; console.error("note: no base commit on the remote side; checked the tip only."); }
    else bad = checkRange(range);
  } else if (rev) {
    const r = checkCommit(rev);
    if (r) bad = [r];
  } else {
    console.error("usage: check-page-label.mjs --range A..B | --rev SHA | --self-test");
    process.exit(2);
  }
  if (bad.length) { report(bad); process.exit(1); }
  process.exit(0);
} catch (e) {
  console.error(`check-page-label: ${e.message}`);
  process.exit(2);
}
