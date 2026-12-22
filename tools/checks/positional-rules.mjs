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
import { readFileSync } from "node:fs";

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

const all = [];
for (const f of files) {
  for (const v of checkCss(readFileSync(f, "utf8"))) all.push({ file: f, ...v });
}
let markupFails = [];
if (markupFile && listClass) markupFails = checkMarkup(readFileSync(markupFile, "utf8"), listClass).map((m) => ({ file: markupFile, ...m }));

if (json) { console.log(JSON.stringify({ files: files.length, violations: all, markup: markupFails })); }
else {
  all.forEach((v) => console.log(`${v.file}: "${v.selector}" gives ${v.props.join(", ")} by position`));
  markupFails.forEach((v) => console.log(`${v.file}:${v.where} ${v.why}`));
  if (!all.length && !markupFails.length) console.log(`ok: ${files.length} stylesheet(s), nothing takes a surface, a size or a weight from its position`);
}
process.exit(all.length + markupFails.length ? 1 : 0);
