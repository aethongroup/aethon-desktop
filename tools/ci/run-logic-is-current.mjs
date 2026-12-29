#!/usr/bin/env node
/* run-logic-is-current.mjs - did the run I am reading execute the logic I am reading?
 *
 * WHY. On 2026-12-29 three separate readings attributed a failure to the current code when the run had executed
 * an older commit: eon's icon gate (the stamp fix landed 19 minutes after the run started), almahdy's and nur's
 * (both runs predated the path fix by hours), and the orion-web audit (its fix landed 36 minutes after the run
 * began). Each time the log carried no marker of which version of the logic it ran, and each time the wrong
 * sentence was one grep away from being right.
 *
 * This answers that one question from two facts the API already holds: the run's head_sha, and the newest commit
 * that touched the path whose logic is in question. If the head is an ancestor of that commit, the run executed
 * older logic and anything it says about that path is about the older logic - STALE, naming the commit it missed.
 *
 * USAGE
 *   node tools/ci/run-logic-is-current.mjs --repo aethongroup/aethon-desktop --run 52496594739 \
 *        --path .github/workflows/eon-android-build.yml [--path ...]
 *   node tools/ci/run-logic-is-current.mjs --self-test
 *
 * TOKEN: GITHUB_TOKEN, or the file named by GITHUB_TOKEN_FILE.
 * EXIT  0 the run executed the current logic for every path given; 1 at least one path moved after the run's head
 *       (STALE, naming the commit); 3 nothing could be read, naming what (never a silent pass).
 */
import { readFileSync } from "node:fs";

const API = "https://api.github.com";
const SELFTEST = process.argv.includes("--self-test");

function flag(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function flagAll(name) {
  const out = [];
  process.argv.forEach((a, i) => { if (a === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]); });
  return out;
}
function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const f = process.env.GITHUB_TOKEN_FILE || "/home/sandbox/.vault/github-token-instinct-land-lane-dcdcf7/password";
  try { return readFileSync(f, "utf8").trim(); } catch { return ""; }
}

/* THE DECISION IS PURE, so the self-test exercises the same code the run does. `head` and `newest` are commit
   shas; `ancestor` is whether head is an ancestor of newest, read from the compare API. */
export function judge({ head, newest, ancestor, path, newestSubject }) {
  // THE EQUAL CASE COMES FIRST. Found by using the tool on desk-card-tap on 2026-12-29: the caller skips the
  // compare API when head and newest are the same sha, so ancestor stayed null and this function answered
  // COULD-NOT-RUN about a run that was trivially current. A guard placed before the case it protects hides it.
  if (head && newest && head === newest) {
    return { code: 0, line: `CURRENT: ${path}: the run's head ${head.slice(0, 9)} is the newest commit that touched it` };
  }
  if (!head || !newest || ancestor === null) {
    return { code: 3, line: `COULD-NOT-RUN: ${path}: head ${head || "unread"} or newest ${newest || "unread"} could not be read, so whether this run executed the current logic is unknown` };
  }
  if (head === newest) return { code: 0, line: `CURRENT: ${path}: the run's head ${head.slice(0, 9)} is the newest commit that touched it` };
  if (ancestor) {
    return { code: 1, line: `STALE: ${path}: the run's head ${head.slice(0, 9)} is older than ${newest.slice(0, 9)} (${newestSubject || "no subject"}), so this run executed the older logic and says nothing about the current one` };
  }
  return { code: 0, line: `CURRENT: ${path}: the run's head ${head.slice(0, 9)} is not an ancestor of ${newest.slice(0, 9)}, so the run already carries it` };
}

if (SELFTEST) {
  let failed = 0;
  const want = (input, code, needle, label) => {
    const got = judge(input);
    const ok = got.code === code && got.line.includes(needle);
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` -> got ${got.code}: ${got.line}`}`);
    if (!ok) failed++;
  };
  want({ head: "a", newest: "a", ancestor: null, path: "p" }, 0, "is the newest commit", "head equal to the newest commit is CURRENT even when no comparison was made");
  want({ head: "a", newest: "a", ancestor: false, path: "p" }, 0, "is the newest commit", "head equal to the newest commit is CURRENT");
  want({ head: "a", newest: "b", ancestor: true, path: "p", newestSubject: "the fix" }, 1, "executed the older logic", "a head that is an ancestor of a later fix is STALE, naming the fix");
  want({ head: "b", newest: "a", ancestor: false, path: "p" }, 0, "already carries it", "a head that already contains the newest commit is CURRENT");
  want({ head: "", newest: "a", ancestor: false, path: "p" }, 3, "could not be read", "an unread head is COULD-NOT-RUN, not a pass");
  want({ head: "a", newest: "b", ancestor: null, path: "p" }, 3, "could not be read", "an unread comparison is COULD-NOT-RUN, not a pass");
  console.log(failed ? `FAIL self-test: ${failed} case(s)` : "self-test: six cases - equal head with no comparison, equal head, stale head naming the fix, head already carrying it, an unread head, and an unread comparison");
  process.exit(failed ? 1 : 0);
}

const repo = flag("repo");
const run = flag("run");
const paths = flagAll("path");
if (!repo || !run || !paths.length) {
  console.error("usage: run-logic-is-current.mjs --repo owner/name --run <id> --path <file> [--path ...] | --self-test");
  process.exit(2);
}
const T = token();
if (!T) { console.log("COULD-NOT-RUN: no token, so neither the run nor its history could be read"); process.exit(3); }
const H = { Authorization: `Bearer ${T}`, Accept: "application/vnd.github+json" };
const get = async (u) => {
  const r = await fetch(`${API}${u}`, { headers: H });
  if (!r.ok) return null;
  return r.json();
};

const runDoc = await get(`/repos/${repo}/actions/runs/${run}`);
if (!runDoc) { console.log(`COULD-NOT-RUN: run ${run} could not be read, so nothing about its logic is known`); process.exit(3); }
const head = runDoc.head_sha;

let worst = 0;
for (const path of paths) {
  const commits = await get(`/repos/${repo}/commits?path=${encodeURIComponent(path)}&per_page=1`);
  const newest = Array.isArray(commits) && commits[0] ? commits[0].sha : "";
  const newestSubject = Array.isArray(commits) && commits[0] ? (commits[0].commit?.message || "").split("\n")[0] : "";
  let ancestor = null;
  if (head && newest && head !== newest) {
    const cmp = await get(`/repos/${repo}/compare/${head}...${newest}`);
    if (cmp && cmp.status) ancestor = cmp.status === "ahead";
  }
  const v = judge({ head, newest, ancestor, path, newestSubject });
  console.log(v.line);
  if (v.code !== 0) worst = Math.max(worst, v.code);
}
process.exit(worst);
