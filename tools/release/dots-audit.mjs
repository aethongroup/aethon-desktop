// Reads the window dots in a running build and checks the two faults CORTEX found, in the app
// itself rather than in the source: the dots must sit on the physical LEFT with close outermost in
// every language, and they must stay 12x12 however wide the window gets.
//
// Usage: PORT=9352 node dots-audit.mjs <evidence-dir>
import http from 'node:http';
import fs from 'node:fs';
import cp from 'node:child_process';
import WebSocket from 'ws';

const PORT = process.env.PORT || '9352';
const OUT = process.argv[2] || 'ev';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => http.get(u, (s) => { let d = ''; s.on('data', (c) => d += c); s.on('end', () => res(d)); }).on('error', rej));

const conn = async (u) => {
  const ws = new WebSocket(u);
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0; const pend = {};
  ws.on('message', (m) => { m = JSON.parse(m); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
  return { ev, send, close: () => { try { ws.close(); } catch {} } };
};

const GEOM = `JSON.stringify((function(){
  var o={dir:document.documentElement.dir||'ltr',vw:innerWidth,vh:innerHeight,sx:window.screenX,sy:window.screenY,dots:[]};
  ['c','m','x'].forEach(function(id){var e=document.getElementById(id);if(!e)return;var r=e.getBoundingClientRect();
    o.dots.push({id:id,x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),label:e.getAttribute('aria-label')||''})});
  var g=document.getElementById('dots');if(g){var gr=g.getBoundingClientRect();o.group={x:Math.round(gr.left),y:Math.round(gr.top),w:Math.round(gr.width),h:Math.round(gr.height)}}
  var b=document.getElementById('bar');if(b){var br=b.getBoundingClientRect();o.bar={x:Math.round(br.left),w:Math.round(br.width),dir:getComputedStyle(b).direction}}
  return o})())`;

const shot = (name) => {
  try { cp.execSync('import -window root ' + OUT + '/' + name + '.png', { stdio: 'ignore' }); return true; }
  catch (e) { console.log('shot failed for ' + name + ': ' + e.message); return false; }
};

const check = (label, g, bad) => {
  const rows = [];
  const line = (ok, msg) => { rows.push((ok ? 'PASS' : 'FAIL') + ' | ' + label + ' | ' + msg); if (!ok) bad.push(label + ': ' + msg); };
  if (!g) { bad.push(label + ': the title bar page did not answer'); return rows; }
  line(g.dots.length === 3, 'three dots found: ' + g.dots.map((d) => d.id).join(','));
  if (g.dots.length === 3) {
    const c = g.dots[0], m = g.dots[1], x = g.dots[2];
    line(c.id === 'c' && c.x < m.x && m.x < x.x, 'close is physically leftmost: x=' + c.x + ',' + m.x + ',' + x.x);
    const sizes = g.dots.map((d) => d.w + 'x' + d.h).join(' ');
    line(g.dots.every((d) => d.w >= 11 && d.w <= 13 && d.h >= 11 && d.h <= 13), 'every dot is 12x12, got ' + sizes);
    // The group box starts at 0 because its 12px inset lives inside it as padding; the dot is what
    // a person sees, so measure the first dot. The half-bar check below is the RTL guard.
    line(c.x >= 8 && c.x <= 20, 'the first dot sits 12px from the physical left edge, x=' + c.x + 'px');
    line(g.group.x + g.group.w <= g.bar.w / 2, 'the group sits in the left half of the ' + g.bar.w + 'px bar');
    const gaps = [m.x - (c.x + c.w), x.x - (m.x + m.w)];
    line(gaps.every((v) => v >= 6 && v <= 10), 'gap between dots is 8px, got ' + gaps.join(' and '));
  }
  return rows;
};

const resize = (w, h) => {
  try { cp.execSync('wmctrl -r :ACTIVE: -e 0,0,0,' + w + ',' + h); } catch (e) { console.log('wmctrl resize failed: ' + e.message); }
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let app = null, bar = null;
  for (let i = 0; i < 200; i++) {
    try {
      const l = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json'));
      const pages = l.filter((t) => t.type === 'page');
      if (!bar) bar = pages.find((t) => t.url.indexOf('titlebar.html') >= 0);
      if (!app) app = pages.find((t) => t.url.indexOf('titlebar.html') < 0);
      if (app && bar) break;
    } catch {}
    await sleep(250);
  }
  if (!app) { console.log('FAIL: no app page on the debugging port, so nothing was measured'); process.exit(1); }
  if (!bar) { console.log('FAIL: no title bar page on the debugging port, so the dots were not found'); process.exit(1); }
  const A = await conn(app.webSocketDebuggerUrl), B = await conn(bar.webSocketDebuggerUrl);
  const bad = [], all = [];

  const measure = async (label, screenshot) => {
    const g = JSON.parse(await B.ev(GEOM));
    all.push(...check(label, g, bad));
    console.log(label + ' geometry: ' + JSON.stringify(g));
    if (screenshot && shot(screenshot)) console.log(label + ' screenshot: ' + OUT + '/' + screenshot + '.png');
    return g;
  };

  const g1 = await measure('english-as-opened', 'dots-english');
  resize(1280, 800);
  await sleep(1500);
  const g2 = await measure('english-1280-wide', 'dots-english-1280');
  await A.ev("localStorage.setItem('sx-lang','ar'); location.reload(); true");
  await sleep(4000);
  const dir = await A.ev('document.documentElement.dir');
  console.log('app direction after switching to Arabic: ' + dir);
  if (String(dir).toLowerCase() !== 'rtl') { bad.push('arabic: the app did not switch to RTL, dir=' + dir + ', so the Arabic check did not test anything'); }
  const g3 = await measure('arabic-1280-wide', 'dots-arabic-1280');
  resize(1000, 760);
  await sleep(1500);
  const g4 = await measure('arabic-narrow', 'dots-arabic');

  fs.writeFileSync(OUT + '/dots-report.json', JSON.stringify({ english: g1, english1280: g2, arabic1280: g3, arabicNarrow: g4, dir, rows: all, bad }, null, 1));
  fs.writeFileSync(OUT + '/dots-report.txt', all.join('\n') + '\n');
  console.log(all.join('\n'));
  A.close(); B.close();
  if (bad.length) { console.log('DOTS FAIL: ' + bad.join(' | ')); process.exit(1); }
  console.log('DOTS PASS: close first, on the physical left, 12x12, in English and Arabic, narrow and 1280 wide');
  process.exit(0);
})().catch((e) => { console.log('DOTS FAIL: ' + (e && e.message ? e.message : e)); process.exit(1); });
