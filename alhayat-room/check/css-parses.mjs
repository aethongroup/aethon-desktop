#!/usr/bin/env node
/* THE SHEET THE PAGE SHIPPED MUST PARSE TO ITS LAST RULE.
 *
 * 2026-12-26: a comment in styles.css closed itself early. The text after it was read as a selector prelude, the
 * parser never recovered, and the built page carried 982 of 1088 rules - every rule from that line to the end of
 * the file silently absent, including the whole button block the build was cut for. Nothing failed: the build
 * printed ok, the page loaded, the buttons were simply unchanged, and two rounds of pictures were taken of a build
 * that did not contain the change. A browser does not report a dropped tail, so the build has to.
 *
 * What this checks, on the built file, with no browser:
 *   1. every comment is closed;
 *   2. every brace is balanced;
 *   3. nothing sits outside a rule, a comment or an at-rule (the shape a stray close-comment leaves behind);
 *   4. the rules the app cannot do without are actually in the sheet.
 *
 * Usage: node check/css-parses.mjs [file]        (default: deploy/public/styles.css)
 */
import { readFileSync } from "node:fs";

const file = process.argv[2] || "deploy/public/styles.css";
const css = readFileSync(file, "utf8");

const fails = [];
let i = 0, depth = 0, rules = 0, comments = 0;
let prelude = "";              // text since the last } or { at depth 0
const stray = [];

while (i < css.length) {
  const c = css[i], n = css[i + 1];
  if (c === "/" && n === "*") {                        // comment
    const end = css.indexOf("*/", i + 2);
    if (end === -1) { fails.push(`a comment opened at offset ${i} is never closed - everything after it is dead`); break; }
    comments++; i = end + 2; continue;
  }
  if (c === '"' || c === "'") {                        // string
    let j = i + 1;
    while (j < css.length && css[j] !== c) { if (css[j] === "\\") j++; j++; }
    if (j >= css.length) { fails.push(`a string opened at offset ${i} is never closed`); break; }
    if (depth === 0) prelude += css.slice(i, j + 1);
    i = j + 1; continue;
  }
  if (c === "{") {
    if (depth === 0) {
      rules++;
      const sel = prelude.trim();
      if (!sel) fails.push(`a block opens at offset ${i} with no selector in front of it`);
      else if (!sel.startsWith("@") && /[;{}]/.test(sel)) fails.push(`the selector before offset ${i} carries a stray token: ${sel.slice(0, 60)}`);
      else if (sel.includes("*/")) fails.push(`the text before offset ${i} carries a close-comment with no open in front of it (${sel.slice(0, 60)}): that is what a comment closing itself early leaves behind, and the rules after it are read as part of a selector`);
      else if (!sel.startsWith("@") && /\s/.test(sel) && /\s{2,}/.test(sel) && !/[,>+~:.#\[\]()"'-]/.test(sel.replace(/\s+/g, ""))) fails.push(`the selector before offset ${i} reads as prose, not a selector: ${sel.slice(0, 60)}`);
      prelude = "";
    }
    depth++; i++; continue;
  }
  if (c === "}") {
    depth--; i++;
    if (depth < 0) { fails.push(`a } at offset ${i} closes a block that was never opened`); break; }
    if (depth === 0) prelude = "";
    continue;
  }
  if (depth === 0 && !/\s/.test(c)) prelude += c;
  i++;
}
if (depth !== 0) fails.push(`${depth} block(s) are still open at the end of the file - the sheet stops mid-rule`);
if (rules === 0) fails.push("the sheet carries no rules at all");

/* THE RULES THE APP CANNOT DO WITHOUT. If one of these is missing, the tail was dropped somewhere. */
const required = [
  ["the Lift fill", /background:linear-gradient\(135deg,hsl\(var\(--h\) 70% 62%\)/],
  ["the empty-button sheen", /linear-gradient\(180deg,rgba\(255,255,255,\.16\),rgba\(255,255,255,\.06\)\)/],
];
for (const [what, re] of required) if (!re.test(css)) fails.push(`${what} is not in the shipped sheet`);

if (fails.length) {
  for (const f of fails) console.error("FAIL: " + f);
  console.error(`  file: ${file} (${css.length} bytes, ${rules} rules read, ${comments} comments)`);
  process.exit(1);
}
console.log(`stylesheet parses: ${rules} rules, ${comments} comments, ${depth} open blocks in ${file}`);
