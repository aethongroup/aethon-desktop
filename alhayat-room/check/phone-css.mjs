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

/* THE RULES, AS A FUNCTION OF A STYLESHEET. It takes the text and returns what it found, so the same rules can be
 * run against the product's stylesheet and against planted ones that must come back red. A check whose failing side
 * has never been seen to fail is a plan, and this one spent a night proving it: its only reds were an accident (the
 * product growing a third row action) and a bug in its own matcher. */
export function analyse(css) {
  const results = [];
  const check = (n, ok, d) => results.push({ n, ok, d });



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

  /* AN ACTION THAT IS NOT DRAWN IS NOT A TAP TARGET EITHER.
   *
   * Measured 2026-12-26 on a 393x851 frame with touch emulation, the shipped stylesheet and the page's own row markup:
   * the files column opened on the phone at the desk's 108px, so a row was 99x22; the pencil sat at 75% of it and the x
   * at 90%, and document.elementFromPoint over the row's trailing quarter answered b.ws-x - a control at opacity:0 that
   * a finger cannot see, revealed only by :hover on a device where hover:hover is false, and deleting the file it landed
   * on. opacity does not remove hit-testing; only pointer-events does. After the two rules below the same frame measures
   * a 391px panel, a 382x32 row, the name and the open action for the first 86% of it, and the two actions drawn at the
   * far end with 24x24 targets. */
  const baseRule = (sel) => {
    const i = css.indexOf(sel + "{");
    return i < 0 ? "" : css.slice(i, css.indexOf("}", i) + 1);
  };
  const xRule = baseRule(".ws .ws-x");
  check("the row's x is off the tap path while it is not drawn",
    /opacity:0/.test(xRule) && /pointer-events:none/.test(xRule), { rule: xRule });
  // COMMENTS OUT FIRST. A selector list captured from a stylesheet that carries a comment above the rule begins with
  // the comment, and a matcher that splits on commas then reads "/* ... */ .ws .ws-s" as a selector that is not there.
  const phoneFlat = phone.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\s+/g, " ");
  check("the phone panel takes the card's width, not the 108px column",
    /\.ws\.files-open \.ws-tree\{[^}]*width:auto/.test(phoneFlat), { phone: phoneFlat.slice(0, 200) });
  check("the phone block draws the row's x, because a phone has no hover to reveal it",
    /\.ws \.ws-x\{opacity:\.6/.test(phoneFlat), {});
  /* EVERY ROW ACTION, DERIVED FROM THE STYLESHEET RATHER THAN NAMED HERE. This check used to spell out
   * ".ws .ws-r,.ws .ws-x" and the sizes 24px, so the day a third action was added to a file row - the share arrow in
   * 1.5.269 - it went red on a stylesheet that gave all three of them a better target (44px) than the pair it was
   * written for. A check that names the exact selector list it expects is a check that breaks when the product grows,
   * and it reports the growth as a defect. So the actions are found where they are declared, and the phone block has
   * to size every one of them to at least 24px. */
  const rowActions = [...new Set([...css.matchAll(/\.ws \.(ws-[a-z]+)\{/g)].map((m) => m[1]))]
    .filter((c) => /^ws-(s|r|x)$/.test(c));
  check("the file row's actions were found in the stylesheet at all, so this check is not vacuous",
    rowActions.length >= 2, { rowActions });
  for (const action of rowActions) {
    const rule = (phoneFlat.match(new RegExp("\\.ws \\.ws-[a-z]+(?:,\\.ws \\.ws-[a-z]+)*\\{[^}]*min-width:(\\d+)px[^}]*min-height:(\\d+)px")) || []);
    const sized = [...phoneFlat.matchAll(/([^{}]+)\{([^}]*min-width:(\d+)px[^}]*min-height:(\d+)px[^}]*)\}/g)]
      .filter((m) => m[1].split(",").map((x) => x.trim()).includes(".ws ." + action))
      .map((m) => ({ w: Number(m[3]), h: Number(m[4]) }));
    const ok = sized.some((s) => s.w >= 24 && s.h >= 24);
    check(`the phone block gives the ${action} action a target a finger can aim at`, ok, { action, sized, rule: rule[0] || null });
  }

  return results;
}

const run = (css, label) => {
  let cases = 0, failed = 0;
  for (const r of analyse(css)) {
    console.log(`${r.ok ? "PASS" : "FAIL"} phone-css${label ? " (" + label + ")" : ""}: ${r.n}${r.ok ? "" : " -> " + JSON.stringify(r.d)}`);
    r.ok ? cases++ : failed++;
  }
  return { cases, failed };
};

if (process.argv.includes("--selftest")) {
  /* PLANTED STYLESHEETS, ONE PER FAMILY. The middle one must come back red, and the third must fail the vacuity
     check - a stylesheet that declares one row action cannot prove the rule covers the row. */
  const base = ".ws .ws-s{opacity:.6} .ws .ws-r{opacity:.6} .ws .ws-x{opacity:0;pointer-events:none}";
  const phoneBlock = "@media (max-width:900px){ .ws .ws-s,.ws .ws-r,.ws .ws-x{min-width:44px;min-height:44px} .ws .ws-x{opacity:.6;pointer-events:auto} .ws .ws-tree{display:none} .ws .ws-body{display:flex} .ws-files{display:inline-flex} .ws-keys{display:inline-flex} .ws.files-open .ws-tree{width:auto} }";
  const good = base + " " + phoneBlock;
  const tiny = base + " " + phoneBlock.replace("min-width:44px;min-height:44px", "min-width:10px;min-height:10px");
  const vacuous = ".ws .ws-x{opacity:0;pointer-events:none} " + phoneBlock;
  const cases = [];
  const goodRes = analyse(good);
  const goodBad = goodRes.filter((r) => !r.ok).map((r) => r.n);
  cases.push(["a phone block that sizes every row action passes", goodRes.every((r) => r.ok), true]);
  if (goodBad.length) console.log("  (the planted good stylesheet failed: " + JSON.stringify(goodBad) + ")");
  const tinyRes = analyse(tiny);
  cases.push(["a 10px row action is a failure", tinyRes.some((r) => !r.ok), true]);
  const vacRes = analyse(vacuous);
  cases.push(["a stylesheet declaring one row action fails the vacuity check", vacRes.some((r) => /found in the stylesheet at all/.test(r.n) && !r.ok), true]);
  let bad = 0;
  for (const [name, got, want] of cases) {
    if (got === want) console.log("ok   selftest: " + name);
    else { bad++; console.log(`FAIL selftest: ${name} -> wanted ${want}, got ${got}`); }
  }
  console.log(`CASES RUN: ${cases.length}`);
  if (bad) { console.log(`FAIL: phone-css self-test: ${bad} of ${cases.length} cases did not behave`); process.exit(1); }
  console.log("PASS: phone-css self-test");
  process.exit(0);
}

const css = fs.readFileSync(new URL("../app/styles.css", import.meta.url), "utf8");
const { cases, failed } = run(css, "");
console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
