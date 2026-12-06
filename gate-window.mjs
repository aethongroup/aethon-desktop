// Real-window gate for the packaged app.
//   node gate-window.mjs dots  <exe> <platform>              three dots at the left, each one does its job
//   node gate-window.mjs flash <exe> <platform> <key> <val>  first frames on a cold open with a saved theme
// It drives the app that is actually on screen over the DevTools protocol: reads the window bar the
// app built, clicks the real buttons, and then asks the window manager what the window did.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [, , mode, exe, platform, arg1, arg2] = process.argv;
const PORT = 9223;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fails = [];
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails.push(msg); };

async function pageTarget() {
  for (let i = 0; i < 200; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json`);
      const j = await r.json();
      const p = j.find(t => t.type === 'page');
      if (p && p.webSocketDebuggerUrl) return p;
    } catch (e) { /* not listening yet */ }
    await sleep(150);
  }
  throw new Error('no DevTools page target appeared');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 0; this.pending = new Map(); this.frames = []; this.frameCount = 0;
    this.ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method === 'Page.screencastFrame') {
        this.frameCount++;
        this.frames.push({ ts: (m.params.metadata || {}).timestamp, data: m.params.data });
        this.send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
      }
    });
  }
  ready() { return new Promise((res, rej) => { this.ws.addEventListener('open', () => res()); this.ws.addEventListener('error', () => rej(new Error('devtools websocket failed'))) }) }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })) });
  }
  async js(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('page script threw: ' + JSON.stringify((r.exceptionDetails.exception || {}).description || r.exceptionDetails));
    return r.result.value;
  }
  close() { try { this.ws.close() } catch (e) {} }
}

async function open() {
  const proc = spawn(exe, [`--remote-debugging-port=${PORT}`, '--no-sandbox'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const st = { proc, exited: false };
  proc.on('exit', () => { st.exited = true });
  proc.stdout.on('data', () => {}); proc.stderr.on('data', () => {});
  const t = await pageTarget();
  const cdp = new CDP(t.webSocketDebuggerUrl);
  await cdp.ready();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  st.cdp = cdp; st.target = t;
  return st;
}

import { execFileSync } from 'node:child_process';

// The window manager's own answer, not a guess from page geometry: Electron does not implement
// Browser.getWindowForTarget, and a page that happens to fill a small screen is not "maximized".
function osState(st) {
  try {
    if (process.platform === 'win32') {
      const ps = [
        "$p = Get-Process EON -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1",
        "if (-not $p) { 'nowindow'; exit }",
        "Add-Type -Name U -Namespace G -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool IsZoomed(IntPtr h); [DllImport(\"user32.dll\")] public static extern bool IsIconic(IntPtr h);'",
        "if ([G.U]::IsIconic($p.MainWindowHandle)) { 'minimized' } elseif ([G.U]::IsZoomed($p.MainWindowHandle)) { 'maximized' } else { 'normal' }"
      ].join('; ');
      const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 20000 });
      return out.trim().split(/\r?\n/).pop();
    }
    if (process.platform === 'linux') {
      let ids = execFileSync('bash', ['-lc', `xdotool search --pid ${st.proc.pid} 2>/dev/null`], { encoding: 'utf8', timeout: 20000 }).trim();
      if (!ids) ids = execFileSync('bash', ['-lc', `xdotool search --name EON 2>/dev/null`], { encoding: 'utf8', timeout: 20000 }).trim();
      if (!ids) return 'nowindow';
      let sawMax = false, sawIconic = false;
      for (const id of ids.split(/\s+/).filter(Boolean)) {
        const props = execFileSync('bash', ['-lc', `xprop -id ${id} _NET_WM_STATE WM_STATE 2>/dev/null`], { encoding: 'utf8', timeout: 20000 });
        if (/Iconic State/.test(props)) sawIconic = true;
        if (/_NET_WM_STATE_MAXIMIZED_(VERT|HORZ)/.test(props)) sawMax = true;
      }
      if (sawIconic) return 'minimized';
      if (sawMax) return 'maximized';
      return 'normal';
    }
    if (process.platform === 'darwin') {
      const out = execFileSync('bash', ['-lc', `osascript -e 'tell application "System Events" to tell process "EON" to get value of attribute "AXMinimized" of window 1' 2>/dev/null`], { encoding: 'utf8', timeout: 20000 }).trim();
      return out === 'true' ? 'minimized' : (out === 'false' ? 'normal' : 'unknown');
    }
  } catch (e) {
    return 'probe-failed';
  }
  return 'unknown';
}

async function stateOf(st) {
  const out = { os: osState(st), dom: null };
  try {
    out.dom = await st.cdp.js('({vis:document.visibilityState,w:outerWidth,h:outerHeight,aw:screen.availWidth,ah:screen.availHeight})');
  } catch (e) { out.dom = null; }
  return out;
}

function verdict(s) {
  if (s.os === 'minimized' || s.os === 'maximized') return s.os;
  // A page that reports itself hidden in a window the window manager still calls normal is a
  // minimised window whose window manager does not publish the state; say so rather than guess.
  if (s.os === 'normal' && s.dom && s.dom.vis === 'hidden') return 'minimized';
  if (s.os && s.os !== 'probe-failed' && s.os !== 'unknown' && s.os !== 'nowindow') return s.os;
  return 'unknown';
}

function resizeWin(st, w, h) {
  if (process.platform !== 'win32') return 'skipped';
  const ps = [
    "$p = Get-Process EON -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1",
    "if (-not $p) { 'nowindow'; exit }",
    "Add-Type -Name S -Namespace G -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);'",
    "[G.S]::SetWindowPos($p.MainWindowHandle, [IntPtr]::Zero, 60, 40, " + w + ", " + h + ", 0x0040) | Out-Null",
    "'resized'"
  ].join('; ');
  try { return execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 20000 }).trim().split(/\r?\n/).pop(); }
  catch (e) { return 'probe-failed'; }
}

async function click(cdp, x, y) {
  const base = { x, y, button: 'left', clickCount: 1, buttons: 1 };
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
  await sleep(90);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base });
  await sleep(70);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base });
}

const DOTS = `(()=>{const bs=[...document.querySelectorAll('#eonTb .eon-dots .eon-dot')];
 return {bar: !!document.getElementById('eonTb'), cls: (document.getElementById('eonTb')||{}).className||'',
  count: bs.length, items: bs.map(b=>{const r=b.getBoundingClientRect();const s=getComputedStyle(b);
   return {id:b.id, title:b.getAttribute('title'), x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height),
    bg:s.backgroundColor, radius:s.borderRadius}}),
  squareButtons: [...document.querySelectorAll('#eonTb > button')].length,
  brand: (()=>{const t=document.querySelector('#eonTb .t'); const ic=document.querySelector('#eonTb .t img'); const tx=document.querySelector('#eonTb .t span');
   const rect=e=>{if(!e) return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width)}};
   return {box:rect(t), icon:rect(ic), text:rect(tx)}})(),
  viewport: {w: innerWidth, h: innerHeight, dpr: devicePixelRatio}}})()`;

async function dotsMode() {
  const isMac = platform === 'mac';
  // --- launch one: the bar itself, the colours, maximize and restore, and close
  let a = await open();
  await sleep(3500);
  const info = await a.cdp.js(DOTS);
  console.log('DOM ' + JSON.stringify(info));
  try {
    const shot = await a.cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`gate-dots-${platform}.png`, Buffer.from(shot.data, 'base64'));
    console.log(`SHOT gate-dots-${platform}.png`);
  } catch (e) { console.log('SHOT failed: ' + e.message) }
  ok(info.bar, 'the app draws its own window bar');
  if (isMac) {
    ok(info.count === 0, `mac draws no dots of its own (found ${info.count})`);
    ok(info.squareButtons === 0, `mac draws no window buttons of its own (found ${info.squareButtons})`);
    ok(/mac/.test(info.cls), `the bar is in its mac mode (class "${info.cls}")`);
    const bx = info.brand && info.brand.icon ? info.brand.icon.x : (info.brand && info.brand.box ? info.brand.box.x : 0);
    ok(bx >= 70, `the brand sits clear of the native traffic lights (icon x=${bx})`);
  } else {
    ok(info.count === 3, `exactly three dots (found ${info.count})`);
    ok(info.squareButtons === 0, `no leftover square window buttons (found ${info.squareButtons})`);
    const d = info.items;
    const want = [{ rgb: [255, 95, 87], name: 'red', id: 'tbc' }, { rgb: [254, 188, 46], name: 'yellow', id: 'tbm' }, { rgb: [40, 200, 64], name: 'green', id: 'tbx' }];
    for (let i = 0; i < d.length && i < 3; i++) {
      const m = (d[i].bg.match(/[\d.]+/g) || []).map(Number);
      ok(want[i].rgb.every((v, k) => Math.abs(m[k] - v) <= 14), `dot ${i + 1} is ${want[i].name} (${d[i].bg})`);
      ok(d[i].w >= 10 && d[i].w <= 15 && d[i].h >= 10 && d[i].h <= 15, `dot ${i + 1} is a small dot ${d[i].w}x${d[i].h}`);
      ok(/50%/.test(d[i].radius) || parseFloat(d[i].radius) >= 5, `dot ${i + 1} is round (radius ${d[i].radius})`);
      ok(d[i].x >= 8 && d[i].x <= 70, `dot ${i + 1} sits at the left edge (x=${d[i].x})`);
      ok(d[i].y >= 6 && d[i].y <= 26, `dot ${i + 1} sits in the bar (y=${d[i].y})`);
      ok(d[i].id === want[i].id, `dot ${i + 1} is the ${want[i].name} control (id ${d[i].id})`);
    }
    ok(!!info.brand && info.brand.icon && info.brand.icon.x > d[d.length - 1].x + 30, `the brand sits to the right of the dots (icon x=${info.brand && info.brand.icon && info.brand.icon.x})`);
    const before = await stateOf(a);
    console.log('STATE before ' + JSON.stringify(before));
    ok(verdict(before) === 'normal', `the window starts normal (${verdict(before)}, dom ${JSON.stringify(before.dom)})`);
    const g = d[2];
    // A window that already fills a small runner screen cannot show a maximise: give it a normal
    // user-sized window first, so the green dot has something to maximise.
    const rs = resizeWin(a, 800, 600);
    console.log('RESIZE ' + rs);
    await sleep(1200);
    const sized = await stateOf(a);
    console.log('STATE after resize ' + JSON.stringify(sized));
    await click(a.cdp, g.x + g.w / 2, g.y + g.h / 2); await sleep(1800);
    const max = await stateOf(a);
    console.log('STATE after green ' + JSON.stringify(max));
    ok(verdict(max) === 'maximized', `the green dot maximized the window (${verdict(max)}, dom ${JSON.stringify(max.dom)})`);
    await click(a.cdp, g.x + g.w / 2, g.y + g.h / 2); await sleep(1800);
    const rest = await stateOf(a);
    console.log('STATE after green again ' + JSON.stringify(rest));
    ok(verdict(rest) === 'normal', `the green dot restored the window (${verdict(rest)}, dom ${JSON.stringify(rest.dom)})`);
    const r = d[0];
    await click(a.cdp, r.x + r.w / 2, r.y + r.h / 2);
    for (let i = 0; i < 75 && !a.exited; i++) await sleep(200);
    ok(a.exited, `the red dot closed the app (process exited: ${a.exited})`);
  }
  a.cdp.close();
  if (!a.exited) { try { a.proc.kill() } catch (e) {} }
  if (isMac) return;

  // --- launch two: the yellow dot minimizes
  await sleep(2500);
  const b = await open();
  await sleep(3500);
  const i2 = await b.cdp.js(DOTS);
  const y = i2.items[1];
  ok(!!y, 'the yellow dot is there on the second cold open');
  if (y) {
    await click(b.cdp, y.x + y.w / 2, y.y + y.h / 2); await sleep(2500);
    const min = await stateOf(b);
    console.log('STATE after yellow ' + JSON.stringify(min));
    ok(verdict(min) === 'minimized', `the yellow dot minimized the window (${verdict(min)}, dom ${JSON.stringify(min.dom)})`);
  }
  b.cdp.close();
  try { b.proc.kill() } catch (e) {}
}

async function flashMode() {
  const key = arg1, value = arg2;
  const set = await open();
  await sleep(2500);
  const rb = await set.cdp.js(`(()=>{var s={};try{s=JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}')||{}}catch(e){}
   if(typeof s!=='object'||s===null||Array.isArray(s))s={};
   s.theme=${JSON.stringify(value)};localStorage.setItem(${JSON.stringify(key)},JSON.stringify(s));
   return localStorage.getItem(${JSON.stringify(key)})})()`);
  console.log('SAVED ' + key + ' = ' + rb);
  ok(rb && rb.indexOf(value) !== -1, `the theme is saved before the cold open (${key}=${rb})`);
  set.cdp.close();
  await new Promise(res => { set.proc.on('exit', res); try { set.proc.kill() } catch (e) {} setTimeout(res, 8000) });
  await sleep(3000);

  const t0 = Date.now();
  const st = await open();
  const attached = Date.now() - t0;
  await st.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1, maxWidth: 1600, maxHeight: 1000 });
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) await sleep(100);
  await st.cdp.send('Page.stopScreencast').catch(() => {});
  const frames = st.cdp.frames.slice(0, 80);
  console.log(`FLASH attached_after_ms=${attached} frames=${frames.length} screencast_frames=${st.cdp.frameCount}`);
  fs.mkdirSync('flash-frames', { recursive: true });
  const rows = [];
  for (let i = 0; i < frames.length; i++) {
    const buf = Buffer.from(frames[i].data, 'base64');
    fs.writeFileSync(`flash-frames/f${String(i).padStart(2, '0')}.jpg`, buf);
    rows.push({ i, bytes: buf.length, ts: frames[i].ts });
  }
  fs.writeFileSync('flash-frames/index.json', JSON.stringify({ platform, attached_ms: attached, frames: rows }, null, 1));
  console.log('FRAMES ' + rows.map(r => r.i + ':' + r.bytes).join(' '));
  ok(frames.length > 0, `the cold open produced frames to inspect (${frames.length})`);
  st.cdp.close();
  try { st.proc.kill() } catch (e) {}
}

try {
  if (mode === 'dots') await dotsMode();
  else if (mode === 'flash') await flashMode();
  else throw new Error('unknown mode ' + mode);
} catch (e) {
  console.log('FAIL ' + e.message);
  fails.push(e.message);
}
console.log(fails.length ? `GATE FAIL (${fails.length})` : 'GATE PASS');
process.exit(fails.length ? 1 : 0);
