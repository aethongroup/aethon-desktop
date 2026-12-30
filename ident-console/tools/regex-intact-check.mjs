#!/usr/bin/env node
/* A regex literal written in the console source has to reach the page with its backslashes intact.
 *
 * WHY. The page build rewrites backslashes, so a literal written with one backslash arrives with none: a
 * date test written /^\d{4}-\d{2}-\d{2}$/ reached the browser as /^d{4}-d{2}-d{2}$/, never matched, and the
 * Planner printed raw ISO dates for a day while every other date on the app went through the formatter. It
 * had cost defects three times before that (2026-12-25, 2026-12-27, 2026-12-30), each found by a person
 * looking at a screen. Three times is a property of the build, so this is the rule instead of the care:
 *
 *   a literal that survives the build is written with two backslashes in the source and arrives with one,
 *   a literal written with one arrives with none.
 *
 * WHAT IT CHECKS. Every regex literal in the console source, against the built page, after applying the one
 * transformation the build is known to make. A literal written with a single backslash fails here by name,
 * which is the whole point: the failure names the line in the source, not a screen in a picture.
 *
 * Usage: node ident-console/tools/regex-intact-check.mjs [--self-test]
 * Exit:  0 every literal arrives intact, 1 one does not, 3 a file is missing.
 */
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(here, '..', 'src', '063-console_default.mjs');
const PAGE = path.join(here, '..', '..', 'ident-web', 'index.html');

/* A regex literal is a slash that follows one of the characters a literal can follow, so a division and a
 * path inside a string are not picked up. Good enough for one file written by hand, and the failure mode of
 * being too strict is a literal this check does not see, which the count line makes visible. */
const LITERAL = /(?:^|[=(,:!&|;]|\breturn\s|\btypeof\s)\s*(\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n'"`])+\/[gimsuy]*)/g;

export function literals(text) {
  const out = [];
  for (const m of text.matchAll(LITERAL)) {
    const line = text.slice(0, m.index).split('\n').length;
    out.push({ text: m[1], line });
  }
  return out;
}

/* The build's one transformation, applied to what the source says, so the comparison is against what the
 * page should carry rather than against a second opinion about the source. */
export const asBuilt = (literal) => literal.replace(/\\\\/g, '\\');

if (process.argv.includes('--self-test')) {
  const fake = 'const d = /^\\d{4}-\\d{2}-\\d{2}$/;';
  const [lit] = literals(fake);
  const doubled = asBuilt('const d = /^\\\\d{4}$/;'.replace('const d = ', '').replace(';', ''));
  const ok = lit && lit.text === '/^\\d{4}-\\d{2}-\\d{2}$/' && doubled === '/^\\d{4}$/';
  console.log(`self-test: found ${lit && lit.text} on line ${lit && lit.line}; a doubled literal becomes ${doubled}`);
  console.log(ok ? 'self-test: PASS, a literal is found and the build transformation is applied' : 'self-test: FAIL, the finder or the transformation is wrong');
  process.exit(ok ? 0 : 1);
}

for (const [p, what] of [[SRC, 'console source'], [PAGE, 'built page']]) {
  if (!fs.existsSync(p)) { console.log(`COULD-NOT-RUN: the ${what} is not in this checkout`); process.exit(3); }
}
const src = fs.readFileSync(SRC, 'utf8');
const page = fs.readFileSync(PAGE, 'utf8');
const found = literals(src);
let bad = 0;
for (const { text, line } of found) {
  const want = asBuilt(text);
  if (page.includes(want)) continue;
  bad++;
  const single = text.replace(/\\\\/g, '\\');
  console.log(`FAIL line ${line}: ${text}`);
  console.log(`     the page should carry ${want}`);
  if (single !== want) console.log(`     a literal written with one backslash arrives with none - this one is written with ${(text.match(/\\/g) || []).length} backslashes, so it needs ${(text.match(/\\/g) || []).length * 2}`);
}
/* The control: the check must be able to fail. A literal that is not in the page at all must be reported, so
 * a green run says the comparison ran. */
const planted = '/a-literal-that-is-not-in-the-page\\d/';
if (page.includes(asBuilt(planted))) {
  console.log('COULD-NOT-RUN: a planted literal was found in the page, so this comparison proves nothing');
  process.exit(3);
}
console.log(`control: a literal that is not in the page would be reported (${planted})`);
console.log(bad ? `FAIL: ${bad} of ${found.length} regex literals do not arrive intact` : `PASS: all ${found.length} regex literals arrive intact`);
process.exit(bad ? 1 : 0);
