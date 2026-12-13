/* What the download buttons actually point at, per user agent, on the page as built.
 * The defect this exists for: href="/dl/android" resolved against the LUCID host, which carries no /dl rules, so
 * every download link on the live page was a 404. Printed here so "where does each one land" is a string, not a
 * look at a screenshot. */
const PORT = process.env.CDP_PORT || 9229;
const APP = process.env.APP_URL || 'http://127.0.0.1:8129/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (async () => { for (let i = 0; i < 40; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p; } catch {} await sleep(250); } throw new Error('no target'); })();
const ws = new WebSocket(list.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
let id = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(typeof e.data === 'string' ? e.data : String(e.data)); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => waiting.set(mid, r)); };
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const UAS = {
  android: 'Mozilla/5.0 (Linux; Android 14; CPH2591) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  macArm: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
};
for (const [name, ua] of Object.entries(UAS)) {
  await send('Emulation.setUserAgentOverride', { userAgent: ua, platform: name === 'macArm' ? 'MacIntel' : 'Linux armv8l' });
  await send('Page.navigate', { url: APP });
  for (let i = 0; i < 60; i++) { if (await ev("!!document.querySelector('[data-dl]')")) break; await sleep(200); }
  await sleep(600);
  const out = await ev(`(() => {
    const links = [...document.querySelectorAll('[data-dl], [data-dl-arch] a')].map(a => ({ text: (a.textContent || '').trim().slice(0, 24), hidden: a.hidden || a.closest('[hidden]') !== null, href: a.getAttribute('href'), resolved: a.href }));
    const vis = links.filter(l => !l.hidden);
    return { shown: vis.length, links: vis.slice(0, 6) };
  })()`);
  console.log(JSON.stringify({ ua: name, ...out }, null, 1));
}
ws.close();
