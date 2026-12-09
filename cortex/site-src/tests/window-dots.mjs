// Window controls, measured by clicking. His rule: three plain coloured dots top-left, red close first,
// no glyph inside them in any state. A markup check cannot see a hover glyph or a dot that a phone rule
// repainted, so every assertion here is made after a real tap.
import puppeteer from 'puppeteer-core';
import { createRequire } from 'node:module';
const sharp = createRequire('/tmp/cf/node_modules/')('sharp');
import { spawn } from 'node:child_process';
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/wdots-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
const p = await b.newPage();
await p.setUserAgent(UA);
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await p.setCacheEnabled(false);
await p.evaluateOnNewDocument(() => { localStorage.setItem('omni.lang', 'en'); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0'); });
await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
await wait(2400);
const tapTile = async (name) => {
  const t = await p.evaluate((n) => { const el = [...document.querySelectorAll('button.app-icon')].find((e) => new RegExp(n, 'i').test(e.textContent || '')); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; }, name);
  if (!t) return false;
  await p.touchscreen.tap(t.x, t.y);
  await wait(900);
  return true;
};
const state = () => p.evaluate(() => {
  const ws = [...document.querySelectorAll('.window')];
  const vis = ws.filter((w) => { const r = w.getBoundingClientRect(); return r.width > 10 && r.height > 10 && !w.classList.contains('min'); });
  const w = vis[vis.length - 1] || ws[ws.length - 1];
  if (!w) return { count: 0 };
  const r = w.getBoundingClientRect();
  const dots = [...w.querySelectorAll('.w-dots button')].map((d) => { const dr = d.getBoundingClientRect(); const cs = getComputedStyle(d); return { cls: d.className, x: Math.round(dr.x), y: Math.round(dr.y), w: Math.round(dr.width), h: Math.round(dr.height), bg: cs.backgroundColor, text: (d.textContent || '').trim(), before: getComputedStyle(d, '::before').content, after: getComputedStyle(d, '::after').content }; });
  const body = w.querySelector('.w-body');
  return { count: ws.length, visible: vis.length, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], min: w.classList.contains('min'), max: w.classList.contains('max'), dots, bodyTop: body ? Math.round(body.getBoundingClientRect().y) : null, dotBottom: dots.length ? Math.max(...dots.map((d) => d.y + d.h)) : null };
});
const tapDot = async (cls) => { const box = await p.evaluate((c) => { const d = document.querySelector('.window:not(.min) .w-dots .' + c) || document.querySelector('.w-dots .' + c); if (!d) return null; const r = d.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; }, cls); if (!box) return false; await p.touchscreen.tap(box.x, box.y); await wait(700); return true; };
const fails = [];
if (!(await tapTile('Settings'))) fails.push('could not open a window');
const opened = await state();
// the app's own inner splash covers the window for a moment; the dots are painted above the titlebar,
// so shoot after it has gone and check the pixels, not just the DOM
await wait(2200);
await p.screenshot({ path: '/downloads/window/dots-390.png' });
// painted, not merely present: the DOM can report a red dot that a sheen paints over
const px = [];
for (const d of opened.dots) {
  const buf = await p.screenshot({ clip: { x: d.x + 3, y: d.y + 3, width: 6, height: 6 } });
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < n; i++) { r += data[i * info.channels]; g += data[i * info.channels + 1]; b += data[i * info.channels + 2]; }
  px.push([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
}
const [pr, pg, pb] = px;
if (!(pr[0] > 180 && pr[1] < 140 && pr[2] < 140)) fails.push(`the close dot is not painted red (${pr.join(',')})`);
if (!(pg[0] > 180 && pg[1] > 140 && pg[2] < 130)) fails.push(`the minimise dot is not painted yellow (${pg.join(',')})`);
if (!(pb[1] > 140 && pb[0] < 140 && pb[2] < 140)) fails.push(`the maximise dot is not painted green (${pb.join(',')})`);
if (!opened.dots || opened.dots.length !== 3) fails.push(`expected 3 dots, saw ${opened.dots ? opened.dots.length : 0}`);
else {
  const [c, m, x] = opened.dots;
  if (!/w-close/.test(c.cls)) fails.push('the first dot is not close');
  if (!/w-min/.test(m.cls) || !/w-max/.test(x.cls)) fails.push('dot order is not close, minimise, maximise');
  if (!(c.x < m.x && m.x < x.x)) fails.push('dots are not laid out left to right in that order');
  if (c.x - opened.rect[0] > 40) fails.push(`dots are not at the window's left edge (window x ${opened.rect[0]}, first dot x ${c.x})`);
  if (c.y - opened.rect[1] > 40) fails.push(`dots are not at the window's top edge (window y ${opened.rect[1]}, first dot y ${c.y})`);
  for (const d of opened.dots) {
    if (d.text) fails.push(`a dot carries text "${d.text}"`);
    if (d.before !== 'none' || d.after !== 'none') fails.push(`a dot carries a pseudo-element glyph (${d.before} / ${d.after})`);
    if (d.w < 8 || d.h < 8) fails.push(`a dot is ${d.w}x${d.h}, too small to be a control`);
  }
  const rgb = (s) => (s.match(/\d+/g) || []).map(Number);
  const [r1, g1, b1] = rgb(c.bg), [r2, g2, b2] = rgb(m.bg), [r3, g3, b3] = rgb(x.bg);
  if (!(r1 > 180 && g1 < 130 && b1 < 130)) fails.push(`close dot is not red (${c.bg})`);
  if (!(r2 > 180 && g2 > 130 && b2 < 120)) fails.push(`minimise dot is not yellow (${m.bg})`);
  if (!(r3 < 120 && g3 > 140 && b3 < 120)) fails.push(`maximise dot is not green (${x.bg})`);
}
if (opened.bodyTop != null && opened.dotBottom != null && opened.bodyTop < opened.dotBottom) fails.push('the dots bleed into the content');
// close
await tapDot('w-close');
const afterClose = await state();
if (afterClose.count >= opened.count && afterClose.visible >= opened.visible) fails.push(`close did not close (windows ${opened.count}->${afterClose.count}, visible ${opened.visible}->${afterClose.visible})`);
// reopen, minimise, restore
await tapTile('Settings');
const beforeMin = await state();
await tapDot('w-min');
const afterMin = await state();
if (afterMin.visible >= beforeMin.visible) fails.push(`minimise did not hide the window (visible ${beforeMin.visible}->${afterMin.visible})`);
await tapTile('Settings');
const afterRestore = await state();
if (afterRestore.visible < 1) fails.push('nothing brought the window back after minimise');
// maximise
await tapDot('w-max');
const afterMax = await state();
const grew = afterMax.rect[2] > beforeMin.rect[2] + 20 || afterMax.rect[3] > beforeMin.rect[3] + 20 || afterMax.max !== beforeMin.max;
if (!grew) fails.push(`maximise changed nothing (${beforeMin.rect.join('x')} -> ${afterMax.rect.join('x')})`);
await b.close();
if (server) server.kill();
console.log(`dots: ${opened.dots ? opened.dots.map((d) => `${d.cls} ${d.w}x${d.h} @${d.x},${d.y} ${d.bg}`).join(' | ') : 'none'}`);
console.log(`window: ${opened.rect ? opened.rect.join('x') : '?'} | close ${opened.count}->${afterClose.count} windows (${opened.visible}->${afterClose.visible} visible) | min visible ${beforeMin.visible}->${afterMin.visible} | restore visible ${afterRestore.visible} | max ${beforeMin.rect.join('x')} -> ${afterMax.rect.join('x')} (max class ${beforeMin.max}->${afterMax.max})`);
if (fails.length) { console.error('window dots gate FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('window dots gate: passed');
