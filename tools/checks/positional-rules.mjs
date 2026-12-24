#!/usr/bin/env node
/* AN ELEMENT ASKS FOR ITS SURFACE, ITS SIZE AND ITS WEIGHT. NOTHING GETS THEM FROM WHERE IT SITS.
 *
 * Portable on purpose: it reads stylesheets and knows nothing about any product. Every product has a stylesheet,
 * and every stylesheet was written by someone reaching for :first-child at some point. Two defects of this shape
 * were measured in one night on Al-Hayat Room - a lead row that landed on the office thread and drew its oldest
 * message as a 140px card, and a classroom label that was 74px wide because it was the first span in a row.
 *
 * A rule fails when a selector styles by position (:first-child, :last-child, :nth-child, :first-of-type,
 * :last-of-type, + or ~) and gives the element a surface, a size, a weight or a colour, unless the selector also
 * names a declared modifier (.lead, .is-*, [data-...], #id). Two shapes are legitimate and are allowed by name:
 *   - spacing between equals: "A + A { margin-top }" - the element is the same kind as its sibling;
 *   - removing a trailing rule: "last-child { border-bottom: 0 }" - the same box with one edge off.
 * The self-test asserts both are NOT caught: a check that fires on spacing between equals gets disabled.
 *
 * usage: node tools/checks/positional-rules.mjs <file.css> [more.css ...]
 *        [--markup file] [--list-class srows]   also require every list of that class to declare lead or plain
 *        [--self-test] [--json]
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const HERE = dirname(fileURLToPath(import.meta.url));
/* THE DECLARED ONES. An entry says: this selector styles by position on purpose, and here is why. It keeps the
   index-is-the-design cases (a hand-tuned equalizer bar, a zebra stripe) distinguishable from the defect instead
   of looking the same. A stale entry - one that matches nothing in the files scanned - is itself a failure,
   because a registry that only grows is a registry nobody reads. */
const REGISTRY = join(HERE, "positional-registry.json");
/* An empty registry is the safe direction - every positional selector becomes unexplained rather than excused -
   but it has to be a fact the reader is told, not one they infer from a count. */
let registry = [];
if (!existsSync(REGISTRY)) {
  console.log(`note: no positional registry at ${REGISTRY}, so every positional selector is unexplained rather than excused`);
} else {
  registry = JSON.parse(readFileSync(REGISTRY, "utf8"));
}

const POSITIONAL = /(:first-child|:last-child|:nth-child\(|:first-of-type|:last-of-type|\s\+\s|\s~\s)/;
const DISTINGUISHING = /^(background|background-color|border-radius|box-shadow|height|min-height|width|min-width|flex|font-size|font-weight|color|padding)/;
const LEGIT_VALUE = /^(none|0|0px|transparent|auto|inherit)$/;

export function rules(css) {
  const out = [];
  for (const chunk of css.replace(/\/\*[\s\S]*?\*\//g, "").split("}")) {
    const brace = chunk.indexOf("{");
    if (brace < 0) continue;
    const sel = chunk.slice(0, brace).replace(/\s+/g, " ").trim();
    const body = chunk.slice(brace + 1);
    if (!sel || sel.startsWith("@")) continue;
    const decls = body.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
      const i = d.indexOf(":");
      return { prop: d.slice(0, i).trim(), value: d.slice(i + 1).trim() };
    });
    out.push({ sel, decls });
  }
  return out;
}

export function checkCss(css) {
  const fails = [];
  for (const { sel, decls } of rules(css)) {
    for (const part of sel.split(",")) {
      const s = part.trim();
      if (!POSITIONAL.test(s)) continue;
      const declared = /\.(lead|plain|is-[\w-]+)\b|\[data-|#/.test(s);
      const distinguishes = decls.filter((d) => DISTINGUISHING.test(d.prop) && !LEGIT_VALUE.test(d.value));
      const onlySpacing = distinguishes.every((d) => /^(margin|margin-top|margin-bottom|gap)$/.test(d.prop)) && /\s\+\s/.test(s);
      if (distinguishes.length && !declared && !onlySpacing) {
        fails.push({ selector: s, props: distinguishes.map((d) => d.prop) });
      }
    }
  }
  return fails;
}

export function checkMarkup(app, listClass) {
  const fails = [];
  app.split("\n").forEach((line, i) => {
    const re = new RegExp(`class="([^"]*\\b${listClass}\\b[^"]*)"`, "g");
    for (const m of line.matchAll(re)) {
      const cls = m[1];
      const lead = /\blead\b/.test(cls), plain = /\bplain\b/.test(cls);
      if (!lead && !plain) fails.push({ where: `line ${i + 1}`, why: `a .${listClass} list does not say whether it is lead or plain: "${cls}"` });
      if (lead && plain) fails.push({ where: `line ${i + 1}`, why: `a .${listClass} list is both lead and plain: "${cls}"` });
    }
  });
  return fails;
}

const argv = process.argv.slice(2);
const files = argv.filter((a) => a.endsWith(".css"));
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const markupFile = flag("--markup"), listClass = flag("--list-class");
/* KNOWN DEBT, NAMED AND COUNTED. A standing sweep that goes red on the same seven lines every push is a red
   everybody learns to ignore - the lesson in tools/release/gate-lessons.md. So the seven are a baseline: they are
   printed on every run as debt with their file and selector, they do not fail the run, and the baseline FAILS when
   one of them stops appearing, so it has to shrink rather than rot. New violations always fail. */
const baselineFile = flag("--baseline");
const baseline = baselineFile && existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : [];
const json = argv.includes("--json");

if (argv.includes("--self-test")) {
  const cases = [
    [".srows .srow:first-child{background:red;min-height:140px}", true],
    [".ah-krow>span:first-child{flex:0 0 74px}", true],
    [".card + .card{margin-top:12px}", false],
    [".srows > .srow:last-child{border-bottom:0}", false],
  ];
  let ok = true;
  cases.forEach(([css, shouldCatch]) => {
    const caught = checkCss(css).length > 0;
    if (caught !== shouldCatch) { console.error(`SELF-TEST FAIL: ${shouldCatch ? "did not catch" : "caught"} ${css}`); ok = false; }
  });
  if (listClass && markupFile) {
    const md = readFileSync(markupFile, "utf8");
    /* PLANTED: strip lead/plain from the lists, which is exactly the state the rule forbids. The first version of
       this line ADDED a word instead of removing one, so it planted nothing and the self-test failed - a planted
       case has to be the defect, not a decoration next to it. */
    const silent = md.replace(/(class="[^"]*\b[s]rows\b[^"]*)"/g, (m, c) => c.replace(/\b(lead|plain)\b/g, "").replace(/\s+/g, " ").trim() + '"');
    if (!checkMarkup(silent, listClass).length) { console.error("SELF-TEST FAIL: did not catch a silent list"); ok = false; }
  }
  if (!ok) process.exit(1);
  console.log("ok: self-test - caught both planted positional styles, left spacing and trailing-rule removal alone");
}

if (!files.length) { if (!argv.includes("--self-test")) console.error("usage: positional-rules.mjs <file.css> ... [--markup file] [--list-class name]"); process.exit(argv.includes("--self-test") ? 0 : 2); }

const norm = (f) => f.replace(/^\.\//, "");
const declaredFor = (file, selector) => registry.find((r) => norm(r.file) === norm(file) && r.selector === selector);
const all = [], declared = [], hit = new Set();
for (const f of files) {
  for (const v of checkCss(readFileSync(f, "utf8"))) {
    const d = declaredFor(f, v.selector);
    if (d) { declared.push({ file: f, ...v, why: d.why }); hit.add(`${norm(d.file)}|${d.selector}`); }
    else all.push({ file: f, ...v });
  }
}
/* a declared entry whose file was scanned but whose selector no longer exists is stale */
const scanned = new Set(files.map(norm));
registry.forEach((r) => { if (scanned.has(norm(r.file)) && !hit.has(`${norm(r.file)}|${r.selector}`)) all.push({ file: r.file, selector: r.selector, props: ["(stale registry entry)"], stale: true }); });
let markupFails = [];
if (markupFile && listClass) markupFails = checkMarkup(readFileSync(markupFile, "utf8"), listClass).map((m) => ({ file: markupFile, ...m }));

const known = [], fresh = [];
all.forEach((v) => { const b = baseline.find((x) => norm(x.file) === norm(v.file) && x.selector === v.selector); (b ? known : fresh).push(v); });
const cleared = baseline.filter((b) => scanned.has(norm(b.file)) && !known.some((k) => norm(k.file) === norm(b.file) && k.selector === b.selector));

if (json) { console.log(JSON.stringify({ files: files.length, violations: fresh, known, cleared, declared, markup: markupFails })); }
else {
  declared.forEach((v) => console.log(`declared: ${v.file}: "${v.selector}" - ${v.why}`));
  known.forEach((v) => console.log(`debt: ${v.file}: "${v.selector}" gives ${v.props.join(", ")} by position`));
  cleared.forEach((v) => console.log(`cleared: ${v.file}: "${v.selector}" no longer violates - remove it from the baseline`));
  fresh.forEach((v) => console.log(`${v.file}: "${v.selector}" gives ${v.props.join(", ")} by position`));
  markupFails.forEach((v) => console.log(`${v.file}:${v.where} ${v.why}`));
  if (!fresh.length && !cleared.length && !markupFails.length) console.log(`ok: ${files.length} stylesheet(s): ${declared.length} declared, ${known.length} known debt, nothing new takes a surface, a size or a weight from its position`);
}
process.exit(fresh.length + cleared.length + markupFails.length ? 1 : 0);
