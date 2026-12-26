// ink.mjs --size 360x800 --theme dark --lang ar --routes room,code --click 'sel' --out /tmp/ink
//
// Renders EVERY control's box to its own image, so a glyph that resolves to nothing can be seen as what it is.
// A control with a character in it passes every structural test and still paints a missing-glyph box; the only
// instrument that catches that is the pixels. The analysis is in ink.py - this side only captures.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = process.env.CDP_PORT || 9222;
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const SIZE = arg('--size', '360x800');
const [W, H] = SIZE.split('x').map(Number);
const THEME = arg('--theme', 'dark');
const LANG = arg('--lang', 'ar');
const URL_ = arg('--url', 'http://localhost:8811/index.html');
const ROUTES = arg('--routes', 'room').split(',');
const OUT = arg('--out', '/tmp/ink');
const INJECT = arg('--inject', null);
const CLICKS = [];
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === '--click') CLICKS.push(process.argv[i + 1]);

const get = (p) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});
const v = await get('/json/version');
const ws = new WebSocket(v.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
await new Promise((r) => (ws.onopen = r));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: W < 900, screenWidth: W, screenHeight: H });
await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const load = async (u) => {
  const done = new Promise((r) => { const on = (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Page.loadEventFired') { ws.removeEventListener('message', on); r(); } }; ws.addEventListener('message', on); });
  await S('Page.navigate', { url: u }); await done; await new Promise((r) => setTimeout(r, 700));
};
await load(URL_);
await S('Runtime.evaluate', { expression: `(function(){const J=(v)=>JSON.stringify(v);
  localStorage.setItem('ah.name',J('قياس'));localStorage.setItem('ah.pending',J({name:'قياس',pin:'1234'}));
  localStorage.setItem('ah.permsAsked',J(true));localStorage.setItem('ah.theme',J(${JSON.stringify(THEME)}));
  localStorage.setItem('ah.lang',J(${JSON.stringify(LANG)}));localStorage.removeItem('ah.token');return 1})()`, returnByValue: true });
await load(URL_);

fs.mkdirSync(OUT, { recursive: true });
const index = [];
const SEL = 'button,a[href],[role=button],[data-go],[data-nav],[data-task],[data-opt],[data-ex],[data-legal],[data-scroll],[data-chat],[data-wsnew],[data-wsshare],[data-wsrename],[data-wsdel],[data-wstab],[data-wsfiles],[data-wskeys],[data-wsopen],[data-lib],[data-av],[data-jump],[data-cp],[data-booklook],[data-theme],[data-lang],[data-av]';

for (const route of ROUTES) {
  await S('Runtime.evaluate', { expression: `(async function(){const s=ms=>new Promise(r=>setTimeout(r,ms));go(${JSON.stringify(route)});await s(1200);
    ${CLICKS.length ? `for (const sel of ${JSON.stringify(CLICKS)}) { const t=document.querySelector(sel); if (t) { t.click(); await s(900); } }` : ''}
    ${INJECT ? `try { const d=document.createElement('div'); d.id='__probe'; d.style.cssText='position:fixed;left:0;bottom:0;z-index:9999;display:flex;gap:8px;padding:8px;background:#101418'; d.innerHTML=${JSON.stringify(INJECT)}; document.body.appendChild(d); await s(400); } catch(e) { out_inject = String(e); }` : ''}
    let last=-1, stable=0; for (let i=0;i<12;i++){ await s(300); const n=document.querySelectorAll(${JSON.stringify(SEL)}).length; if(n===last){stable++; if(stable>=2) break;} else {stable=0;last=n;} }
  })()`, awaitPromise: true, returnByValue: true });

  const list = await S('Runtime.evaluate', { expression: `(function(){
    const out=[]; const SEL=${JSON.stringify(SEL)};
    document.querySelectorAll(SEL).forEach((el,i)=>{
      const cs=getComputedStyle(el); if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0) return;
      const r=el.getBoundingClientRect(); if(r.width<10||r.height<10) return;
      if(el===document.documentElement||el===document.body) return;
      if(r.width>=innerWidth-1&&r.height>=innerHeight-1) return;
      el.setAttribute('data-ink-idx', String(out.length));
      const txt=((el.innerText||el.value||el.getAttribute('aria-label')||el.getAttribute('title')||'')+'').trim().replace(/\\s+/g,' ').slice(0,40);
      out.push({route:${JSON.stringify(route)},i:out.length,tag:el.tagName.toLowerCase(),id:el.id||null,cls:(el.className&&el.className.toString?el.className.toString():'').slice(0,30),txt:txt,
        hook:(el.dataset&&Object.keys(el.dataset).length?'data-'+Object.keys(el.dataset)[0]:null)});
    });
    return out;
  })()`, returnByValue: true });

  for (const c of list.result.value) {
    // scroll it into view, re-measure, then capture just its box with the border trimmed off
    const box = await S('Runtime.evaluate', { expression: `(function(){
      const el=document.querySelector('[data-ink-idx="${c.i}"]'); if(!el) return null;
      el.scrollIntoView({block:'center',inline:'center'});
      const r=el.getBoundingClientRect(); const cs=getComputedStyle(el);
      const b=Math.max(1, parseFloat(cs.borderTopWidth)||0);
      return {x:r.left+b+1,y:r.top+b+1,w:Math.max(4,r.width-2*b-2),h:Math.max(4,r.height-2*b-2)};
    })()`, returnByValue: true });
    const b = box.result.value;
    if (!b) continue;
    await new Promise((r) => setTimeout(r, 60));
    let shot;
    try {
      shot = await S('Page.captureScreenshot', { format: 'png', clip: { x: b.x, y: b.y, width: b.w, height: b.h, scale: 4 } });
    } catch (e) { continue; }
    const file = path.join(OUT, `${route}-${c.i}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    index.push({ ...c, file, box: [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)] });
  }
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ size: SIZE, theme: THEME, lang: LANG, controls: index }, null, 1));
console.log('captured ' + index.length + ' boxes into ' + OUT);
await send('Target.closeTarget', { targetId }); ws.close(); process.exit(0);
