#!/usr/bin/env node
/* panel-360-gate.mjs - look at the Memory panel at phone size, and fail when it is not right.
 *
 * Why this is a gate and not a habit: v775 and v776 of this panel both passed by reading the code
 * and both were wrong on screen - one did not render at all, the other duplicated every saved line.
 * A person opens this on a 360px phone, so "I read the diff" is not evidence about the thing they
 * will see. This renders the real page in a real browser at 360x800, drives it the way a person
 * would, and asserts what a person would notice: the rows are there, the delete control is inside
 * the screen and big enough to hit, nothing overflows sideways, and the empty message is hidden
 * when the list is not empty. It writes the frames it looked at, so a human can look too.
 *
 * Usage:
 *   node tools/release/panel-360-gate.mjs [--url http://127.0.0.1:8788/] [--out /tmp/panel360] [--allow-writes]
     (serve it first: npx wrangler pages dev lucid-web --port 8788 --kv LUCID_KV --d1 LUCID_DB=lucid-local)
 *
 * Exit 0 when the panel is right, 1 when it looked and the panel is wrong, and 3 when it could not look
 * at all (no browser). The two are kept apart on purpose: a gate that passes because it never looked is
 * the failure this file exists to catch, and a red that reads as "the panel is broken" when nobody
 * looked is the same lie in the other direction.
 */
import { spawn } from 'node:child_process';
import { get as httpGet } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
/* Default to a local server, not production. Every page load against the deployed site runs the
   Pages Function once per asset - about twenty invocations for one cold load - and the account's
   free allowance is shared with real users; a gate that looks at layout has no reason to spend it.
   Pass --url to look somewhere else. */
const URL_ = arg('url', 'http://127.0.0.1:8788/');
const OUT = arg('out', '/tmp/panel360');
mkdirSync(OUT, { recursive: true });

/* This gate WRITES to whatever host it is given: it seeds two rows, seeds four more, deletes one and
   clears the list. Pointed at production, that is somebody's real memories in the blast radius, and a
   gate whose proof is "clear all left 0 on the server" can only be proved by clearing. So it refuses a
   non-local host unless the caller says, on the command line, that it means it. */
const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/.test((() => { try { return new URL(URL_).hostname; } catch (e) { return ''; } })());
if (!LOCAL && !argv.includes('--allow-writes')) {
  console.log('REFUSED panel-360: ' + URL_ + ' is not a local server. This gate seeds, deletes and clears rows,');
  console.log('so it will not run against a host it could damage. Pass --allow-writes if that host is a test copy.');
  process.exit(1);
}

const W = 360, H = 800;
const CDP = 9200 + Math.floor(Math.random() * 400);
/* WHICH BROWSER, AND WHAT IF THERE IS NONE. On 15 December a run of this gate went red with "no browser
   to look with" - a true sentence, but it arrived as the same red as a broken panel, so anyone reading
   the run list saw the Memory panel failing when nothing had been measured about it. Two things were
   wrong: it only ever tried one binary name, and it had no way to say "I could not look" that a reader
   could tell from "it is broken". So it tries the names a runner actually uses, and when none of them
   starts it exits 3 - could not measure - which the workflow turns into its own annotation. */
const CANDIDATES = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
const chromeArgs = ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + CDP, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'p360-')), 'about:blank'];
const get = u => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Each candidate is started and asked for its debugging endpoint; the first that answers is the browser.
   A binary that is not installed makes spawn emit 'error' (ENOENT) rather than exiting, and an unhandled
   one crashes the process - which on 15 December would have read as a failure of the panel. The listener
   is what keeps a missing binary a "could not look" instead of a crash. */
let chrome = null, up = false;
for (const bin of CANDIDATES) {
  chrome = spawn(bin, chromeArgs, { stdio: 'ignore' });
  chrome.on('error', () => {});
  for (let i = 0; i < 100; i++) {
    try { await get(`http://127.0.0.1:${CDP}/json/version`); up = true; break; } catch { await sleep(100); }
  }
  if (up) break;
  try { chrome.kill('SIGKILL'); } catch (e) {}
}
if (!up) {
  console.log('COULD-NOT-MEASURE panel-360: no browser to look with (' + CANDIDATES.join(', ') + ' all failed to start),');
  console.log('  so nothing about the panel was measured. This is the instrument, not the panel.');
  try { chrome && chrome.kill('SIGKILL'); } catch (e) {}
  process.exit(3);
}

const page = JSON.parse(await get(`http://127.0.0.1:${CDP}/json/list`)).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const errs = []; let nativeDialog = null;
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.method === 'Page.javascriptDialogOpening') { nativeDialog = m.params.message; ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: false } })); }
  if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description || '').split('\n')[0]);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
});
await new Promise(r => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: e }); return r.result && r.result.result ? r.result.result.value : undefined; };
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result && r.result.data) { writeFileSync(join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64')); return true; } return false; };

await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: URL_ });
await new Promise(r => setTimeout(r, 3500));

let bad = 0;
const fail = m => { console.log('FAIL ' + m); bad++; };
const build = await ev("(document.querySelector('meta[name=lucid-build]')||{}).content");
if (!build) fail('the page carries no build id, so it is not the app');
console.log('build ' + build);

const key = 'gate360' + Date.now().toString(16);
const seeded = await ev(`(async()=>{const k=${JSON.stringify(key)};localStorage.setItem('lucid.mem.key',k);
  const save=t=>fetch('/api/memory',{method:'POST',headers:{'content-type':'application/json','x-lucid-mem':k},body:JSON.stringify({op:'save',text:t})}).then(r=>r.json());
  await save('seed row 1 (gate)'); await save('seed row 2 (gate)');
  const r=await fetch('/api/memory',{method:'POST',headers:{'content-type':'application/json','x-lucid-mem':k},body:JSON.stringify({op:'list'})});
  const j=await r.json(); return j.count;})()`);
if (seeded !== 2) fail('could not seed two items through the API (got ' + JSON.stringify(seeded) + '), so the panel is not being tested against real data');
else console.log('seeded 2 items');

await ev("document.getElementById('settingsBtn').click()");
await new Promise(r => setTimeout(r, 400));
await ev("[...document.querySelectorAll('#settingsTabs .tab')].find(b=>b.dataset.tab==='data').click()");
await new Promise(r => setTimeout(r, 1800));

const measure = async () => ev(`(()=>{const rows=[...document.querySelectorAll('#memList .mem-item')];
  const panel=document.getElementById('memList');
  const box=document.querySelector('.modal:not([hidden])')||document.body;
  return {rows:rows.length, emptyHidden:document.getElementById('memEmpty').hidden,
    hOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    rowInfo:rows.map(r=>{const t=r.querySelector('.mem-text').getBoundingClientRect();const b=r.querySelector('.mem-del').getBoundingClientRect();
      return {textW:Math.round(t.width), btnW:Math.round(b.width), btnH:Math.round(b.height), btnRight:Math.round(b.right), rowBottom:Math.round(r.getBoundingClientRect().bottom)}}),
    viewW:document.documentElement.clientWidth, panelScroll:panel?panel.scrollHeight:0};})()`);

const themes = [['dark', null], ['light', null]];
let first = true;
for (const [label] of themes) {
  if (!first) {
    await ev("document.getElementById('settings').hidden=true");
    await ev("document.querySelector('[data-i18n-title=\"Theme\"], #themeBtn').click()");
    await new Promise(r => setTimeout(r, 700));
    await ev("document.getElementById('settingsBtn').click()");
    await new Promise(r => setTimeout(r, 300));
    await ev("[...document.querySelectorAll('#settingsTabs .tab')].find(b=>b.dataset.tab==='data').click()");
    await new Promise(r => setTimeout(r, 1200));
  }
  first = false;
  /* Reset to exactly two rows for every theme: the 6-row pass below leaves four extras behind, and a
     gate that carries state between passes measures a different page each time. */
  await ev(`(async()=>{const k=localStorage.getItem('lucid.mem.key');
    const call=b=>fetch('/api/memory',{method:'POST',headers:{'content-type':'application/json','x-lucid-mem':k},body:JSON.stringify(b)}).then(r=>r.json());
    await call({op:'clear'}); await call({op:'save',text:'seed row 1 (gate)'}); await call({op:'save',text:'seed row 2 (gate)'});
    await window.renderMemory();})()`);
  await new Promise(r => setTimeout(r, 600));
  const m = await measure();
  const themeNow = await ev("document.documentElement.getAttribute('data-theme') || (document.body.className.match(/light|dark/)||[''])[0]");
  console.log(`${label}: theme=${themeNow} rows=${m.rows} emptyHidden=${m.emptyHidden} hOverflow=${m.hOverflow}`);
  if (m.rows !== 2) fail(`${label}: expected 2 rows in the panel, found ${m.rows}`);
  if (!m.emptyHidden) fail(`${label}: the "nothing saved yet" line is showing while the list is not empty`);
  if (m.hOverflow > 0) fail(`${label}: the page scrolls sideways by ${m.hOverflow}px at 360`);
  for (const [i, r] of (m.rowInfo || []).entries()) {
    if (r.btnW < 28 || r.btnH < 24) fail(`${label}: row ${i + 1}'s delete control is ${r.btnW}x${r.btnH}, too small to hit`);
    if (r.btnRight > m.viewW) fail(`${label}: row ${i + 1}'s delete control runs past the right edge (${r.btnRight} > ${m.viewW})`);
    if (r.textW < 120) fail(`${label}: row ${i + 1}'s text is only ${r.textW}px wide - it has been squeezed by the control`);
  }
  if (!await shot('panel-360-' + label + '-2rows')) fail(`${label}: could not capture a frame, so nobody looked at this`);

  /* Six rows is where the scroll earns its keep: seed four more, scroll to the end, and require that
     the last row's control is fully inside the card rather than half-painted at its edge. */
  const more = await ev(`(async()=>{const k=localStorage.getItem('lucid.mem.key');
    const save=t=>fetch('/api/memory',{method:'POST',headers:{'content-type':'application/json','x-lucid-mem':k},body:JSON.stringify({op:'save',text:t})}).then(r=>r.json());
    for (const t of ['seed row 3 (gate)','seed row 4 (gate)','seed row 5 (gate)','seed row 6 (gate)']) await save(t);
    await window.renderMemory(); return document.querySelectorAll('#memList .mem-item').length;})()`);
  if (more !== 6) fail(`${label}: expected 6 rows after seeding four more, found ${more}`);
  const reach = await ev(`(()=>{const card=document.querySelector('.modal:not([hidden]) .modal-card')||document.querySelector('.modal-card');
    const last=[...document.querySelectorAll('#memList .mem-item')].pop();
    last.scrollIntoView({block:'end'}); const b=last.querySelector('.mem-del').getBoundingClientRect(); const c=card.getBoundingClientRect();
    return {btnBottom:Math.round(b.bottom), cardBottom:Math.round(c.bottom), btnRight:Math.round(b.right), viewW:document.documentElement.clientWidth,
            faded:getComputedStyle(card,'::after').height};})()`);
  if (!reach) { fail(`${label}: could not read the 6-row card geometry, so this pass measured nothing`); continue; }
  console.log(`${label} 6 rows: btnBottom=${reach.btnBottom} cardBottom=${reach.cardBottom} fade=${reach.faded}`);
  if (reach.btnBottom > reach.cardBottom) fail(`${label}: with 6 rows the last Delete button is painted past the card edge (${reach.btnBottom} > ${reach.cardBottom})`);
  if (reach.btnRight > reach.viewW) fail(`${label}: with 6 rows the last Delete button runs past the screen`);
  if (!await shot('panel-360-' + label + '-6rows')) fail(`${label}: could not capture the 6-row frame`);
  // Clear all is an in-page dialog. Native dialogs cannot be relied on in the phone WebView.
  // Measure a real pointer hit on each control; JS .click() can activate an obscured button.
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const tap = async sel => {
    const q = JSON.stringify(sel);
    await ev(`document.querySelector(${q})?.scrollIntoView({block:'center',behavior:'instant'})`);
    let p;
    for (let i = 0; i < 20; i++) {
      p = await ev(`(()=>{const b=document.querySelector(${q}); if(!b)return {found:false};
        const r=b.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
        const top=document.elementFromPoint(x,y);
        return {found:true,x,y,width:r.width,height:r.height,hit:!!(top&&b.contains(top)),top:top?.id||top?.className||top?.tagName||null};})()`);
      if (p?.hit && p.width>0 && p.height>0) break;
      await pause(80);
    }
    if (!p?.hit || !p.width || !p.height) { fail(`${label}: cannot tap ${sel}; measurement=${JSON.stringify(p)}`); return false; }
    const pos={x:p.x,y:p.y,button:'left',clickCount:1};
    await send('Input.dispatchMouseEvent',{...pos,type:'mousePressed'});
    await send('Input.dispatchMouseEvent',{...pos,type:'mouseReleased'});
    return true;
  };
  const ask = '.modal[role=dialog][aria-modal=true]:not([hidden]) .confirm-msg';
  const confirm = '.modal[role=dialog][aria-modal=true]:not([hidden]) .confirm-row';
  const countRows = () => ev("document.querySelectorAll('#memList .mem-item').length");
  const storeRows = () => ev(`(async()=>{const k=localStorage.getItem('lucid.mem.key');const r=await fetch('/api/memory',{method:'POST',headers:{'content-type':'application/json','x-lucid-mem':k},body:JSON.stringify({op:'list'})});return (await r.json()).count;})()`);
  const waitForCount = async expected => {
    let n;
    for(let i=0;i<30;i++){n=await countRows();if(n===expected)break;await pause(100);}
    return n;
  };
  const openConfirm = async () => {
    if (!await tap('#memClear')) return false;
    let state;
    for(let i=0;i<25;i++){
      state=await ev(`(()=>{const p=document.querySelector(${JSON.stringify(ask)}), card=p?.closest('.modal-card');
        return {text:p?.innerText||null,opacity:card?Number(getComputedStyle(card).opacity):null};})()`);
      if(state?.text && state.opacity>=.98) break;
      await pause(80);
    }
    if (nativeDialog || !state?.text || state.opacity<.98 || !/LUCID/.test(state.text)) {
      fail(`${label}: Clear all should show the in-page LUCID confirmation; got state=${JSON.stringify(state)} native=${JSON.stringify(nativeDialog)}`);
      return false;
    }
    return true;
  };
  if (!await openConfirm()) continue;
  if (!await shot('panel-360-' + label + '-confirm')) fail(`${label}: could not capture the Clear all confirmation`);
  if (!await tap(confirm + ' button:not(.primary)')) continue;
  const closed = await ev(`!document.querySelector(${JSON.stringify(ask)})`);
  const cancelRows = await countRows(), cancelStore = await storeRows();
  if (!closed || cancelRows !== 6 || cancelStore !== 6) {
    fail(`${label}: Cancel expected closed=true rows=6 store=6; got closed=${closed} rows=${cancelRows} store=${cancelStore}`);
    continue;
  }
  if (!await openConfirm() || !await tap(confirm + ' button.primary')) continue;
  const after = await waitForCount(0), serverAfter = await storeRows();
  if (after !== 0 || serverAfter !== 0) fail(`${label}: OK expected rows=0 store=0; got rows=${after} store=${serverAfter}`);
  else console.log(`PASS ${label}: LUCID in-page Clear all, Cancel rows=${cancelRows} store=${cancelStore}; OK rows=${after} store=${serverAfter}`);
}
if (errs.length) fail('the page threw: ' + JSON.stringify(errs.slice(0, 3)));

ws.close(); chrome.kill('SIGKILL');
if (bad) { console.log(`${bad} panel-360 failure(s)`); process.exit(1); }
console.log('PASS panel-360: the Memory panel renders and confirms Clear all at ' + W + 'x' + H + ' in both themes; frames in ' + OUT);
process.exit(0);
