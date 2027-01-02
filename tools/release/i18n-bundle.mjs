/* Reading and writing a BUNDLE pack: one JSON file holding every locale, which is how ident ships
   (sentrix-desk-src/src/ui/i18n-all.json, 2.4 MB, every language in one object).

   WHY THIS EXISTS SEPARATELY. The fill's reader took a directory of per-locale packs - `de.json`,
   `ar.json` - so when ident's target moved to a bundle the preflight refused the run with
   "sentrix-desk-src/src/ui holds 3 file(s) and none of them is a pack this fill can read (kind json)"
   (run 52643414976, 30 Dec, 31 seconds, nothing spent). The shipping shape decides, not the reader,
   so the reader learns the bundle.

   THE RISK THIS FILE IS BUILT AROUND. One bad write to that file takes out every language at once, and
   a later `ident-web/build.mjs` validation is too late if the tree is already broken. So every write is
   read-merge-write and every write is proved before it is kept:
     1. parse the bundle as it is on disk, keep its exact text;
     2. replace only the cells named, inside the locale named, leaving every other key, every other
        locale and the key order untouched;
     3. write it, parse it back, and compare the whole bundle against the object this function meant to
        write - not just the cells it touched;
     4. on any failure, restore the original bytes and report the refusal.
*/
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* The file a bundle directory carries, if it carries one. Named rather than guessed: a directory with
   per-locale packs is still the normal case and must keep working unchanged. Two names, because two
   products ship two shapes: ident ships i18n-all.json, and REDLINE ships i18n-data.js, which is the same
   object assigned to a name. */
export const BUNDLE_NAME = 'i18n-all.json';
export const BUNDLE_NAMES = [BUNDLE_NAME, 'i18n-data.js'];

export function bundlePath(dir) {
  const base = dir.replace(/\/+$/, '');
  for (const n of BUNDLE_NAMES) {
    const p = base + '/' + n;
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/* A BUNDLE THAT IS ASSIGNED TO A NAME. REDLINE ships `window.I18N_DATA = { ... };` in
   src/ui/i18n-data.js - 2.0 MB, every locale in one object, the same shape as ident's bundle with a
   wrapper around it. The wrapper is not JSON, so the parse strips it and the write puts the original
   bytes back: nothing here reformats, re-serialises or drops it, and the read-back compares the wrapper
   as well as the object, because bare JSON parses and a dropped wrapper would otherwise look like a
   successful write of a file the app cannot load. */
const WRAPPER = /^\s*(?:window\.)?[A-Za-z_$][\w$]*\s*=\s*/;

export function parseBundleText(text) {
  try {
    return { parsed: JSON.parse(text), wrapper: null };
  } catch (e) {
    const m = WRAPPER.exec(text);
    if (!m) throw new Error('this file is neither a JSON bundle nor an assignment to one');
    const rest = text.slice(m[0].length);
    const body = rest.replace(/\s*;\s*$/, '');
    return { parsed: JSON.parse(body), wrapper: { head: m[0], tail: rest.slice(body.length) } };
  }
}

export function readBundle(file) {
  const text = fs.readFileSync(file, 'utf8');
  const { parsed } = parseBundleText(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(file + ' is not an object of locales');
  }
  return { text, parsed };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---- text-level surgery, so the diff is the cells that changed and nothing else ----------------
   Re-serialising the parsed object is not good enough: this file is not the output of one
   JSON.stringify call (indent 1 reproduces it to within seven bytes, not exactly), so a re-write
   would reformat all 2.4 MB and put every language in the diff. These helpers find the locale's own
   block and the cell inside it, and replace those bytes only. */

/* Walk `text` from `from` and return the index just past the value that starts at `from`. */
function valueEnd(text, from) {
  const c = text[from];
  if (c === '"') {
    let i = from + 1;
    while (i < text.length) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text[i] === '"') return i + 1;
      i += 1;
    }
    throw new Error('unterminated string');
  }
  if (c === '{' || c === '[') {
    let depth = 0, i = from;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"') { i = valueEnd(text, i); continue; }
      if (ch === '{' || ch === '[') depth += 1;
      else if (ch === '}' || ch === ']') { depth -= 1; if (depth === 0) return i + 1; }
      i += 1;
    }
    throw new Error('unbalanced container');
  }
  let i = from;
  while (i < text.length && !/[,\}\]]/.test(text[i])) i += 1;
  while (i > from && /\s/.test(text[i - 1])) i -= 1;
  return i;
}

/* The span of `"code": { ... }` at the top level of the bundle. */
export function localeSpan(text, code) {
  const needle = JSON.stringify(code);
  let depth = 0, i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      const end = valueEnd(text, i);
      if (depth === 1 && text.slice(i, end) === needle) {
        let j = end;
        while (j < text.length && /\s/.test(text[j])) j += 1;
        if (text[j] === ':') {
          j += 1;
          while (j < text.length && /\s/.test(text[j])) j += 1;
          return { start: j, end: valueEnd(text, j) };
        }
      }
      i = end;
      continue;
    }
    if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') depth -= 1;
    i += 1;
  }
  return null;
}

/* The span of `"key": <value>` inside a locale block's text. */
function cellSpan(block, key) {
  const needle = JSON.stringify(key);
  let depth = 0, i = 0;
  while (i < block.length) {
    const ch = block[i];
    if (ch === '"') {
      const end = valueEnd(block, i);
      if (depth === 1 && block.slice(i, end) === needle) {
        let j = end;
        while (j < block.length && /\s/.test(block[j])) j += 1;
        if (block[j] === ':') {
          j += 1;
          while (j < block.length && /\s/.test(block[j])) j += 1;
          return { start: j, end: valueEnd(block, j) };
        }
      }
      i = end;
      continue;
    }
    if (ch === '{' || ch === '[') depth += 1;
    else if (ch === '}' || ch === ']') depth -= 1;
    i += 1;
  }
  return null;
}

/* Replace the named cells inside one locale, and return the whole file's new text. */
export function spliceBundle(text, code, patch) {
  const span = localeSpan(text, code);
  if (!span) throw new Error('the bundle carries no locale ' + code);
  let block = text.slice(span.start, span.end);
  for (const [k, v] of Object.entries(patch)) {
    const cell = cellSpan(block, k);
    const json = JSON.stringify(v);
    if (cell) block = block.slice(0, cell.start) + json + block.slice(cell.end);
    else {
      /* a new key goes in before the block's closing brace, after whatever is already there */
      const close = block.lastIndexOf('}');
      let head = block.slice(0, close);
      const trimmed = head.replace(/\s+$/, '');
      head = trimmed + (trimmed.endsWith('{') ? '' : ',') + '\n' + ' '.repeat(2) + JSON.stringify(k) + ': ' + json + '\n' + head.slice(head.length).replace(/[^\n]/g, '');
      block = head + block.slice(close);
    }
  }
  return text.slice(0, span.start) + block + text.slice(span.end);
}


/* Replace only the cells given, inside one locale. Returns { ok, wrote, refused, reason }. */
export function writeBundleCell(file, code, patch) {
  const before = readBundle(file);
  const beforeShape = parseBundleText(before.text);
  if (!before.parsed[code] || typeof before.parsed[code] !== 'object') {
    return { ok: false, wrote: 0, refused: Object.keys(patch), reason: 'the bundle carries no locale ' + code };
  }
  const intended = parseBundleText(before.text).parsed;
  for (const [k, v] of Object.entries(patch)) intended[code][k] = v;
  /* Key order is part of what the app ships, so the merge is done on the parsed object rather than by
     string surgery: a text append would land inside a 2.4 MB file with no idea which locale it was in.
     JSON.stringify of a parsed object keeps insertion order, so untouched keys stay where they were. */
  /* TEXT-LEVEL, so untouched bytes stay untouched: a re-serialise would reformat all 2.4 MB and put
     every language in the diff. */
  const next = spliceBundle(before.text, code, patch);
  fs.writeFileSync(file, next);
  let after = null;
  let afterShape = null;
  try {
    const text = fs.readFileSync(file, 'utf8');
    afterShape = parseBundleText(text);
    after = afterShape.parsed;
  } catch (e) { after = null; afterShape = null; }
  /* THE WRAPPER IS PART OF THE FILE. Bare JSON parses, so a write that lost `window.I18N_DATA = ` and the
     semicolon would read back as a correct object and ship a file the app loads nothing from. */
  const ok = Boolean(after) && same(after, intended) && same(afterShape && afterShape.wrapper, beforeShape.wrapper);
  if (!ok) {
    fs.writeFileSync(file, before.text);
    return { ok: false, wrote: 0, refused: Object.keys(patch), reason: 'the bundle did not read back the same, so the original bytes were restored' };
  }
  return { ok: true, wrote: Object.keys(patch).length, refused: [] };
}

/* THE SELF-TEST HAS TO ANSWER THE NAME THE TREE ASKS FOR. As landed this dispatched on --selftest, so
   `node tools/release/i18n-bundle.mjs --self-test` printed nothing and exited 0 - a green that measured
   nothing - and tools/ci/selftest-suites.py, which asks every script for --self-test, could not reach it
   either. Both spellings are accepted: the tree's name first, and the one this file shipped with as an alias
   so a lane already calling it keeps working. */
if (process.argv[1] && /i18n-bundle\.mjs$/.test(process.argv[1])
    && (process.argv.includes('--self-test') || process.argv.includes('--selftest'))) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-'));
  const file = path.join(dir, BUNDLE_NAME);
  const base = { ar: { hello: 'مرحبا', bye: 'وداعا' }, de: { hello: 'hallo' }, _meta: { note: 'keep me' } };
  fs.writeFileSync(file, JSON.stringify(base, null, 1));
  let bad = 0;
  const ok = (cond, msg) => { console.log((cond ? '  ok   ' : 'FAIL ') + msg); if (!cond) bad += 1; };

  const r = writeBundleCell(file, 'de', { bye: 'tschuess' });
  const after = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(r.ok && r.wrote === 1, 'a cell is written');
  ok(after.de.bye === 'tschuess', 'the named cell carries the new value');
  ok(after.de.hello === 'hallo' && after.ar.hello === 'مرحبا', 'every other cell is untouched');
  ok(same(Object.keys(after), Object.keys(base)), 'the locale order is unchanged');
  /* A key that did not exist before is appended; what must not move is the order of the keys that were
     already there, so the check is that the original order survives as a prefix. */
  ok(same(Object.keys(after.de).slice(0, Object.keys(base.de).length), Object.keys(base.de)),
     'the keys that were already in the locale keep their order');
  ok(same(after._meta, base._meta), 'metadata outside the locales is untouched');
  ok(fs.readFileSync(file, 'utf8').includes('\n'), 'the file is still written as JSON a person can read');

  const missing = writeBundleCell(file, 'zz', { hello: 'x' });
  ok(!missing.ok && /carries no locale zz/.test(missing.reason), 'a locale the bundle does not carry is refused by name');

  /* THE CASE THAT MATTERS: a write that does not read back the same must leave the file as it was. */
  const original = fs.readFileSync(file, 'utf8');
  /* Corrupt the first write so the read-back cannot match; every later write (the restore) behaves. */
  const realWrite = fs.writeFileSync;
  let writes = 0;
  fs.writeFileSync = function (p2, data, ...rest) {
    writes += 1;
    return realWrite.call(fs, p2, writes === 1 ? '{"broken":true}' : data, ...rest);
  };
  const broken = writeBundleCell(file, 'de', { bye: 'anders' });
  fs.writeFileSync = realWrite;
  ok(!broken.ok && /restored/.test(broken.reason), 'a write that does not read back the same is refused');
  ok(fs.readFileSync(file, 'utf8') === original, 'and the original bytes are back on disk');

  /* THE SHAPE REDLINE SHIPS: the same object assigned to a name, in a file named i18n-data.js. A reader
     that does not know the wrapper refuses the product (the preflight's "none of them is a pack this fill
     can read"), and a writer that drops it leaves a file the app cannot load. Both are fixtures here. */
  const wdir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-js-'));
  const wrapped = path.join(wdir, 'i18n-data.js');
  const wbase = { ar: { hello: 'مرحبا' }, fr: { hello: 'bonjour' } };
  const wtext = 'window.I18N_DATA = ' + JSON.stringify(wbase, null, 1) + ';\n';
  fs.writeFileSync(wrapped, wtext);
  ok(bundlePath(wdir) === wrapped, 'a bundle named i18n-data.js is found where i18n-all.json is not');
  const rw = writeBundleCell(wrapped, 'fr', { hello: 'salut' });
  const wnow = fs.readFileSync(wrapped, 'utf8');
  ok(rw.ok && rw.wrote === 1, 'a cell is written into a bundle that is assigned to a name');
  ok(wnow.startsWith('window.I18N_DATA = ') && /\};\s*$/.test(wnow), 'the wrapper is written back exactly');
  const wparsed = parseBundleText(wnow).parsed;
  ok(wparsed.fr.hello === 'salut' && wparsed.ar.hello === 'مرحبا', 'the named cell changed and the rest of the wrapped bundle is untouched');
  ok(wnow.length === wtext.length + ('salut'.length - 'bonjour'.length), 'only the named bytes moved');

  /* A file that looks like a bundle and parses as neither shape is refused by name. */
  fs.writeFileSync(wrapped, 'window.I18N_DATA = { broken');
  let threw = null;
  try { readBundle(wrapped); } catch (e) { threw = e; }
  ok(threw !== null, 'a file that is neither JSON nor an assignment to one is refused, not read as empty');

  /* THE WRAPPER DROPPED: the write lands, the read-back parses, and only the wrapper check catches it. */
  fs.writeFileSync(wrapped, wtext);
  const realWriteJs = fs.writeFileSync;
  let jsWrites = 0;
  fs.writeFileSync = function (p2, data, ...rest) {
    jsWrites += 1;
    /* only the first write drops it; the restore that follows must land unaltered, or this fixture would
       be measuring its own patch instead of the reader's read-back */
    const body = jsWrites === 1 ? String(data).replace(/^window\.I18N_DATA = /, '') : data;
    return realWriteJs.call(fs, p2, body, ...rest);
  };
  const dropped = writeBundleCell(wrapped, 'fr', { hello: 'salut2' });
  fs.writeFileSync = realWriteJs;
  ok(!dropped.ok && /restored/.test(dropped.reason), 'a write that drops the wrapper is caught by the read-back and refused');
  ok(fs.readFileSync(wrapped, 'utf8') === wtext, 'and the wrapped original is back on disk');
  fs.rmSync(wdir, { recursive: true, force: true });

  fs.rmSync(dir, { recursive: true, force: true });
  if (bad) { console.log(bad + ' case(s) failed'); process.exit(1); }
  console.log('self-test: the bundle merge touches only what it names, and a write that does not read back the same puts the original bytes back');
  process.exit(0);
}
