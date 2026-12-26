// buttons.mjs --size 360x800 --theme dark --lang ar [--routes room,books,...] [--open-profile] [--shot dir]
//
// Classifies every button-like control on every route of the Al-Hayat room, by measurement, and prints one JSON
// document per run:
//   blank      no accessible name and no visible mark (no text, no aria-label, no title, no icon)
//   clipped    the control's content is larger than its box, or a label's own text overflows its element
//   not-lift   a button the app styles as a button, with no depth at rest or no pressed transform
//   small      a tap target under 44x44 (only meaningful at a phone width)
// Nothing here is judged by looking at a picture; every flag is a computed value or a box.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = process.env.CDP_PORT || 9222;
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes(n);
const SIZE = arg('--size', '360x800');
const [W, H] = SIZE.split('x').map(Number);
const THEME = arg('--theme', 'dark');
const LANG = arg('--lang', 'ar');
const URL_ = arg('--url', 'http://localhost:8811/index.html');
const ROUTES = arg('--routes', 'room,books,code,tools,library,progress,settings,welcome').split(',');
const SHOTDIR = arg('--shot', null);
const OPEN_PROFILE = has('--open-profile');
const CLICKS = [];
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === '--click') CLICKS.push(process.argv[i + 1]);
const DPR = 2;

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
await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: W < 900, screenWidth: W, screenHeight: H });
await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const load = async (u) => {
  const done = new Promise((r) => { const on = (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Page.loadEventFired') { ws.removeEventListener('message', on); r(); } }; ws.addEventListener('message', on); });
  await S('Page.navigate', { url: u }); await done; await new Promise((r) => setTimeout(r, 700));
};
await load(URL_);
await S('Runtime.evaluate', { expression: `(function(){
  // EVERY VALUE IS JSON, because the app reads them with JSON.parse: a bare string falls back to the default
  // and the run silently measures the wrong theme and the wrong language.
  const J = (v) => JSON.stringify(v);
  localStorage.setItem('ah.name', J('قياس'));
  localStorage.setItem('ah.pending', J({name:'قياس',pin:'1234'}));
  localStorage.setItem('ah.permsAsked', J(true));
  localStorage.setItem('ah.theme', J(${JSON.stringify(THEME)}));
  localStorage.setItem('ah.lang', J(${JSON.stringify(LANG)}));
  localStorage.removeItem('ah.token');
  return 1})()`, returnByValue: true });
await load(URL_);

const CLASSIFY = `(async function(route){
  const sleep = ms => new Promise(r=>setTimeout(r,ms));
  const out = {route: route, controls: []};
  try { go(route); } catch (e) { out.error = 'go(' + route + '): ' + String(e); return out; }
  // CONTENT ARRIVES LATE ON SOME ROUTES. Classify when the control count has stopped changing, not at a fixed
  // delay: a tool list measured at 1.3s was 8 controls and 7 rows short of what the same screen showed a moment later.
  let last = -1, stable = 0;
  for (let i = 0; i < 14; i++) {
    await sleep(300);
    const n = document.querySelectorAll('button,a[href],[role=button],[data-go],[data-nav],[data-task],[data-opt],[data-ex],[data-legal],[data-lib],[data-scroll]').length;
    if (n === last) { stable++; if (stable >= 2) break; } else { stable = 0; last = n; }
  }
  ${CLICKS.length ? `try {
    for (const sel of ${JSON.stringify(CLICKS)}) {
      const t = document.querySelector(sel);
      if (!t) { out.clickMiss = (out.clickMiss || []).concat(sel); continue; }
      t.click(); await sleep(900);
      out.clicked = (out.clicked || []).concat(sel);
    }
  } catch (e) { out.clickError = String(e); }` : ''}
  ${OPEN_PROFILE ? `try {
    const slot = document.querySelector('[data-profile],[data-me],.hd-act,.avatar,.avbig,.hbrand .cmark') || null;
    if (slot) { slot.click(); await sleep(700); out.profileOpened = true; out.profileSlot = slot.tagName + '.' + (slot.className||''); }
    else out.profileOpened = false;
  } catch (e) { out.profileError = String(e); }` : ''}
  // every CSS rule that reacts to a press, read from the stylesheet TEXT. cssRules is unreadable here (the
  // sheet is fetched cross-origin by the page's own <link>), so the text is fetched and matched instead.
  let cssText = [...document.querySelectorAll('style')].map((n) => n.textContent).join('\\n');
  for (const l of document.querySelectorAll('link[rel=stylesheet]')) {
    try { const r = await fetch(l.href, { cache: 'force-cache' }); cssText += '\\n' + await r.text(); } catch (e) {}
  }
  const activeRules = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(cssText))) {
    const sel = m[1].trim(), body = m[2];
    if (!sel.includes(':active')) continue;
    const tm = /transform\\s*:\\s*([^;]+)/.exec(body);
    if (tm) activeRules.push({ sel: sel.replace(/\\s+/g, ' '), transform: tm[1].trim() });
  }
  const cleanSel = (s) => s.replace(/::?[a-zA-Z-]+(\\([^)]*\\))?/g, '').trim();
  const pressFor = (el) => {
    for (const r of activeRules) {
      for (const part of r.sel.split(',')) {
        const s = cleanSel(part);
        if (!s) continue;
        try { if (el.matches(s)) return r; } catch (e) {}
      }
    }
    return null;
  };
  const NAME_SEL = 'button,a[href],[role=button],input[type=button],input[type=submit],[data-go],[data-nav],[data-task],[data-opt],[data-ex],[data-legal],[data-scroll],[data-wsnew],[data-wsshare],[data-wsrename],[data-wsdel],[data-wstab],[data-wsfiles],[data-wskeys],[data-wsopen],[data-lib],[data-av],[data-jump],[data-cp],[data-booklook],[data-theme],[data-lang]';
  const seen = new Set();
  document.querySelectorAll(NAME_SEL).forEach((el) => {
    if (seen.has(el)) return; seen.add(el);
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    // THE PAGE IS NOT A CONTROL. <html data-lang> matched the hook sweep and was counted as one button the size
    // of the screen; anything that fills the viewport is the page, not something a finger presses.
    if (el === document.documentElement || el === document.body) return;
    if (r.width >= innerWidth - 1 && r.height >= innerHeight - 1) return;
    const text = (el.innerText || '').trim().replace(/\\s+/g,' ');
    const aria = el.getAttribute('aria-label') || '';
    const title = el.getAttribute('title') || '';
    const alt = el.getAttribute('alt') || '';
    const icon = [...el.querySelectorAll('svg,img')].some((n) => { const q = n.getBoundingClientRect(); return q.width >= 8 && q.height >= 8; });
    const svgTitle = [...el.querySelectorAll('svg title,svg > title')].map((n) => n.textContent.trim()).join(' ');
    const name = text || aria || title || alt || svgTitle || '';
    const before = getComputedStyle(el, '::before').content || '';
    const after = getComputedStyle(el, '::after').content || '';
    const pseudoMark = (before && before !== 'none' && before !== 'normal' && before !== '""') ||
                       (after && after !== 'none' && after !== 'normal' && after !== '""');
    const bgMark = cs.backgroundImage !== 'none';
    const childMark = [...el.children].some((n) => { const q = n.getBoundingClientRect(); return q.width >= 6 && q.height >= 6; });
    const labelEls = [...el.querySelectorAll('span,b,small,em,strong,i')].filter((n) => (n.innerText || '').trim());
    const labelOverflow = labelEls.some((n) => n.scrollWidth > n.clientWidth + 1);
    // THE LABEL ITSELF, MEASURED. A line box taller than the button is not a defect; a glyph outside the
    // button is. Range over the element's own text nodes gives the real painted rectangle.
    let textRect = null;
    try {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      const rs = [...rg.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
      if (rs.length) {
        const l = Math.min(...rs.map((q) => q.left)), rr = Math.max(...rs.map((q) => q.right));
        const t = Math.min(...rs.map((q) => q.top)), b = Math.max(...rs.map((q) => q.bottom));
        textRect = [l, t, rr, b];
      }
    } catch (e) {}
    const padL = r.left + (parseFloat(cs.paddingLeft) || 0), padR = r.right - (parseFloat(cs.paddingRight) || 0);
    const padT = r.top + (parseFloat(cs.paddingTop) || 0), padB = r.bottom - (parseFloat(cs.paddingBottom) || 0);
    // A LINE BOX THAT OVERFLOWS IS NOT A CUT GLYPH. Only a clipping context turns overflow into a cut, so the
    // element and its first two ancestors are asked whether they clip.
    let clips = false;
    for (let n = el, i = 0; n && i < 3; n = n.parentElement, i++) {
      const q = getComputedStyle(n);
      if (/hidden|clip|auto|scroll/.test(q.overflowX + q.overflowY)) {
        const b = n.getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && (el.getBoundingClientRect().right > b.right + 1 || el.getBoundingClientRect().bottom > b.bottom + 1 || el.getBoundingClientRect().left < b.left - 1)) { clips = true; break; }
        if (/hidden|clip/.test(q.overflowX + q.overflowY)) { clips = true; break; }
      }
    }
    const textOut = clips && textRect ? (textRect[0] < padL - 1 || textRect[2] > padR + 1 || textRect[1] < padT - 1 || textRect[3] > padB + 1) : false;
    const ellipsis = (cs.textOverflow === 'ellipsis') && (el.scrollWidth > el.clientWidth + 1);
    const cls = (el.className && el.className.toString) ? el.className.toString() : '';
    const radius = parseFloat(cs.borderTopLeftRadius) || 0;
    const press = pressFor(el);
    const appButton = /(^|\\s)(btn|btn-sm|go|hd-act|hero-btn|ah-btn|runbtn|expbtn|acchip|sw2|ws-tpl|lang-pick|run-glass|legal-a|opt)(\\s|$)/.test(cls);
    out.controls.push({
      route, tag: el.tagName.toLowerCase(), id: el.id || null, cls, name: name.slice(0, 60),
      x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
      off: r.top > innerHeight || r.bottom < 0,
      blank: !name && !icon && !pseudoMark && !bgMark && !childMark,
      textRect, textOut, ellipsis,
      clipped: (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 4 || labelOverflow || textOut || ellipsis),
      scroll: [el.scrollWidth, el.clientWidth, el.scrollHeight, el.clientHeight],
      shadow: cs.boxShadow === 'none' ? '' : cs.boxShadow,
      gradient: /gradient/.test(cs.backgroundImage) ? cs.backgroundImage.slice(0, 80) : '',
      radius: Math.round(radius),
      press: press ? press.transform : '',
      appButton,
      notLift: appButton ? (!(cs.boxShadow !== 'none') || !press) : null,
      small: (r.width < 44 || r.height < 44)
    });
  });
  out.activeRuleCount = activeRules.length;
  out.activeRuleSample = activeRules.slice(0, 6).map(function (r) { return r.sel.slice(0, 90); });
  return out;
})`;

const results = [];
for (const route of ROUTES) {
  const expr = `${CLASSIFY}(${JSON.stringify(route)})`;
  if (has('--dump-expr')) fs.writeFileSync('/tmp/last-expr.js', 'const f = ' + expr + '\n');
  const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    results.push({ route, error: (d.exception && (d.exception.description || d.exception.value)) || d.text });
    continue;
  }
  const doc = r.result.value;
  results.push(doc);
  const OUTLINE = arg('--outline', null);
  if (OUTLINE && doc && doc.controls) {
    const idx = doc.controls.map((c, i) => [c, i]).filter(([c]) => (OUTLINE === 'blank' ? c.blank : OUTLINE === 'clipped' ? c.clipped : OUTLINE === 'notlift' ? c.notLift : OUTLINE === 'small' ? c.small : false)).map(([, i]) => i);
    await S('Runtime.evaluate', { expression: `(function(){
      document.querySelectorAll('.__census').forEach((n) => n.remove());
      const list = ${JSON.stringify(idx)};
      const els = [...document.querySelectorAll(${JSON.stringify('button,a[href],[role=button],input[type=button],input[type=submit],[data-go],[data-nav],[data-task],[data-opt],[data-ex],[data-legal],[data-scroll],[data-wsnew],[data-wsshare],[data-wsrename],[data-wsdel],[data-wstab],[data-wsfiles],[data-wskeys],[data-wsopen],[data-lib],[data-av],[data-jump],[data-cp],[data-booklook],[data-theme],[data-lang]')})];
      let k = 0;
      for (const el of els) {
        const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        if (el === document.documentElement || el === document.body) continue;
        if (r.width >= innerWidth - 1 && r.height >= innerHeight - 1) continue;
        if (!list.includes(k)) { k++; continue; }
        k++;
        const box = document.createElement('div');
        box.className = '__census';
        box.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border:2px solid #ff3b30;border-radius:4px;left:' + (r.left - 2) + 'px;top:' + (r.top - 2) + 'px;width:' + (r.width + 4) + 'px;height:' + (r.height + 4) + 'px;box-shadow:0 0 0 1px rgba(0,0,0,.6)';
        document.body.appendChild(box);
      }
      return k;
    })()`, returnByValue: true });
    if (SHOTDIR) {
      const shot = await S('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(SHOTDIR, `${SIZE}-${THEME}-${LANG}-${route}-${OUTLINE}.png`), Buffer.from(shot.data, 'base64'));
    }
  }
  if (SHOTDIR) {
    fs.mkdirSync(SHOTDIR, { recursive: true });
    const shot = await S('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTDIR, `${SIZE}-${THEME}-${LANG}-${route}.png`), Buffer.from(shot.data, 'base64'));
  }
}
console.log(JSON.stringify({ size: SIZE, theme: THEME, lang: LANG, routes: results }, null, 1));
await send('Target.closeTarget', { targetId }); ws.close(); process.exit(0);
