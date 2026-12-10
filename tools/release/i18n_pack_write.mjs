// packwrite.mjs - the only writer for JSON packs.
// Rule: a pack diff contains only values. Every change is a text-level edit of one value;
// anything the writer cannot match fails loudly, naming the key, instead of leaving English behind.
import fs from 'fs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function applyJson(file, changes) {
  let txt = fs.readFileSync(file, 'utf8');
  const missed = [];
  for (const [key, value] of Object.entries(changes)) {
    const q = JSON.stringify(key);
    const re = new RegExp('(' + esc(q) + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
    if (!re.test(txt)) { missed.push(key); continue; }
    txt = txt.replace(re, (_m, pre) => pre + JSON.stringify(value));
  }
  /* A key the pack does not carry is an English slot at runtime: inserting it is the point, and it is reported. */
  const inserted = [];
  if (missed.length) {
    const at = txt.lastIndexOf('}');
    if (at < 0) throw new Error(`${file}: no closing brace, refusing to write`);
    /* canonical append: the same bytes the diff guard expects, on the same line as the closing brace */
    const add = missed.map((k) => JSON.stringify(k) + ': ' + JSON.stringify(changes[k])).join(', ');
    txt = txt.slice(0, at).replace(/\s*$/, '') + ', ' + add + txt.slice(at);
    for (const k of missed) inserted.push(k);
  }
  const after = JSON.parse(txt);
  const wrong = Object.entries(changes).filter(([k, v]) => after[k] !== v).map(([k]) => k);
  if (wrong.length) throw new Error(`${file}: ${wrong.length} value(s) did not read back: ${wrong.slice(0, 8).join(', ')}`);
  fs.writeFileSync(file, txt);
  return { written: Object.keys(changes).length, inserted: inserted.length };
}

export function applyJs(file, code, changes, globalName = 'LUCIDTR') {
  let txt = fs.readFileSync(file, 'utf8');
  const missed = [];
  for (const [key, value] of Object.entries(changes)) {
    const q = JSON.stringify(key);
    const re = new RegExp('(' + esc(q) + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
    if (re.test(txt)) { txt = txt.replace(re, (_m, pre) => pre + JSON.stringify(value)); continue; }
    const at = txt.lastIndexOf('}}');
    if (at < 0) { missed.push(key); continue; }
    txt = txt.slice(0, at) + ',' + q + ':' + JSON.stringify(value) + txt.slice(at);
  }
  if (missed.length) throw new Error(`${file}: ${missed.length} key(s) unmatchable: ${missed.slice(0, 8).join(', ')}`);
  fs.writeFileSync(file, txt);
  return { written: Object.keys(changes).length, inserted: inserted.length };
}
