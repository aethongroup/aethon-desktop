#!/usr/bin/env node
/* system-video.mjs - ten screens, one system: before and during transfer, as phone video.
 * usage: node ferry/tools/release/looks/system-video.mjs --state before [--only 01,02] [--out DIR]
 * Measures too: at 360 and 390 nothing may cross the edge, nothing may scroll sideways, the page may not scroll.
 */
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const STATE = arg('state', 'before');
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const OUT = arg('out', `/downloads/system/${STATE}`);
const PORT = 9347, FRAMES = 24, W = 360, H = 800;

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox',
  '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--user-data-dir=/tmp/cprof-sys', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let list = null;
for (let i = 0; i < 80; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (list && list.length) break; } catch (e) {} await sleep(250); }
if (!list || !list.length) { console.error('no chrome'); process.exit(2); }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const send = (m, p = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
await new Promise(r => ws.addEventListener('open', r));
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });
const metrics = (w) => send('Emulation.setDeviceMetricsOverride', { width: w, height: H, deviceScaleFactor: 2, mobile: true });

const base = 'file://' + resolve(HERE, 'system.html');
const ids = ONLY.length ? ONLY : ['01','02','03','04','05','06','07','08','09','10'];
const report = [];

const geo = {};
for (const w of [360, 390]) {
  await metrics(w);
  for (const c of ids) {
    for (const st of ['before', 'during', 'sending']) {
      await send('Page.navigate', { url: `${base}?concept=${c}&state=${st}` }); await sleep(300);
      const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
        const de = document.documentElement, bad = [];
        document.querySelectorAll('.phone *').forEach(el => {
          const b = el.getBoundingClientRect();
          if (b.width > 1 && (b.right > innerWidth + 0.6 || b.left < -0.6)) bad.push((el.className || el.tagName) + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
        });
        const wOf = (fam) => { const s = document.createElement('span');
          s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:15px ' + fam;
          s.textContent = '192.168.1.42'; document.body.appendChild(s);
          const v = s.getBoundingClientRect().width; s.remove(); return +v.toFixed(1); };
        return { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight, clientH: de.clientHeight,
                 overflow: bad.slice(0, 4), fonts: { sans: wOf("'Nimbus Sans'"), mono: wOf("'Nimbus Mono PS'") } }; })()` });
      const k = `${c}-${st}`; geo[k] = geo[k] || {}; geo[k][w] = r.result.value;
    }
  }
}
writeFileSync('/tmp/system-geometry.json', JSON.stringify(geo, null, 2));
for (const k of Object.keys(geo)) {
  const g = geo[k];
  const ok = [360, 390].every(w => g[w].scrollW <= w && g[w].clientW === w && g[w].scrollH <= H + 1 && g[w].overflow.length === 0);
  console.log(`${k}  ${ok ? 'fits' : 'OVERFLOW'}  360:${g[360].scrollW}/${g[360].overflow.length}  390:${g[390].scrollW}/${g[390].overflow.length}` +
    (ok ? '' : '  ' + JSON.stringify([g[360].overflow, g[390].overflow])));
}
console.log('font widths (same string, 15px):', JSON.stringify(geo[`${ids[0]}-before`][360].fonts));

mkdirSync(OUT, { recursive: true });
for (const c of ids) {
  await metrics(W);
  await send('Page.navigate', { url: `${base}?concept=${c}&state=${STATE}` });
  await sleep(650);
  const dir = `/tmp/sysframes/${STATE}-${c}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  for (let f = 0; f < FRAMES; f++) {
    if (STATE !== 'before') {
      const p = STATE === 'during' ? 0.12 + (f / (FRAMES - 1)) * 0.76 : 0;
      await send('Runtime.evaluate', { expression: `window.setProgress(${p}); 1` });
    }
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    writeFileSync(`${dir}/frame-${String(f).padStart(3, '0')}.jpg`, Buffer.from(shot.data, 'base64'));
    await sleep(100);
  }
  const secs = (Date.now() - t0) / 1000;
  const fps = Math.max(6, Math.min(16, FRAMES / secs));
  const file = `${OUT}/FERRY-${STATE}-${c}.mp4`;
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps.toFixed(2), '-i', `${dir}/frame-%03d.jpg`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-vf', 'scale=720:1600', file], { encoding: 'utf8' });
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames',
    '-of', 'default=nw=1', file], { encoding: 'utf8' });
  report.push({ concept: c, state: STATE, file, secs: +secs.toFixed(1), ffmpeg: ff.status, probe: (probe.stdout || '').trim().replace(/\n/g, ' '), geometry: geo[`${c}-${STATE}`] });
  console.log(`${STATE} ${c}: ${file} (${FRAMES}f / ${secs.toFixed(1)}s, ffmpeg ${ff.status})`);
}
writeFileSync(`${OUT}/index.json`, JSON.stringify(report, null, 2));
ws.close(); chrome.kill();
process.exit(0);
