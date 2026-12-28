#!/usr/bin/env node
/* A LINE THAT PRINTS ITS OWN MARKUP IS A BUG, AND THE BUILD CAN SEE THE SHAPE OF IT.
 *
 * Measured on 1.5.321, phone and computer: the room's next-lesson line read
 *   الدرس الجاي · <bdi dir="ltr">English</bdi>
 * because bidi() returns MARKUP - a <bdi> around each Latin run - and the two heroes rendered it through escH(),
 * which turned the tag into text. Two faults in one line, and this check holds both directions of it:
 *
 *   1. bidi() escapes its input before it wraps anything. It used to pass the input through untouched, so what it
 *      returned was markup built from unescaped text, and only the escaping downstream kept it from being a hole.
 *   2. Nothing escapes what bidi() returns. An escaper around a tt()/bidi() call, or around an action field the
 *      heroes build with tt(), prints the tag as text.
 * The browser half - check/rendered-markup-sweep.mjs - walks the real screens and fails on any visible text that
 * contains "<bdi". This half is the one a build can run.
 *
 * Usage: node check/rendered-markup.mjs [app.js] [--self-test]
 */
import { readFileSync } from "node:fs";

const FILE = "app/app.js";

export function check(src) {
  const fails = [];
  /* 1. bidi escapes first. Read its own declaration, not a comment about it. */
  const decl = (src.match(/const bidi = [^;]+;/) || [])[0] || "";
  if (!decl) fails.push("app.js declares no bidi(), so nothing here can say whether what it returns is markup");
  else if (!/escH\(/.test(decl)) fails.push("bidi() does not escape its input before wrapping it, so the markup it returns is built from text that was never escaped");
  else if (!/<bdi dir="ltr">/.test(decl)) fails.push("bidi() no longer wraps Latin runs in <bdi>, so the line it feeds is not the line this check was written for");

  /* 2. nothing escapes a bidi()/tt() result, and no hero escapes an action field. */
  const escapesOf = /\b(esc|escH|escA)\s*\(\s*(tt|bidi)\s*\(/g;
  let m;
  while ((m = escapesOf.exec(src))) {
    const line = src.slice(0, m.index).split("\n").length;
    fails.push(`line ${line}: ${m[1]}() wraps ${m[2]}(), so the <bdi> it builds is printed as text instead of markup`);
  }
  const fields = /\b(esc|escH)\s*\(\s*n\.(k|t|m)\s*\)/g;
  while ((m = fields.exec(src))) {
    const line = src.slice(0, m.index).split("\n").length;
    fails.push(`line ${line}: ${m[1]}(n.${m[2]}) escapes an action field the heroes build with tt(), so a Latin name in it prints its own <bdi>`);
  }
  return fails;
}

function selfTest() {
  let fails = 0;
  const ok = (c, m) => { if (!c) { console.error("FAIL " + m); fails++; } else console.log("ok   " + m); };
  const bidiOk = 'const bidi = (x) => escH(String(x == null ? "" : x)).replace(LATIN, \'<bdi dir="ltr">$1</bdi>\');\n';
  const bidiBare = 'const bidi = (x) => String(x == null ? "" : x).replace(LATIN, \'<bdi dir="ltr">$1</bdi>\');\n';

  ok(check(bidiOk + "const h = `<div>${n.k}</div>`;\n").length === 0, "an escaping bidi() and a hero that renders the field as markup passes");
  ok(check(bidiBare + "const h = 1;\n").some((f) => /does not escape/.test(f)), "a bidi() that passes its input through is a failure, named");
  ok(check(bidiOk + "const h = `<div>${escH(n.k)}</div>`;\n").some((f) => /escH\(n\.k\)/.test(f)), "a hero that escapes its action field is a failure, named");
  ok(check(bidiOk + "const h = `<p>${escH(tt(name))}</p>`;\n").some((f) => /escH\(\) wraps tt\(\)/.test(f)), "an escaper around tt() is a failure, named");
  ok(check("const tt = 1;\n").some((f) => /declares no bidi/.test(f)), "a tree with no bidi() is a failure, not a pass");

  if (fails) { console.error(`SELF-TEST FAILED: ${fails} case(s)`); process.exit(1); }
  console.log("SELF-TEST OK: a bare bidi, an escaped action field and an escaper around tt() are each caught, and the correct pair passes.");
}

const runAsCli = process.argv[1] && /rendered-markup\.mjs$/.test(process.argv[1]);
if (runAsCli) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { selfTest(); process.exit(0); }
  const file = args[0] || FILE;
  const fails = check(readFileSync(file, "utf8"));
  if (fails.length) { for (const f of fails) console.error("FAIL: " + f); process.exit(1); }
  console.log("rendered markup: bidi() escapes what it wraps, and no screen escapes the markup it returns");
}
