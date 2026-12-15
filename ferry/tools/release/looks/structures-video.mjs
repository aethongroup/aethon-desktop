#!/usr/bin/env node
/* structures-video.mjs - ten screen structures for FERRY, before and during transfer, as phone video.
 *
 * THE RULE, written here because this is where the pictures are made:
 *
 *   A look that only changes colour is not a look, it is a repaint. These ten differ in what is on the
 *   screen and where it sits - a radar, a card stack, a ticket stub, a tile grid, an ordered plan, a
 *   terminal, one huge line, a bottom sheet, two panes, a poster - and the transfer set differs in how
 *   progress is shown: a donut, a top bar, per-file rows, a numeral, ten blocks, a throughput graph, a
 *   side column, a stepper, a hairline, a hero figure.
 *
 * What the clips are NOT: a transfer. The data is a fixture - 192.168.1.42:8080 on the phone's own
 * wifi, a 24 MB holiday-clip.mp4 going to a device called Pixel-7 at 3.2 MB/s. No bytes move, no
 * server answers, and nothing here is in the shipped page. These are structures for a person to choose
 * between, drawn from the same information the app really shows.
 *
 * usage: node ferry/tools/release/looks/structures-video.mjs --state before --only 01,02 [--out DIR]
 */
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const STATE = arg('state', 'before');
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const OUT = arg('out', '/downloads/structures');
const PORT = 9345;
const FRAMES = 28;

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox',
  '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2', '--user-data-dir=/tmp/cprof-struct', 'about:blank'], { stdio: 'ignore' });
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
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });

mkdirSync(OUT, { recursive: true });
const base = 'file://' + resolve(HERE, 'structures.html');
const out = [];
for (const look of (ONLY.length ? ONLY : ['01','02','03','04','05','06','07','08','09','10'])) {
  await send('Page.navigate', { url: `${base}?look=${look}&state=${STATE}` });
  await sleep(700);
  const dir = `/tmp/structframes/${STATE}-${look}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  for (let f = 0; f < FRAMES; f++) {
    if (STATE === 'transfer') {
      const p = 0.06 + (f / (FRAMES - 1)) * 0.84;
      await send('Runtime.evaluate', { expression: `window.setProgress(${p}); 1` });
    }
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    writeFileSync(`${dir}/frame-${String(f).padStart(3, '0')}.jpg`, Buffer.from(shot.data, 'base64'));
    await sleep(120);
  }
  const secs = (Date.now() - t0) / 1000;
  const fps = Math.max(6, Math.min(18, FRAMES / secs));
  const file = `${OUT}/FERRY-structure-${STATE}-${look}.mp4`;
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps.toFixed(2), '-i', `${dir}/frame-%03d.jpg`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-vf', 'scale=720:1600', file], { encoding: 'utf8' });
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames',
    '-of', 'default=nw=1', file], { encoding: 'utf8' });
  out.push({ look, state: STATE, file, secs: +secs.toFixed(1), ffmpeg: ff.status, probe: (probe.stdout || '').trim().replace(/\n/g, ' ') });
  console.log(`${STATE} ${look}: ${file} (${FRAMES} frames / ${secs.toFixed(1)}s, ffmpeg ${ff.status})`);
}
writeFileSync(`${OUT}/index-${STATE}.json`, JSON.stringify(out, null, 2));
ws.close(); chrome.kill();
process.exit(0);
