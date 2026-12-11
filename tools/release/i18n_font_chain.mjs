#!/usr/bin/env node
/* Does every font-family in a product end in a generic family?

   A chain that ends in a named font gives the browser nothing to fall back to for a script the named
   font does not carry. That is the one way a product can break rendering on a device that has the font
   installed, and it is checkable without a browser, without a font file and without knowing which
   script anyone will type.

   What this is NOT: proof that a screen draws. Glyph coverage belongs to the device's font set once the
   chain ends in a generic, and a machine without a script's font draws boxes whatever the chain says.
   So this gate answers one question - does the product leave itself a fallback - and says nothing about
   whether the renderer it was measured on had the glyphs. The glyph measurement is a separate check with
   three states, and unverifiable is never one of the green ones.

   node tools/release/i18n_font_chain.mjs --web lucid-web --web eon-web [--file /tmp/orion-web/index.html]
   node tools/release/i18n_font_chain.mjs --selftest
*/
import fs from 'node:fs';
import path from 'node:path';

const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong',
  'inherit', 'initial', 'unset', 'revert']);

const DECL = /font-family\s*:\s*([^;}{]+)/g;

function lastFamily(decl) {
  const parts = decl.split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { last: '', parts };
  return { last: parts[parts.length - 1].replace(/^["']|["']$/g, '').toLowerCase(), parts };
}

/* var(--x) and bare inherit are not chains: one resolves elsewhere, the other is not a font list at all.
   A var() is reported as unresolved rather than passed, because a fallback this gate cannot see is a
   fallback nobody has checked. */
function verdict(decl) {
  if (/var\(/i.test(decl)) return 'unresolved';
  const { last } = lastFamily(decl);
  if (!last) return 'unresolved';
  return GENERIC.has(last) ? 'ok' : 'no-generic';
}

/* An @font-face block NAMES a font; it is not a chain and it is not a usage. The first version of this
   gate reported every bundled webfont as an offender - 14 of them across the three products, all false -
   which is the same lesson as the width test: a check whose known-right values fail is broken. So the
   @font-face blocks are blanked out (same length, so line numbers survive) before anything is read, and a
   declaration built by string concatenation in JavaScript is not a font list either. */
function blankFontFaces(text) {
  const chars = text.split('');
  const re = /@font-face\s*\{/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') { depth--; if (depth === 0) break; }
    }
    for (let j = m.index; j <= i && j < chars.length; j++) if (chars[j] !== '\n') chars[j] = ' ';
  }
  return chars.join('');
}

export function scanText(text, label) {
  const out = [];
  const lines = blankFontFaces(text).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    DECL.lastIndex = 0;
    let m;
    while ((m = DECL.exec(line)) !== null) {
      const decl = m[1].trim();
      if (decl.includes('+') || decl.includes('`')) continue;   /* built at run time, not a list */
      const v = verdict(decl);
      if (v !== 'ok') out.push({ where: label + ':' + (i + 1), decl, verdict: v, last: lastFamily(decl).last });
    }
  }
  return out;
}

function filesUnder(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(css|html|js)$/.test(e.name)) out.push(p);
    }
  };
  walk(dir);
  return out;
}

function selftest() {
  let bad = 0;
  const ok = (name, cond, detail) => { console.log((cond ? '  ok   ' : 'FAIL ') + name + (detail ? ' - ' + detail : '')); if (!cond) bad++; };
  const a = scanText('x{font-family:"LucidSans"}', 'fixture');
  ok('a chain of one named font is caught', a.length === 1 && a[0].verdict === 'no-generic', JSON.stringify(a));
  const b = scanText('x{font-family:"LucidSans",sans-serif}', 'fixture');
  ok('the same chain ending in a generic passes', b.length === 0);
  const c = scanText('x{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}', 'fixture');
  ok('a long chain ending in a generic passes', c.length === 0);
  const d = scanText('x{font-family:ui-serif,Georgia,"Times New Roman",serif}', 'fixture');
  ok('a serif chain ending in serif passes', d.length === 0);
  const e = scanText('x{font-family:var(--ls)}', 'fixture');
  ok('a var() is reported as unresolved rather than passed', e.length === 1 && e[0].verdict === 'unresolved', JSON.stringify(e));
  const f = scanText('x{font-family:inherit}', 'fixture');
  ok('inherit is not a chain and is not reported', f.length === 0);
  const g = scanText('x{font-family:"EON Arabic"}', 'fixture');
  ok('a named webfont with no fallback is caught', g.length === 1 && g[0].verdict === 'no-generic');
  console.log(bad ? bad + ' self-check(s) failed' : 'selftest passed: a chain that ends in a named font is reported, one that ends in a generic is not');
  return bad ? 1 : 0;
}

const args = process.argv.slice(2);
if (args.includes('--selftest')) process.exit(selftest());

const webs = [];
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--web') webs.push(args[++i]);
  if (args[i] === '--file') files.push(args[++i]);
}
const found = [];
for (const w of webs) for (const f of filesUnder(w)) found.push(...scanText(fs.readFileSync(f, 'utf8'), f));
for (const f of files) found.push(...scanText(fs.readFileSync(f, 'utf8'), f));

const noGeneric = found.filter((x) => x.verdict === 'no-generic');
const unresolved = found.filter((x) => x.verdict === 'unresolved');
console.log(`font chains: ${found.length} declaration(s) without a generic fallback, ${unresolved.length} that resolve through a var()`);
for (const x of noGeneric.slice(0, 30)) console.log(`  no generic  ${x.where}  ${x.decl}`);
for (const x of unresolved.slice(0, 10)) console.log(`  unresolved  ${x.where}  ${x.decl}`);
console.log(noGeneric.length ? 'FAILED: a chain that ends in a named font leaves nothing to fall back to' : 'ok: every font-family that this gate can read ends in a generic family');
process.exit(noGeneric.length ? 1 : 0);
