/* Nothing inside the cover may sit on its own compositor layer, and this check has to be able to
   fail. The mark used to be rotated in 3D and filtered every frame; both promote a layer, and on a
   busy main thread the cover's fill arrived without its mark. A probe that tests only will-change
   reports a clean zero while a filter or a matrix3d is promoting the node, so this check tests what
   the compositor actually looks at, and plants a filter on a child to prove it reads 1 when it should. */
import { spawn } from 'node:child_process';
import http from 'node:http';

const URLARG = process.argv[2] || 'https://lucid-aethon.pages.dev/';
const get = (u) => new Promise((res, rej) => { http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=390,844', '--remote-debugging-port=9396', '--user-data-dir=/tmp/cdp-promo-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
let ok = 0, fails = 0;
const check = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); c ? ok++ : fails++; };

const PROBE = `(() => {
  const root = document.getElementById('lucidopen');
  if (!root) return JSON.stringify({ err: 'no cover' });
  const bad = []; const walk = (n) => { for (const c of n.children) { const s = getComputedStyle(c); const why = [];
    if (s.willChange && s.willChange !== 'auto') why.push('will-change=' + s.willChange);
    if (s.perspective && s.perspective !== 'none') why.push('perspective=' + s.perspective);
    if (s.transformStyle && s.transformStyle !== 'flat') why.push('transform-style=' + s.transformStyle);
    if (s.filter && s.filter !== 'none') why.push('filter=' + s.filter);
    if (s.backdropFilter && s.backdropFilter !== 'none') why.push('backdrop-filter=' + s.backdropFilter);
    if (s.transform && s.transform !== 'none') why.push('transform=' + s.transform);
    if (why.length) bad.push(c.tagName.toLowerCase() + ': ' + why.join(', '));
    walk(c); } };
  walk(root);
  const img = root.querySelector('img'); const b = img ? img.getBoundingClientRect() : null;
  return JSON.stringify({ promoted: bad.length, why: bad.slice(0, 3), markW: b ? Math.round(b.width) : null,
    markTransform: img ? getComputedStyle(img).transform : null, markFilter: img ? getComputedStyle(img).filter : null });
})()`;
const PLANT = `(() => { const root = document.getElementById('lucidopen'); if (!root) return 'no cover';
  const d = document.createElement('div'); d.id = 'planted-promo';
  d.style.cssText = 'position:absolute;inset:0;filter:brightness(1.2)'; root.appendChild(d); return 'planted'; })()`;

try {
  for (let i = 0; i < 80; i++) { try { await get('http://127.0.0.1:9396/json/version'); break; } catch (e) { await sleep(200); } }
  const page = JSON.parse(await get('http://127.0.0.1:9396/json/list')).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.navigate', { url: URLARG });

  /* The subject first: a probe that measures whatever page happens to be in the tab reports a clean
     zero for the wrong document. Title, origin and the app's own root element must all be the ones
     asked for, or this fails instead of producing numbers about something else. */
  const subj = await send('Runtime.evaluate', { returnByValue: true, expression: "JSON.stringify({t:document.title,o:location.origin,p:location.pathname,app:!!document.querySelector('#app,.app,main')})" });
  const S = JSON.parse(subj.result.result.value || '{}');
  const wantOrigin = new URL(URLARG).origin;
  check(S.o === wantOrigin || URLARG.startsWith('file:'), 'the page under test is the one asked for: origin ' + S.o + ', path ' + S.p);
  check(!!S.t, 'the document has a title (' + S.t + '), so it is the app and not a blank tab');
  let first = null, planted = false, samples = 0, worst = 0, markSeen = 0;
  for (let i = 0; i < 14; i++) {
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: PROBE });
    const v = r.result.result.value || '';
    if (!v.includes('no cover')) {
      const d = JSON.parse(v); samples++;
      if (d.promoted > worst) worst = d.promoted;
      if (!first) first = d;
      if (d.markW > 0 && d.markTransform === 'none' && d.markFilter === 'none') markSeen++;
      if (!planted) {
        const p = await send('Runtime.evaluate', { returnByValue: true, expression: PLANT });
        const after = await send('Runtime.evaluate', { returnByValue: true, expression: PROBE });
        const pd = JSON.parse(after.result.result.value || '{}');
        check(p.result.result.value === 'planted', 'the planted control landed while the cover was up');
        check(pd.promoted === 1 && /filter=/.test((pd.why || [])[0] || ''), 'the probe reads 1 for a child with a filter (a zero above therefore means something)');
        await send('Runtime.evaluate', { expression: "(() => { const d = document.getElementById('planted-promo'); if (d) d.remove(); })()" });
        planted = true;
      }
    }
    await sleep(130);
  }
  check(samples >= 3, 'the cover was in the document for ' + samples + ' samples');
  check(worst === 0, 'promoted descendants inside the cover: ' + worst + ' (worst of ' + samples + ' samples)');
  check(markSeen >= 3, 'the mark is static (transform none, filter none) and painted on ' + markSeen + ' samples');
} catch (e) {
  check(false, 'the check ran to completion: ' + e.message);
}
console.log(fails === 0 ? '\nPASS ' + ok + '/' + (ok + fails) : '\nFAIL ' + fails + ' of ' + (ok + fails));
try { chrome.kill('SIGKILL'); } catch (e) {}
process.exit(fails === 0 ? 0 : 1);
