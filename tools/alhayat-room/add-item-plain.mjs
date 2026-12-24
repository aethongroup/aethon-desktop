#!/usr/bin/env node
/* Add `plain` explanations to content-items.js from a patch file, by the item's own text.
 *
 * The patch is { "<subject>": { "<index>": "<explanation>" } }, where the index is the item's position across the
 * subject's topics in order - the numbering dump-items.mjs prints. Each explanation is written after that item's `en`
 * line, so the rest of the file keeps its formatting and the diff is exactly the added lines.
 *
 * The item is located by its own `ar` text, which is unique per item, rather than by line number: a line number
 * survives one edit and then writes an explanation under the wrong item, which is the kind of mistake a student reads
 * and nobody catches.
 *
 * usage: node tools/alhayat-room/add-item-plain.mjs --patch patch.json [--file content-items.js] [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i >= 0 ? process.argv[i + 1] : d; };
const patchFile = arg("patch");
if (!patchFile) { console.error("usage: add-item-plain.mjs --patch patch.json [--file content-items.js] [--dry-run]"); process.exit(2); }
const file = arg("file", path.join("alhayat-room", "app", "content-items.js"));
const dry = process.argv.includes("--dry-run");
/* --replace REWRITES AN EXPLANATION THAT IS ALREADY THERE. The first version only ever added, which was right while
   every item was empty - and wrong the moment the checker caught 51 explanations that repeated their own item word
   for word: the tool skipped them and its own read-back then failed, which is the tool telling the truth about a
   job it cannot do. Replacing keeps one code path and one read-back for both cases. */
const replace = process.argv.includes("--replace");

const patch = JSON.parse(fs.readFileSync(patchFile, "utf8"));
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
const items = sandbox.window.CONTENT_ITEMS;

let text = fs.readFileSync(file, "utf8");
let added = 0, skipped = 0;
const problems = [];
for (const subject of Object.keys(patch)) {
  if (!items[subject]) { problems.push(`no subject ${subject} in the file`); continue; }
  const flat = [];
  for (const topic of Object.keys(items[subject])) for (const it of items[subject][topic]) flat.push(it);
  for (const key of Object.keys(patch[subject])) {
    const i = Number(key);
    const it = flat[i];
    if (!it) { problems.push(`${subject}[${i}] does not exist`); continue; }
    const plain = String(patch[subject][key]).trim();
    if (!plain) { problems.push(`${subject}[${i}] has an empty explanation`); continue; }
    if (it.plain && !replace) { skipped++; continue; }
    if (it.plain && replace) {
      const oldField = '"plain": ' + JSON.stringify(it.plain) + ",";
      const subjStart0 = text.indexOf('"' + subject + '": {');
      const at0 = subjStart0 < 0 ? -1 : text.indexOf(oldField, subjStart0);
      if (at0 < 0) { problems.push(`${subject}[${i}] carries an explanation but its field was not found`); continue; }
      text = text.slice(0, at0) + '"plain": ' + JSON.stringify(plain) + "," + text.slice(at0 + oldField.length);
      added++;
      continue;
    }
    const anchor = '"ar": ' + JSON.stringify(it.ar);
    /* WITHIN THIS SUBJECT'S OWN BLOCK, NOT THE WHOLE FILE. The two subjects share item text - "Ctrl+Z يرجّع آخر خطوة"
       is in both word and excel - so a search from the top of the file found the word item and wrote the excel
       explanation into it, leaving the excel item without one and the word item with two. Measured on the third run:
       60 written, 58 counted. The search starts at the subject's own opening brace. */
    const subjStart = text.indexOf('"' + subject + '": {');
    const at = subjStart < 0 ? -1 : text.indexOf(anchor, subjStart);
    if (at < 0) { problems.push(`${subject}[${i}] could not be found by its own text`); continue; }
    const enAt = text.indexOf('"en": ', at);
    if (enAt < 0) { problems.push(`${subject}[${i}] has no en line after its ar line`); continue; }
    const lineEnd = text.indexOf("\n", enAt);
    /* THE EN LINE IS USUALLY THE ITEM'S LAST FIELD, SO IT CARRIES NO TRAILING COMMA - and an insertion that assumes one
       produces a file that will not parse. Measured on the first run of this tool: 70 explanations written and every
       one of them a syntax error. The line is rewritten with its comma and the explanation follows it. */
    const enLine = text.slice(enAt, lineEnd).replace(/,\s*$/, "").trimEnd();
    /* THE EXPLANATION ALWAYS ENDS WITH A COMMA. This file is a JavaScript object literal, where a trailing comma is
       legal, and some items carry fields after `en` (kind, topic, lesson) while others end there - so a version that
       wrote the comma only when another field followed produced a file that would not parse on the items that end at
       `en`. Measured on the second run: 60 written, the first item without a following field broke the parse. */
    text = text.slice(0, enAt) + enLine + ",\n    " + '"plain": ' + JSON.stringify(plain) + "," + text.slice(lineEnd);
    added++;
  }
}
if (problems.length) { for (const p of problems) console.error("FAIL: " + p); process.exit(1); }
if (dry) { console.log(`dry run: would add ${added}, ${skipped} already had one`); process.exit(0); }
fs.writeFileSync(file, text);
/* THE FILE IS READ BACK AND EVERY ITEM IS ASKED FOR ITS EXPLANATION. A write that reports success and landed on the
   wrong item is the failure this tool already produced once, and the only thing that catches it is reading the object
   it acted on rather than the text it wrote. */
const after = { window: {} };
vm.runInNewContext(fs.readFileSync(file, "utf8"), after, { filename: file });
const got = after.window.CONTENT_ITEMS;
let wrong = 0;
for (const subject of Object.keys(patch)) {
  const flat = [];
  for (const topic of Object.keys(got[subject])) for (const it of got[subject][topic]) flat.push(it);
  for (const key of Object.keys(patch[subject])) {
    const want = String(patch[subject][key]).trim();
    const have = flat[Number(key)] && flat[Number(key)].plain;
    if (have !== want) { wrong++; console.error(`FAIL: ${subject}[${key}] does not carry the explanation it was given`); }
  }
}
if (wrong) { console.error(`FAIL: ${wrong} explanation(s) did not land on their item`); process.exit(1); }
console.log(`added ${added}, ${skipped} already had one, and every patched item reads back its own explanation, in ${file}`);
