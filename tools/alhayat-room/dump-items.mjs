#!/usr/bin/env node
/* Print a subject's reference items in order: index, topic, Arabic line, English line.
 * The index is the one add-item-plain.mjs patches by, so a batch of explanations is written against exactly the items
 * this prints. usage: node tools/alhayat-room/dump-items.mjs <subject> [from] [to] */
import fs from "node:fs";
import vm from "node:vm";
const subject = process.argv[2];
const from = Number(process.argv[3] || 0);
const to = Number(process.argv[4] || 1e9);
if (!subject) { console.error("usage: dump-items.mjs <subject> [from] [to]"); process.exit(2); }
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync("alhayat-room/app/content-items.js", "utf8"), sandbox);
const I = sandbox.window.CONTENT_ITEMS[subject];
if (!I) { console.error(`no subject ${subject}`); process.exit(2); }
let n = 0;
for (const topic of Object.keys(I)) for (const it of I[topic]) {
  if (n >= from && n < to) console.log([n, topic, it.ar, it.en, it.fix ? "FIX:" + it.fix : "", it.keys ? "KEYS:" + it.keys : ""].filter(Boolean).join("\t"));
  n++;
}
