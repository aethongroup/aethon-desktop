// Same rule, two more places: Arabic (the dots must stay physically left, nothing mirrors) and a
// 1280x720 desktop pass. Measured by clicking, and by sampling the painted pixels.
import puppeteer from 'puppeteer-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const sharp = createRequire('/tmp/cf/node_modules/')('sharp');
const BASE = process.env.BASE || 'http://localhost:8899';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const UA = 'Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const server = BASE.includes('localhost') ? spawn('python3', ['-m', 'http.server', '8899', '--directory', 'public'], { stdio: 'ignore' }) : null;
if (server) await wait(900);

async function run({ lang, w, h, mobile, shot }) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', userDataDir: '/tmp/wdrd-' + lang + w + '-' + Date.now(), args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage();
  await p.setUserAgent(mobile ? UA : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
  await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await p.setCacheEnabled(false);
  await p.evaluateOnNewDocument((l) => { localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome', '1'); sessionStorage.setItem('omni.unlocked', '1'); localStorage.setItem('aethon_splash_i', '0'); }, lang);
  await p.goto(BASE + '/?cb=' + Date.now(), { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(2600);
  const tile = await p.evaluate(() => { const el = [...document.querySelectorAll('button.app-icon')].find((e) => /Settings|الإعدادات/i.test(e.textContent || '')); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  if (!tile) { await b.close(); return { error: 'no Settings tile' }; }
  if (mobile) await p.touchscreen.tap(tile.x, tile.y);
  else { await p.mouse.click(tile.x, tile.y); }
  await wait(2600);
  const info = await p.evaluate(() => {
    const ws = [...document.querySelectorAll('.window')];
    const w = ws.find((x) => !x.classList.contains('min'));
    if (!w) return { none: true, count: ws.length };
    const wr = w.getBoundingClientRect();
    const dots = [...w.querySelectorAll('.w-dots button')].map((d) => { const r = d.getBoundingClientRect(); const cs = getComputedStyle(d); return { cls: d.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, text: (d.textContent || '').trim(), before: getComputedStyle(d, '::before').content }; });
    return { count: ws.length, dir: document.documentElement.dir, rect: [Math.round(wr.x), Math.round(wr.y), Math.round(wr.width), Math.round(wr.height)], dots, vw: innerWidth };
  });
  const px = [];
  if (info.dots) for (const d of info.dots) {
    const buf = await p.screenshot({ clip: { x: d.x + 3, y: d.y + 3, width: 6, height: 6 } });
    const { data, info: ii } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
    let r = 0, g = 0, bl = 0; const n = ii.width * ii.height;
    for (let i = 0; i < n; i++) { r += data[i * ii.channels]; g += data[i * ii.channels + 1]; bl += data[i * ii.channels + 2]; }
    px.push([Math.round(r / n), Math.round(g / n), Math.round(bl / n)]);
  }
  await p.screenshot({ path: shot });
  // click close
  const c = info.dots && info.dots[0];
  if (c) { await p.mouse.click(c.x + c.w / 2, c.y + c.h / 2); await wait(800); }
  const after = await p.evaluate(() => [...document.querySelectorAll('.window')].filter((w) => !w.classList.contains('min')).length);
  await b.close();
  return { ...info, px, afterCloseVisible: after };
}

const ar = await run({ lang: 'ar', w: 390, h: 844, mobile: true, shot: '/downloads/window/dots-ar-390.png' });
const dk = await run({ lang: 'en', w: 1280, h: 720, mobile: false, shot: '/downloads/window/dots-1280.png' });
if (server) server.kill();
const fails = [];
const report = (name, r) => {
  if (!r || r.error || !r.dots) { fails.push(`${name}: no window or no dots (${r && (r.error || 'none')})`); console.log(`${name}: FAILED ${JSON.stringify(r)}`); return; }
  console.log(`${name}: dir=${r.dir} viewport=${r.vw} window=${r.rect.join('x')} dots ${r.dots.map((d, i) => `${d.cls} ${d.w}x${d.h} @${d.x},${d.y} painted ${r.px[i].join(',')} glyph="${d.before}" text="${d.text}"`).join(' | ')} | close: visible ${r.count}->${r.afterCloseVisible}`);
  const [c, m, x] = r.dots;
  if (!(c.x < m.x && m.x < x.x)) fails.push(`${name}: dot order is not left to right`);
  if (c.x - r.rect[0] > 40) fails.push(`${name}: dots are not at the window's left edge (window ${r.rect[0]}, dot ${c.x})`);
  if (r.px[0][0] < 180 || r.px[0][1] > 140) fails.push(`${name}: close dot not painted red (${r.px[0].join(',')})`);
  if (r.px[2][1] < 140 || r.px[2][0] > 140) fails.push(`${name}: maximise dot not painted green (${r.px[2].join(',')})`);
  for (const d of r.dots) { if (d.text || d.before !== 'none') fails.push(`${name}: a dot carries a glyph`); }
  if (!(r.afterCloseVisible < r.count)) fails.push(`${name}: close did not close`);
};
report('AR 390', ar);
report('desktop 1280', dk);
if (fails.length) { console.error('FAILED:'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('rtl + desktop window dots: passed');
