#!/usr/bin/env node
/* lang-probe.js - a stored language pack must actually reach the screen.
 *
 * The failure this exists for: the pack is fetched and the interface stays English. Nothing throws,
 * nothing logs, the request returns 200, and html keeps lang="en" dir="ltr", so the right-to-left
 * languages never get their direction either. A check that only asks "is the body still there"
 * passes this bug, which is why the assertions here are about rendered text and document
 * direction, not about the page surviving.
 *
 * The probe stores the language the way the product stores it, reloads the real window, and then
 * asserts three things: text from that locale's own pack is on the page, html names the locale, and
 * the document direction matches the script. The expected text is read out of the pack file the app
 * ships and translated from the strings the first screen actually shows, so it cannot drift from
 * the product and cannot fail because the string it looked for lives in a settings panel.
 *
 * Two ways to drive it:
 *   electron (the real desktop window, from the app directory):
 *     xvfb-run -a node_modules/.bin/electron tools/qa/lang-probe.js \
 *       --key lucid.v1 --value '{"lang":"de-DE"}' --pack www/l/de-DE.js --src www/i18n.js --root '#app' --lang-attr de-DE --dir ltr
 *   CDP (attach to an app already running with --remote-debugging-port):
 *     node tools/qa/lang-probe.js --cdp 9333 --page app:// --key prism-lang --value de \
 *       --pack app/i18n/de.json --lang-attr de --dir ltr
 *
 * Pack parsing on its own, with no app and no display:
 *   node tools/qa/lang-probe.js --pack www/l/de-DE.js --print-expect
 */
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = n => argv.includes('--' + n);

const key = arg('key');
const value = arg('value');
const packFile = arg('pack');
const srcFile = arg('src');
const rootSel = arg('root');
const cdpPort = arg('cdp');
const pageMatch = arg('page', '');
const wantDir = arg('dir');            // rtl for Persian, ltr for German
const wantLang = arg('lang-attr');     // the locale the html element should name
const mergeField = arg('merge-field'); // set one field inside the stored JSON instead of replacing it
const settle = Number(arg('settle', '2500'));
const outFile = arg('out');
let expectStr = arg('expect');

if (!packFile) { console.error('usage: lang-probe.js --pack <pack file> [--src <source string list>] [--expect <string>] [--key <storage key> --value <json>] [--root <selector>] [--print-expect]'); process.exit(2); }

// --- the expectation comes out of the product's own pack -------------------------------------
function readPack(file) {
  const src = fs.readFileSync(file, 'utf8');
  const strings = [];
  const arrays = [];
  const push = (v) => { if (typeof v === 'string') strings.push(v); else if (Array.isArray(v)) { const flat = []; v.forEach(x => { if (typeof x === 'string') flat.push(x); }); if (flat.length) arrays.push(flat); v.forEach(push); } else if (v && typeof v === 'object') Object.values(v).forEach(push); };
  const trimmed = src.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { push(JSON.parse(trimmed)); readPack.arrays = arrays; return strings; } catch (e) {}
  }
  // A JS pack assigns its array or object to some window property; run it against a stub window
  // and take whatever arrays or objects of strings it produced, whatever the property is called.
  const vm = require('vm');
  const box = { window: {}, document: { write() {}, createElement() { return {}; } }, localStorage: { getItem() { return null; }, setItem() {} } };
  box.self = box.window; box.globalThis = box;
  try {
    vm.createContext(box);
    vm.runInContext(src, box, { timeout: 5000 });
    for (const v of Object.values(box.window)) if (Array.isArray(v) || (v && typeof v === 'object')) push(v);
  } catch (e) {
    console.error('note: the pack did not run cleanly (' + String(e.message).slice(0, 80) + '); reading quoted strings instead');
    const re = /"((?:[^"\\]|\\.){12,200})"/g; let m;
    while ((m = re.exec(src))) strings.push(JSON.parse('"' + m[1] + '"'));
  }
  readPack.arrays = arrays;
  return strings;
}

// A pack and a source list are the one long array of strings in their file; the other strings around
// them (a language table, a reverse dictionary) must not be mistaken for it.
const longest = (file) => {
  readPack(file);
  const arrays = readPack.arrays || [];
  if (!arrays.length) return null;
  return arrays.sort((a, b) => b.length - a.length)[0];
};

const packStrings = longest(packFile) || readPack(packFile);
const srcStrings = srcFile && fs.existsSync(srcFile) ? longest(srcFile) : null;

// How this pack answers a source string: positionally (LUCID's LUCID_PACK[i] is the translation of
// LUCID_SRC[i]) or by key (a JSON pack keyed on the English string). Reading it from the pack file
// is what keeps the probe tied to the product instead of to a string someone copied here.
let keyedPack = null;
function translator() {
  const positional = srcStrings ? srcStrings.length === packStrings.length : false;
  const byKey = new Map();
  try {
    const src = fs.readFileSync(packFile, 'utf8').trim();
    if (src.startsWith('{')) {
      const obj = JSON.parse(src);
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v !== 'string') continue;
        byKey.set(k, v);
        const plain = k.replace(/<[^>]*>/g, '').trim();
        if (plain && plain !== k) byKey.set(plain, v);
      }
    }
  } catch (e) {}
  if (byKey.size) keyedPack = byKey;
  return (en) => {
    if (byKey.size && byKey.has(en)) return byKey.get(en);
    if (positional) { const i = srcStrings.indexOf(en); if (i >= 0) return packStrings[i]; }
    return null;
  };
}
const translate = translator();
// A pack keyed on the English string carries its own source list, so it needs no --src: the keys are
// what the app shows in English.
const candidates = srcStrings
  ? srcStrings.filter(s => s && s.trim().length >= 4 && s.trim().length <= 120)
  : (keyedPack ? Array.from(keyedPack.keys()).filter(s => s && s.trim().length >= 4 && s.trim().length <= 120) : []);

if (!expectStr) {
  const usable = packStrings.filter(s => s.trim().length >= 12 && !/^[\d\s.,:%/-]+$/.test(s));
  if (!usable.length) { console.error('FAIL the pack at ' + packFile + ' carries no string long enough to look for (' + packStrings.length + ' strings read)'); process.exit(1); }
  expectStr = usable.sort((a, b) => b.length - a.length)[0];
}
console.log('pack ' + packFile + ': ' + packStrings.length + ' strings read' + (srcStrings ? '; source list ' + srcFile + ': ' + srcStrings.length + ' strings' : ''));
if (!srcStrings) console.log('expect on the page: ' + JSON.stringify(expectStr.slice(0, 90)));

if (!cdpPort && (has('print-expect') || !process.versions.electron)) {
  if (!process.versions.electron && !has('print-expect')) console.log('note: not running under electron, so only the pack was read');
  process.exit(0);
}

const measure = `(() => {
  const b = document.body;
  const html = document.documentElement ? document.documentElement.outerHTML : '';
  return {
    readyState: document.readyState,
    hasBody: !!b,
    bodyChildren: b ? b.children.length : -1,
    bodyText: b && b.innerText ? b.innerText.trim().length : -1,
    htmlLength: html.length,
    root: ${rootSel ? `!!document.querySelector(${JSON.stringify(rootSel)})` : 'true'},
    scripts: Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src')).slice(0, 12),
    hasExpect: html.indexOf(${JSON.stringify(expectStr)}) >= 0,
    htmlLang: document.documentElement ? document.documentElement.getAttribute('lang') : null,
    htmlDir: document.documentElement ? document.documentElement.getAttribute('dir') : null,
    computedDir: document.body ? getComputedStyle(document.body).direction : null,
    stored: (() => { try { return localStorage.getItem(${JSON.stringify(key || '')}); } catch (e) { return null; } })()
  };
})()`;

if (cdpPort) { cdpMain().catch(e => { console.error('FAIL the probe itself threw: ' + (e && e.message)); process.exit(1); }); return; }

// What a person's stored state looks like: the app's whole object with one field changed. Replacing
// the object wholesale makes the app migrate it back to defaults, which is a probe artifact, not a bug.
function storeExpr(key, value, field) {
  if (!field) return `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)})`;
  return `(() => {
    let cur = {};
    try { cur = JSON.parse(localStorage.getItem(${JSON.stringify(key)}) || '{}') || {}; } catch (e) { cur = {}; }
    cur[${JSON.stringify(field)}] = ${JSON.stringify(value)};
    localStorage.setItem(${JSON.stringify(key)}, JSON.stringify(cur));
    return localStorage.getItem(${JSON.stringify(key)});
  })()`;
}

// --- CDP mode: attach to an app that is already running --------------------------------------
async function cdpMain() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const base = 'http://127.0.0.1:' + cdpPort;
  let targets = [];
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(base + '/json');
      targets = (await r.json()).filter(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (targets.length) break;
    } catch (e) {}
    await sleep(1000);
  }
  if (!targets.length) { console.error('FAIL no debuggable page answered on ' + base + '/json'); process.exit(1); }
  const pick = (pageMatch ? targets.find(t => (t.url || '').startsWith(pageMatch)) : null) || targets[0];
  console.log('attached to ' + (pick.url || '(no url)'));

  const ws = new WebSocket(pick.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  const send = (method, params) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
  });
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('the debugger socket failed'))); });

  const evalIn = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('the page threw: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text).slice(0, 160));
    return r.result.value;
  };
  const results = [];
  const log = (k, ok, detail) => { results.push({ k, ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + k + (detail ? '  ' + detail : '')); };
  const done = () => {
    if (outFile) { try { fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), mode: 'cdp', pack: packFile, results }, null, 1)); } catch (e) {} }
    const failed = results.filter(r => !r.ok).length;
    console.log('\n' + (failed ? failed + ' check(s) failed' : 'all ' + results.length + ' checks passed'));
    try { ws.close(); } catch (e) {}
    process.exit(failed ? 1 : 0);
  };

  await send('Page.enable');
  let lastText = -1;
  for (let i = 0; i < 20; i++) {
    const n = await evalIn('document.body ? document.body.innerText.trim().length : 0');
    if (n > 40 && n === lastText) break;
    lastText = n;
    await sleep(1000);
  }
  const before = await evalIn(measure);
  console.log('before: ' + JSON.stringify(before));
  log('the app shows content before any language is set', before.bodyText > 40, 'bodyText=' + before.bodyText);

  if (!key || !value) { console.log('no --key/--value given, so nothing was stored and the page was not reloaded'); return done(); }
  await evalIn(storeExpr(key, value, mergeField));
  const wrote = await evalIn(`localStorage.getItem(${JSON.stringify(key)})`);
  const wroteOk = mergeField ? String(wrote || '').indexOf(String(value)) >= 0 : wrote === value;
  log('the language is stored', wroteOk, 'read back ' + JSON.stringify(String(wrote).slice(0, 90)));

  let visible = [];
  if (translate) {
    const shown = await evalIn('(document.body && document.body.innerText || "")');
    const shownLines = String(shown).split('\n').map(s => s.trim()).filter(Boolean);
    for (const line of shownLines) {
      for (const en of candidates) {
        if (line.indexOf(en) >= 0) {
          const tr = translate(en);
          if (tr && tr !== en && tr.trim().length >= 3 && !visible.includes(tr)) visible.push(tr);
        }
      }
      if (visible.length >= 6) break;
    }
    console.log('translated from what the first screen shows: ' + visible.length + (visible.length ? ' - ' + JSON.stringify(visible.slice(0, 3)) : ''));
  }

  const loaded = new Promise(r => { const h = (m) => { if (m.method === 'Page.loadEventFired') { ws.removeEventListener('message', h); r(); } }; ws.addEventListener('message', h); setTimeout(r, 15000); });
  await send('Page.reload', { ignoreCache: true });
  await loaded;
  await sleep(settle);

  const after = await evalIn(measure);
  console.log('after:  ' + JSON.stringify(after));
  log('the page still has its content', after.bodyText > 40, 'bodyText=' + after.bodyText + ' htmlLength=' + after.htmlLength);
  if (rootSel) log('the app root ' + rootSel + ' is still on the page', after.root === true);
  if (wantLang) {
    const ok = !!after.htmlLang && after.htmlLang.toLowerCase().startsWith(wantLang.toLowerCase().slice(0, 2));
    log('html lang names the locale (' + wantLang + ')', ok, 'lang=' + JSON.stringify(after.htmlLang));
  }
  if (wantDir) {
    const d = (after.htmlDir || after.computedDir || '').toLowerCase();
    log('the document direction is ' + wantDir, d === wantDir.toLowerCase(), 'dir=' + JSON.stringify(after.htmlDir) + ' computed=' + JSON.stringify(after.computedDir));
  }
  if (visible.length) {
    const found = await evalIn(`(() => { const h = document.documentElement.outerHTML; return ${JSON.stringify(visible)}.filter(s => h.indexOf(s) >= 0); })()`);
    log('text from ' + path.basename(packFile) + ' is on the page', found.length > 0,
        found.length ? found.length + ' of ' + visible.length + ' translated: ' + JSON.stringify(found.slice(0, 2)) : 'none of ' + JSON.stringify(visible.slice(0, 3)));
  } else {
    log('a string from ' + path.basename(packFile) + ' is on the page', after.hasExpect === true, after.hasExpect ? '' : 'not found: ' + JSON.stringify(expectStr.slice(0, 60)));
  }
  const storedOk = mergeField ? String(after.stored || '').indexOf(String(value)) >= 0 : after.stored === value;
  log('the stored language survived', storedOk, 'stored=' + JSON.stringify(String(after.stored).slice(0, 90)));
  done();
}

// --- drive the real window ------------------------------------------------------------------
const { app, BrowserWindow } = require('electron');
const wait = ms => new Promise(r => setTimeout(r, ms));
let win = null;
const results = [];
const log = (k, ok, detail) => { results.push({ k, ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + k + (detail ? '  ' + detail : '')); };

app.commandLine.appendSwitch('remote-debugging-port', '0');
app.on('browser-window-created', (_e, w) => { if (!win) win = w; });

function done(code) {
  if (outFile) { try { fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), platform: process.platform, pack: packFile, expect: expectStr, results }, null, 1)); } catch (e) {} }
  const failed = results.filter(r => !r.ok).length;
  console.log('\n' + (failed ? failed + ' check(s) failed' : 'all ' + results.length + ' checks passed'));
  app.exit(failed || code ? 1 : 0);
}


(async () => {
  await app.whenReady();
  require(path.join(process.cwd(), 'main.js'));
  for (let i = 0; i < 150 && !win; i++) await wait(100);
  if (!win) { log('a window opened', false, 'no BrowserWindow appeared'); return done(1); }
  if (win.webContents.isLoading()) await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(1500);

  const before = await win.webContents.executeJavaScript(measure);
  console.log('before: ' + JSON.stringify(before));

  // Translate only what the first screen actually shows, so the check cannot fail because the
  // string it looks for lives in a settings panel nobody opened.
  let visible = [];
  if (translate) {
    const shown = await win.webContents.executeJavaScript('(document.body && document.body.innerText || "")');
    const shownLines = shown.split('\n').map(s => s.trim()).filter(Boolean);
    for (const line of shownLines) {
      for (const en of candidates) {
        if (line.indexOf(en) >= 0) {
          const tr = translate(en);
          if (tr && tr !== en && tr.trim().length >= 3 && !visible.includes(tr)) visible.push(tr);
        }
      }
      if (visible.length >= 6) break;
    }
    console.log('translated from what the first screen shows: ' + visible.length + (visible.length ? ' - ' + JSON.stringify(visible.slice(0, 3)) : ''));
  }
  log('the app shows content before any language is set', before.bodyText > 40, 'bodyText=' + before.bodyText);

  if (!key || !value) { console.log('no --key/--value given, so nothing was stored and the page was not reloaded'); return done(0); }
  await win.webContents.executeJavaScript(storeExpr(key, value, mergeField));
  const wrote = await win.webContents.executeJavaScript(`localStorage.getItem(${JSON.stringify(key)})`);
  const wroteOk = mergeField ? String(wrote || '').indexOf(String(value)) >= 0 : wrote === value;
  log('the language is stored', wroteOk, 'read back ' + JSON.stringify(String(wrote).slice(0, 90)));

  win.webContents.reload();
  await new Promise(r => win.webContents.once('did-finish-load', r));
  await wait(settle);

  const after = await win.webContents.executeJavaScript(measure);
  console.log('after:  ' + JSON.stringify(after));
  log('the document survived the reload', after.readyState !== 'loading', 'readyState=' + after.readyState);
  log('the body still exists', after.hasBody === true, 'bodyChildren=' + after.bodyChildren);
  log('the page still has its content', after.bodyText > 40, 'bodyText=' + after.bodyText + ' htmlLength=' + after.htmlLength);
  if (rootSel) log('the app root ' + rootSel + ' is still on the page', after.root === true);
  log('the pack loaded (its script is on the page)', after.scripts.some(s => s && /(^|\/)l\/|i18n|pack/i.test(s)), 'scripts=' + JSON.stringify(after.scripts));
  // A pack that loads but never applies leaves lang="en" dir="ltr" and English on the screen, which
  // is the failure this probe exists for: the body-exists check above would have passed it.
  if (wantLang) {
    const ok = !!after.htmlLang && after.htmlLang.toLowerCase().startsWith(wantLang.toLowerCase().slice(0, 2));
    log('html lang names the locale (' + wantLang + ')', ok, 'lang=' + JSON.stringify(after.htmlLang));
  }
  if (wantDir) {
    const d = (after.htmlDir || after.computedDir || '').toLowerCase();
    log('the document direction is ' + wantDir, d === wantDir.toLowerCase(), 'dir=' + JSON.stringify(after.htmlDir) + ' computed=' + JSON.stringify(after.computedDir));
  }
  if (visible.length) {
    const found = await win.webContents.executeJavaScript(`(() => { const h = document.documentElement.outerHTML; return ${JSON.stringify(visible)}.filter(s => h.indexOf(s) >= 0); })()`);
    log('text from ' + path.basename(packFile) + ' is on the page', found.length > 0,
        found.length ? found.length + ' of ' + visible.length + ' translated: ' + JSON.stringify(found.slice(0, 2)) : 'none of ' + JSON.stringify(visible.slice(0, 3)));
  } else {
    log('a string from ' + path.basename(packFile) + ' is on the page', after.hasExpect === true, after.hasExpect ? '' : 'not found: ' + JSON.stringify(expectStr.slice(0, 60)));
  }
  const storedOk = mergeField ? String(after.stored || '').indexOf(String(value)) >= 0 : after.stored === value;
  log('the stored language survived', storedOk, 'stored=' + JSON.stringify(String(after.stored).slice(0, 90)));
  done(0);
})().catch(e => { console.error('FAIL the probe itself threw: ' + (e && e.message)); app.exit(1); });
