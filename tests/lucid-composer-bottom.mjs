/* Nothing renders below the message box, and the box does not travel as the conversation grows.
   Measured in a real page at phone width in Arabic, because that is how he sees it: an empty chat
   proves nothing, so the check fills the transcript until it scrolls. */
import { spawn } from 'node:child_process';
import http from 'node:http';

const URLARG = process.argv[2] || 'https://lucid-aethon.pages.dev/';
const get = (u) => new Promise((res, rej) => { http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9391', '--user-data-dir=/tmp/cdp-composer-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
let ok = 0, fails = 0;
const check = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); c ? ok++ : fails++; };
try {
  for (let i = 0; i < 80; i++) { try { await get('http://127.0.0.1:9391/json/version'); break; } catch (e) { await sleep(200); } }
  const page = JSON.parse(await get('http://127.0.0.1:9391/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (m, p = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('lucid.v1',JSON.stringify({lang:'ar',design2:1,ballAnim:1}))}catch(e){}` });
  await send('Page.navigate', { url: URLARG });
  await sleep(3500);

  const probe = `(() => {
    const c = document.getElementById('composer') || document.querySelector('.composer');
    if (!c) return JSON.stringify({ err: 'no composer' });
    const r = c.getBoundingClientRect();
    const below = Array.from(document.body.querySelectorAll('*')).filter(e => {
      if (c.contains(e)) return false;
      if (['SCRIPT','STYLE','TEMPLATE','NOSCRIPT'].includes(e.tagName)) return false;
      if (e.closest('script,style')) return false;
      /* The tab bar is allowed between the composer and the bottom edge; nothing else is. */
      if (e.closest('[class*=tabbar],[id*=tabbar],[class*=tab-bar],nav')) return false;
      /* An icon inside a control is part of that control, not a separate thing on the screen. */
      if (e.closest('button,a,label')) return false;
      const b = e.getBoundingClientRect();
      return b.height > 0 && b.width > 0 && b.top >= r.bottom - 1 && getComputedStyle(e).visibility !== 'hidden';
    }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.parentElement && e.parentElement.id ? ' in #' + e.parentElement.id : '') + ' y=' + Math.round(e.getBoundingClientRect().top));
    return JSON.stringify({ gap: Math.round(window.innerHeight - r.bottom), below: below.slice(0, 6) });
  })()`;
  const first = JSON.parse((await send('Runtime.evaluate', { returnByValue: true, expression: probe })).result.result.value);
  check(!first.err, 'the composer exists on the chat screen');
  check(first.below && first.below.length === 0, `nothing renders below the message box (found: ${(first.below || []).join(', ') || 'none'})`);

  /* Fill the transcript until it scrolls, then measure again: the box must not move. */
  await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const box = document.getElementById('messages'); if (!box) return 0;
    for (let i = 0; i < 24; i++) { const d = document.createElement('div'); d.className = 'msg'; d.innerHTML = '<div class="md">' + ('رسالة تجريبية طويلة للاختبار '.repeat(6)) + '</div>'; box.appendChild(d); }
    box.scrollTop = box.scrollHeight; return box.children.length;
  })()` });
  await sleep(600);
  const second = JSON.parse((await send('Runtime.evaluate', { returnByValue: true, expression: probe })).result.result.value);
  check(second.gap === first.gap, `the composer's distance from the bottom is identical after the transcript scrolls (${first.gap}px -> ${second.gap}px)`);
  check(second.below && second.below.length === 0, `still nothing below the box once it scrolls (found: ${(second.below || []).join(', ') || 'none'})`);
  ws.close();
} catch (e) {
  console.log('  FAIL ' + e.message); fails++;
} finally {
  chrome.kill('SIGKILL');
}
console.log(fails ? `${fails} check(s) failed` : `composer: ${ok} checks pass`);
process.exit(fails ? 1 : 0);
