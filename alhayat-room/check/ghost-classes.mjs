#!/usr/bin/env node
/* EVERY CLASS THE APP PUTS A GHOST ON MUST HAVE A RULE THAT MATCHES IT.
 *
 * 2026-12-26: the app writes class="ah-btn ghost" in the chat and the library, class="btn-sm ghost" in the picture
 * sheet and the call row. The button block listed .btn.ghost and .btn-sm.ghost and not .ah-btn.ghost, and .ah-btn
 * was in the filled list, so those came out painted as action buttons. Later the same classes were flattened by a
 * .second-scoped rule that the general rule could not outrank. Both defects are the same shape: a class the app
 * uses, with no rule of its own that wins.
 *
 * This reads the classes out of the app's own templates, not out of a list kept here, so a new ghost class cannot
 * ship uncovered. It also refuses a sheet that flattens ghosts, which is what beat the sheen on 26 December.
 *
 * Usage: node check/ghost-classes.mjs [appDir] [sheet]     (defaults: app, deploy/public/styles.css)
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const appDir = process.argv[2] || "app";
const sheetPath = process.argv[3] || "deploy/public/styles.css";
/* comments first: a comment carries braces and class names, and reading it as a rule is how a check starts lying */
const css = readFileSync(sheetPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/* the classes the templates actually use */
const combos = new Set();
for (const f of readdirSync(appDir)) {
  if (!f.endsWith(".js")) continue;
  const src = readFileSync(join(appDir, f), "utf8");
  for (const m of src.matchAll(/class="([^"$]*)"/g)) {
    const parts = m[1].split(/\s+/).filter(Boolean);
    if (parts.includes("ghost")) combos.add(parts.join(" "));
  }
}

/* every selector in the sheet, with the body it sets */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));

const fails = [];
if (!combos.size) fails.push(`no class="... ghost" appears in ${appDir}: the scan found nothing, which is not the same as the app having none`);

for (const combo of combos) {
  const classes = combo.split(" ").filter((c) => c !== "ghost");
  const covered = rules.some((r) => r.sel.split(",").some((one) => {
    if (!/\.ghost\b/.test(one)) return false;
    return classes.every((c) => new RegExp("\\." + c.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&") + "\\b").test(one));
  }));
  if (!covered) fails.push(`the app writes class="${combo}" but no selector in the sheet matches that class set with .ghost`);
}

/* A GHOST THAT IS SET FLAT BY A RULE THAT WINS. A flat rule is not a defect on its own - .second rows are meant to be
   secondary - but a flat rule that outranks the sheen is, and that is exactly what beat it on 26 December: same
   specificity, later in the file. So the two are compared the way the browser compares them: specificity first, then
   source order. */
const spec = (one) => {
  const ids = (one.match(/#[\w-]+/g) || []).length;
  const cls = (one.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(\([^)]*\))?/g) || []).length;
  const el = (one.replace(/:[\w-]+(\([^)]*\))?|\[[^\]]*\]|\.[\w-]+|#[\w-]+|\*/g, " ")
    .match(/(^|[\s>+~,(])([a-zA-Z][\w-]*)/g) || []).length;
  return [ids, cls, el];
};
const cmp = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);
const flatten = /background(-image)?\s*:\s*none\s*!important|background\s*:\s*transparent\s*!important/;
const sheen = rules.map((r, i) => ({ r, i })).filter(({ r }) => /rgba\(255,\s*255,\s*255,\.?0?\.?16/.test(r.body) && /\.ghost\b/.test(r.sel));
if (!sheen.length) fails.push(`no rule paints a ghost with the sheen in ${sheetPath}`);
for (const { r, i } of rules.map((r, i) => ({ r, i }))) {
  if (!/\.ghost\b/.test(r.sel) || !flatten.test(r.body)) continue;
  const mine = spec(r.sel.split(",")[0]);
  const beaten = sheen.some(({ r: s2, i: j }) => {
    const base = spec(s2.sel.split(",")[0]);
    const c = cmp(mine, base);
    return c > 0 || (c === 0 && i > j);
  });
  if (beaten) fails.push(`a rule flattens ghosts and outranks the sheen: ${r.sel.replace(/\s+/g, " ").slice(0, 90)}`);
}

if (fails.length) {
  for (const f of fails) console.error("FAIL: " + f);
  console.error(`  ${combos.size} ghost class sets in ${appDir}, ${rules.length} rules in ${sheetPath}`);
  process.exit(1);
}
console.log(`ghost classes covered: ${[...combos].map((c) => "." + c.split(" ").join(".")).join(", ")}`);
