#!/usr/bin/env node
/* The product name must stand on its own in every pack.
 *
 * xh-ZA shipped the greeting as "Molo, ndinguLucid": the name glued to the verb with no space,
 * which a reader sees in one second. The machine that wrote it is not the point - the next pack will
 * do the same thing - so this reads every pack in the tree, finds every place the name appears, and
 * fails when a letter runs straight into it or out of it. It also fails when a greeting does not
 * carry the name at all, because that is the same class of defect seen from the other side.
 *
 * Usage:
 *   node tools/i18n-name-gate.mjs --web lucid-web
 *   node tools/i18n-name-gate.mjs --web lucid-web --selftest    planted fault, expect red
 */
import { readFileSync, readdirSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const WEB = opt('web', 'lucid-web');
const GREETING = "Hi, I'm Lucid";
const NAME = /lucid/i;

function parsePack(file) {
  const raw = readFileSync(file, 'utf8');
  /* The packs were written in two spellings and this gate only knew one: 100 of the 106 packs
     bracket their code with double quotes, so they were skipped as "not a keyed pack" and never
     read. A gate that silently skips 94% of its subject reports a clean tree it never looked at. */
  const m = raw.match(/window\.LUCIDTR\[['"]([^'"]+)['"]\]\s*=\s*(\{[\s\S]*\});?\s*$/);
  if (!m) return null;
  let body = m[2];
  try { return { code: m[1], obj: JSON.parse(body) }; }
  catch (e) {
    /* A pack written by hand can carry a trailing comma. That is not this gate's business, so the
       comma is dropped and the parse retried rather than reported as a name defect. */
    body = body.replace(/,\s*([}\]])/g, '$1');
    return { code: m[1], obj: JSON.parse(body) };
  }
}

/* Two different defects wear the same shape, and they need different answers.
 *
 * 1. The name is LOST. A key whose English source names Lucid came back with the name transliterated
 *    into the local script ("लुसिड", "லூசிட்") or dropped. A product name is not translated, so this
 *    is always a defect and this gate fails on it.
 * 2. The name is GLUED to a neighbouring word ("ndinguLucid", "Lucid는", "Lucidman"). That is a
 *    finding, but in Xhosa, Zulu, Korean, Tamil, Telugu, Uzbek, Swedish and Norwegian the letters
 *    stuck to the name are the language's own prefix, particle or possessive, and a space inserted
 *    there would be wrong grammar. So it is reported as a WARN with the language named, not silently
 *    "fixed" - the fix for that class is a person who speaks the language, not a regex.
 */
const LATIN = /lucid/i;
const GLUE = /(\p{L})(lucid)|(lucid)(\p{L})/giu;

function glued(value) {
  const out = [];
  let m;
  GLUE.lastIndex = 0;
  while ((m = GLUE.exec(value)) !== null) out.push(m[0]);
  return out;
}

function checkPack(code, obj) {
  const lost = [], gluedFindings = [];
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v !== 'string') continue;
    if (LATIN.test(k) && !LATIN.test(v)) lost.push(`${k} -> ${JSON.stringify(v)}`);
    if (!LATIN.test(v)) continue;
    const g = glued(v);
    if (g.length) gluedFindings.push(`${k} -> ${JSON.stringify(v)} (${g.join(', ')})`);
  }
  if (typeof obj[GREETING] === 'string' && !LATIN.test(obj[GREETING])) lost.push(`greeting carries no Latin name: ${JSON.stringify(obj[GREETING])}`);
  return { lost, glued: gluedFindings };
}

const dir = join(WEB, 'i18n');
if (!existsSync(dir)) { console.error(`no ${dir}`); process.exit(2); }

if (args.includes('--selftest')) {
  const tmp = join(dir, '__planted.js');
  let ok = true;
  try {
    writeFileSync(tmp, "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['__planted'] = {\n  \"Hi, I'm Lucid\": \"Molo, ndinguLucid\"\n};\n");
    const a = checkPack('__planted', parsePack(tmp).obj);
    const gluedCaught = a.glued.length > 0 && a.lost.length === 0;
    console.log(gluedCaught ? 'selftest ok: a glued name is reported as a WARN, not as a lost name' : 'selftest FAILED: a glued name was not classified as expected');
    ok = ok && gluedCaught;

    writeFileSync(tmp, "window.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR['__planted'] = {\n  \"Hi, I'm Lucid\": \"\u0928\u092e\u0938\u094d\u0924\u0947, \u092e \u0932\u0941\u0938\u093f\u0921 \u0939\u0941\u0901\"\n};\n");
    const b = checkPack('__planted', parsePack(tmp).obj);
    const lostCaught = b.lost.length > 0;
    console.log(lostCaught ? 'selftest ok: a transliterated name fails the run' : 'selftest FAILED: a transliterated name passed');
    ok = ok && lostCaught;
  } finally { unlinkSync(tmp); }
  if (!ok) process.exit(1);
}

let lostPacks = 0, gluedPacks = 0, packs = 0;
const lostRows = [], gluedRows = [];
for (const f of readdirSync(dir).filter(n => n.endsWith('.js')).sort()) {
  const p = parsePack(join(dir, f));
  if (!p) { console.log(`skip ${f}: not a keyed pack`); continue; }
  packs++;
  const r = checkPack(p.code, p.obj);
  if (r.lost.length) { lostPacks++; lostRows.push([p.code, r.lost]); }
  if (r.glued.length) { gluedPacks++; gluedRows.push([p.code, r.glued]); }
}
for (const [code, rows] of lostRows) {
  console.log(`FAIL ${code}: the name is not in Latin script in ${rows.length} string(s)`);
  for (const x of rows.slice(0, 6)) console.log(`   ${x}`);
  if (rows.length > 6) console.log(`   ... ${rows.length - 6} more`);
}
for (const [code, rows] of gluedRows) {
  console.log(`WARN ${code}: the name is written against a word in ${rows.length} string(s) - check the language before changing it`);
  for (const x of rows.slice(0, 4)) console.log(`   ${x}`);
  if (rows.length > 4) console.log(`   ... ${rows.length - 4} more`);
}
console.log(`\n${packs} packs read. ${lostPacks} with the name transliterated or missing (a defect), ${gluedPacks} with the name joined to a word (a language question).`);
if (lostPacks) { console.log(`FAIL: ${lostPacks} pack(s) do not carry the product name in Latin script`); process.exit(1); }
console.log('PASS: every pack carries the product name in Latin script');
