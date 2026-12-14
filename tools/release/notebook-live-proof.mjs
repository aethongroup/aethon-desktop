/* Drive the notebook panel against the REAL model, in a real browser.
 *
 * The point: every citation case so far was proved with a stub model. This runs the panel's own code -
 * its SSE parse, its prompt, its verify step - against the live /api/chat on lucid-aethon.pages.dev, with
 * a real document loaded, and photographs what a person would see.
 *
 * Usage: node drive.mjs <question> <out.png> [--expect-answer|--expect-refusal]
 */
import { writeFileSync, readFileSync } from 'node:fs';

const PORT = process.env.CDP_PORT || 9222;
const APP = process.env.APP_URL || 'http://127.0.0.1:8123/index.html';
/* defaulted-input-ok: this proof is about LUCID's notebook on LUCID's own site - the API base is
 * the subject, not a parameter of the run, and a proof pointed anywhere else proves something else. */
if (!process.env.API_BASE) {
  console.error('COULD-NOT-RUN: API_BASE names no site, so which site this proof is about was not established');
  process.exit(3);
}
const API_BASE = process.env.API_BASE;
const QUESTION = process.argv[2];
const OUT = process.argv[3];
const MODE = process.argv[4] || '--expect-answer';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('no devtools target');
}

const page = await target();
/* Node 22 has a WebSocket client built in, so this proof needs no package installed to be reproducible. */
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let id = 0;
const waiting = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
});
function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((res) => waiting.set(mid, res));
}

async function evaluate(expression, awaitPromise = true) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
  if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result && r.result.result ? r.result.result.value : undefined;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: APP });
for (let i = 0; i < 60; i++) {
  const ready = await evaluate("!!(window.__lucidNotebook && document.querySelector('.composer'))");
  if (ready) break;
  await sleep(250);
}
/* Point the panel's model call at the live site: the page is served locally, the worker is not. */
await evaluate(`window.__lucidApiBase = ${JSON.stringify(API_BASE)}; true`);

/* A real document, the same lecture note the grounding tests use, and nothing else in the corpus. */
const here = dirname(fileURLToPath(import.meta.url));
const text = readFileSync(process.env.DOC || join(here, '../../tests/fixtures/notebook/photosynthesis-en.txt'), 'utf8');
await evaluate(`window.__lucidNotebook.addText('photosynthesis-lecture.txt', ${JSON.stringify(text)}); true`);
await evaluate("window.__lucidNotebook.open(); true");
await evaluate(`document.querySelector('.nb-q').value = ${JSON.stringify(QUESTION)}; true`);

const t0 = Date.now();
const res = await evaluate(`(async () => {
  const r = await window.__lucidNotebook.ask();
  return JSON.stringify(r ? { refused: r.refused, reason: r.reason, detail: r.detail, answer: r.answer, citations: r.citations, dropped: r.dropped, retrieved: r.retrieved } : null);
})()`);
const elapsed = Date.now() - t0;

/* Let the panel finish drawing, then photograph what is on the screen. */
await sleep(600);
await evaluate("(() => { const p = window.__lucidNotebook.panel; p.scrollTop = 0; return true; })()");
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));

const dom = await evaluate(`(() => {
  const out = document.querySelector('.nb-out');
  const cards = [...document.querySelectorAll('.nb-cite, .nb-src, .nb-quote')].map(n => n.textContent.trim());
  return JSON.stringify({ out: out ? out.innerText.slice(0, 1200) : null, cards });
})()`);

console.log(JSON.stringify({ question: QUESTION, mode: MODE, ms: elapsed, result: JSON.parse(res || 'null'), dom: JSON.parse(dom || 'null'), screenshot: OUT }, null, 1));
ws.close();
process.exit(0);
