#!/usr/bin/env node
/* THE FLOOR IS A COUNT, AND THE COUNT IS PRINTED.
 *
 * He set it at 20:55 on 24 December: «وضيف كل مادة لا تقل عن 500 معلومة» - every subject carries at least 500
 * pieces of information. A floor that lives in a promise is a floor nobody can check, so this reads the items
 * out of the file the app is built from and prints the count per subject. It exits non-zero when any subject is
 * under the floor, which makes the build fail on the number rather than on somebody's memory of it.
 *
 *   node tools/alhayat-room/check-content-floor.mjs [--floor 500]
 *
 * The items live in alhayat-room/app/content-items.js, a separate file on purpose: content.js is the owner's own
 * lesson text and is not edited by us, so the reference items sit beside it and are merged at build time.
 */
import fs from "node:fs";

const args = process.argv.slice(2);
const f = args.indexOf("--floor");
const FLOOR = f >= 0 ? Number(args[f + 1]) : 500;

function load(file, expr) {
  const src = fs.readFileSync(file, "utf8");
  const window = {};
  return new Function("window", src + "\n;return " + expr + ";")(window);
}

let items = null;
try { items = load("alhayat-room/app/content-items.js", "window.CONTENT_ITEMS"); }
catch (e) { console.log("COULD-NOT-RUN: content-items.js did not load: " + e.message); process.exit(3); }
if (!items || typeof items !== "object") {
  console.log("COULD-NOT-RUN: content-items.js produced no items object");
  process.exit(3);
}

const subjects = Object.keys(items).sort();
let short = 0, total = 0;
console.log("subject".padEnd(14) + "topics".padEnd(9) + "items".padEnd(8) + "floor");
for (const s of subjects) {
  const topics = items[s] || {};
  let n = 0, t = 0;
  for (const k of Object.keys(topics)) { t++; n += (topics[k] || []).length; }
  total += n;
  const ok = n >= FLOOR;
  if (!ok) short++;
  console.log(s.padEnd(14) + String(t).padEnd(9) + String(n).padEnd(8) + (ok ? "met" : "SHORT by " + (FLOOR - n)));
}
console.log("total: " + total + " item(s) across " + subjects.length + " subject(s), floor " + FLOOR + " each");
if (short) { console.log("FAIL: " + short + " subject(s) below the floor"); process.exit(1); }
console.log("PASS: every subject meets the floor");
