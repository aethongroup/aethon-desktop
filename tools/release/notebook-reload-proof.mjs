/* Does a reload give the student their files back, and do the answers still cite them?
 *
 * The store test proves the string. This proves the browser: load a document, reload the page, and check
 * that the file is listed, that the corpus rebuilt from storage carries the same passage ids, and that a
 * question asked after the reload still draws a citation card naming the file and quoting a passage.
 *
 * Usage: node drive-reload.mjs <out.png>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.env.CDP_PORT || 9222;
const APP = process.env.APP_URL || 'http://127.0.0.1:8123/index.html';
/* defaulted-input-ok: this proof is about LUCID's notebook on LUCID's own site - the API base is
 * the subject, not a parameter of the run, and a proof pointed anywhere else proves something else. */
if (!process.env.API_BASE) {
  console.error('COULD-NOT-RUN: API_BASE names no site, so which site this proof is about was not established');
  process.exit(3);
}
const API_BASE = process.env.API_BASE;
const OUT = process.argv[2] || '/tmp/nblive/reload.png';
const DOC = process.env.DOC || join(dirname(fileURLToPath(import.meta.url)), '../../tests/fixtures/notebook/photosynthesis-en.txt');
const QUESTION = process.env.QUESTION || 'What does the light-dependent reaction produce?';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await (async () => {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === 'page');
      if (p) return p;
    } catch {}
    await sleep(250);
  }
  throw new Error('no devtools target');
})();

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
const send = (method, params = {}) => {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise((res) => waiting.set(mid, res));
};
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result && r.result.result ? r.result.result.value : undefined;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const ready = async () => {
  for (let i = 0; i < 60; i++) {
    if (await evaluate("!!(window.__lucidNotebook && document.querySelector('.composer'))")) return true;
    await sleep(250);
  }
  return false;
};

/* Start from an empty store, so a pass cannot come from a previous run's leftovers. */
await send('Page.navigate', { url: APP });
await ready();
await evaluate("localStorage.removeItem('lucid.notebook.v1'); true");
await send('Page.navigate', { url: APP });
await ready();
await evaluate(`window.__lucidApiBase = ${JSON.stringify(API_BASE)}; true`);

const text = readFileSync(DOC, 'utf8');
/* NEAR_CAP=1 seeds a corpus close to the store's computed share instead of one lecture. A restore that
 * keeps nine files and cites the tenth is the failure the naming rule exists to make impossible, so the
 * proof has to run with the store under pressure, not only with room to spare. */
if (process.env.NEAR_CAP === '1') {
  const files = Number(process.env.NEAR_CAP_FILES || 28);
  const size = Number(process.env.NEAR_CAP_CHARS || 32000);
  /* The payload goes in as JSON and is parsed in the page: nested escaping inside a template literal is how
   * this threw a SyntaxError the first time, and a proof that breaks on its own quoting proves nothing. */
  const payload = JSON.stringify({ base: text, files, size });
  await evaluate(`(() => {
    const p = JSON.parse(${JSON.stringify(payload)});
    const filler = p.base.repeat(Math.ceil(p.size / p.base.length)).slice(0, p.size);
    /* Every file gets one sentence nobody else has, so a citation can be checked against the file it came
     * from. 28 copies of one lecture make every passage a plausible source for every sentence, which is a
     * degenerate corpus and proves nothing about which file an answer came out of. */
    for (let i = 1; i <= p.files; i++) {
      window.__lucidNotebook.addText('lecture-' + i + '.txt', filler + String.fromCharCode(10, 10) +
        'This lecture is the only one that mentions ZEBRAFISH-' + i + ', and it says ZEBRAFISH-' + i + ' lives in the dark.');
    }
    return true;
  })()`);
} else {
  await evaluate(`window.__lucidNotebook.addText('photosynthesis-lecture.txt', ${JSON.stringify(text)}); true`);
}
const beforeReload = await evaluate("JSON.stringify({ stored: window.__lucidNotebook.stored(), passages: window.__lucidNotebook.corpus().passages.length })");

/* The reload is the whole test. */
await send('Page.reload', { ignoreCache: true });
await ready();
await evaluate(`window.__lucidApiBase = ${JSON.stringify(API_BASE)}; true`);
const afterReload = await evaluate("JSON.stringify({ stored: window.__lucidNotebook.stored(), passages: window.__lucidNotebook.corpus().passages.length, ids: window.__lucidNotebook.corpus().passages.slice(0,3).map(p=>p.id), listed: [...document.querySelectorAll('.nb-docname')].map(n=>n.textContent), docs: window.__lucidNotebook.corpus().docs.map(d=>d.name), emptyDocs: window.__lucidNotebook.corpus().docs.filter(d=>!window.__lucidNotebook.corpus().passages.some(p=>p.docId===d.id)).map(d=>d.name), status: (document.querySelector('.nb-status')||{}).textContent })");

/* Ask after the reload: the citation has to come out of the restored corpus. */
await evaluate("window.__lucidNotebook.open(); true");
const res = await evaluate(`(async () => {
  const r = await window.__lucidNotebook.ask(${JSON.stringify(QUESTION)});
  return JSON.stringify(r ? { refused: r.refused, reason: r.reason, answer: r.answer, citations: r.citations } : null);
})()`);
await sleep(500);
await evaluate("(() => { const p = window.__lucidNotebook.panel; p.scrollTop = 0; return true; })()");
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));

console.log(JSON.stringify({
  question: QUESTION,
  beforeReload: JSON.parse(beforeReload || 'null'),
  afterReload: JSON.parse(afterReload || 'null'),
  answer: JSON.parse(res || 'null'),
  screenshot: OUT,
}, null, 1));
ws.close();
process.exit(0);
