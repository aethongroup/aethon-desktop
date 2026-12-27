#!/usr/bin/env node
/* ONE PLACE DECIDES WHERE A BUTTON'S WORD SITS, AND EVERY BUTTON USES IT.
 *
 * «في برنامج الحياة اظبط مكان كل كلمة في أي زر» (27 Dec). The measured sweep - every screen, 390 and 1280, Arabic,
 * English and French - found 105 buttons whose label was not sitting in its own box, and the fix is a single block
 * at the end of styles.css that places every label: a centred flex item, an icon centred with its word, nothing
 * spilling past the control's own edge.
 *
 * This is the part of that promise a build can hold without a browser:
 *   1. the block exists and carries the four properties that place a label, on the family;
 *   2. every control the stylesheet pads is either in the family or on the short exemption list below, so a new
 *      button cannot be added without saying which one it is;
 *   3. no family control is padded below the floor of 4px beside its word - the number the browser sweep fails on,
 *      and what «حسب الموبايل» at 2.6px was. The vertical half is the sweep's question and not this one's: a control
 *      with a declared height (the 96x40 file buttons) legitimately has no vertical padding and its label is still
 *      centred, so a declared-padding floor there would red a correct button.
 * The browser half is check/button-label-sweep.mjs: it walks the real page and measures the ink. It needs a
 * browser, so it runs where one exists rather than in this build, and its thresholds are the ones this file's
 * floor comes from.
 *
 * Usage: node check/button-labels.mjs [stylesheet] [--self-test]
 */
import { readFileSync } from "node:fs";

const FILE = "app/styles.css";
const FAMILY_MARK = "WHERE A WORD SITS INSIDE ITS BUTTON";
/* Controls that carry no plain label, each with the reason it is not in the family. Anything padded and not in the
   family has to appear here, so adding a button is a decision rather than an omission. */
const EXEMPT = new Map([
  [".opt", "a choice row: its text starts after its mark, and centring it would break the list"],
  [".ws-files", "a file row: the name starts at the icon, like a list row"],
  [".lang-pick", "a select: its caret geometry is its own (see the code-screen block)"],
  [".ws-tpl", "a select: the browser places its label, and its own padding is the column's"],
  [".sw2", "icon over word: stacked with .nav button, listed as the stacking pair"],
]);
const FLOOR_INLINE = 4;  /* the sweep's side threshold */

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
const rules = (css) => {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  const body = strip(css);
  while ((m = re.exec(body))) out.push({ sel: m[1].trim(), decl: m[2] });
  return out;
};
const familyOf = (ruleSet) => {
  const block = ruleSet.find((r) => r.sel.includes(".btn") && /display\s*:\s*inline-flex\s*!important/.test(r.decl));
  return block ? block.sel.split(",").map((s) => s.trim()).filter(Boolean) : [];
};
const padsOf = (decl) => {
  const m = decl.match(/(?:^|;)\s*padding\s*:\s*([^;]+)/);
  if (m) {
    const parts = m[1].trim().split(/\s+/).map((v) => (/(\d*\.?\d+)px/.test(v) ? parseFloat(v) : null));
    const [a, b = a, c = a, d = b] = parts;
    return { block: [a, c], inline: [b, d], raw: m[1].trim() };
  }
  const one = (name) => {
    const mm = decl.match(new RegExp("(?:^|;)\\s*" + name + "\\s*:\\s*([^;]+)"));
    return mm ? (/(\d*\.?\d+)px/.test(mm[1]) ? parseFloat(mm[1]) : null) : null;
  };
  const pt = one("padding-top"), pb = one("padding-bottom"), pl = one("padding-left"), pr = one("padding-right");
  const pi = one("padding-inline"), pib = one("padding-block");
  return {
    block: [pib ?? pt, pib ?? pb],
    inline: [pi ?? pl, pi ?? pr],
    raw: [pt, pb, pl, pr, pi, pib].filter((v) => v !== null).join(" "),
  };
};

export function check(css) {
  const fails = [];
  const rs = rules(css);
  if (!css.includes(FAMILY_MARK)) fails.push(`styles.css carries no "${FAMILY_MARK}" block, so nothing decides where a label sits`);
  const family = familyOf(rs);
  if (!family.length) fails.push("the label block names no controls, so no button is placed by it");
  for (const prop of ["align-items", "justify-content", "text-align"]) {
    const has = rs.some((r) => r.sel.includes(".btn") && new RegExp(prop + "\\s*:[^;]*!important").test(r.decl));
    if (!has) fails.push(`the label block does not set ${prop} !important, so a screen's own rule could move the word`);
  }
  const fam = new Set(family);
  /* WHAT A CONTEXTUAL RULE TARGETS IS THE LAST COMPOUND: ".card .btn" is the family's .btn, "[data-btns=\"5\"]
     button.go" is a .go, and ".code-tools>#explainBtn" is the same control the family places by class. An id is left
     alone - it names one element, and the class rule already covers that element. */
  const compoundOf = (sel) => sel.split(/[\s>]+/).pop();
  /* the LAST compound of each family selector is what the family places: ".btn" places .btn, ".seg button" places a
     button, and ".seg" itself is the container those buttons sit in, not a control. */
  const familyTargets = [...new Set(family.map(compoundOf))];
  const placed = (sel) => {
    if (fam.has(sel)) return true;
    if ([...EXEMPT.keys()].some((e) => sel === e || sel.startsWith(e + " ") || sel.startsWith(e + ">"))) return true;
    const c = compoundOf(sel);
    if (familyTargets.some((t) => t.toLowerCase() === c.toLowerCase())) return true;
    if (familyTargets.some((t) => t.startsWith(".") && c.toLowerCase().endsWith(t.toLowerCase()))) return true;
    return /^button$/i.test(c) && familyTargets.some((t) => /^button$/i.test(t));
  };
  const isButtonish = (sel) => {
    const c = compoundOf(sel);
    if (/^#/.test(c)) return false;              /* an id names one element; the class rule covers it */
    return /^button$/i.test(c) || /\.btn(-|$)/i.test(c) || /(^|-)button$/i.test(c);
  };

  /* THE EFFECTIVE PADDING, IN CASCADE ORDER: the last plain `padding` for a selector, then any later
     padding-inline / padding-block / padding-top ... override on the same selector. A stylesheet that sets 6px 0
     and then 8px beside the word is not padded 0 beside it. */
  const eff = new Map();
  const set = (sel, kind, val) => {
    if (!eff.has(sel)) eff.set(sel, {});
    const e = eff.get(sel);
    if (kind === "all") { const [a, b = a, c = a, d = b] = val; Object.assign(e, { t: a, b: c, l: b, r: d }); }
    else if (kind === "inline") { e.l = val[0]; e.r = val[1] ?? val[0]; }
    else if (kind === "block") { e.t = val[0]; e.b = val[1] ?? val[0]; }
    else if (kind === "top") e.t = val; else if (kind === "bottom") e.b = val;
    else if (kind === "left") e.l = val; else if (kind === "right") e.r = val;
  };
  /* a unitless 0 is a padding of zero, and it is the value most likely to put a word on the edge */
  const nums = (v) => v.trim().split(/\s+/).map((x) => (x === "0" ? 0 : (/(\d*\.?\d+)px/.test(x) ? parseFloat(x) : null)));
  const unaccounted = new Set();
  for (const r of rs) {
    for (const sel of r.sel.split(",").map((x) => x.trim())) {
      const mAll = r.decl.match(/(?:^|;)\s*padding\s*:\s*([^;]+)/);
      if (mAll) set(sel, "all", nums(mAll[1]));
      for (const [kind, name] of [["inline", "padding-inline"], ["block", "padding-block"], ["top", "padding-top"], ["bottom", "padding-bottom"], ["left", "padding-left"], ["right", "padding-right"]]) {
        const mm = r.decl.match(new RegExp("(?:^|;)\\s*" + name + "\\s*:\\s*([^;]+)"));
        if (mm) set(sel, kind, kind === "top" || kind === "bottom" || kind === "left" || kind === "right" ? nums(mm[1])[0] : nums(mm[1]));
      }
      if (!placed(sel) && isButtonish(sel) && (mAll || /padding-/.test(r.decl))) unaccounted.add(sel);
    }
  }
  for (const sel of unaccounted) fails.push(`${sel} is a button this stylesheet pads, and the label block neither places it nor exempts it, so where its word sits is decided by that padding alone`);
  for (const [sel, e] of eff) {
    if (!placed(sel)) continue;
    if (e.l !== undefined && e.l !== null && e.l < FLOOR_INLINE) fails.push(`${sel} pads ${e.l}px beside its word (floor ${FLOOR_INLINE}px): the label ends up on the edge`);
    if (e.r !== undefined && e.r !== null && e.r < FLOOR_INLINE) fails.push(`${sel} pads ${e.r}px beside its word (floor ${FLOOR_INLINE}px): the label ends up on the edge`);
  }
  return { fails, family: family.length };
}

function selfTest() {
  let fails = 0;
  const ok = (c, m) => { if (!c) { console.error("FAIL " + m); fails++; } else console.log("ok   " + m); };
  const block = `/* ${FAMILY_MARK} */\n.btn,.btn-sm,.nav button{display:inline-flex !important;align-items:center !important;justify-content:center !important;text-align:center !important}\n`;
  const good = block + ".btn{padding:11px}\n.btn-sm{padding:9px 10px}\n.opt{padding:9px 11px}\n";
  ok(check(good).fails.length === 0, "a block with the four properties and padded family controls passes");

  const none = check(".btn{padding:11px}\n");
  ok(none.fails.some((f) => /carries no/.test(f)), "a stylesheet with no label block is a failure, named");

  const flat = check(block + ".btn-sm{padding:8px 0}\n");
  ok(flat.fails.some((f) => /floor 4px/.test(f)), "a control padded to nothing beside the word is a failure");

  const tight = check(block + ".btn-sm{padding:4px 2px}\n");
  ok(tight.fails.some((f) => /floor 4px/.test(f)), "a control padded 2px beside the word is a failure");

  const stranger = check(block + ".opt{padding:9px 11px}\n.btn-fancy{padding:8px 12px}\n");
  ok(stranger.fails.some((f) => /\.btn-fancy is a button this stylesheet pads/.test(f)), "a padded control the block does not place is a failure, named");

  const partial = check(".btn,.btn-sm{display:inline-flex !important;align-items:center !important}\n");
  ok(partial.fails.some((f) => /justify-content/.test(f)), "a block missing one of the four properties is a failure");

  if (fails) { console.error(`SELF-TEST FAILED: ${fails} case(s)`); process.exit(1); }
  console.log("SELF-TEST OK: the block and its four properties, a padded control outside the family, and both padding floors are each caught, and a correct stylesheet passes.");
}

const runAsCli = process.argv[1] && /button-labels\.mjs$/.test(process.argv[1]);
if (runAsCli) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { selfTest(); process.exit(0); }
  const file = args[0] || FILE;
  const { fails, family } = check(readFileSync(file, "utf8"));
  if (fails.length) { for (const f of fails) console.error("FAIL: " + f); process.exit(1); }
  console.log(`button labels: ${family} control(s) placed by the one block, every padded control accounted for, no padding under the floor`);
}
