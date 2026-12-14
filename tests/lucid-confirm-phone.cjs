// Press through two confirmation call sites in the real app, at phone width, and photograph each one.
//
// window.confirm returns false in a WebView without drawing anything, so on the phone every confirmation was a
// press that did nothing. This drives a headless Chrome at 390x844 - the width he uses - against the tree that
// is about to ship, opens Settings -> Data, and presses both destructive controls, photographing what appears.
const { spawn, execSync } = require('child_process');
const fs = require('fs');

const CHROME = '/usr/bin/google-chrome';
const PORT = 9222;
const URL_APP = 'http://127.0.0.1:8099/index.html';
const OUT = '/tmp/confirm-frames';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json');
      const list = await r.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('chrome did not open a debugging port');
}

function cdp(ws) {
  let id = 0;
  const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const myId = ++id;
    waiting.set(myId, (m) => (m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result)));
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
}

(async () => {
  const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/cdp-confirm-profile',
    '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    const wsUrl = await getWs();
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    const send = cdp(ws);

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: URL_APP });
    await sleep(3500);

    const shot = async (name) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(data, 'base64'));
      console.log('frame: ' + OUT + '/' + name + '.png');
    };
    const evalJs = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + ' -> ' + JSON.stringify(r.exceptionDetails.text));
      return r.result && r.result.value;
    };

    // Open Settings, then the Data tab, where both destructive controls live.
    await evalJs("document.querySelector('#openSettings')?.click() || document.querySelector('[aria-label=\"Settings\"]')?.click() || (document.querySelector('#settings') && (document.querySelector('#settings').hidden=false))");
    await sleep(600);
    await evalJs("document.querySelector('[data-tab=\"data\"]')?.click()");
    await sleep(600);
    const hasWipe = await evalJs("!!document.querySelector('#wipeAll')");
    console.log('wipeAll present: ' + hasWipe);
    await shot('0-data-tab');

    // Call site 1: erase everything.
    await evalJs("document.querySelector('#wipeAll').click()");
    await sleep(500);
    const c1 = await evalJs("(() => { const m = document.querySelector('.confirm-modal'); if (!m) return {shown:false}; return { shown:true, title: m.querySelector('h2')?.textContent, body: m.querySelector('.confirm-body')?.textContent, buttons: [...m.querySelectorAll('button')].map(b=>b.textContent), busy: document.querySelector('#wipeAll')?.getAttribute('aria-busy'), pending: document.querySelector('#wipeAll')?.classList.contains('is-pending') }; })()");
    console.log('confirm 1: ' + JSON.stringify(c1));
    await shot('1-erase-confirm');
    await evalJs("document.querySelector('.confirm-modal [data-cancel], .confirm-modal .ghost-btn')?.click()");
    await sleep(400);
    const after1 = await evalJs("({ gone: !document.querySelector('.confirm-modal'), busy: document.querySelector('#wipeAll')?.getAttribute('aria-busy') })");
    console.log('after cancel: ' + JSON.stringify(after1));

    // Call site 2: clear what LUCID remembers.
    await evalJs("document.querySelector('#memClear')?.click()");
    await sleep(600);
    const c2 = await evalJs("(() => { const m = document.querySelector('.confirm-modal'); if (!m) return {shown:false}; return { shown:true, title: m.querySelector('h2')?.textContent, body: m.querySelector('.confirm-body')?.textContent, buttons: [...m.querySelectorAll('button')].map(b=>b.textContent) }; })()");
    console.log('confirm 2: ' + JSON.stringify(c2));
    await shot('2-memory-confirm');

    // Escape must cancel it, and the control must go back to normal.
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(400);
    const after2 = await evalJs("({ gone: !document.querySelector('.confirm-modal'), busy: document.querySelector('#memClear')?.getAttribute('aria-busy'), pending: document.querySelector('#memClear')?.classList.contains('is-pending') })");
    console.log('after Escape: ' + JSON.stringify(after2));

    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
})().catch((e) => { console.error('FAIL: ' + e.message); process.exit(1); });
