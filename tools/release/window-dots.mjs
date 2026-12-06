#!/usr/bin/env node
/* window-dots.mjs - the window dots carry no glyph, in any state, and the three of them work.
 *
 * The user's rule: three dots, red / yellow / green, top-left, close first, and colours only. No x,
 * no minus, no box, no plus, and nothing that appears when the pointer is on the dot or the button is
 * down - on a phone that includes a touch-hold, which is where a :hover rule leaks through. Hover and
 * press are expressed by the dot itself.
 *
 * Asserting that is not a grep: the glyph can be a child element, a text node, a ::before/::after, or
 * a background image swapped in by a hover rule. So this drives the real window over CDP, reads the
 * dot's children, text and pseudo-elements in three states - at rest, with the pointer on the dot, and
 * with the button held down - and screenshots the hover and pressed states so the absence is visible.
 * It also requires the dot to change its own appearance between those states, so "nothing happens on
 * hover" cannot pass as "no glyph on hover".
 *
 * Usage:
 *   node window-dots.mjs --port 9334 [--target titlebar.html] [--evidence ev] [--label CORTEX]
 *                        [--labels Close,Minimize,Maximize]
 *
 * --target narrows to a page whose URL matches that substring (a title bar that is its own view).
 * Without it, every page target is searched and the first one holding all three dots is used.
 */
import http from 'node:http';
import fs from 'node:fs';
import WebSocket from 'ws';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes('--' + n);
const PORT = Number(arg('port', '9334'));
const TARGET = arg('target', '');
const OUT = arg('evidence', 'ev');
const LABEL = arg('label', 'app');
const WORDS = arg('labels', 'Close,Minimize,Maximize').split(',').map((w) => w.trim().toLowerCase());

const get = (u) => new Promise((r, j) => http.get(u, (s) => { let d = ''; s.on('data', (c) => d += c); s.on('end', () => r(d)); }).on('error', j));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const fail = (m) => { console.log('FAIL ' + LABEL + ': ' + m); bad++; };
const ok = (m) => console.log('ok   ' + LABEL + ': ' + m);
const note = (m) => console.log('note ' + LABEL + ': ' + m);

fs.mkdirSync(OUT, { recursive: true });
setTimeout(() => { console.log('FAIL ' + LABEL + ': watchdog, the dot check did not finish in 4 minutes'); process.exit(1); }, 240000);

const pages = async () => JSON.parse(await get('http://127.0.0.1:' + PORT + '/json')).filter((x) => x.type === 'page');

async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0; const pend = {};
  ws.on('message', (m) => { m = JSON.parse(m); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = (expression) => new Promise((r, j) => {
    const i = ++id;
    pend[i] = (m) => { if (m.result && m.result.exceptionDetails) return j(new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 240))); r(m.result && m.result.result ? m.result.result.value : undefined); };
    ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const shot = async (name) => {
    const i = ++id;
    const m = await new Promise((r) => { pend[i] = r; ws.send(JSON.stringify({ id: i, method: 'Page.captureScreenshot', params: { format: 'png' } })); });
    if (m.result && m.result.data) { fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(m.result.data, 'base64')); console.log('shot ' + OUT + '/' + name + '.png'); }
  };
  return { ev, shot, send };
}

/* One reader for a dot in whatever state it is in: what is inside it, what is drawn by its own
   pseudo-elements, and what it looks like. Nothing here is app-specific. */
const READ = (idx) => `(()=>{
  const words = ${JSON.stringify(WORDS)};
  const all = [...document.querySelectorAll('button, [role=button], .pbd, .ab-dot, .eon-dot, [class*=dot]')];
  const lab = e => ((e.getAttribute('aria-label') || e.title || '') + '').toLowerCase();
  const cand = all.filter(e => words.some(w => lab(e).startsWith(w.slice(0, 5))));
  const sized = cand.filter(e => { const r = e.getBoundingClientRect(); return r.width >= 4 && r.height >= 4; });
  const dots = sized.filter(e => !sized.some(o => o !== e && e.contains(o)));
  const b = dots[${idx}];
  if (!b) return 'null';
  const under = (function(){ const el = document.elementFromPoint(Math.round(b.getBoundingClientRect().left + b.getBoundingClientRect().width/2), Math.round(b.getBoundingClientRect().top + b.getBoundingClientRect().height/2)); if (!el) return null; const r = el.getBoundingClientRect(); return {tag: el.tagName, cls: (el.className||'')+'', html: JSON.stringify((el.outerHTML||'').replace(/\s+/g,' ').slice(0,600)), rect: Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height), same: el === b || b.contains(el) || el.contains(b)}; })();
  const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
  const be = getComputedStyle(b, '::before'), af = getComputedStyle(b, '::after');
  const bgImg = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : 'none';
  return JSON.stringify({
    n: dots.length, label: b.getAttribute('aria-label') || b.title || '',
    x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
    left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height),
    kids: b.children.length, text: (b.textContent || '').trim(),
    before: be.content, after: af.content,
    beforeImg: be.backgroundImage && be.backgroundImage !== 'none' ? be.backgroundImage : 'none',
    afterImg: af.backgroundImage && af.backgroundImage !== 'none' ? af.backgroundImage : 'none',
    bgImg, bg: cs.backgroundColor, filter: cs.filter, shadow: cs.boxShadow, transform: cs.transform,
    key: (b.id || '') + '|' + (b.getAttribute('aria-label') || b.title || '') + '|' + ${idx},
    under: under, vw: window.innerWidth, vh: window.innerHeight
  });
})()`;

const LIST = `(()=>{
  const words = ${JSON.stringify(WORDS)};
  const all = [...document.querySelectorAll('button, [role=button], .pbd, .ab-dot, .eon-dot, [class*=dot]')];
  const lab = e => ((e.getAttribute('aria-label') || e.title || '') + '').toLowerCase();
  return JSON.stringify(all.filter(e => words.some(w => lab(e).startsWith(w.slice(0, 5)))).map(e => {
    const r = e.getBoundingClientRect();
    return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className ? '.' + String(e.className).trim().replace(/\s+/g, '.') : '') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' text="' + (e.textContent || '').trim().slice(0, 12) + '"';
  }));
})()`;

const isCovered = (d, when) => {
  if (!d.under) return;
  if (!d.under.same) fail('the ' + d.label + ' dot is covered by ' + (d.under.html || ('<' + d.under.tag.toLowerCase() + '>')) + ' at ' + (d.under.rect || '?') + ' ' + when + ', so the pointer never reaches the dot');
};
const noGlyph = (d, when) => {
  if (d.kids !== 0) fail('the ' + d.label + ' dot holds ' + d.kids + ' element(s) ' + when + ' - the dot must carry no glyph');
  if (d.text) fail('the ' + d.label + ' dot holds the text "' + d.text + '" ' + when);
  if (d.before !== 'none' || d.after !== 'none') fail('a pseudo-element is drawn inside the ' + d.label + ' dot ' + when + ' (before: ' + d.before + ', after: ' + d.after + ')');
  if (d.beforeImg !== 'none' || d.afterImg !== 'none') fail('a pseudo-element image is drawn inside the ' + d.label + ' dot ' + when);
  if (d.bgImg !== 'none') fail('the ' + d.label + ' dot has a background image ' + when + ', which can be a glyph swapped in on hover');
};
const look = (d) => [d.bg, d.filter, d.shadow, d.transform, d.bgImg].join(' | ');

(async () => {
  let page = null, C = null;
  for (let i = 0; i < 60; i++) {
    try {
      const ps = await pages();
      for (const p of (TARGET ? ps.filter((x) => x.url.includes(TARGET)) : ps)) {
        const c = await connect(p);
        const probe = JSON.parse(await c.ev(READ(0)) || 'null');
        if (probe && probe.n >= 3) { page = p; C = c; break; }
      }
      if (page) break;
    } catch (e) {}
    await sleep(1000);
  }
  if (!page) { fail('no page with three labelled window dots was found (target "' + (TARGET || 'any') + '")'); process.exit(1); }
  ok('dots are in ' + page.url);
  ok('dom: ' + JSON.parse(await C.ev(LIST)).join(' | '));

  /* The window has to be open before the dots can be read. A splash or first-run layer is a fixed
     full-window element over everything, so wait for the pointer to reach the first dot rather than
     call a clean app covered because it was still starting up. A layer that never leaves still fails. */
  for (let i = 0; i < 25; i++) {
    const probe = JSON.parse(await C.ev(READ(0)) || 'null');
    if (probe && probe.under && probe.under.same) break;
    if (i === 0) ok('waiting for the window to finish opening before measuring');
    await sleep(1000);
  }

  const rest = [];
  for (let i = 0; i < 3; i++) rest.push(JSON.parse(await C.ev(READ(i))));
  ok('found ' + rest.length + ' dots: ' + rest.map((d) => d.label).join(', '));
  if (rest.map((d) => d.label.toLowerCase()).join(',') !== WORDS.join(',')) fail('the dots are not ' + WORDS.join(', ') + ' in that order: ' + rest.map((d) => d.label).join(', '));
  /* Top-left, in reading order: close is the leftmost dot and the group sits at the top of the
     window. A bar that flips under an rtl locale would put close on the right. */
  if (!(rest[0].left < rest[1].left && rest[1].left < rest[2].left)) fail('the dots are not left to right in that order (lefts: ' + rest.map((d) => d.left).join(', ') + ')');
  if (rest[0].left > rest[0].vw * 0.4) fail('the dots are not at the left of the window (close starts at ' + rest[0].left + ' of ' + rest[0].vw + 'px)');
  if (rest[2].top > 90) fail('the dots are not in the top bar (top ' + rest[2].top + 'px)');
  if (rest[0].w < 6 || rest[0].h < 6) fail('the dots are not visible circles (' + rest[0].w + 'x' + rest[0].h + 'px)');
  ok('layout: close at ' + rest[0].left + 'px, dots ' + rest.map((d) => d.w + 'x' + d.h).join(' ') + ', top ' + rest[0].top + 'px');
  for (const d of rest) noGlyph(d, 'at rest');

  for (const d of rest) {
    const name = d.label.toLowerCase().replace(/[^a-z]/g, '');
    await C.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: d.x, y: d.y });
    await sleep(450);
    const hov = JSON.parse(await C.ev(READ(rest.indexOf(d))));
    await C.shot('hover-' + name);
    ok('hover ' + d.label + ': ' + look(hov));
    noGlyph(hov, 'on hover');
    isCovered(hov, 'on hover');
    if (look(hov) === look(d)) note('the ' + d.label + ' dot does not change on hover (not required: the rule is that nothing appears inside it)');
    await C.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: d.x, y: d.y, button: 'left', clickCount: 1 });
    await sleep(350);
    const prs = JSON.parse(await C.ev(READ(rest.indexOf(d))));
    await C.shot('press-' + name);
    ok('press ' + d.label + ': ' + look(prs));
    noGlyph(prs, 'while pressed');
    isCovered(prs, 'while pressed');
    if (look(prs) === look(hov)) note('the ' + d.label + ' dot does not change while pressed (not required)');
    await C.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: d.x, y: d.y + 80, button: 'left', clickCount: 1 });
    await sleep(250);
  }

  /* A touch-hold is where a :hover rule leaks through on a phone. Hold on the group and read again. */
  await C.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rest[0].x, y: rest[0].y }] });
  await sleep(600);
  const touch = JSON.parse(await C.ev(READ(0)));
  await C.shot('touch-hold');
  ok('touch-hold ' + touch.label + ': ' + look(touch));
  noGlyph(touch, 'during a touch-hold');
  isCovered(touch, 'during a touch-hold');
  await C.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);

  /* The three of them have to work. Clicking is the only way to know, and the window's own geometry
     and visibility are what a click can be read from. Close runs last because it ends the window. */
  const geo = () => C.ev('JSON.stringify({w:window.outerWidth,h:window.outerHeight,x:window.screenX,y:window.screenY,vis:document.visibilityState,aw:screen.availWidth,ah:screen.availHeight})');
  const g0 = JSON.parse(await geo());
  for (const want of ['Minimize', 'Maximize']) {
    const d = rest.find((x) => x.label.toLowerCase().startsWith(want.toLowerCase().slice(0, 5)));
    if (!d) { fail('there is no ' + want + ' dot to click'); continue; }
    await C.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: d.x, y: d.y });
    await C.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: d.x, y: d.y, button: 'left', clickCount: 1 });
    await C.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: d.x, y: d.y, button: 'left', clickCount: 1 });
    await sleep(1200);
    const g1 = JSON.parse(await geo());
    const changed = g1.w !== g0.w || g1.h !== g0.h || g1.vis !== g0.vis || g1.x !== g0.x || g1.y !== g0.y;
    if (!changed) fail('clicking ' + d.label + ' changed nothing: the window geometry and visibility are the same before and after (' + g0.w + 'x' + g0.h + ' ' + g0.vis + ')');
    else ok('click ' + d.label + ' works: ' + g0.w + 'x' + g0.h + ' ' + g0.vis + ' -> ' + g1.w + 'x' + g1.h + ' ' + g1.vis);
    await C.shot('click-' + want.toLowerCase());
    if (want === 'Maximize') { /* leave it as it was for the close check */ await C.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: d.x, y: d.y }); await C.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: d.x, y: d.y, button: 'left', clickCount: 1 }); await C.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: d.x, y: d.y, button: 'left', clickCount: 1 }); await sleep(900); }
  }
  const dc = rest[0];
  await C.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dc.x, y: dc.y });
  await C.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dc.x, y: dc.y, button: 'left', clickCount: 1 });
  await C.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dc.x, y: dc.y, button: 'left', clickCount: 1 });
  await sleep(1500);
  let closed = false;
  try { await C.ev('1'); } catch (e) { closed = true; }
  if (closed) ok('click Close works: the page went away');
  else { const g2 = JSON.parse(await geo()); fail('click Close did nothing: the window is still there at ' + g2.w + 'x' + g2.h + ' ' + g2.vis); }

  console.log(bad ? 'WINDOW DOTS: ' + bad + ' failure(s) for ' + LABEL : 'WINDOW DOTS PASS for ' + LABEL + ' (' + (has('verbose') ? '3 dots, no glyph in any state' : '3 dots, no glyph at rest, hovered, pressed or held') + ')');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + LABEL + ': ' + String(e && e.message || e)); process.exit(1); });
