#!/usr/bin/env node
/* looks-10.mjs - ten candidate looks for FERRY's pre-transfer screen, each as a phone-sized video.
 *
 * THE RULE, written here because this is where the pictures are made:
 *
 *   A look is a set of the same variables the page already reads, and nothing else. No rule in this
 *   file changes a layout, a string or a behaviour - if a look needs a new rule to exist, it is not a
 *   look, it is a change to the product.
 *
 * These ten are candidates for a person to choose from. They are NOT in the shipped page and are not
 * meant to be: the page keeps the twenty in themes.css and the mix beside them. This file exists so
 * the sheet can be shown as video without touching what ships.
 *
 * What the frames show, and what they do not: the page is driven with ?testmode=addr&addrstate=wifi,
 * so the ring carries a fixture address (192.168.1.42:8080) instead of the no-hotspot sentence. No
 * server is running behind it and nothing is transferred. It is a photograph of a screen, not a test.
 *
 * usage: node ferry/tools/release/looks-10.mjs [--url http://127.0.0.1:8099/index.html] [--out /downloads/looks]
 */
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : d; };
const URL_BASE = arg('url', 'http://127.0.0.1:8099/index.html');
const OUT = arg('out', '/downloads/looks');
const PORT = 9341;
const MODE = arg('state', 'before');          // before | transfer
const ONLY = (arg('only', '') || '').split(',').filter(Boolean);
const FRAMES = MODE === 'transfer' ? 30 : 26;

const LOOKS = [
  { id: '01', name: 'Ink', note: 'near-black ground, one hot accent, square corners',
    css: `--bg-1:#0a0a0b;--bg-2:#101013;--bg-3:#050506;--ink:#f2f2f4;--ink-dim:#9a9aa2;--ink-faint:#6a6a72;
      --glass:rgba(255,255,255,.04);--glass-2:rgba(255,255,255,.07);--glass-line:rgba(255,255,255,.10);
      --glass-hi:rgba(255,255,255,.18);--field:rgba(255,255,255,.05);--track:rgba(255,255,255,.10);
      --accent:#ff5a3c;--accent-2:#f2f2f4;--accent-hi:#ff8266;--accent-line:rgba(255,90,60,.5);
      --accent-soft:rgba(255,90,60,.16);--focus:rgba(255,90,60,.6);--on-accent:#140604;
      --r-lg:4px;--r-md:3px;--r-sm:2px;--shadow:0 18px 40px rgba(0,0,0,.6);` },
  { id: '02', name: 'Paper', note: 'warm paper ground, ink text, deep green accent, soft corners',
    css: `--bg-1:#f4f1ea;--bg-2:#efe9de;--bg-3:#e7e0d3;--ink:#14110c;--ink-dim:#5d564a;--ink-faint:#8a8172;
      --glass:rgba(20,17,12,.035);--glass-2:rgba(20,17,12,.06);--glass-line:rgba(20,17,12,.12);
      --glass-hi:rgba(20,17,12,.18);--field:rgba(20,17,12,.04);--track:rgba(20,17,12,.10);
      --accent:#1f6f5c;--accent-2:#b4552e;--accent-hi:#2a8f77;--accent-line:rgba(31,111,92,.45);
      --accent-soft:rgba(31,111,92,.12);--focus:rgba(31,111,92,.5);--on-accent:#f6f3ec;
      --r-lg:16px;--r-md:12px;--r-sm:8px;--shadow:0 12px 28px rgba(20,17,12,.10);` },
  { id: '03', name: 'Carbon', note: 'graphite ground, mint accent, dashed ring',
    css: `--bg-1:#14161a;--bg-2:#1b1f25;--bg-3:#0d0f12;--ink:#d7dde6;--ink-dim:#8b95a3;--ink-faint:#5f6875;
      --glass:rgba(255,255,255,.045);--glass-2:rgba(255,255,255,.08);--glass-line:rgba(255,255,255,.12);
      --glass-hi:rgba(255,255,255,.2);--field:rgba(255,255,255,.05);--track:rgba(255,255,255,.1);
      --accent:#7cf0a0;--accent-2:#6ea8ff;--accent-hi:#a5f7bd;--accent-line:rgba(124,240,160,.45);
      --accent-soft:rgba(124,240,160,.14);--focus:rgba(124,240,160,.55);--on-accent:#07130b;
      --r-lg:10px;--r-md:8px;--r-sm:6px;--shadow:0 16px 34px rgba(0,0,0,.5);
      .ph-ring{border-style:dashed;border-width:1.5px}` },
  { id: '04', name: 'Steel', note: 'blue-grey gradient, cool accent, double ring',
    css: `--bg-1:#1b2430;--bg-2:#121821;--bg-3:#0a0e14;--ink:#e6eef7;--ink-dim:#94a3b5;--ink-faint:#66748a;
      --glass:rgba(255,255,255,.05);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);
      --glass-hi:rgba(255,255,255,.2);--field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
      --accent:#6ea8ff;--accent-2:#9ad0ff;--accent-hi:#a7c9ff;--accent-line:rgba(110,168,255,.5);
      --accent-soft:rgba(110,168,255,.16);--focus:rgba(110,168,255,.6);--on-accent:#06101d;
      --r-lg:18px;--r-md:14px;--r-sm:10px;--shadow:0 20px 44px rgba(0,0,0,.45);
      .ph-ring{box-shadow:0 0 0 10px rgba(110,168,255,.06) inset}` },
  { id: '05', name: 'Clay', note: 'warm clay ground, terracotta accent, chunky rounded shapes',
    css: `--bg-1:#241a16;--bg-2:#2e211b;--bg-3:#190f0c;--ink:#f0e2d8;--ink-dim:#b39a8b;--ink-faint:#7d685c;
      --glass:rgba(255,255,255,.05);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.1);
      --glass-hi:rgba(255,255,255,.18);--field:rgba(255,255,255,.06);--track:rgba(255,255,255,.1);
      --accent:#e0784f;--accent-2:#f2b27a;--accent-hi:#f0946d;--accent-line:rgba(224,120,79,.5);
      --accent-soft:rgba(224,120,79,.18);--focus:rgba(224,120,79,.6);--on-accent:#1a0e08;
      --r-lg:26px;--r-md:20px;--r-sm:14px;--shadow:0 22px 46px rgba(0,0,0,.42);
      .ph-ring{border-width:2px}
      .ph-btn{border-radius:999px!important}` },
  { id: '06', name: 'Mono', note: 'black and white only, monospace, no colour at all',
    css: `--bg-1:#000000;--bg-2:#050505;--bg-3:#000000;--ink:#e9e9e9;--ink-dim:#8f8f8f;--ink-faint:#5e5e5e;
      --glass:rgba(255,255,255,.03);--glass-2:rgba(255,255,255,.06);--glass-line:rgba(255,255,255,.14);
      --glass-hi:rgba(255,255,255,.24);--field:rgba(255,255,255,.04);--track:rgba(255,255,255,.12);
      --accent:#ffffff;--accent-2:#bdbdbd;--accent-hi:#ffffff;--accent-line:rgba(255,255,255,.5);
      --accent-soft:rgba(255,255,255,.10);--focus:rgba(255,255,255,.6);--on-accent:#000000;
      --r-lg:0px;--r-md:0px;--r-sm:0px;--shadow:none;
      .ph-here-a b,.ph-here-a i{font-family:ui-monospace,Menlo,Consolas,monospace}
      .ph-btn{border-radius:0!important;text-transform:uppercase;letter-spacing:.08em}` },
  { id: '07', name: 'Frost', note: 'light cool ground, blue accent, soft cards',
    css: `--bg-1:#eef2f7;--bg-2:#e3eaf3;--bg-3:#dbe3ee;--ink:#101720;--ink-dim:#516074;--ink-faint:#7b8798;
      --glass:rgba(255,255,255,.7);--glass-2:rgba(255,255,255,.9);--glass-line:rgba(16,23,32,.10);
      --glass-hi:rgba(16,23,32,.16);--field:rgba(255,255,255,.8);--track:rgba(16,23,32,.10);
      --accent:#2f6df6;--accent-2:#0f9f8f;--accent-hi:#5588ff;--accent-line:rgba(47,109,246,.4);
      --accent-soft:rgba(47,109,246,.12);--focus:rgba(47,109,246,.5);--on-accent:#ffffff;
      --r-lg:20px;--r-md:16px;--r-sm:12px;--shadow:0 14px 32px rgba(16,23,32,.12);` },
  { id: '08', name: 'Amber', note: 'deep brown ground, amber accent with a glow ring',
    css: `--bg-1:#1a1206;--bg-2:#241809;--bg-3:#0e0a03;--ink:#ffe9c7;--ink-dim:#c2a276;--ink-faint:#8a7350;
      --glass:rgba(255,215,160,.05);--glass-2:rgba(255,215,160,.09);--glass-line:rgba(255,215,160,.14);
      --glass-hi:rgba(255,215,160,.22);--field:rgba(255,215,160,.06);--track:rgba(255,215,160,.14);
      --accent:#f0b24a;--accent-2:#7fb069;--accent-hi:#ffcd7a;--accent-line:rgba(240,178,74,.5);
      --accent-soft:rgba(240,178,74,.18);--focus:rgba(240,178,74,.6);--on-accent:#1a1206;
      --r-lg:12px;--r-md:10px;--r-sm:8px;--shadow:0 18px 40px rgba(0,0,0,.55);
      .ph-ring{box-shadow:0 0 24px rgba(240,178,74,.18)}` },
  { id: '09', name: 'Violet', note: 'violet ground, lilac accent, soft glow',
    css: `--bg-1:#120c22;--bg-2:#1a1132;--bg-3:#08050f;--ink:#ece7ff;--ink-dim:#a99bd0;--ink-faint:#77699c;
      --glass:rgba(255,255,255,.05);--glass-2:rgba(255,255,255,.09);--glass-line:rgba(255,255,255,.12);
      --glass-hi:rgba(255,255,255,.2);--field:rgba(255,255,255,.06);--track:rgba(255,255,255,.12);
      --accent:#b48cff;--accent-2:#57d7c9;--accent-hi:#cbb0ff;--accent-line:rgba(180,140,255,.5);
      --accent-soft:rgba(180,140,255,.18);--focus:rgba(180,140,255,.6);--on-accent:#140a26;
      --r-lg:22px;--r-md:16px;--r-sm:12px;--shadow:0 22px 50px rgba(0,0,0,.5);
      .ph-ring{border-width:1px;border-color:rgba(180,140,255,.45)}` },
  { id: '10', name: 'Contrast', note: 'white ground, black everything, heavy rules',
    css: `--bg-1:#ffffff;--bg-2:#f6f6f6;--bg-3:#ededed;--ink:#000000;--ink-dim:#3d3d3d;--ink-faint:#6b6b6b;
      --glass:rgba(0,0,0,.03);--glass-2:rgba(0,0,0,.06);--glass-line:rgba(0,0,0,.55);
      --glass-hi:rgba(0,0,0,.75);--field:rgba(0,0,0,.03);--track:rgba(0,0,0,.12);
      --accent:#000000;--accent-2:#000000;--accent-hi:#222222;--accent-line:rgba(0,0,0,.7);
      --accent-soft:rgba(0,0,0,.06);--focus:rgba(0,0,0,.7);--on-accent:#ffffff;
      --r-lg:6px;--r-md:6px;--r-sm:4px;--shadow:none;
      .ph-ring{border-width:2px;border-color:#000}
      .ph-btn{border-width:2px!important}` },
];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox',
  '--disable-gpu', '--hide-scrollbars', '--user-data-dir=/tmp/cprof-looks', 'about:blank'], { stdio: 'ignore' });

let list = null;
for (let i = 0; i < 80; i++) {
  try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (list && list.length) break; } catch (e) {}
  await sleep(250);
}
if (!list || !list.length) { console.error('no chrome'); process.exit(2); }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise(r => ws.addEventListener('open', r));
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36' });

const url = MODE === 'transfer'
  ? URL_BASE + '?drag=0&lang=ar&mode=dark'
  : URL_BASE + '?drag=0&lang=ar&mode=dark&testmode=addr&addrstate=wifi';
const results = [];
for (const look of LOOKS) {
  if (ONLY.length && !ONLY.includes(look.id)) continue;
  await send('Page.navigate', { url });
  await sleep(2500);
  await send('Runtime.evaluate', { expression: `
    document.documentElement.setAttribute('data-look', '${look.id}');
    var s = document.createElement('style');
    s.id = 'look-sheet';
    s.textContent = 'html[data-look="${look.id}"]{' + ${JSON.stringify(look.css)} + '}';
    document.head.appendChild(s); 1;` });
  await sleep(900);
  // The ring carries an address rather than the no-hotspot sentence in both sets: this is the screen
  // a person sees when the phone is serving, and a look cannot be judged on an empty circle. The
  // address is a fixture - nothing answers at it - and the transfer set adds the queue on top.
  await send('Runtime.evaluate', { expression: `
    (function(){
      var app = window.FerryApp;
      var a = {iface:'wlan0', address:'192.168.1.42', url:'http://192.168.1.42:8080/', kind:'wifi'};
      app.state.info = {addresses:[a], usable:[a], main:a};
      if (window.FerryPhases && window.FerryPhases.paint) window.FerryPhases.paint();
      return 1;
    })();` });
  await sleep(600);
  if (MODE === 'transfer') {
    // A transfer on screen, driven by the page's own renderer from a fixture state: a 24 MB file
    // leaving for a named device at a steady rate. No bytes move and no server answers - the frames
    // are of the app's transfer screen, not of a transfer. The progress is advanced between frames
    // and the page repaints, so what the video shows is the app's own progress ring moving.
    await send('Runtime.evaluate', { expression: `
      (function(){
        var app = window.FerryApp, a = {iface:'wlan0', address:'192.168.1.42', url:'http://192.168.1.42:8080/', kind:'wifi'};
        app.state.info = {addresses:[a], usable:[a], main:a};
        app.state.transfers = app.state.transfers || [];
        app.state.queue = [{ id:'demo-1', name:'holiday-clip.mp4', size:25165824, sent:0, rate:3400000,
                             status:'sending', to:'Pixel-7', at:Date.now() }];
        if (window.FerryPhases && window.FerryPhases.paint) window.FerryPhases.paint();
        return 1;
      })();` });
    await sleep(700);
  }
  const dir = `/tmp/lookframes/${look.id}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  for (let f = 0; f < FRAMES; f++) {
    if (MODE === 'transfer') {
      await send('Runtime.evaluate', { expression: `
        (function(){ var q = window.FerryApp.state.queue;
          // Stops short of the end on purpose: a finished transfer leaves the transfer screen for the
          // idle one, and a look cannot be judged on a screen that changed under it. 3% a frame over
          // thirty frames is a transfer two thirds of the way through, moving the whole time.
          if (q && q[0]) { q[0].sent = Math.min(Math.round(q[0].size * 0.9), q[0].sent + Math.round(q[0].size * 0.03)); }
          if (window.FerryPhases && window.FerryPhases.paint) window.FerryPhases.paint(); return 1; })();` });
    }
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    writeFileSync(`${dir}/frame-${String(f).padStart(3, '0')}.jpg`, Buffer.from(shot.data, 'base64'));
    await sleep(110);
  }
  const secs = (Date.now() - t0) / 1000;
  const fps = Math.max(6, Math.min(20, FRAMES / secs));
  const out = `${OUT}/FERRY-look-${MODE}-${look.id}.mp4`;
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps.toFixed(2), '-i', `${dir}/frame-%03d.jpg`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-vf', 'scale=720:1600', out], { encoding: 'utf8' });
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames,duration',
    '-of', 'default=nw=1', out], { encoding: 'utf8' });
  results.push({ id: look.id, name: look.name, note: look.note, out, frames: FRAMES, secs: +secs.toFixed(1),
    fps: +fps.toFixed(1), ffmpeg: ff.status, probe: (probe.stdout || '').trim().replace(/\n/g, ' ') });
  console.log(`${look.id} ${look.name}: ${out} (${FRAMES} frames over ${secs.toFixed(1)}s, ${fps.toFixed(1)} fps, ffmpeg ${ff.status})`);
}
writeFileSync(`${OUT}/looks-10-${MODE}.json`, JSON.stringify(results, null, 2));
console.log('wrote ' + OUT + '/looks-10.json');
ws.close(); chrome.kill();
process.exit(0);
