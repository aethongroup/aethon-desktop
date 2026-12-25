/* THE PHONE BLOCK PARSES, AND THE RULES IN IT ARE THE ONES THAT RUN.
 *
 * Measured 2026-12-25: one stray closing brace in styles.css closed the phone media query early, so the browser dropped
 * the whole block that hides the files column and lays the body out as a column. Nothing failed. The page simply drew the
 * desk on a phone, the code card had a 240px editor in a 788px card, and it took an hour of measuring to find one brace.
 *
 * This is the cheap catch: the braces balance, and the phone block carries the rules whose absence produced every
 * symptom. Run: node alhayat-room/check/phone-css.mjs
 */
import fs from "node:fs";

const css = fs.readFileSync(new URL("../app/styles.css", import.meta.url), "utf8");
let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} phone-css: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const open = (css.match(/\{/g) || []).length;
const close = (css.match(/\}/g) || []).length;
check("the stylesheet's braces balance, so no block is closed early", open === close, { open, close });

/* every phone rule the code screen depends on, looked for inside a max-width:900px block */
const blocks = [];
let i = 0;
while ((i = css.indexOf("@media", i)) >= 0) {
  const head = css.slice(i, css.indexOf("{", i));
  const from = css.indexOf("{", i);
  let depth = 0, k = from;
  for (; k < css.length; k++) {
    if (css[k] === "{") depth++;
    else if (css[k] === "}") { depth--; if (depth === 0) break; }
  }
  blocks.push({ head, body: css.slice(from + 1, k) });
  i = k + 1;
}
const phone = blocks.filter((b) => /max-width:\s*900px/.test(b.head)).map((b) => b.body).join("\n");
check("a phone block exists at 900px", phone.length > 0, { blocks: blocks.length });
for (const rule of [".ws .ws-tree{display:none}", ".ws .ws-body{display:flex", ".ws-files{display:inline-flex", ".ws-keys{display:inline-flex"]) {
  check(`the phone block carries ${rule}`, phone.replace(/\s+/g, "").includes(rule.replace(/\s+/g, "")), { rule });
}

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
