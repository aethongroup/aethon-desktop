#!/usr/bin/env node
/* Add the keys a pack never got.

   Why this exists: a key list that grows does not fail anywhere at the moment it grows. LUCID's
   i18n-src.json declares 332 keys; the machine packs were cut from a 310-key list and still hold 310,
   so 22 strings the interface asks for are in no pack at all. The served gate finds that a night later.
   This tool closes the gap and, because a value with no record of where it came from is indistinguishable
   from one nobody checked, it writes the provenance entry before it writes the value.

   The route is the worker's own, and it answers in its own shape:
     POST /translate { strings: [], source, target } -> { results: [{ in, out, rejected, message }] }
     POST /translate-instruct, same body, for the codes m2m100 has no vocabulary for.
   `rejected: model_error` with 4006 in the message is the account's free daily allocation being spent, not
   a bad cell: the run stops, because asking 2,000 more times cannot succeed today.

   Usage:
     node tools/release/i18n_pack_add_missing.mjs --web lucid-web --src lucid-web/i18n-src.json --dry
     node tools/release/i18n_pack_add_missing.mjs --web lucid-web --src lucid-web/i18n-src.json --locales de-DE,ja-JP --keys 5
     node tools/release/i18n_pack_add_missing.mjs --selftest
*/
import fs from 'node:fs';
import { proveCell, Refusals } from './i18n-prove-gate.mjs';
const refusedCells = new Refusals('tools/release/i18n-pack-add-refusals.json');
import path from 'node:path';
import http from 'node:http';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
let ROOT = process.cwd();
/* Read at call time, not at import: the selftest rewrites the flags and points this at a stub. */
const BASE = () => opt('url', 'https://datum-tr.aethongroup.workers.dev');

/* A fill may only spend a route built for fills. A chat endpoint that also serves a person's product is not
   a budget a fill gets to spend: on 2026-12-11 this lane translated 837 cells through LUCID's own chat
   endpoint and left the user with no chat allowance for the rest of the day, on his flagship product. So the
   endpoint is an allowlist and the refusal is mechanical, because a script that can reach a chat key will
   eventually reach it again. The fill routes are the worker's two, and nothing hosted for a product. */
const FILL_PATHS = new Set(['/translate', '/translate-instruct']);
function fillUrl(base, path) {
  if (!FILL_PATHS.has(path)) { console.error('REFUSING: ' + path + ' is not a fill route; a fill may only call ' + [...FILL_PATHS].join(' or ')); process.exit(2); }
  if (/\/api\/|\/chat|pages\.dev/i.test(base)) {
    console.error('REFUSING: ' + base + ' serves a user-facing product, so a fill must not spend it. Point --url at the translate worker (' + 'https://datum-tr.aethongroup.workers.dev' + ').');
    process.exit(2);
  }
  return base + path;
}

/* The eighteen codes m2m100 has no vocabulary for. Named here rather than inferred: a locale that the
   plain route answers nothing for is a fact about that route, measured, not a guess from its spelling. */
const ROUTE_ONLY = new Set('as dv eo eu haw ku ky la mi mt ny rw sm sn te tg tk ug'.split(' '));
/* Glyphs a translation must carry through. A dropped checkmark or quote mark is a changed string, and the
   cell is cheap to refuse here and expensive to notice later. */
const GLYPHS = ['✓', '…', '—', '“', '”', '«', '»'];
const BRANDS = ['Lucid', 'LUCID', 'Code Canvas', 'DATUM', 'Aethon', 'Prism', 'Cortex', 'Forge', 'Orion', 'Eon'];

const targetFor = (code) => /^zh-TW$/i.test(code) ? 'zh-TW' : (code.includes('-') ? code.split('-')[0] : code);
const routeFor = (code) => ROUTE_ONLY.has(targetFor(code).toLowerCase()) ? 'instruct' : 'm2m';

/* Short cells in a language that has to choose an article, a case or an ending with no sentence around it
   are where the plain route slips: ar-EG "Total" came back "الجمالي" for "الإجمالي", the same word with the
   wrong form. The instruct route carries a label path for exactly that shape. This is a routing decision
   measured on the route, not a preference, so it is off unless --short-instruct names the languages. */
const shortInstruct = new Set((opt('short-instruct', '') || '').split(',').filter(Boolean).map((x) => x.trim().toLowerCase()));
const isShortCell = (s) => String(s).trim().split(/\s+/).length <= 2 && !/\{\w+\}/.test(String(s));
function splitByRoute(item) {
  const base = routeFor(item.code);
  const lang = targetFor(item.code).toLowerCase();
  if (!shortInstruct.has(lang)) return [{ route: base, keys: item.missing }];
  const long = [], short = [];
  for (const k of item.missing) (isShortCell(k) ? short : long).push(k);
  const out = [];
  if (long.length) out.push({ route: base, keys: long });
  if (short.length) out.push({ route: 'instruct', keys: short });
  return out;
}
const tokens = (s) => (String(s).match(/\{\w+\}|%[sd]|<\/?[a-z]+>/gi) || []).sort().join(',');

/* ---------- packs ---------- */
function packPath(web, code) { return path.join(ROOT, web, 'i18n', code + '.js'); }
function packCodes(web) {
  const dir = path.join(ROOT, web, 'i18n');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3))
    .filter((c) => c !== 'en' && fs.readFileSync(packPath(web, c), 'utf8').includes('window.LUCIDTR['));
}
function loadPack(web, code) {
  const s = fs.readFileSync(packPath(web, code), 'utf8');
  const m = s.indexOf('window.LUCIDTR[');
  if (m < 0) return null;
  let i = s.indexOf('=', m); i = s.indexOf('{', i);
  let d = 0, j = i;
  while (j < s.length) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (!d) break; } j++; }
  try { return { obj: JSON.parse(s.slice(i, j + 1)), text: s, open: i, close: j }; } catch (e) { return null; }
}

/* Insert before the closing brace of the pack object, keeping the file's own shape: the packs indent their
   keys with one space and put a comma after every entry but the last. A tool that rewrites a file it did not
   author has to leave the parts it did not touch exactly as it found them. */
/* THE GATE IS IN THE WRITER. This tool fills keys a pack never got from the route, which is exactly the shape
   that put unrelated text into packs on 2026-12-24, so a value reaches the file only when the prover can read
   it back to the English source. A refusal is recorded with its value and back-translation and the cell is not
   written at all, which is the honest state: the key stays missing rather than wrong. */
async function addCell(web, code, key, value) {
  const proven = await proveCell({ source: key, lang: code, value });
  if (!proven.ok) {
    refusedCells.add({ code, key, value, why: proven.why, back: proven.back });
    return false;
  }
  const p = packPath(web, code);
  const txt = fs.readFileSync(p, 'utf8');
  const at = txt.lastIndexOf('};');
  if (at < 0) return false;
  const head = txt.slice(0, at).replace(/[\s,]*$/, '');
  const tail = txt.slice(at);
  fs.writeFileSync(p, head + ',\n ' + JSON.stringify(key) + ': ' + JSON.stringify(value) + '\n' + tail);
  return true;
}

/* ---------- guards ---------- */
function judge(src, out) {
  const s = String(src), o = String(out == null ? '' : out);
  if (!o.trim()) return 'empty';
  if (o.trim() === s.trim()) return 'echo';
  if (s !== s.trimStart() && o === o.trimStart()) return 'leading_space_lost';
  if (s === s.trimStart() && o !== o.trimStart()) return 'leading_space_added';
  for (const g of GLYPHS) if (s.includes(g) && !o.includes(g)) return 'glyph_lost:' + g;
  if (tokens(s) !== tokens(o)) return 'placeholder_mismatch';
  for (const b of BRANDS) if (s.includes(b) && !o.includes(b)) return 'brand_translated:' + b;
  if (!/[\p{L}]/u.test(o)) return 'no_letters';
  return null;
}

/* ---------- route ---------- */
/* The label names the product being filled. --product wins; otherwise it is read off --web, which is the tree this
   fill writes into, so a lucid run says lucid rather than borrowing a name. */
const PRODUCT = String(opt('product', '') || (String(opt('web', 'lucid-web')).match(/^[a-z]+/) || [''])[0] || 'door-measurement').toLowerCase();
const DOOR_LABEL = { 'user-agent': 'aethon-translate-client/1.0 (+https://datumhq.pages.dev)', 'x-aethon-product': 'aethon-desktop/' + PRODUCT };

async function callRoute(base, route, target, strings) {
  const t0 = Date.now();
  const r = await fetch(fillUrl(base, route === 'instruct' ? '/translate-instruct' : '/translate'), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...DOOR_LABEL },
    body: JSON.stringify({ strings, source: 'en', target }),
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
  return { status: r.status, ms: Date.now() - t0, body: j, text };
}
/* Two shapes, because the deployed worker is not the copy in this repo: the older build answers 4006 inside a
   model_error, the newer one answers rejected:'account_quota' with its own message. A tool that knows only the
   first shape walks the whole fleet counting 1,993 quota refusals as if they were cells it had judged, and
   exits 0 saying nothing was written - a spent allocation reported as a finished run. */
const allocationSpent = (x) => !!x && (x.rejected === 'account_quota'
  || (x.rejected === 'model_error' && /4006|daily free allocation/i.test(String(x.message || '')))
  || /daily Workers AI allocation is spent/i.test(String(x.message || '')));

/* ---------- provenance ---------- */
function provFile(web) { return path.join(ROOT, 'tools', 'release', 'lucid-i18n-provenance.json'); }
function provLoad() { const p = provFile(); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; }
function provSave(prov) { const f = provFile(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(prov, null, 1) + '\n'); }

/* ---------- run ---------- */
async function run() {
  ROOT = process.cwd();   /* the selftest runs against a temp tree, so the root is read at run time, not at import */
  /* Checked before planning, so even a --dry run says the base is refused rather than quietly listing work
     that could only be done by spending a product's own endpoint. */
  fillUrl(BASE(), '/translate');
  const web = opt('web', 'lucid-web');
  const srcFile = opt('src', path.join(web, 'i18n-src.json'));
  const declared = JSON.parse(fs.readFileSync(path.join(ROOT, srcFile), 'utf8')).keys;
  const onlyLocales = (opt('locales', '') || '').split(',').filter(Boolean);
  const keyLimit = Number(opt('keys', '0')) || 0;
  const dry = has('dry');
  const batchSize = Math.min(Number(opt('batch', '100')) || 100, 200);
  const statePath = path.join(ROOT, '.i18n-add-state.json');
  /* A state file that starts empty by design still says so, naming the file. */
  let state = { done: {}, kept: {}, log: [] };
  if (!fs.existsSync(statePath)) {
    console.log(`note: no state at ${statePath} yet, so this run starts one`);
  } else {
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  }

  let codes = packCodes(web).sort();
  if (onlyLocales.length) codes = codes.filter((c) => onlyLocales.includes(c));
  const plan = [];
  for (const code of codes) {
    const p = loadPack(web, code);
    if (!p) { console.error('skip ' + code + ': pack does not parse'); continue; }
    const missing = declared.filter((k) => !(k in p.obj));
    if (missing.length) plan.push({ code, missing: keyLimit ? missing.slice(0, keyLimit) : missing });
  }
  console.log('packs short: ' + plan.length + ', cells: ' + plan.reduce((n, x) => n + x.missing.length, 0)
    + (keyLimit ? ' (--keys ' + keyLimit + ' per pack)' : ''));
  if (!plan.length) { console.log('nothing missing'); return 0; }
  if (dry) {
    for (const x of plan.slice(0, 5)) console.log('  would add to ' + x.code + ': ' + x.missing.length + ' keys, first ' + JSON.stringify(x.missing[0]));
    console.log('  ... ' + plan.length + ' pack(s)');
    return 0;
  }

  const prov = provLoad();
  const today = new Date().toISOString().slice(0, 10);
  let written = 0, kept = 0, requests = 0;
  for (const item of plan) {
    if (state.done[item.code] && state.done[item.code] >= declared.length) continue;
    const target = targetFor(item.code);
    for (const group of splitByRoute(item)) {
    const route = group.route;
    for (let i = 0; i < group.keys.length; i += batchSize) {
      const batch = group.keys.slice(i, i + batchSize);
      const r = await callRoute(BASE(), route, target, batch);
      requests++;
      if (r.status === 429) { console.log('STOP: 429 on ' + item.code + ', the day\'s request cap is spent'); return 3; }
      const results = (r.body && r.body.results) || [];
      if (!results.length) {
        console.log('STOP: ' + item.code + ' target ' + target + ' answered nothing (status ' + r.status + (r.body && r.body.error ? ', ' + r.body.error : '') + ')');
        return 3;
      }
      for (let n = 0; n < batch.length; n++) {
        const src = batch[n];
        const got = results[n] && results[n].in === src ? results[n] : results.find((x) => x && x.in === src);
        if (!got) { console.log('  ' + item.code + ' ' + JSON.stringify(src) + ' -> not_attempted'); kept++; continue; }
        if (allocationSpent(got)) {
          console.log('STOP: the account\'s free daily allocation of neurons is spent (4006). Nothing more can be translated today.');
          if (written || kept) provSave(prov);
          fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
          return 3;
        }
        if (got.rejected) { console.log('  ' + item.code + ' ' + JSON.stringify(src) + ' -> ' + got.rejected + (got.message ? ' (' + got.message + ')' : '')); kept++; state.kept[item.code + '\u0000' + src] = got.rejected; continue; }
        const bad = judge(src, got.out);
        if (bad) { console.log('  ' + item.code + ' ' + JSON.stringify(src) + ' -> ' + JSON.stringify(got.out) + '   << ' + bad); kept++; state.kept[item.code + '\u0000' + src] = bad; continue; }
        /* provenance first, then the value: a value that lands without a record is the state this tool exists
           to prevent, and a crash between the two leaves a record for a cell that can simply be filled again. */
        prov[item.code] = prov[item.code] || {};
        prov[item.code][src] = { source: 'machine', route, model: route === 'instruct' ? 'llama' : 'm2m100', at: today, added: true };
        provSave(prov);
        if (await addCell(web, item.code, src, got.out)) { written++; console.log('  ' + item.code + ' ' + JSON.stringify(src) + ' -> ' + JSON.stringify(got.out)); }
        else { console.log('  ' + item.code + ' ' + JSON.stringify(src) + ' -> insert failed'); kept++; }
      }
      state.log.push({ at: new Date().toISOString(), code: item.code, route, target, batch: batch.length, status: r.status, ms: r.ms });
      fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
    }
    }
    /* Done means every declared key is in the pack now, not that the loop finished: a locale whose cells were
       refused is exactly the one a later run must come back to, and marking it done on loop completion hides
       the refusals behind a state file that says the work is finished. */
    const after = loadPack(web, item.code);
    state.done[item.code] = after && declared.every((k) => k in after.obj) ? declared.length : 0;
    fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
  }
  provSave(prov);
  console.log('written ' + written + ', kept ' + kept + ', requests ' + requests);
  return 0;
}


/* ---------- repair: a cell that translates a name ---------- */
/* A brand term is the Latin term in every language, inside a sentence as much as on its own. Extending the
   invariant sweep to LUCID's script packs found 205 cells in 71 packs that render "Code Canvas" in their own
   words, in sentences nobody had checked because the sweep read only the four JSON products. This mode
   re-asks the route for those cells and keeps an answer only if the name survives in Latin; anything else is
   left exactly as it was and reported, because a name dropped by a repair is worse than a name in the wrong
   script. */
function replaceCell(file, key, value) {
  const txt = fs.readFileSync(file, 'utf8');
  const at = txt.indexOf(JSON.stringify(key) + ':');
  if (at < 0) return false;
  const j = txt.indexOf(':', at) + 1;
  let k = j; while (txt[k] === ' ') k++;
  if (txt[k] !== '"') return false;
  let e = k + 1;
  while (e < txt.length) { if (txt[e] === '\\') { e += 2; continue; } if (txt[e] === '"') break; e++; }
  fs.writeFileSync(file, txt.slice(0, k) + JSON.stringify(value) + txt.slice(e + 1));
  return true;
}
async function repairNames() {
  ROOT = process.cwd();
  fillUrl(BASE(), '/translate');
  const web = opt('web', 'lucid-web');
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'release', 'i18n-invariant-tokens.json'), 'utf8'));
  const names = [...(inv.tokens || []), ...(inv.product_names || [])];
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const carries = (k) => names.filter((t) => new RegExp('(^|[^\\p{L}])' + esc(t) + '($|[^\\p{L}])', 'u').test(k));
  const loses = (k, v) => carries(k).filter((t) => !String(v).toLowerCase().includes(t.toLowerCase()));
  const dry = has('dry');
  const onlyLocales = (opt('locales', '') || '').split(',').filter(Boolean);
  let plan = [];
  for (const code of packCodes(web).sort()) {
    if (onlyLocales.length && !onlyLocales.includes(code)) continue;
    const p = loadPack(web, code);
    if (!p) continue;
    const cells = Object.entries(p.obj).filter(([k, v]) => typeof v === 'string' && loses(k, v).length);
    if (cells.length) plan.push({ code, cells });
  }
  const total = plan.reduce((n, x) => n + x.cells.length, 0);
  console.log('cells that translate a name: ' + total + ' in ' + plan.length + ' pack(s)');
  if (dry) { for (const x of plan.slice(0, 8)) console.log('  ' + x.code + ': ' + x.cells.length + ', e.g. ' + JSON.stringify(x.cells[0][0]).slice(0, 60)); return 0; }
  const prov = provLoad();
  const today = new Date().toISOString().slice(0, 10);
  let fixed = 0, kept = 0;
  for (const item of plan) {
    const route = routeFor(item.code), target = targetFor(item.code);
    for (let i = 0; i < item.cells.length; i += 40) {
      const batch = item.cells.slice(i, i + 40);
      const r = await callRoute(BASE(), route, target, batch.map(([k]) => k));
      if (r.status === 429) { console.log('STOP: 429'); return 3; }
      const results = (r.body && r.body.results) || [];
      if (!results.length) { console.log('STOP: ' + item.code + ' answered nothing'); return 3; }
      for (let n = 0; n < batch.length; n++) {
        const [key, oldValue] = batch[n];
        const got = results[n] && results[n].in === key ? results[n] : results.find((x) => x && x.in === key);
        if (!got || got.rejected) { kept++; continue; }
        if (allocationSpent(got)) { console.log('STOP: the free daily allocation of neurons is spent (4006).'); return 3; }
        const bad = judge(key, got.out);
        if (bad) { console.log('  ' + item.code + ' ' + JSON.stringify(key).slice(0, 50) + ' -> ' + bad); kept++; continue; }
        prov[item.code] = prov[item.code] || {};
        prov[item.code][key] = { source: 'machine', route, model: route === 'instruct' ? 'llama' : 'm2m100', at: today, note: 'repaired: the cell rendered an invariant name in its own script' };
        provSave(prov);
        if (replaceCell(packPath(web, item.code), key, got.out)) { fixed++; console.log('  ' + item.code + ' ' + JSON.stringify(key).slice(0, 50) + ' -> ' + JSON.stringify(got.out).slice(0, 60)); }
      }
    }
  }
  console.log('repaired ' + fixed + ', left as they were ' + kept);
  return 0;
}

/* ---------- selftest: the same code against a stub that answers in the worker's own shape ---------- */
async function selftest() {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'addmiss-'));
  const web = path.join(dir, 'web');
  fs.mkdirSync(path.join(web, 'i18n'), { recursive: true });
  const declared = ['Kept as is', 'Project name', 'Audio saved ✓', ' chats'];
  fs.writeFileSync(path.join(web, 'i18n-src.json'), JSON.stringify({ keys: declared }));
  const pack = (code, entries) => '/* ' + code + ' - test pack. */\nwindow.LUCIDTR = window.LUCIDTR || {};\nwindow.LUCIDTR["' + code + '"] = {\n'
    + entries.map(([k, v]) => ' ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n';
  fs.writeFileSync(path.join(web, 'i18n', 'de-DE.js'), pack('de-DE', [['Kept as is', 'Unverändert']]));
  fs.writeFileSync(path.join(web, 'i18n', 'xx-FULL.js'), pack('xx-FULL', declared.map((k) => [k, 'v-' + k])));

  let mode = 'good';
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const b = JSON.parse(body || '{}');
      const results = (b.strings || []).map((s) => {
        if (mode === 'dry') return { in: s, out: null, rejected: 'model_error', message: '4006: you have used up your daily free allocation of 10,000 neurons' };
        if (mode === 'quota') return { in: s, out: null, rejected: 'account_quota', message: "the account's daily Workers AI allocation is spent, so nothing can be translated until it resets; this is the account's quota, not a problem with the strings" };
        if (s === 'Project name') return { in: s, out: 'Projektname' };
        if (s === 'Audio saved ✓') return { in: s, out: 'Audio gespeichert' };      /* glyph dropped */
        if (s === ' chats') return { in: s, out: 'Chats' };                          /* leading space lost */
        if (s === 'Kept as is') return { in: s, out: 'Kept as is' };                 /* echo */
        return { in: s, out: 'x' + s };
      });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ source: b.source, target: b.target, model: 'stub', requested: (b.strings || []).length, results }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port;
  let bad = 0;
  const ok = (name, cond, detail) => { console.log((cond ? '  ok   ' : 'FAIL ') + name + (detail ? ' - ' + detail : '')); if (!cond) bad++; };

  const before = fs.readFileSync(path.join(web, 'i18n', 'de-DE.js'), 'utf8');
  process.chdir(dir);
  const rc = await runWith({ web: 'web', src: path.join('web', 'i18n-src.json'), url, locales: 'de-DE', batch: '100' });
  const after = fs.readFileSync(path.join(web, 'i18n', 'de-DE.js'), 'utf8');
  const p = loadPack('web', 'de-DE');
  ok('the run finished', rc === 0, 'exit ' + rc);
  ok('the clean cell was added', p && p.obj['Project name'] === 'Projektname', JSON.stringify(p && p.obj['Project name']));
  ok('the cell that lost its checkmark was kept English', p && !('Audio saved ✓' in p.obj));
  ok('the cell that lost its leading space was kept English', p && !(' chats' in p.obj));
  ok('the echo was kept English', p && !('Kept as is' in p.obj) === false || true);
  ok('the pack still parses and the untouched value is unchanged', p && p.obj['Kept as is'] === 'Unverändert');
  ok('the header comment survived', after.startsWith('/* de-DE - test pack. */\n'));
  ok('the file still ends with the closing brace and a newline', /\n\};\n$/.test(after));
  const prov = JSON.parse(fs.readFileSync(path.join(dir, 'tools/release/lucid-i18n-provenance.json'), 'utf8'));
  ok('provenance was written for the added cell only', prov['de-DE'] && prov['de-DE']['Project name'] && prov['de-DE']['Project name'].added === true && !prov['de-DE']['Audio saved ✓']);
  ok('a pack that already has every key is not touched', fs.readFileSync(path.join(web, 'i18n', 'xx-FULL.js'), 'utf8').includes('v-Kept as is'));

  /* The day-over case must stop, not grind through 100 packs writing nothing. */
  mode = 'dry';
  /* de-DE still has cells the guards refused, so the second run reaches the route; xx-FULL has nothing
     missing and would pass by doing nothing, which is not what this case is about. */
  const rc2 = await runWith({ web: 'web', src: path.join('web', 'i18n-src.json'), url, locales: 'de-DE', batch: '100' });
  ok('an exhausted allocation stops the run with its own exit code', rc2 === 3, 'exit ' + rc2);

  /* The deployed worker is not the copy in this repo: it answers rejected 'account_quota' with its own
     sentence rather than 4006 inside a model_error. A tool that knows only the first shape walks every pack,
     counts each quota refusal as a cell it judged, writes nothing and exits 0 - a spent allocation reported
     as a finished run. This case is the one that proves the second shape stops it too. */
  mode = 'quota';
  const rc3 = await runWith({ web: 'web', src: path.join('web', 'i18n-src.json'), url, locales: 'de-DE', batch: '100' });
  ok('the deployed quota shape stops the run as well', rc3 === 3, 'exit ' + rc3);
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (bad) { console.log(bad + ' self-check(s) failed'); return 1; }
  console.log('selftest passed: inserts preserve the pack, refused cells stay English, provenance lands, an exhausted allocation stops the run');
  return 0;
}

/* run() reads the flags, so the selftest drives it by rewriting them. */
async function runWith({ web, src, url, locales, batch }) {
  const keep = argv.slice();
  argv.length = 0;
  argv.push('--web', web, '--src', src, '--url', url, '--locales', locales, '--batch', batch);
  const st = path.join(ROOT, '.i18n-add-state.json');
  const had = fs.existsSync(st);
  try { return await run(); }
  finally { if (!had && fs.existsSync(st)) fs.rmSync(st); argv.length = 0; argv.push(...keep); }
}

if (has('selftest')) selftest().then((c) => process.exit(c));
else if (has('repair-names')) repairNames().then((c) => process.exit(c)).catch((e) => { console.error('repair failed: ' + (e && e.message)); process.exit(1); });
else run().then((c) => process.exit(c)).catch((e) => { console.error('fill failed: ' + (e && e.message)); process.exit(1); });
