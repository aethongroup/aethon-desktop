#!/usr/bin/env node
/* Does speech actually come out? A 200 from /api/tts only says the route answered.
 *
 * The page's __probeTTS plays a real clip through the same audio stack the call uses and samples
 * the output, so this test can tell sound from silence. Two passes: a 440 Hz tone has to register
 * as sound, and the same clip with every sample zeroed has to register as silence - a probe that
 * passes both is measuring nothing.
 *
 * On a phone the same probe also asks the native bridge whether Android's mixer is active; here the
 * bridge is absent, which the probe reports as null rather than as sound.
 *
 * Usage: node tests/lucid-tts-audio.mjs     (prints "not run" and exits 0 with no browser)
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = 'lucid-web';
const PORT = 8903;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = p === '/' ? join(ROOT, 'index.html') : join(ROOT, p.replace(/^\/+/, ''));
  if (!existsSync(file)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});

/* A 0.4 s 16-bit mono WAV at 8 kHz, either a 440 Hz tone or silence. */
function wav(loud) {
  const n = 3200, rate = 8000, data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const v = loud ? Math.round(12000 * Math.sin(2 * Math.PI * 440 * i / rate)) : 0;
    data.writeInt16LE(v, i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const chromeBin = ['google-chrome', 'chromium', 'chromium-browser'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch (e) { return false; }
});
if (!chromeBin) { console.log('not run: no chrome/chromium here, so the speech probe did not execute'); process.exit(0); }

await new Promise(r => server.listen(PORT, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-tts-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=9300', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9300/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9300/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expr });
    return r.result.result.value;
  };

  const boot = async (clip) => {
    const src = `(() => {
      const real = window.fetch.bind(window);
      window.__clip = ${JSON.stringify(clip.toString('base64'))};
      window.fetch = (u, o) => {
        const url = String(u && u.url ? u.url : u);
        if (url.indexOf('/api/tts') >= 0) {
          const bytes = Uint8Array.from(atob(window.__clip), c => c.charCodeAt(0));
          return Promise.resolve(new Response(bytes, { status: 200, headers: { 'content-type': 'audio/wav' } }));
        }
        return real(u, o);
      };
    })();`;
    const inj = await send('Page.addScriptToEvaluateOnNewDocument', { source: src });
    await send('Page.navigate', { url: 'about:blank' });
    await new Promise(r => setTimeout(r, 100));
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await new Promise(r => setTimeout(r, 2000));
    return inj.result.identifier;
  };

  console.log('a clip with sound in it');
  let inj = await boot(wav(true));
  const heard = JSON.parse(await ev('(async () => JSON.stringify(await window.__probeTTS("اختبار", "ar-EG")))()'));
  ok('the probe exists', typeof heard === 'object' && 'peak' in heard, JSON.stringify(heard).slice(0, 120));
  ok('sound came out', heard.ok === true && heard.peak > 0.02 && heard.loudFrames >= 3,
    `peak=${heard.peak.toFixed(3)} loudFrames=${heard.loudFrames}/${heard.frames}`);
  ok('the native mixer answer is null here, not a claim of sound', heard.audioActive === null, `audioActive=${heard.audioActive}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });

  console.log('the same clip with every sample zeroed (the planted fault)');
  inj = await boot(wav(false));
  const silent = JSON.parse(await ev('(async () => JSON.stringify(await window.__probeTTS("اختبار", "ar-EG")))()'));
  ok('silence is reported as silence, so the probe is measuring sound and not the request',
    silent.ok === false && silent.peak <= 0.02, `peak=${silent.peak.toFixed(3)} ok=${silent.ok}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj });
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  try { rmSync(join(profile, '..'), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
}
if (failed) { console.log(`${failed} speech probe check(s) failed`); process.exit(1); }
console.log('all speech probe checks passed');
