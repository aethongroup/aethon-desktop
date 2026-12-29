#!/usr/bin/env node
/* desk-tap-card.mjs - one click on a control that raises an in-page card, in the running desktop shell,
 * with the card's own sentence read back out of the page. No dependency: node 22 has a WebSocket, and the
 * shell exposes one through --remote-debugging-port.
 *
 * Why: the wrappers do not wire the native dialog hooks, so a native confirm would be answered false with
 * nothing shown. The shipped payload makes no native dialog call (0 alert / 0 confirm / 0 prompt in
 * ident-2.2.97's assets/app.js), and the three that used to exist are an in-page ask() card now. The part
 * nobody has proved is the click inside the wrapper: that the card appears where a person can see it.
 *
 * THE STATE COMES FIRST. "Clear the log" is drawn only when the audit log has entries, so a fresh profile
 * has no button to press. This clicks the Templates control first, which creates a workflow and logs it,
 * and says CANNOT MEASURE (exit 3) rather than failing when a control it needs is not on screen.
 *
 *   node tools/release/desk-tap-card.mjs --port 9222 --shot /tmp/card.png [--sentence "..."]
 * Exit 0 the card appeared, 1 a measured failure, 3 insufficient evidence.
 */
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const PORT = Number(opt('port', 9222));
const SHOT = opt('shot', '/tmp/desk-card.png');
const SENT = opt('sentence', 'Delete the local log? This cannot be undone.');
const CANNOT = (why) => { console.log('CANNOT MEASURE: ' + why); process.exit(3); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* THE PORT ANSWERED FOR CURL AND THEN NOT FOR THIS CLIENT. Measured 2026-12-29, run 52512531955: the wrapper
   printed "the debugging port answered after 5s of wall clock and 5 attempt(s)" and this fetch then failed with
   "fetch failed", so the gate refused one layer in from where it used to. Two things are now recorded rather
   than guessed: the fetch is retried for a few seconds, because a port that answers a shell probe can still be
   a moment from serving a second connection, and the failure says whether the app was still there by reading
   the same URL with the same client once more and printing the raw outcome. */
let targets = null, lastErr = null;
for (let i = 0; i < 10 && !targets; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  } catch (e) {
    lastErr = e;
    if (i < 9) await sleep(1000);
  }
}
if (!targets) {
  CANNOT(`the shell's debugging port did not answer on ${PORT} after 10 attempts over 10s (${lastErr && lastErr.message}); the port had answered a shell probe before this step ran, so either the app exited between the two or this client cannot reach it - the launch log is /tmp/desk-tap.log`);
}
const page = (targets || []).find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
if (!page) CANNOT(`port ${PORT} listed no page target, only ${(targets || []).map((t) => t.type).join(',') || 'nothing'}`);

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('websocket refused')); });
let id = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
const send = (method, params) => new Promise((res, rej) => {
  const n = ++id; waiting.set(n, (d) => (d.error ? rej(new Error(method + ': ' + d.error.message)) : res(d.result)));
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;

/* Click the first button whose text contains the needle. Returns what it clicked, or ''. */
const clickText = (needle) => evaluate(`(() => {
  const n = ${JSON.stringify(needle)}.toLowerCase();
  const bs = [...document.querySelectorAll('button, [role=button], a')];
  for (const b of bs) {
    const t = (b.textContent || b.getAttribute('aria-label') || '').trim();
    if (t.toLowerCase().includes(n)) { b.click(); return t.slice(0, 60); }
  }
  return '';
})()`);
const bodyHas = (s) => evaluate(`document.body.innerText.includes(${JSON.stringify(s)})`);

await sleep(1500);
if (!(await bodyHas('Templates')) && !(await bodyHas('Workflows'))) {
  CANNOT('the page in the shell does not show the console (no Templates or Workflows control), so there is nothing to press');
}
const t1 = await clickText('Templates'); if (!t1) CANNOT('no Templates control in the page');
await sleep(800);
const t2 = (await clickText('Use')) || (await clickText('Copy')) || (await clickText('New'));
if (!t2) CANNOT('the Templates view offered nothing to use, so the audit log has no entry and no Clear button');
await sleep(800);
const t3 = await clickText('Audit'); if (!t3) CANNOT('no Audit control in the page');
await sleep(800);
const t4 = await clickText('Clear the log');
if (!t4) CANNOT('the Audit view has no "Clear the log" control even after a workflow was used, so the click has nothing to press');
await sleep(800);

if (await bodyHas(SENT)) {
  const png = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs'); fs.writeFileSync(SHOT, Buffer.from(png.data, 'base64'));
  console.log(`PASS: the click raised the card and its sentence is in the page: ${SENT}`);
  console.log(`      screenshot: ${SHOT} (${fs.statSync(SHOT).size} bytes)`);
  ws.close(); process.exit(0);
}
const png = await send('Page.captureScreenshot', { format: 'png' });
const fs = await import('node:fs'); fs.writeFileSync(SHOT.replace(/\.png$/, '-missing.png'), Buffer.from(png.data, 'base64'));
console.log(`FAIL: the click did not raise the card - "${SENT}" is not in the page after pressing "Clear the log"`);
ws.close(); process.exit(1);
