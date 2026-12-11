#!/usr/bin/env node
/* Drop keys that nothing asks for, from the source list, every pack and the page that declares them.
 *
 * Why this exists: five LUCID keys are dead - "1 tokens", "3 files", "10 files", "50 files" (the plan table
 * they belonged to is gone, LUCID is free-only) and the static "0 tokens" default that the runtime overwrites
 * with a number and a label. A dead key is not harmless: it is translated in every pack, it counts in the debt
 * totals and the English-identical counts, and a fill will spend cells on it. Measured 2026-12-11: 5 keys x
 * 100 packs = 500 cells of nothing.
 *
 * The writer is deliberately dumb: it removes lines, it never re-serialises. A pack is a JSON object written
 * one key per line inside a JS wrapper, so a line whose key is dropped is a line deleted, and every other byte
 * of the file stays exactly as it was. Re-emitting the parsed object would reorder keys, change escaping and
 * turn a five-key deletion into a diff over the whole pack, which is how a cleanup becomes a review nobody can
 * do.
 *
 * Run:
 *   node tools/release/i18n_drop_keys.mjs --web lucid-web --keys "1 tokens,3 files" --dry
 *   node tools/release/i18n_drop_keys.mjs --web lucid-web --keys "1 tokens,3 files"
 *   node tools/release/i18n_drop_keys.mjs --selftest
 */
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const KEYLINE = /^\s*("(?:[^"\\]|\\.)*")\s*:/;
/* The plural format is additive: the base key is the `other` form and every other form is the same key with a
   suffix. Dropping a base and leaving its forms behind would create a string no selector can ever ask for and
   no count can see, so a drop takes the base and every suffixed variant of it in one pass. LUCID has no such
   forms today, which is why the dry run must print the number rather than assume it. */
const PLURAL_SUFFIXES = ['zero', 'one', 'two', 'few', 'many', 'other'];
export function withVariants(keys) {
  const out = new Set(keys);
  for (const k of keys) for (const suf of PLURAL_SUFFIXES) out.add(k + '_' + suf);
  return out;
}

/* Remove the lines whose leading JSON string is one of the keys. Returns the new text and what it dropped. */
export function dropFromPack(text, keys, tally, baseSet) {
  const lines = text.split('\n');
  const kept = [];
  const dropped = [];
  for (const line of lines) {
    const m = line.match(KEYLINE);
    if (m) {
      let k = null;
      try { k = JSON.parse(m[1]); } catch (e) { k = null; }
      if (k != null && keys.has(k)) {
        dropped.push(k);
        if (tally) { if (baseSet && baseSet.has(k)) tally.droppedBases++; else tally.droppedVariants.push(k); }
        continue;
      }
    }
    kept.push(line);
  }
  if (!dropped.length) return { text, dropped };
  /* The last entry of a JSON object carries no trailing comma. If the entry that was last is gone, the new
     last one still has its comma and the object stops parsing - which is exactly the kind of break that reads
     as "the pack loaded and the interface went English". */
  for (let i = kept.length - 1; i >= 0; i--) {
    const m = kept[i].match(KEYLINE);
    if (!m) continue;
    if (/,\s*$/.test(kept[i])) kept[i] = kept[i].replace(/,\s*$/, '');
    break;
  }
  return { text: kept.join('\n'), dropped };
}

if (flag('selftest')) {
  let bad = 0;
  const ok = (c, m) => { if (!c) { bad++; console.log('self-test FAILED: ' + m); } };
  const pack = 'window.LUCIDTR["de-DE"] = {\n "A": "x",\n "B": "y",\n "C": "z"\n};\n';
  const r1 = dropFromPack(pack, new Set(['B']));
  ok(r1.dropped.join() === 'B', 'the middle key must be the one dropped');
  ok(r1.text.includes('"A": "x",\n "C": "z"\n};'), 'the other entries and the wrapper must survive byte for byte');
  const r2 = dropFromPack(pack, new Set(['C']));
  ok(/"A": "x",\n "B": "y"\n};\n$/.test(r2.text), 'dropping the last entry must move the comma off the new last entry');
  ok((() => { try { new Function('window', r2.text); return true; } catch (e) { return false; } })(), 'the result must still parse as JS');
  const r3 = dropFromPack(pack, new Set(['nope']));
  ok(r3.text === pack && r3.dropped.length === 0, 'nothing to drop must leave the file untouched');
  const withForms = 'window.X = {\n "A": "x",\n "A_one": "y",\n "A_few": "z",\n "B": "w"\n};\n';
  const targets = withVariants(['A']);
  const tally = { droppedBases: 0, droppedVariants: [] };
  const r5 = dropFromPack(withForms, targets, tally, new Set(['A']));
  ok(r5.dropped.length === 3 && tally.droppedBases === 1 && tally.droppedVariants.length === 2, 'a drop must take the base and every suffixed form of it, and count them apart');
  ok(!/A_one|A_few/.test(r5.text), 'no form may survive its base');
  const r4 = dropFromPack('{\n "A": "x \\" quoted",\n "B": "y"\n}', new Set(['A']));
  ok(r4.dropped.length === 1 && r4.text.includes('"B": "y"'), 'an escaped quote inside a value must not break the key read');
  if (bad) { console.log('self-test FAILED: ' + bad + ' case(s)'); process.exit(1); }
  console.log('self-test passed: a middle key is dropped without touching its neighbours, dropping the last entry moves the comma so the object still parses, an untouched file stays byte-identical, an escaped quote in a value does not confuse the key read, and a drop takes every suffixed form of a base with it');
  process.exit(0);
}

const web = opt('web'), keysArg = opt('keys'), dry = flag('dry');
if (!web || !keysArg) { console.error('usage: --web <dir> --keys "a,b" [--dry] | --selftest'); process.exit(3); }
const bases = new Set(keysArg.split(',').map((s) => s.trim()).filter(Boolean));
const keys = withVariants(bases);
const srcPath = path.join(web, 'i18n-src.json');
if (!fs.existsSync(srcPath)) { console.error('COULD-NOT-RUN: ' + srcPath + ' does not exist'); process.exit(3); }

let removedFromPacks = 0, packsTouched = 0, removedFromSrc = 0;
const tally = { droppedBases: 0, droppedVariants: [] };
const shortPacks = [];
const missing = [];

/* The source list: one key per line inside an array, so the same line-wise rule applies. The last element
   carries no comma, and the same comma repair runs on it. */
{
  const text = fs.readFileSync(srcPath, 'utf8');
  const lines = text.split('\n');
  const kept = [], dropped = [];
  for (const line of lines) {
    const m = line.match(/^\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/);
    if (m) {
      let k = null;
      try { k = JSON.parse(m[1]); } catch (e) { k = null; }
      if (k != null && keys.has(k)) { dropped.push(k); continue; }
    }
    kept.push(line);
  }
  for (let i = kept.length - 1; i >= 0; i--) {
    if (/^\s*"(?:[^"\\]|\\.)*"\s*$/.test(kept[i]) && kept[i - 1] && /,\s*$/.test(kept[i - 1])) break;
    if (/^\s*"(?:[^"\\]|\\.)*"\s*,?\s*$/.test(kept[i])) { kept[i] = kept[i].replace(/,\s*$/, ''); break; }
  }
  removedFromSrc = dropped.length;
  /* Only the base keys are expected in the source list; the suffixed forms are looked for in the packs. */
  for (const k of bases) if (!dropped.includes(k)) missing.push(k);
  if (!dry) fs.writeFileSync(srcPath, kept.join('\n'));
  console.log('source: dropped ' + dropped.length + ' key(s) ' + JSON.stringify(dropped));
}

/* Every pack, line-wise. */
const i18nDir = path.join(web, 'i18n');
if (fs.existsSync(i18nDir)) {
  for (const f of fs.readdirSync(i18nDir)) {
    /* Sidecar records live beside the packs and are not packs: a debt list or an origin map is not a place a
       key is translated, and counting one as a pack with no keys is noise in the arithmetic below. */
    if (!/\.(js|json)$/.test(f)) continue;
    if (/^(brand-debt|complete|origin|index|notice|provenance|folder-seeds|unreferenced)\.json$/.test(f)) continue;
    if (f === 'en.js' || f === 'folder-seeds.js') continue;
    const p = path.join(i18nDir, f);
    const before = fs.readFileSync(p, 'utf8');
    const r = dropFromPack(before, keys, tally, bases);
    if (!r.dropped.length) { shortPacks.push(f + ' (none)'); continue; }
    if (r.dropped.length < bases.size) shortPacks.push(f + ' (' + r.dropped.length + ' of ' + bases.size + ')');
    packsTouched++; removedFromPacks += r.dropped.length;
    if (!dry) fs.writeFileSync(p, r.text);
  }
}

/* The array in i18n.js that declares the same strings to the app, and any inline data-i18n attribute. The page
   keeps the span but loses the attribute and the static text: the runtime fills it with number + label. */
const extra = [];
for (const rel of ['i18n.js', 'index.html']) {
  const p = path.join(web, rel);
  if (!fs.existsSync(p)) continue;
  let text = fs.readFileSync(p, 'utf8');
  const before = text;
  for (const k of keys) {
    const j = JSON.stringify(k);
    text = text.split(j + ', ').join('').split(', ' + j).join('').split(j + ',').join('');
  }
  if (rel === 'index.html') {
    for (const k of keys) {
      const j = JSON.stringify(k);
      text = text.replace(new RegExp('\\s*data-i18n=' + j.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s>])', 'g'), '');
      text = text.replace(new RegExp('(<span id="tokenEst"[^>]*>)' + j.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(<\\/span>)', 'g'), '$1$2');
    }
  }
  if (text !== before) { extra.push(rel); if (!dry) fs.writeFileSync(p, text); }
}

console.log('packs: ' + packsTouched + ' touched, ' + removedFromPacks + ' cell(s) removed' + (dry ? ' (dry run, nothing written)' : ''));
console.log('  of those: ' + tally.droppedBases + ' base key(s) and ' + tally.droppedVariants.length + ' suffixed form(s)'
  + (tally.droppedVariants.length ? ' ' + JSON.stringify(tally.droppedVariants.slice(0, 10)) : ' - no form outlives its base'));
if (shortPacks.length) console.log('  packs that did not carry all ' + bases.size + ' base keys: ' + shortPacks.length + ' ' + JSON.stringify(shortPacks.slice(0, 8)) + (shortPacks.length > 8 ? ' ...' : ''));
if (extra.length) console.log('other files changed: ' + extra.join(', '));
if (missing.length) console.log('NOT IN THE SOURCE LIST: ' + JSON.stringify(missing) + ' - check the spelling before trusting this run');
process.exit(missing.length ? 1 : 0);
