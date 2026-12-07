#!/usr/bin/env node
/* The call language, proved end to end without a microphone.
 *
 * The microphone, the recorder, the recogniser and the model are all stubbed, so what this proves is
 * the wiring: which language the recogniser is asked for on the first sentence of a call, whether
 * the reply follows the sentence he actually spoke, whether a manual pick survives the next
 * sentence and a reload, and whether a message too short to tell gets a question instead of a guess.
 * It does not prove anything about a real voice - that needs his phone.
 *
 * Usage: node tests/lucid-call-lang.mjs      (prints "not run" and exits 0 with no browser)
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer, get as httpGet } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = 'lucid-web';
const PORT = 8899;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = p === '/' ? join(ROOT, 'index.html') : join(ROOT, p.replace(/^\/+/, ''));
  if (!existsSync(file)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(file));
});

const chromeBin = ['google-chrome', 'chromium', 'chromium-browser'].find(b => {
  try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch (e) { return false; }
});
if (!chromeBin) { console.log('not run: no chrome/chromium here, so the call language test did not execute'); process.exit(0); }

await new Promise(r => server.listen(PORT, r));
const profile = join(mkdtempSync(join(tmpdir(), 'lucid-call-')), 'p');
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--disable-gpu', '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=9294', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const get = (u) => new Promise((res, rej) => { const r = httpGet(u, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', rej); });

let failed = 0;
const ok = (name, cond, detail) => { if (cond) console.log('  ok   ' + name + ' - ' + detail); else { console.log('FAIL ' + name + ' - ' + detail); failed++; } };

const STUB = `
(() => {
  const real = window.fetch.bind(window);
  window.__stt = []; window.__chat = []; window.__sttScript = [];
  window.__setStt = (arr) => { window.__sttScript = arr.slice(); };
  window.fetch = (u, o) => {
    const url = String(u && u.url ? u.url : u);
    if (url.indexOf('/api/stt') >= 0) {
      let body = {}; try { body = JSON.parse((o && o.body) || '{}'); } catch (e) {}
      window.__stt.push(body);
      const text = window.__sttScript.shift() || '';
      return Promise.resolve(new Response(JSON.stringify({ text }), { status: 200, headers: { 'content-type': 'application/json' } }));
    }
    if (url.indexOf('/api/chat') >= 0) {
      let body = {}; try { body = JSON.parse((o && o.body) || '{}'); } catch (e) {}
      window.__chat.push(body);
      return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'حاضر' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    }
    if (url.indexOf('/api/tts') >= 0) return Promise.resolve(new Response('no audio here', { status: 500 }));
    return real(u, o);
  };
  // A microphone that exists and says nothing.
  const track = { stop() {}, kind: 'audio' };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => stream } });
  class FakeRec {
    constructor(s) { this.stream = s; this.state = 'inactive'; this.mimeType = 'audio/webm'; this.onstop = null; this.ondataavailable = null; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; const f = this.onstop; this.onstop = null; if (f) setTimeout(() => f(), 0); }
  }
  window.MediaRecorder = FakeRec;
  class FakeCtx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() { return Promise.resolve(); }
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {} }; }
    createAnalyser() { return { fftSize: 0, getByteTimeDomainData() {}, connect() {} }; }
    createMediaStreamSource() { return { connect() {} }; }
    decodeAudioData() { return Promise.resolve({}); }
  }
  window.AudioContext = FakeCtx; window.webkitAudioContext = FakeCtx;
  // A voice that finishes instantly, so a turn returns to listening instead of waiting on audio.
  window.SpeechSynthesisUtterance = function (t) { this.text = t; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; };
  window.speechSynthesis = { getVoices: () => [], speak(u) { setTimeout(() => { if (u && u.onend) u.onend(); }, 10); }, cancel() {}, pause() {}, resume() {} };
})();
`;


try {
  for (let i = 0; i < 100; i++) { try { await get('http://127.0.0.1:9294/json/version'); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  const page = JSON.parse(await get('http://127.0.0.1:9294/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });

  const injected = await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  const boot = async () => {
    await send('Page.navigate', { url: 'about:blank' });
    await new Promise(r => setTimeout(r, 100));
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await new Promise(r => setTimeout(r, 2000));
  };
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: expr });
    if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
    return r.result.result.value;
  };
  const startCall = async () => {
    await ev(`(document.getElementById('micBtn')||{click(){}}).click()`);
    await new Promise(r => setTimeout(r, 400));
  };
  const speak = async (transcripts) => {
    await ev(`window.__setStt(${JSON.stringify(transcripts)})`);
    await ev('window.__finishUtterance()');
    await new Promise(r => setTimeout(r, 3200));
  };
  const state = () => ev(`JSON.stringify({
    stt: window.__stt, chat: window.__chat.map(c => (c.messages && c.messages[0] && c.messages[0].content) || ''),
    label: (document.getElementById('vcLang') || {}).textContent || '',
    override: (document.getElementById('vcLang') || { dataset: {} }).dataset.override || '',
    reply: (JSON.parse(localStorage.getItem('lucid.v1') || '{}').reply) || null
  })`).then(JSON.parse);

  console.log('a call that starts in Arabic, then switches to English');
  await boot();
  await startCall();
  await speak(['عايز أعمل صفحة فيها زرار']);
  await speak(['now make the button blue']);
  let s = await state();
  ok('the first sentence is recognised with no language forced', s.stt.length >= 1 && !('lang' in s.stt[0]),
    `first stt body keys: ${JSON.stringify(Object.keys(s.stt[0] || {}))}`);
  ok('the second sentence is recognised with no language forced either', s.stt.length >= 2 && !('lang' in s.stt[1]),
    `second stt body keys: ${JSON.stringify(Object.keys(s.stt[1] || {}))}`);
  ok('the reply followed the Arabic sentence, then the English one', s.chat.length >= 2 && /Egyptian Arabic|last message/.test(s.chat[0]) && /last message/.test(s.chat[1]),
    `chat calls: ${s.chat.length}`);
  ok('the call label moved to English when he switched', s.label === 'EN' && s.override === '0',
    `label=${JSON.stringify(s.label)} override=${s.override}`);

  console.log('a manual pick wins and is remembered');
  await boot();
  await ev(`(document.getElementById('vcLang')||{click(){}}).click()`);   // auto -> ar-EG
  await new Promise(r => setTimeout(r, 800));
  let o = await state();
  ok('picking Arabic is saved', o.reply === 'ar-EG' && o.label === 'AR', `reply=${o.reply} label=${o.label}`);
  await startCall();
  await speak(['now make the button blue']);
  o = await state();
  ok('the recogniser is pinned to Arabic while the override is on', o.stt.length >= 1 && o.stt[0].lang === 'ar',
    `stt lang=${JSON.stringify((o.stt[0] || {}).lang)}`);
  ok('an English sentence does not move the label back while the override is on', o.label === 'AR',
    `label=${JSON.stringify(o.label)}`);
  ok('while pinned, the reply prompt names the Arabic pack and nothing else',
    o.chat.length >= 1 && /Always reply in العربية \(مصر\)/.test(o.chat[0]),
    `prompt carries the pin: ${/Always reply in العربية \(مصر\)/.test(o.chat[0] || '')}`);
  await boot();
  o = await state();
  ok('the pick survives a reload', o.reply === 'ar-EG' && o.label === 'AR', `reply=${o.reply} label=${o.label}`);
  await ev(`(document.getElementById('vcLang')||{click(){}}).click()`);   // ar-EG -> en-US
  await ev(`(document.getElementById('vcLang')||{click(){}}).click()`);   // en-US -> auto
  await new Promise(r => setTimeout(r, 800));
  o = await state();
  ok('going back to auto hands the language back to detection', o.reply === 'auto' && o.override === '0', `reply=${o.reply} override=${o.override}`);

  console.log('a message too short to tell gets a question, not a guess');
  await boot();
  await startCall();
  await speak(['طيب']);
  const q = await state();
  ok('the prompt tells the model to ask which language he wants',
    q.chat.length >= 1 && /too short to tell/.test(q.chat[0]) && /Arabic or English/.test(q.chat[0]),
    `prompt tail: ${JSON.stringify((q.chat[0] || '').slice(-160))}`);
  ok('a short Arabic word does not flip the call label to Arabic', q.label === 'EN' || q.label === 'Auto',
    `label=${JSON.stringify(q.label)}`);

  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injected.result.identifier });
  ws.close();
} finally {
  chrome.kill('SIGKILL');
  server.close();
  try { rmSync(join(profile, '..'), { recursive: true, force: true, maxRetries: 5 }); } catch (e) {}
}
if (failed) { console.log(`${failed} call language check(s) failed`); process.exit(1); }
console.log('all call language checks passed');
