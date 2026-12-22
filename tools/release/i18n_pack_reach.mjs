#!/usr/bin/env node
/* i18n_pack_reach.mjs - does the product load a pack for a language it offers, and does the page change?

Why: a product can ship ninety-eight pack files that no code path reads, report a locale count, and
deliver two. Nur's chrome had no pack lookup at all - every sentence went through one function reading a
two-entry Arabic/English table, the lang/ directory existed with a pack in it, and nothing loaded it.
A static grep cannot tell a loaded pack from a shipped file, so this reads the rendered page instead.

Two numbers, because they are two failures with two fixes:

  not applied   a key that has a value in the pack, and that value is not in the rendered page
                -> the pack exists and the product does not use it (the Nur load failure)
  no key        a sentence rendered in the page that no pack key can reach
                -> the string never went through the pack at all (the reach gap; it shrinks as a
                   refactor lands, and it is expected to be non-zero on a tree that only partly routes)

Both are measured against the live page, in a real browser, with the language selected the way a person
selects it. The instrument is proved against a known-red deployment and a known-green one before it is
trusted on anything else: a check that cannot go red is decoration.

  node tools/release/i18n_pack_reach.mjs --url https://example.pages.dev --locale fr --pack https://example.pages.dev/lang/fr.json --probe "Stories" --probe "Theme"

Endings: 0 both numbers as the tree claims, 1 a probe key has a pack value the page does not show,
3 nothing was measured (no chrome, no pack, page did not render).
*/
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

/* Before anything parses arguments or spawns a browser: the fixture drives the pack reader on its own. */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) selfTest();

const argv = process.argv.slice(2);
const arg = (name, dflt = '') => { const i = argv.indexOf('--' + name); return i < 0 ? dflt : argv[i + 1]; };
const args = (name) => { const out = []; argv.forEach((a, i) => { if (a === '--' + name) out.push(argv[i + 1]); }); return out; };

const URL_ = arg('url');
const TARGETS = arg('targets');
const LOCALE = arg('locale', 'en');
const PACK = arg('pack');
const PROBES = args('probe');
const STORAGE = args('storage');           /* key=value, set before the app loads */
const WAIT = parseInt(arg('wait', '2500'), 10);
const CHROME = arg('chrome', process.env.CHROME_BIN || '/usr/bin/google-chrome');
const PORT = parseInt(arg('port', String(9400 + Math.floor(Math.random() * 400))), 10);

if (!URL_ && !TARGETS) { console.error('COULD-NOT-RUN: --url (or --targets) is required'); process.exit(3); }
if (!TARGETS && !existsSync(CHROME)) { console.error('COULD-NOT-RUN: no chrome at ' + CHROME + ' (set --chrome or CHROME_BIN)'); process.exit(3); }

const profile = mkdtempSync(join(tmpdir(), 'reach-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--lang=' + LOCALE, '--accept-lang=' + LOCALE, '--hide-scrollbars',
  '--disable-features=Translate,TranslateUI', 'about:blank',
], { stdio: ['ignore', 'pipe', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (b) => { chromeErr += b.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wsUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* chrome is still starting */ }
    await sleep(100);
  }
  return null;
}

function cdp(ws) {
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  });
  return (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
}

/* The page's own text, with the invisible bidi marks a translated string may carry stripped, and
   collapsed so a value split across elements still matches. */
const norm = (s) => String(s || '').replace(/[\u200e\u200f\u2066-\u2069\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
/* Case-insensitive containment, because a page's own styling is not a translation failure. PRISM's home
   screen renders its labels through CSS text-transform: uppercase, so innerText carries "PROJETS" while the
   pack value is "Projets" - measured 2026-12-13, three probes on visible strings all read applied:false
   against a page that was visibly French. The comparison is about the words, not the case they are drawn in. */
const has = (hay, needle) => hay.toLowerCase().includes(needle.toLowerCase());

/* A deployment cannot be measured before it exists, so this gate runs after a deploy, not before a push.
   Its targets are a list of products with one probe key each -- a key whose translation is on the first
   screen. Without a probe the run would only produce numbers, and a gate that cannot go red is decoration,
   so a target with no probe is refused rather than quietly passed. */
async function targetsMode(file) {
  const fs = await import('node:fs');
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { spawnSync } = await import('node:child_process');
  let worst = 0; const rows = [];
  for (const t of list) {
    if (!t.url || !t.locale || !t.pack || !(t.probes || []).length) {
      console.error('COULD-NOT-RUN: target ' + (t.product || t.url || '?') + ' needs url, locale, pack and at least one probe');
      worst = 3; continue;
    }
    const args = ['--url', t.url, '--locale', t.locale, '--pack', t.pack, '--chrome', CHROME];
    for (const pr of t.probes) args.push('--probe', pr);
    for (const st of (t.storage || [])) args.push('--storage', st);
    const r = spawnSync(process.execPath, [process.argv[1], ...args], { encoding: 'utf8' });
    let j = null; try { j = JSON.parse(r.stdout); } catch { /* it printed a refusal, not a reading */ }
    const want = t.expect || 'applied';
    const state = r.status === 3 ? 'COULD-NOT-RUN'
      : (want === 'applied' ? (r.status === 0 ? 'ok' : 'NOT APPLIED') : (r.status === 1 ? 'ok (control: not applied, as expected)' : 'CONTROL DID NOT GO RED'));
    rows.push({ product: t.product || t.url, url: t.url, state, applied: j ? j.probes.map((x) => x.applied) : null,
      valuesOnPage: j ? j.valuesOnPage : null, notApplied: j ? j.notApplied : null, noKey: j ? j.noKey : null });
    if (r.status === 3) worst = 3;
    else if (want === 'applied' && r.status === 1 && worst === 0) worst = 1;
    else if (want === 'not-applied' && r.status !== 1 && worst === 0) worst = 1;
  }
  console.table(rows);
  const bad = rows.filter((r) => r.state !== 'ok').map((r) => r.product);
  if (worst === 3) { console.error('RESULT: at least one deployment could not be measured; nothing was proven about it'); return 3; }
  if (worst === 1) { console.error('RESULT: a pack is not applied where it should be: ' + bad.join(', ')); return 1; }
  console.log('RESULT: every measured product loads the pack for the language it offers, and shows it');
  return 0;
}

/* A .js pack is a global assignment, not JSON: LUCID and EON ship window.LUCIDTR["ja"] = {...}, so the map
   is one level in. Read it the way the page does rather than converting it, so the check measures what
   ships - and keep it a function of the text, so the two shapes can be driven by a fixture.

   Why this is a function with a self-test rather than three lines inside the check: a reach check that
   reads only the source array reports clean while the keyed runtime object is broken, and the other way
   round. The unwrapping is the part that knows the difference, so it is the part that gets a case. */
export function packFromScriptText(text) {
  const sandbox = { window: {} };
  new Function('window', text)(sandbox.window);
  const g = sandbox.window;
  let first = Object.values(g).find((v) => v && typeof v === 'object');
  /* window.LUCIDTR["ja"] = {...}: the global is keyed by locale, so the map is one level in. */
  if (first) { const inner = Object.values(first); if (inner.length && inner.every((v) => v && typeof v === 'object')) first = inner[0]; }
  return first || null;
}

function selfTest() {
  const failures = [];
  // 1. the LUCID shape: a global keyed by locale. Delete the one-level-in unwrapping and this case fails,
  //    because the map comes back as { ja: {...} } and every key reads as missing.
  const keyed = packFromScriptText('window.LUCIDTR = {}; window.LUCIDTR["ja"] = { "Stories": "x-story", "Theme": "x-theme" };');
  if (!keyed || keyed.Stories !== 'x-story') failures.push('keyed runtime object: expected the inner map, got ' + JSON.stringify(keyed));
  // 2. a flat global is returned as it is
  const flat = packFromScriptText('window.TR = { "Stories": "y-story", "Theme": "y-theme" };');
  if (!flat || flat.Stories !== 'y-story') failures.push('flat global: expected the map itself, got ' + JSON.stringify(flat));
  // 3. a locale-keyed global with more than one locale still reads as one map
  const two = packFromScriptText('window.T = { "ja": { "a": "z-one" }, "fr": { "a": "z-two" } };');
  if (!two || two.a !== 'z-one') failures.push('two locales: expected the first locale map, got ' + JSON.stringify(two));
  // 4. a script that defines nothing on window is null, so the caller reports could-not-run rather than
  //    measuring an empty pack as "every key is missing"
  const nothing = packFromScriptText('var x = 1;');
  if (nothing !== null) failures.push('no global: expected null, got ' + JSON.stringify(nothing));
  if (failures.length) { for (const f of failures) console.log('self-test FAIL: ' + f); process.exit(1); }
  console.log('self-test: a locale-keyed runtime object reads as its inner map (the LUCID shape), a flat global reads as itself, a two-locale global reads as the first map, and a script that defines nothing reads as null rather than as an empty pack');
  process.exit(0);
}

async function main() {
  if (TARGETS) return targetsMode(TARGETS);
  const url = await wsUrl();
  if (!url) { console.error('COULD-NOT-RUN: chrome never opened a debug port. ' + chromeErr.split('\n').slice(-2).join(' ')); return 3; }
  const ws = new WebSocket(url);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const send = cdp(ws);
  await send('Page.enable');
  await send('Runtime.enable');
  try { await send('Emulation.setLocaleOverride', { locale: LOCALE }); } catch { /* older chrome */ }

  const nav = await send('Page.navigate', { url: 'about:blank' });
  await sleep(150);
  /* Storage first, on the origin, then the real page: a language stored by the picker is the only
     selection a static page can be given without a click. */
  if (STORAGE.length) {
    await send('Page.navigate', { url: URL_ });
    await sleep(400);
    for (const kv of STORAGE) {
      const i = kv.indexOf('='); const k = kv.slice(0, i); const v = kv.slice(i + 1);
      await send('Runtime.evaluate', { expression: `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)})`, awaitPromise: true });
    }
  }
  await send('Page.navigate', { url: URL_ });
  await sleep(WAIT);

  const dom = await send('Runtime.evaluate', {
    expression: `(() => {
      const t = (document.body && document.body.innerText) || '';
      const nodes = [];
      const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) { const v = (n.nodeValue || '').trim(); if (v) nodes.push(v); }
      return JSON.stringify({ lang: document.documentElement.lang || '', title: document.title, text: t, nodes, url: location.href });
    })()`, returnByValue: true,
  });
  const page = JSON.parse(dom.result.value);
  const body = norm(page.text);
  /* A page that did not arrive is not a product defect and not a pass. The rate-limited deploy earlier
     tonight is how this mistake gets made: a check that reads a blank document as "every key is missing"
     reports a translation failure for a network one, and one that reads it as "nothing to check" reports
     green for a page that never loaded. Neither may happen, so this exits 3 and says so. */
  if (/^chrome-error:/.test(page.url) || !body) {
    console.error('COULD-NOT-RUN: ' + URL_ + ' did not render a page (' + (page.url || 'no url') + '), so nothing was measured');
    ws.close(); return 3;
  }
  const nodes = page.nodes.map(norm).filter(Boolean);

  let pack = null;
  if (PACK) {
    try {
      const r = await fetch(PACK); if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      if (/\.js(\?|$)/.test(PACK) || /^\s*(window\.|var\s|const\s)/.test(text)) {
        /* A .js pack is a global assignment, not JSON: LUCID and EON ship window.LUCIDTR["ja"] = {...}.
           Read it the way the page does rather than converting it, so the check measures what ships. */
        pack = packFromScriptText(text);
        if (!pack) throw new Error('the .js pack defined no object on window');
      } else { pack = JSON.parse(text); }
    }
    catch (e) { console.error('COULD-NOT-RUN: the pack at ' + PACK + ' did not read: ' + e.message); ws.close(); return 3; }
  }
  const values = pack ? Object.values(pack).map(norm).filter((v) => v && v.length > 1) : [];
  const keys = pack ? Object.keys(pack).map(norm) : [];

  /* Is the pack used at all? Any of its values on the page is the difference between a product that
     loads its packs and one that ships them: on a cut that ignores the pack entirely, the page is in
     another language and the English-leak test below sees nothing, so this number carries the verdict. */
  const valuesOnPage = values.filter((v) => body.includes(v)).length;

  /* not applied: the page shows this key's English and not its translation. The English half of the
     test is what keeps a screen that simply is not open out of the number -- a key with a value that is
     nowhere on this page is not a wiring defect, and counting it as one is how a check like this
     produces fifty false positives and gets switched off. */
  const notApplied = [];
  for (const [k, v] of Object.entries(pack || {})) {
    const key = norm(k); const val = norm(v);
    if (!val || val.length < 2 || val === key) continue;
    if (has(body, key) && !has(body, val)) notApplied.push({ key, value: val });
  }

  /* no key: a rendered node that is neither a pack value nor one of the pack's own keys, and that
     looks like prose rather than a number, a date, a brand or a lone word. */
  const latin = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}]+$/u;
  const hasLetter = /\p{Script=Latin}{2,}/u;
  const noKey = [];
  const seen = new Set();
  for (const n of nodes) {
    if (n.length < 8 || !latin.test(n) || !hasLetter.test(n) || n.split(' ').length < 3) continue;
    if (seen.has(n)) continue; seen.add(n);
    if (values.some((v) => v === n || v.includes(n))) continue;
    if (keys.some((k) => k === n)) continue;
    noKey.push(n);
  }

  /* A probe the pack does not carry proves nothing: matching the English key on the page would read as
     applied on a product that never loads a pack at all. That is a broken probe, not a pass. */
  const probeResults = PROBES.map((p) => {
    const key = norm(p);
    const val = pack ? norm(pack[p] || pack[key] || '') : '';
    return { probe: p, packValue: val, applied: val ? has(body, val) : null, invalid: !val };
  });

  console.log(JSON.stringify({
    url: URL_, locale: LOCALE, pageLang: page.lang, finalUrl: page.url,
    pack: PACK || null, packKeys: pack ? Object.keys(pack).length : 0,
    valuesOnPage, valuesInPack: values.length,
    probes: probeResults,
    appliedKeys: (pack ? Object.entries(pack).filter(([, v]) => { const val = norm(v); return val.length > 1 && body.includes(val); }).map(([k]) => k) : []).slice(0, parseInt(arg('list-applied', '0'), 10) || 0),
    notApplied: notApplied.length,
    notAppliedSample: notApplied.slice(0, 8),
    noKey: noKey.length,
    noKeySample: noKey.slice(0, 8),
  }, null, 2));

  ws.close();
  const invalidProbe = probeResults.some((p) => p.invalid);
  if (invalidProbe) { console.error('COULD-NOT-RUN: a probe key is not in this pack, so it could not prove anything: ' + probeResults.filter((p) => p.invalid).map((p) => JSON.stringify(p.probe)).join(', ')); return 3; }
  const failedProbe = probeResults.some((p) => !p.applied);
  return failedProbe ? 1 : 0;
}

let rc = 3;
try { rc = await main(); }
catch (e) { console.error('COULD-NOT-RUN: ' + e.message); rc = 3; }
finally {
  try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
  await sleep(100);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* profile is disposable */ }
}
process.exit(rc);
