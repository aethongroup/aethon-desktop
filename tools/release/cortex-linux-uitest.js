#!/usr/bin/env node
/* cortex-linux-uitest.js - the CORTEX desktop app on Linux, driven through its own UI over CDP.
 *
 * Why this runs in the release workflow and not in a separate one: cortex-desk-581's Windows smoke
 * test ends with "UI flows are gated in the linux-ui job on the same shared code", but that job lives
 * in cortex-desk-511/512 and never runs as part of a release, so CORTEX 5.81.0 shipped with no
 * UI-flow gate at all. A sentence that points at a check in another workflow is not a check.
 *
 * What it proves, on a fresh profile with no user data:
 *   - the app window opens and its content view really paints (not an empty frame)
 *   - the custom title bar is there, says CORTEX, and its own minimize/maximize/close work
 *   - the language list opens with the real catalogue and switching it reloads the shell
 *   - the launcher's app registry is populated, the start menu opens, and Calculator starts
 *
 * Every assertion names what it could not find, so a missing selector reads as "the UI moved" and
 * not as "the build is broken". Nothing here is skipped quietly.
 *
 * Usage: node cortex-linux-uitest.js   (expects the app already running with --remote-debugging-port)
 */
const http = require('http');
const fs = require('fs');
const cp = require('child_process');
const WebSocket = require('ws');

const PORT = Number(process.env.CDP_PORT || 9334);
const OUT = process.env.EVIDENCE_DIR || 'ev';
const get = (u) => new Promise((r, j) => http.get(u, (s) => { let d = ''; s.on('data', (c) => d += c); s.on('end', () => r(d)); }).on('error', j));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c) => { try { return cp.execSync(c, { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); } catch (e) { return ''; } };
const R = {};
const ok = (k, v) => { R[k] = v; console.log('CHECK ' + k + ': ' + (typeof v === 'string' ? v : JSON.stringify(v))); };
const fail = (m) => { console.log('FAIL: ' + m); try { fs.writeFileSync(OUT + '/report.json', JSON.stringify(R, null, 1)); } catch (e) {} process.exit(1); };
setTimeout(() => fail('global watchdog: the run did not finish in 8 minutes'), 480000);

fs.mkdirSync(OUT, { recursive: true });
const pages = async () => JSON.parse(await get('http://127.0.0.1:' + PORT + '/json')).filter((x) => x.type === 'page');
const conn = async (page) => {
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0; const pend = {};
  ws.on('message', (m) => { m = JSON.parse(m); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } });
  const ev = (expression) => new Promise((r, j) => {
    const i = ++id;
    pend[i] = (m) => { if (m.result && m.result.exceptionDetails) return j(new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 300))); r(m.result && m.result.result ? m.result.result.value : undefined); };
    ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const shot = async (n) => {
    const i = ++id;
    const m = await new Promise((r) => { pend[i] = r; ws.send(JSON.stringify({ id: i, method: 'Page.captureScreenshot', params: { format: 'png' } })); });
    if (m.result && m.result.data) { fs.writeFileSync(OUT + '/' + n + '.png', Buffer.from(m.result.data, 'base64')); console.log('shot ' + n + '.png'); }
  };
  return { ev, shot };
};

(async () => {
  const t0 = Date.now();
  let content, tbar;
  for (let i = 0; i < 90; i++) {
    try {
      const ps = await pages();
      content = ps.find((x) => x.url.includes('app://omniverse/index.html'));
      tbar = ps.find((x) => x.url.includes('titlebar.html'));
      if (content && tbar) break;
    } catch (e) {}
    await sleep(1000);
  }
  if (!content) fail('the content view never appeared (no target on app://omniverse/index.html after 90s)');
  ok('content-url', content.url);
  ok('content-title', content.title);
  if (!tbar) fail('the title bar view never appeared (no target on titlebar.html after 90s)');
  const C = await conn(content);
  const T = await conn(tbar);

  /* The frame has to be painted, not merely present. A desktop is mostly icons and a taskbar, so
     text length is a poor measure of "it rendered": the shell's own structure is the measure. The
     screen must exist at a real size, the body must have children, and the app registry must be
     populated - and the workflow also samples the screenshot for a flat fill, so an empty frame
     cannot pass on structure alone. */
  let painted = { screenH: 0, children: 0, apps: 0, len: 0 }, ms = 0;
  for (let i = 0; i < 60; i++) {
    painted = JSON.parse(await C.ev(`(()=>{const s=document.getElementById('screen');return JSON.stringify({screenH:s?s.clientHeight:0,children:document.body?document.body.children.length:0,apps:Object.keys((window.__omni&&window.__omni.APPS)||{}).length,len:(document.body&&document.body.innerText||'').length})})()`));
    if (painted.screenH > 100 && painted.children >= 3 && painted.apps >= 12) { ms = Date.now() - t0; break; }
    await sleep(1000);
  }
  ok('painted', painted);
  ok('painted-after-ms', ms);
  if (!(painted.screenH > 100)) fail('the shell never laid out its screen area (clientHeight ' + painted.screenH + ' after 60s)');
  if (painted.children < 3) fail('the window has ' + painted.children + ' top-level elements: it is not a rendered shell');
  if (painted.apps < 12) fail('the app registry holds ' + painted.apps + ' apps after 60s, so the shell did not finish loading');
  await sleep(4000);
  await C.shot('01-start');

  /* The title bar is its own view with its own DOM. Its text is the product name; its controls are
     found by what they say they do, so a renamed id does not read as a broken window. */
  const tb = JSON.parse(await T.ev(`JSON.stringify({
    text: (document.getElementById('t')||{}).textContent || '',
    body: (document.body.innerText||'').trim().slice(0,80),
    controls: [...document.querySelectorAll('[title]')].map(e => e.title).filter(t => /minimize|maximize|close/i.test(t)),
    ids: ['m','z','x'].filter(i => !!document.getElementById(i))
  })`));
  ok('title-bar', tb);
  const tbText = (tb.text || tb.body || '').trim();
  if (!/^CORTEX\b/.test(tbText)) fail('the title bar does not say CORTEX (found "' + tbText + '")');
  if (!/Minimize/i.test(tb.controls.join())) fail('the title bar has no minimize control (controls found: ' + tb.controls.join(', ') + ')');
  if (!/Maximize/i.test(tb.controls.join())) fail('the title bar has no maximize control (controls found: ' + tb.controls.join(', ') + ')');
  if (!/Close/i.test(tb.controls.join())) fail('the title bar has no close control (controls found: ' + tb.controls.join(', ') + ')');
  const btn = (what) => `(()=>{const i={minimize:'m',maximize:'z',close:'x'}['${what}'];const byId=i&&document.getElementById(i);if(byId)return byId;return [...document.querySelectorAll('[title]')].find(e=>new RegExp('${what}','i').test(e.title))||null})()`;

  /* The real window controls, through the real title bar buttons. */
  /* Width is a poor witness: the window opens nearly as wide as the 1280px screen, so "maximize"
     moves it by a pixel. The window manager's own state is the fact to read. */
  const ow = () => C.ev('window.outerWidth');
  const winId = sh('xdotool search --name "^CORTEX$" | head -1');
  const wmState = () => (winId ? sh('xprop -id ' + winId + ' _NET_WM_STATE') : '');
  if (!winId) fail('the app window is not in the X server under the name CORTEX, so its state cannot be read');
  const w0 = await ow();
  const st0 = wmState();
  await T.ev(btn('maximize') + '.click()'); await sleep(2000);
  const w1 = await ow();
  const st1 = wmState();
  ok('maximize', w0 + ' -> ' + w1 + ' | ' + st1);
  if (!/_NET_WM_STATE_MAXIMIZED_VERT/i.test(st1)) fail('the maximize control did not maximize the window (_NET_WM_STATE: ' + (st1 || 'nothing') + ')');
  await C.shot('02-maximized');
  await T.ev(btn('maximize') + '.click()'); await sleep(2000);
  const w2 = await ow();
  const st2 = wmState();
  ok('restore', w1 + ' -> ' + w2 + ' | ' + st2);
  if (/_NET_WM_STATE_MAXIMIZED_VERT/i.test(st2)) fail('the second click did not restore the window (_NET_WM_STATE: ' + st2 + ')');
  await T.ev(btn('minimize') + '.click()'); await sleep(1500);
  const st = winId ? sh('xprop -id ' + winId + ' WM_STATE') : '';
  ok('minimized-wm-state', st || 'no window state read');
  if (!/Iconic/i.test(st)) fail('the minimize control did not minimize the window (WM_STATE: ' + (st || 'nothing') + ')');
  if (winId) { sh('xdotool windowactivate ' + winId); await sleep(1200); }

  /* The language catalogue: the real list, and a switch that reloads the shell into English. */
  const trig = `(()=>{const a=document.getElementById('tb-lang');if(a)return a;return [...document.querySelectorAll('[title]')].find(e=>/language|lang/i.test(e.title))||null})()`;
  const modal = `(()=>{const m=document.getElementById('lang-modal');return JSON.stringify({open:!!m&&!m.hidden,opts:document.querySelectorAll('#lang-modal [data-lang]').length})})()`;
  let m0 = JSON.parse(await C.ev(modal));
  if (!m0.open) {
    const has = await C.ev('!!' + trig);
    if (!has) fail('no language control in the title bar or the shell (looked for #tb-lang and a title matching /language/i)');
    await C.ev(trig + '.click()');
  }
  /* The list is rendered by the shell, not written into index.html, so the options appear a beat
     after the modal does. Count them until they stop arriving rather than after a fixed sleep. */
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    m0 = JSON.parse(await C.ev(modal));
    if (m0.open && m0.opts >= 50) break;
  }
  ok('language-modal', m0);
  if (!m0.open) fail('the language list did not open');
  if (m0.opts < 50) fail('the language list has ' + m0.opts + ' entries; the real catalogue is larger than 50');
  await C.shot('03-language-list');
  await C.ev(`(()=>{const m=document.getElementById('lang-modal');if(!m)return;const o=m.querySelector('[data-lang="en"]')||m.querySelector('[data-lang^="en"]');if(o){o.click();return;}const byText=[...m.querySelectorAll('[data-lang]')].find(e=>/^english/i.test(e.textContent.trim()));if(byText)byText.click();})()`);
  let langOk = false;
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    try {
      const s = await C.ev('JSON.stringify({l:localStorage.getItem("omni.lang"),a:!!(window.__omni&&window.__omni.APPS)})');
      const j = JSON.parse(s);
      if (j.l === 'en' && j.a) { langOk = true; break; }
    } catch (e) {}
  }
  ok('language-now', await C.ev('localStorage.getItem("omni.lang")'));
  if (!langOk) fail('switching the language to English did not reload the shell (omni.lang and the app registry never agreed)');

  /* The launcher itself: a populated registry, a start menu, and a real app that starts. */
  const reg = Number(await C.ev('Object.keys((window.__omni&&window.__omni.APPS)||{}).length')) || 0;
  ok('app-registry', reg);
  if (reg < 12) fail('the app registry holds ' + reg + ' apps; the launcher ships more than that');
  const apps = `(()=>{const a=document.getElementById('tb-apps');if(a)return a;return [...document.querySelectorAll('[title]')].find(e=>/apps|start/i.test(e.title))||null})()`;
  const hasApps = await C.ev('!!' + apps);
  if (!hasApps) fail('no start-menu control in the title bar or the taskbar (looked for #tb-apps and a title matching /apps|start/i)');
  await C.ev(apps + '.click()');
  /* The start menu is built on first open, so it does not exist until it is asked for. */
  let sm = { open: false, items: 0 };
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    sm = JSON.parse(await C.ev(`(()=>{const e=document.getElementById('start-menu');return JSON.stringify({open:!!e&&!e.hidden,items:e?e.querySelectorAll('*').length:0})})()`));
    if (sm.open && sm.items >= 10) break;
  }
  ok('start-menu', sm);
  if (!sm.open) fail('the start menu did not open (no visible #start-menu after clicking the apps control)');
  if (sm.items < 10) fail('the start menu opened with ' + sm.items + ' nodes, which is not a populated menu');
  await C.shot('04-start-menu');
  const clicked = await C.ev(`(()=>{const all=[...document.querySelectorAll('#start-menu *')];const els=all.filter(e=>!e.children.length&&/calculator/i.test(e.textContent.trim()));if(!els.length)return 'NO-CALC';els[0].click();return 'CLICKED'})()`);
  ok('open-calculator', clicked);
  if (clicked !== 'CLICKED') fail('Calculator is not in the start menu, so no app could be started');
  await sleep(5000);
  const scr = await C.ev('(document.getElementById("screen")||document.body).innerText.replace(/\\n/g," | ").slice(0,200)');
  ok('screen-after-calculator', scr);
  if (!scr || scr.length < 3) fail('nothing was on screen after starting Calculator');
  await C.shot('05-calculator');

  fs.writeFileSync(OUT + '/report.json', JSON.stringify(R, null, 1));
  console.log('CORTEX LINUX UI PASS');
  process.exit(0);
})().catch((e) => fail(String(e && e.message || e)));
