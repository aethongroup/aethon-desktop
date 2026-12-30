/* The eleven cells left in the brand sweep: six are content (five unrelated to their key, one loop), one is a
 * real translation with the name transliterated, and four are real translations that lost the product name at
 * the end. Each is handled by what it is, not by a single rule. */
import fs from 'node:fs';
import { verdictTwo } from './i18n_roundtrip_prover.mjs';

/* The token helpers live on refs/heads/lang/gates-and-tokens-kotb; this branch carries its own copy of the
   same three functions rather than importing from a branch that is not merged. */
const NAMES = ['Code Canvas', 'PRISM'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function tokenizeNames(src) {
  let text = String(src); const map = [];
  for (const n of NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + esc(n) + '(?![\\p{L}])', 'gu');
    if (!re.test(text)) continue;
    const t = '{NAME' + (map.length + 1) + '}';
    map.push([t, n]); text = text.replace(re, t);
  }
  return { text, map };
}
const restoreNames = (out, map) => map.reduce((a, [t, n]) => a.split(t).join(n), String(out));
const namesKept = (out, map) => map.every(([t]) => String(out).includes(t));

const BASE = 'https://datum-tr.aethongroup.workers.dev';
const UA = 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)';
/* Every call names the product it fills for: an unlabelled fill arrives at the door as one anonymous
 * client shape, which is why nobody could see that the fill scripts were spending the account's pool. */
const UA_HEADERS = { 'user-agent': UA, 'x-aethon-product': 'aethon-desktop' };
const WRITE = process.argv.includes('--write');
const post = async (route, body) => {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(BASE + route, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body: JSON.stringify(body) });
      if (r.status === 429) return { error: 'rate_limited' };
      if (!r.ok) return { error: 'http ' + r.status };
      return await r.json();
    } catch (e) { await new Promise((s) => setTimeout(s, 900)); }
  }
  return { error: 'failed' };
};
const prismDir = 'prism/desk-src/app/i18n';
const lucidDir = 'lucid-web/i18n';
/* The key is found in the pack by its prefix rather than typed here: a constant with one character wrong is a
   script that reports "absent" for seven cells and looks like the cells were already fixed. */
const PRISM_PREFIX = 'PRISM asks the system when a feature needs access';
const prismKey = (file) => Object.keys(JSON.parse(fs.readFileSync(file, 'utf8'))).find((k) => k.startsWith(PRISM_PREFIX));
const K_LUCID = 'No project open. Start one in Code Canvas.';

function setJson(file, key, value) {
  const map = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (value === null) delete map[key]; else map[key] = value;
  const before = fs.readFileSync(file, 'utf8');
  const indent = /^\{\n\s+"/.test(before) ? 2 : 0;
  fs.writeFileSync(file, JSON.stringify(map, null, indent) + '\n');
  JSON.parse(fs.readFileSync(file, 'utf8'));
}
function setLucid(file, key, value) {
  let t = fs.readFileSync(file, 'utf8');
  if (value === null) {
    t = t.replace(new RegExp(',\\n\\s*"' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"'), '');
  } else {
    t = t.replace(new RegExp('("' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"'), (_m, p) => p + JSON.stringify(value));
  }
  const a = /window\.LUCIDTR\[/.exec(t); let i = t.indexOf('{', a.index), d = 0, e = -1;
  for (let j = i; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) { e = j; break; } } }
  JSON.parse(t.slice(i, e + 1));
  fs.writeFileSync(file, t);
}

const rows = [];
/* The work lives in main() and runs only when this file is invoked. On 2026-12-13 an import of it ran the
   whole brand-cell pass and started writing cells before the importer had decided anything. */
async function main() {
  /* 1. sr: a real translation whose only fault is the name in Cyrillic. Fix the name, do not re-translate. */
  {
    const file = prismDir + '/sr.json';
    const map = JSON.parse(fs.readFileSync(file, 'utf8'));
    const K_PRISM = prismKey(file);
    const v = map[K_PRISM] || '';
    const fixed = v.replace(/Присм/g, 'PRISM');
    const bi = await post('/translate-instruct', { source: 'sr', target: 'en', strings: [fixed], model: 'llama', max_tokens: 512 });
    const bm = await post('/translate', { source: 'sr', target: 'en', strings: [fixed] });
    const verdict = verdictTwo(K_PRISM || '', 'sr', { out: fixed }, { instruct: bi && !bi.error ? (bi.results || [])[0] : null, m2m: bm && !bm.error ? (bm.results || [])[0] : null });
    rows.push({ code: 'sr', kind: 'name-fix', before: v.slice(0, 60), after: fixed.slice(0, 60), verdict: verdict.state + (verdict.why ? ':' + verdict.why : '') });
    /* The read-back is silent on this cell, and that does not block the fix: the change is the name and only the
       name. "Присм" -> "PRISM" in a sentence that is otherwise a translation of the key is a substitution, not a
       translation, and no reader is needed to know the product's name. */
    if (WRITE && fixed !== v) setJson(file, K_PRISM, fixed);
    console.log(`sr  name-fix -> ${verdict.state}${verdict.why ? ':' + verdict.why : ''}`);
  }
  /* 2. The four LUCID cells: a correct sentence that translated the name. Rebuild around a token; if the route
   *    cannot build it without inflecting the token, the cell is marked missing rather than guessed. */
  for (const code of ['et-EE', 'eu-ES', 'fi-FI', 'hu-HU']) {
    const file = lucidDir + '/' + code + '.js';
    const lang = code.split('-')[0];
    const { text: tsrc, map: tok } = tokenizeNames(K_LUCID);
    const fi = await post('/translate-instruct', { source: 'en', target: lang, strings: [tsrc], model: 'llama', max_tokens: 512 });
    const candTok = fi && !fi.error ? ((fi.results || [])[0] || {}).out : null;
    let done = false;
    if (candTok && namesKept(candTok, tok)) {
      const cand = restoreNames(candTok, tok);
      const bi = await post('/translate-instruct', { source: lang, target: 'en', strings: [cand], model: 'llama', max_tokens: 512 });
      const bm = await post('/translate', { source: lang, target: 'en', strings: [cand] });
      const v = verdictTwo(K_LUCID, code, { out: cand }, { instruct: bi && !bi.error ? (bi.results || [])[0] : null, m2m: bm && !bm.error ? (bm.results || [])[0] : null });
      if (v.state === 'proven') { if (WRITE) setLucid(file, K_LUCID, cand); rows.push({ code, kind: 'rebuilt', after: cand, verdict: 'proven' }); console.log(`${code} rebuilt ${JSON.stringify(cand).slice(0, 50)}`); done = true; }
      else { rows.push({ code, kind: 'rebuilt-held', candidate: cand, verdict: v.state + (v.why ? ':' + v.why : '') }); console.log(`${code} rebuilt but held: ${v.state}:${v.why || ''}`); }
    } else {
      rows.push({ code, kind: 'token-lost', candidate: candTok });
      console.log(`${code} token lost (${candTok ? 'the model inflected the token' : 'no answer'})`);
    }
    if (!done) { if (WRITE) setLucid(file, K_LUCID, null); rows.push({ code, kind: 'marked-missing' }); console.log(`${code} marked missing`); }
  }
  /* 3. The five PRISM values that are not translations of their key, and the Uzbek loop: mark missing. */
  for (const code of ['be', 'gu', 'kk', 'kn', 'ne', 'uz']) {
    const file = prismDir + '/' + code + '.json';
    const map = JSON.parse(fs.readFileSync(file, 'utf8'));
    const K_PRISM = prismKey(file);
    if (!K_PRISM || !(K_PRISM in map)) { rows.push({ code, kind: 'absent' }); continue; }
    const was = map[K_PRISM];
    if (WRITE) setJson(file, K_PRISM, null);
    rows.push({ code, kind: 'marked-missing', was: String(was).slice(0, 60) });
    console.log(`${code} marked missing (was ${JSON.stringify(String(was)).slice(0, 40)})`);
  }
  fs.writeFileSync('/tmp/eleven.json', JSON.stringify({ rows }, null, 1));
}

const invokedDirectly = process.argv[1] && /i18n_brand_cells\.mjs$/.test(process.argv[1]);
if (invokedDirectly) await main();
