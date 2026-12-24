#!/usr/bin/env node
/* Generate the native app's content and strings from the page's own files.
 *
 * The lesson data lives in alhayat-room/app/content.js and the interface strings in i18n.js, and the web
 * app is the one place they are written. The Android app reads them as assets, generated here at build
 * time rather than copied into the tree: a copy is a second source, and two sources for the same lesson
 * is how the phone and the page start teaching different things.
 *
 *   node tools/alhayat-room/gen-android-content.mjs [--out DIR]
 *
 * Prints what it wrote, so a build log shows the counts instead of trusting them. */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const outDir = outIdx >= 0 ? args[outIdx + 1] : "alhayat-room-android-src/app/src/main/assets";

function load(file, expr) {
  const src = fs.readFileSync(file, "utf8");
  const window = {};
  // The page's files are plain scripts that assign onto `window`; run them with that as the global.
  const fn = new Function("window", src + "\n;return " + expr + ";");
  return fn(window);
}

const content = load("alhayat-room/app/content.js", "window.CONTENT");
/* THE REFERENCE ITEMS ARE MERGED IN HERE, not copied into content.js. His floor for Saturday is 500 pieces of
   information per subject, and those items live in their own file beside his lesson text so that his text stays
   his. A subject with no items file still builds; it simply carries none, and the floor check is what fails. */
let itemsBySubject = {};
try { itemsBySubject = load("alhayat-room/app/content-items.js", "window.CONTENT_ITEMS") || {}; }
catch (e) { console.log("note: content-items.js did not load (" + e.message + "), so no reference items are carried"); }
const i18n = load("alhayat-room/app/i18n.js", "window.I18N");

if (!content || !Array.isArray(content.subjects)) {
  console.error("FAIL: content.js produced no subjects, so nothing can be generated");
  process.exit(1);
}
if (!i18n || !i18n.ar || !i18n.en) {
  console.error("FAIL: i18n.js produced no ar/en table, so the app would have no strings");
  process.exit(1);
}

let units = 0, lessons = 0, exercises = 0, blocks = 0, refItems = 0;
for (const sub of content.subjects) {
  const mine = itemsBySubject[sub.id];
  if (!mine) continue;
  sub.items = mine;
  /* THE COUNT A STUDENT SEES IS THIS COUNT. It is written here, from the same file the floor check reads, so the
     number on the screen and the number the build refuses on cannot drift apart and nobody can quote two totals
     for the same subject. */
  let n = 0;
  for (const k of Object.keys(mine)) n += (mine[k] || []).length;
  sub.itemCount = n;
  refItems += n;
}
for (const s of content.subjects) for (const u of (s.units || [])) {
  units++;
  for (const l of (u.lessons || [])) {
    lessons++;
    exercises += (l.ex || []).length;
    blocks += (l.blocks || []).length;
  }
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "content.json"), JSON.stringify(content));
fs.writeFileSync(path.join(outDir, "i18n.json"), JSON.stringify(i18n));

console.log("reference items carried: " + refItems);
console.log("wrote " + outDir + "/content.json and i18n.json");
console.log("  subjects " + content.subjects.length + ", units " + units + ", lessons " + lessons +
            ", blocks " + blocks + ", exercises " + exercises);
console.log("  strings ar " + Object.keys(i18n.ar).length + ", en " + Object.keys(i18n.en).length);
