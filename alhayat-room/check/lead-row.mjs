#!/usr/bin/env node
/* NO LIST INHERITS A SURFACE IT DID NOT ASK FOR.
 *
 * Twice on 2026-12-23 a shared rule landed on a list it was never written for. The lead-row rule - the first
 * row of a list takes a surface, a height and a bigger name, because the hero names that row - was written for
 * المواد and selected every .srows. The office thread is a .srows too, so its OLDEST message was drawn as a
 * 140px card with a 17px sender name while every other message was a 68px row (measured at 390: heights 140,
 * 68, 68, 68, 68, 67). A comment saying "measured with it" is a note to a reader; this is what stops the third
 * time.
 *
 * Three things have to be true, and each has a planted case in --self-test:
 *   1. no stylesheet rule styles .srow by position (:first-child, :nth-child(1), :first-of-type) unless the
 *      selector requires .lead - a surface cannot arrive because of where an element sits in a list;
 *   2. every list in the app declares which it is - .srows.lead or .srows.plain - so a new list has to answer
 *      the question instead of inheriting an answer;
 *   3. no list declares both.
 *
 * Usage: node check/lead-row.mjs [--self-test]
 */
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../app/styles.css", import.meta.url), "utf8");
const APP = readFileSync(new URL("../app/app.js", import.meta.url), "utf8");

function check(css, app) {
  const fails = [];
  /* A SELECTOR IS THE WHOLE TEXT BEFORE ITS BRACE. Matching the fragment around .srow reported ".srow:first-child"
     for ".srows.lead .srow:first-child" - the .lead was in the same selector and outside the match, so a correct
     rule failed. The first version of this check did exactly that, which is the same edge-of-what-it-looked-at
     mistake the check exists to catch. */
  for (const rule of css.split("}")) {
    const brace = rule.indexOf("{");
    if (brace < 0) continue;
    const sel = rule.slice(0, brace).split("\n").filter((l) => l.trim() && !l.trim().startsWith("/*") && !l.trim().startsWith("*")).join(" ").trim();
    if (!sel || sel.startsWith("@") || sel.startsWith("/*")) continue;
    if (!/\.srow(:first-child|:nth-child\(\s*1\s*\)|:first-of-type)/.test(sel)) continue;
    if (!/\.lead\b/.test(sel)) fails.push(`a rule styles .srow by position without .lead: "${sel.slice(0, 90)}"`);
  }
  const lines = app.split("\n");
  lines.forEach((line, i) => {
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
  const planted = [
    [".srows .srow:first-child{background:red}", APP, "a positional surface with no .lead"],
    [CSS, APP.replace('class="sect srows lead"', 'class="sect srows"'), "a list that does not say which it is"],
    [CSS, APP.replace('class="sect srows lead"', 'class="sect srows lead plain"'), "a list that is both"],
  ];
  let ok = true;
  planted.forEach(([css, app, what], i) => {
    const f = check(css, app);
    if (!f.length) { console.error(`SELF-TEST FAIL: the check did not catch ${what}`); ok = false; }
  });
  // and the shipped case must pass its own planted nothing
  if (!ok) process.exit(1);
  console.log("ok: self-test - each planted case was caught");
}

if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("ok: no .srow takes a surface from its position, every .srows list declares lead or plain");
