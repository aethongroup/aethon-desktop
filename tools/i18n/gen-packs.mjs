#!/usr/bin/env node
// Generate SENTRIX's language packs from the strings the page actually asks for.
//
// Why: the console offered 98 languages and shipped no packs. Anything but English and the
// hand-written Arabic went through translate.googleapis.com at runtime, so a packaged app with no
// connection, or a blocked endpoint, silently showed English while the picker said German. A pack is
// a file in the product: it can be proved against its own key list, it works offline, and a language
// the product cannot render is not offered.
//
//   node tools/i18n/gen-packs.mjs --src <index.html> --out <i18n dir> --cache <cache dir> [--locales de,fa] [--all]
//
// Every pack records that it is machine output and unreviewed. Nothing here claims a human read it.
import fs from 'node:fs';
import path from 'node:path';
import { isDanglingKey } from './dangling-key.mjs';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes(`--${n}`);

const ALL = ('en ar es fr de pt it nl sv da no fi pl cs sk hu ro bg el hr sr sl uk ru be lt lv et tr az ka hy he fa ur ps ku hi bn pa gu mr ta te kn ml si ne '
  + 'zh-CN zh-TW ja ko th vi id ms tl my km lo mn kk uz ky tg sw am ha yo ig zu xh af so sn mg ny rw ht ceb haw sm la eo is ga cy mt sq mk bs ca eu gl lb fy yi sd').split(/\s+/);

const manualDir = arg('manual');
const src = arg('src');
const out = arg('out');
const cacheDir = arg('cache', path.join(out, '_cache'));
if (!src || !out) { console.error('usage: gen-packs.mjs --src <index.html> --out <dir> [--cache <dir>] [--locales a,b] [--all]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(cacheDir, { recursive: true });

/* ---- 1. the keys: the strings the page hands to its translator, plus the literals it builds ---- */
const html = fs.readFileSync(src, 'utf8');
function arKeys() {
  const i = html.indexOf('const AR={'); if (i < 0) return [];
  let k = i + 'const AR='.length, depth = 0, end = -1;
  for (let j = k; j < html.length; j++) { const c = html[j]; if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { end = j + 1; break; } } }
  const block = html.slice(k, end);
  const keys = [];
  const re = /'((?:[^'\\]|\\.)*)'\s*:\s*'((?:[^'\\]|\\.)*)'/g; let m;
  while ((m = re.exec(block))) keys.push(m[1]);
  return keys;
}
function staticKeys() {
  // The page also ships text in its own markup - buttons, headings, the footer. A key list built only
  // from JavaScript literals leaves those in English ("Create with AI" stayed English in German
  // because of exactly this), so the markup is read too.
  const body = html.slice(html.indexOf('<body'));
  const text = body.replace(/<script[\s\S]*?<\/script>/g, '\n').replace(/<style[\s\S]*?<\/style>/g, '\n').replace(/<[^>]*>/g, '\n');
  return text.split('\n').map((t) => t.replace(/&middot;/g, '·').replace(/&amp;/g, '&').trim()).filter(Boolean);
}
function literalKeys() {
  const keys = [];
  const pats = [/el\('[a-z0-9]+',\{[^}]*\},'((?:[^'\\]|\\.){2,300})'/g, /textContent='((?:[^'\\]|\\.){2,300})'/g,
    /\bT\('((?:[^'\\]|\\.){2,300})'\)/g, /placeholder:'((?:[^'\\]|\\.){2,300})'/g, /title:'((?:[^'\\]|\\.){2,300})'/g];
  for (const re of pats) { let m; while ((m = re.exec(html))) keys.push(m[1]); }
  return keys;
}
const NOTE = 'Machine translation, not reviewed by a person. Workflow names and code stay as written.';
const skip = (t) => !t || t.length < 2 || t.length > 400 || !/[A-Za-z]{2}/.test(t) || t !== t.trim() || t === NOTE
  || (/^[\w./:#-]+$/.test(t) && !t.includes(' '))
  || ['px', 'var(--', '{{', '}}', '<', '>', 'http', 'function', '=>', 'document.', 'localStorage', 'JSON'].some((x) => t.includes(x));
// The Arabic dictionary is a curated list of the strings the interface shows, single words
// included, so it is taken as written; the literals scraped from the code are filtered, because
// most of those are CSS values, event names and identifiers rather than text a person reads.
const norm = (k) => k.replace(/\\'/g, "'").replace(/\\n/g, ' ');
const BRAND = /^(SENTRIX|Sentrix|API|AI|JSON|GET|POST|PUT|PATCH|DELETE|Android|Windows|Mac|Linux|iPhone|Slack|Claude|ntfy|ID|URL|TXT|DNS|AETHON|DATUM)$/;
const keys = [...new Set([
  ...arKeys().map(norm).filter((k) => k.length > 1 && k.length < 400 && /[A-Za-z]{2}/.test(k)),
  ...literalKeys().map(norm).filter((k) => !skip(k)),
  ...staticKeys().map(norm).filter((k) => k.length > 1 && k.length < 400 && /[A-Za-z]{2}/.test(k) && !skip(k)),
])].filter((k) => !BRAND.test(k)).sort();
/* A key that stops mid-sentence is the head of a runtime concatenation, not a string anyone can
   translate: packing it hands every language a sentence that ends at "the". Refuse it here, loudly,
   so the fix happens at the source string instead of in 32 packs. */
const prefixes = keys.filter((k) => isDanglingKey(k));
if (prefixes.length) {
  console.log(`refused ${prefixes.length} key(s) that are sentence prefixes rather than strings: `
    + prefixes.map((k) => JSON.stringify(k)).join(', '));
}
const keys2 = keys.filter((k) => !isDanglingKey(k));
keys.length = 0; keys.push(...keys2);
const en = { _meta: { locale: 'en', source: 'product', reviewed: true, keys: keys.length }, strings: Object.fromEntries(keys.map((k) => [k, k])) };
fs.writeFileSync(path.join(out, 'en.json'), JSON.stringify(en, null, 1));
console.log(`en.json: ${keys.length} keys`);

/* ---- 2. translate ---- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gt(text, tl) {
  const body = 'q=' + encodeURIComponent(text) + '&sl=en&tl=' + encodeURIComponent(tl) + '&dt=t';
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body,
  });
  if (!r.ok) throw new Error('translate http ' + r.status);
  const j = await r.json();
  const out = j[0].map((x) => x[0]).join('');
  return out.replace(/\n$/, '');
}
async function translateOne(text, tl) {
  // one string per request: a joined batch is cheaper but the engine sometimes merges or splits a
  // line, and then the translations no longer line up with the strings they belong to
  let lastErr;
  for (let tries = 0; tries < 3; tries++) {
    try { const out = await gt(text, tl); if (out && out.trim()) return out.trim(); } catch (e) { lastErr = e; }
    await sleep(250 * (tries + 1));
  }
  throw lastErr || new Error('empty translation');
}
async function pool(items, width, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: width }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
async function locale(code) {
  const cf = path.join(cacheDir, code + '.json');
  let cache = {}; try { cache = JSON.parse(fs.readFileSync(cf, 'utf8')); } catch {}
  // hand-written strings for this locale win over anything an engine produced, and are used when no
  // engine is reachable at all
  if (manualDir) { try { Object.assign(cache, JSON.parse(fs.readFileSync(path.join(manualDir, code + '.json'), 'utf8'))); } catch {} }
  const missing = keys.filter((k) => !cache[k]);
  if (missing.length) {
    let done = 0;
    await pool(missing, 8, async (k) => {
      try { cache[k] = await translateOne(k, code); } catch (e) { /* left missing, counted below */ }
      if (++done % 60 === 0) fs.writeFileSync(cf, JSON.stringify(cache, null, 0));
    });
    fs.writeFileSync(cf, JSON.stringify(cache, null, 0));
  }
  const unfilled = keys.filter((k) => !cache[k]);
  if (unfilled.length) {
    // an incomplete pack is not shipped: a language that renders half its interface in English is
    // the thing this work exists to stop
    console.log(`${code}: FAIL - ${unfilled.length} strings could not be translated; no pack written`);
    try { fs.unlinkSync(path.join(out, code + '.json')); } catch {}
    process.exitCode = 1;
    return;
  }
  const strings = {};
  const token = (s) => (s.match(/\{\{[^}]*\}\}|%[sd]|\{[a-z0-9_]+\}/gi) || []).sort().join('|');
  let broke = 0;
  for (const k of keys) {
    const v = cache[k];
    // a translation that loses a {{placeholder}} is not a translation of that string: keep the
    // English rather than ship a sentence that can no longer be filled
    strings[k] = v && token(v) === token(k) ? v : k;
    if (v && token(v) !== token(k)) broke++;
  }
  if (broke) console.log(`  ${code}: ${broke} strings kept English because a placeholder was lost`);
  const filled = keys.filter((k) => cache[k]).length;
  // A source that answers with the English it was given is not translating. Count it and fail the
  // locale rather than ship a pack that renders English under a German label.
  const echoed = keys.filter((k) => cache[k] && cache[k] === k).length;
  const ratio = keys.length ? echoed / keys.length : 0;
  const pack = { _meta: { locale: code, source: 'machine', engine: 'translate.googleapis.com', reviewed: false, keys: keys.length, translated: filled, echoed, echoRatio: Number(ratio.toFixed(3)) }, strings };
  fs.writeFileSync(path.join(out, code + '.json'), JSON.stringify(pack, null, 1));
  console.log(`${code}: ${filled}/${keys.length} translated, ${echoed} came back unchanged (${(ratio * 100).toFixed(1)}%)`);
  if (ratio > 0.10) { console.log(`  ${code}: FAIL - more than 10% of strings came back as English; this pack is not shipped`); fs.unlinkSync(path.join(out, code + '.json')); process.exitCode = 1; }
}

const only = arg('locales');
const list = has('all') ? ALL : (only ? only.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean) : []);
for (const code of list) { if (code === 'en') continue; await locale(code); }
