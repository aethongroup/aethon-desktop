// A minimal CDP driver: navigate, evaluate, screenshot. Node 22's global WebSocket, no packages.
const PORT = process.env.CDP_PORT || 9222;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function target() {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('no page target');
  return page.webSocketDebuggerUrl;
}

export async function connect() {
  const ws = new WebSocket(await target());
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  return { send, close: () => ws.close() };
}

export async function shoot(cdp, { url, width, height, mobile = false, dpr = 1, wait = 4000, after = '', out }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  await cdp.send('Page.navigate', { url });
  await sleep(wait);
  if (after) { const r = await cdp.send('Runtime.evaluate', { expression: after, awaitPromise: true, returnByValue: true }); if (r.result && r.result.value !== undefined) console.error('after ->', JSON.stringify(r.result.value).slice(0, 400)); await sleep(2500); }
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const fs = await import('node:fs');
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  return out;
}

export async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result ? r.result.value : undefined;
}
