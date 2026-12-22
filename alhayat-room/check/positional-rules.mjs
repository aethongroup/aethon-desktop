#!/usr/bin/env node
/* AN ELEMENT ASKS FOR ITS SURFACE, ITS HEIGHT AND ITS WEIGHT. NOTHING GETS THEM FROM WHERE IT SITS.
 *
 * Two instances in one night, so the shape is common rather than rare:
 *   - the lead-row rule selected every .srows, so the office thread drew its oldest message as a 140px card
 *     while the rest were 68px rows (measured at 390: 140, 68, 68, 68, 68, 67);
 *   - the classroom's row label was 74px wide because it was the first span in a row.
 * A rule that gives an element a surface, a size, a weight or a colour because of its position will land on the
 * next list nobody wrote it for. Two things are legitimate and are named here rather than left implicit:
 *   - spacing between equals (A + A { margin-top }) - the element is the same kind as its sibling;
 *   - removing the trailing rule (last-child { border-bottom: 0 }) - the same box with one edge off.
 *
 * Usage: node check/positional-rules.mjs [--self-test]
 */
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../app/styles.css", import.meta.url), "utf8");
const APP = readFileSync(new URL("../app/app.js", import.meta.url), "utf8");
const POSITIONAL = /(:first-child|:last-child|:nth-child\(|:first-of-type|:last-of-type|\s\+\s|\s~\s)/;
const DISTINGUISHING = /^(background|background-color|border-radius|box-shadow|height|min-height|width|min-width|flex|font-size|font-weight|color|padding)/;

function rules(css) {
  const out = [];
  for (const chunk of css.replace(/\/\*[\s\S]*?\*\//g, "").split("}")) {
    const brace = chunk.indexOf("{");
    if (brace < 0) continue;
    const sel = chunk.slice(0, brace).replace(/\s+/g, " ").trim();
    const body = chunk.slice(brace + 1);
    if (!sel || sel.startsWith("@")) continue;
    const decls = body.split(";").map((d) => d.trim()).filter(Boolean).map((d) => {
      const [prop, ...rest] = d.split(":");
      return { prop: prop.trim(), value: rest.join(":").trim() };
    });
    out.push({ sel, decls });
  }
  return out;
}

function check(css, app) {
  const fails = [];
  for (const { sel, decls } of rules(css)) {
    for (const part of sel.split(",")) {
      const s = part.trim();
      if (!POSITIONAL.test(s)) continue;
      /* A DECLARED MODIFIER IS THE ELEMENT ASKING: .lead, .is-*, a data attribute, or an id. */
      const declared = /\.(lead|plain|is-[\w-]+)\b|\[data-|#/.test(s);
      const distinguishes = decls.filter((d) => DISTINGUISHING.test(d.prop) &&
        !/^(none|0|0px|transparent|auto|inherit)$/.test(d.value));
      const onlySpacing = distinguishes.every((d) => /^(margin|margin-top|margin-bottom|gap)$/.test(d.prop)) &&
        /\s\+\s/.test(s);
      if (distinguishes.length && !declared && !onlySpacing) {
        fails.push(`"${s}" gives ${distinguishes.map((d) => d.prop).join(", ")} by position; the element must declare it (a modifier class) or the rule must be spacing between equals`);
      }
    }
  }
  /* EVERY .srows LIST SAYS WHICH IT IS - the declaration half of the same rule. */
  app.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/class="([^"]*\bsrows\b[^"]*)"/g)) {
      const cls = m[1];
      const hasLead = /\blead\b/.test(cls), hasPlain = /\bplain\b/.test(cls);
      if (!hasLead && !hasPlain) fails.push(`app.js:${i + 1} a .srows list does not say whether it is lead or plain: "${cls}"`);
      if (hasLead && hasPlain) fails.push(`app.js:${i + 1} a .srows list is both lead and plain: "${cls}"`);
    }
  });
  return fails;
}

const fails = check(CSS, APP);

if (process.argv.includes("--self-test")) {
  const cases = [
    [".srows .srow:first-child{background:red;min-height:140px}", APP, "a surface by position with no modifier"],
    [".ah-krow>span:first-child{flex:0 0 74px}", APP, "a width by position"],
    [".card + .card{margin-top:12px}", APP, "spacing between equals (must NOT be caught)"],
    [".srows > .srow:last-child{border-bottom:0}", APP, "a trailing rule removed (must NOT be caught)"],
    [CSS, APP.replace('class="sect srows lead"', 'class="sect srows"'), "a list that does not say which it is"],
  ];
  let ok = true;
  cases.forEach(([css, app, what], i) => {
    const f = check(css, app);
    const shouldCatch = i < 2 || i === 4;
    if (shouldCatch && !f.length) { console.error(`SELF-TEST FAIL: did not catch ${what}`); ok = false; }
    if (!shouldCatch && f.length) { console.error(`SELF-TEST FAIL: caught ${what}, which is legitimate: ${f[0]}`); ok = false; }
  });
  if (!ok) process.exit(1);
  console.log("ok: self-test - caught both planted positional styles and the silent list, and left the two legitimate cases alone");
}

if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("ok: nothing takes a surface, a size or a weight from its position; every .srows list declares lead or plain");
