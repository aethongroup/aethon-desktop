#!/usr/bin/env node
/* THE PAGE'S BYTES AND ITS LABEL MOVE TOGETHER, AND THIS SAYS SO AT THE PUSH.
 *
 * Measured 2026-12-25: app.js changed four times in half an hour while version.json still said 1.5.180, which was
 * already deployed. Every one of those pushes turned the deploy red on the shell's byte guard - the guard was right
 * each time, and four runs in a row looked like four deploy failures when the truth was one missing label bump.
 *
 * So the check happens where the mistake is made. A push that changes the page must move the label in the same push;
 * the message names the file that moved and the label that is burned, so the next person does not have to read a
 * deploy log to find out what happened.
 *
 * Usage: node tools/ci/page-bytes-need-a-label.mjs --base <sha> --head <sha>
 *        [--page alhayat-room/app/app.js] [--label alhayat-room/app/version.json]
 */
import { execFileSync } from "node:child_process";

const arg = (name, dflt) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};

const base = arg("base", "");
const head = arg("head", "HEAD");
const page = arg("page", "alhayat-room/app/app.js");
const label = arg("label", "alhayat-room/app/version.json");

/* A first push to a branch, or a base this checkout does not have, is not a case this check can speak about. It says
   so rather than passing quietly, because a check that cannot run must not look like a check that passed. */
if (!base || /^0+$/.test(base)) {
  console.log("no base commit on this push, so there is no diff to judge - nothing to check");
  process.exit(0);
}

const changed = (() => {
  try {
    return execFileSync("git", ["diff", "--name-only", base, head], { encoding: "utf8" })
      .split("\n").map((s) => s.trim()).filter(Boolean);
  } catch (e) {
    console.log("COULD-NOT-RUN: git could not diff " + base.slice(0, 9) + ".." + head.slice(0, 9) + " - " + e.message);
    process.exit(3);
  }
})();

const pageMoved = changed.includes(page);
const labelMoved = changed.includes(label);

if (!pageMoved) {
  console.log(page + " did not change in this push - nothing to check");
  process.exit(0);
}
if (labelMoved) {
  console.log(page + " changed and " + label + " moved with it - the label follows the page");
  process.exit(0);
}

let version = "(unreadable)";
try { version = JSON.parse(execFileSync("git", ["show", head + ":" + label], { encoding: "utf8" })).version || version; } catch (_) {}

console.log("REFUSED: " + page + " changed in this push and " + label + " did not.");
console.log("  the label is still " + version + ", which is the version already deployed - that label is burned.");
console.log("  bump version (and webVersion) in " + label + " in the same push, then push again.");
console.log("  a page whose bytes changed under a deployed label is a payload every installed app refuses, so the");
console.log("  deploy would go red on the shell's byte guard anyway - this says it before the run starts.");
process.exit(1);
