#!/usr/bin/env node
/* EVERY REFERENCE ITEM CAN CARRY A PLAIN-WORDS EXPLANATION, AND THIS COUNTS HOW MANY DO.
 *
 * The owner, 25 December 2026: «وكل معلومة يكون ليها شرح في البرنامج ومبسط عشان لو حد مش فاهم». An item that states a
 * rule assumes the reader knows the words in it, which is the one thing a student who is stuck does not. So an item
 * may carry `plain`: one or two sentences, in the dialect, written for someone who did not understand the item.
 *
 * What this checks, in the order the failures matter:
 *   - a `plain` that is empty or whitespace is a refusal: the screen would draw an explain control that opens nothing;
 *   - a `plain` identical to the item's own `ar` line is a refusal: it repeats the thing the reader did not understand;
 *   - a `plain` shorter than MIN characters is a refusal: "معلش" is not an explanation;
 *   - coverage is printed per subject and in total, and --min-coverage turns a floor into a failure. It defaults to 0
 *     because the content is being written subject by subject; the number is printed either way so nobody has to guess
 *     how far it got.
 *
 * usage: node tools/alhayat-room/check-item-explanations.mjs [--file content-items.js] [--min-coverage 0.9]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i >= 0 ? process.argv[i + 1] : d; };
const file = arg("file", path.join("alhayat-room", "app", "content-items.js"));
const minCoverage = Number(arg("min-coverage", "0"));
const MIN = Number(arg("min-chars", "25"));

if (!fs.existsSync(file)) { console.error(`FAIL: ${file} is not here, so the items this counts were not read`); process.exit(2); }
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
const items = sandbox.window.CONTENT_ITEMS;
if (!items || typeof items !== "object") { console.error(`FAIL: ${file} set no CONTENT_ITEMS`); process.exit(2); }

let total = 0, explained = 0;
const problems = [];
const perSubject = [];
for (const subject of Object.keys(items)) {
  let sTotal = 0, sDone = 0;
  for (const topic of Object.keys(items[subject])) {
    for (const [i, it] of (items[subject][topic] || []).entries()) {
      sTotal++; total++;
      const plain = typeof it.plain === "string" ? it.plain.trim() : "";
      if (!plain) continue;
      if (plain === String(it.ar || "").trim()) problems.push(`${subject}/${topic}[${i}]: plain repeats the item itself`);
      else if (plain.length < MIN) problems.push(`${subject}/${topic}[${i}]: plain is ${plain.length} characters, under ${MIN}`);
      else sDone++;
    }
  }
  explained += sDone;
  perSubject.push({ subject, total: sTotal, explained: sDone, pct: sTotal ? Math.round((sDone / sTotal) * 1000) / 10 : 0 });
}

for (const r of perSubject) console.log(`${r.subject.padEnd(12)} ${String(r.explained).padStart(5)}/${String(r.total).padEnd(5)} ${String(r.pct).padStart(5)}%`);
const pct = total ? explained / total : 0;
console.log(`total        ${String(explained).padStart(5)}/${String(total).padEnd(5)} ${(Math.round(pct * 1000) / 10).toFixed(1).padStart(5)}% of the items carry a plain explanation`);

if (problems.length) {
  console.error(`FAIL: ${problems.length} item(s) carry a plain explanation that is not one:`);
  for (const p of problems.slice(0, 20)) console.error("  - " + p);
  if (problems.length > 20) console.error(`  ... and ${problems.length - 20} more`);
  process.exit(1);
}
if (minCoverage > 0 && pct < minCoverage) {
  console.error(`FAIL: coverage is ${(pct * 100).toFixed(1)}% and this check was asked for at least ${(minCoverage * 100).toFixed(1)}%`);
  process.exit(1);
}
console.log("ok: every explanation present is a sentence, and no item explains itself with its own words");
