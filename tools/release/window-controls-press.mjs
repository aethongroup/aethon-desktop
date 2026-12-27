// Press one of the shell's window dots in the running app, the way a person presses it.
//
// The dots are drawn into the page by the shell's preload.js, so the only way to press one on a headless
// Windows runner is through the app's own debugging port - and it has to be a real press and release at the
// element's own centre, because a click that no mouse event produced cannot fail the way a person's click
// fails (covered by the drag strip, disabled, behind an overlay).
//
// It prints what it pressed and where, then exits: the OS state is read by window-controls-probe.ps1 around it,
// because only the OS knows whether the window actually moved.
//
//   node tools/release/window-controls-press.mjs --port 9333 --selector '#datum-max'
//   node tools/release/window-controls-press.mjs --port 9333 --list
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? dflt : v;
};
const PORT = Number(opt('port', '9333'));
const SELECTOR = opt('selector', '');
/* THE PRODUCT'S OWN THREE, NAMED BY THE CALLER. There is no default: this script used to list the room's three ids for
   every product, so on a product with its own bar it answered "the dots are not there" about buttons that product never
   had. Measured 2026-12-27 on LUCID 1.10.179, whose page draws .ab-close/.ab-min/.ab-max. */
const SELECTORS = (opt('selectors', '') || '').split(',').map((x) => x.trim()).filter(Boolean);
const LIST = argv.includes('--list');
const APP_MATCH = opt('app-match', 'lucid');

const RESULT = { port: PORT, selector: SELECTOR, found: false, box: null, pressed: false, dots: null, verdict: 'could-not-measure', why: '' };
function say(s) { console.log(s); }
function finish(code, verdict, why) {
  RESULT.verdict = verdict;
  RESULT.why = why;
  console.log('RESULT ' + JSON.stringify(RESULT));
  process.exit(code);
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(method + ' did not answer in 20s')); } }, 20000);
    });
  }
}

async function connect() {
  let list;
  try {
    const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
    list = await res.json();
  } catch (e) {
    finish(3, 'could-not-measure', 'nothing answered on 127.0.0.1:' + PORT + ' (' + e.message + '), so no window could be driven');
  }
  const pages = (list || []).filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!pages.length) finish(3, 'could-not-measure', 'the debugging port answered but lists no page target');
  const page = pages.find((t) => String(t.url || '').toLowerCase().includes(APP_MATCH))
    || pages.find((t) => /index\.html|app:\/\/|file:\/\//i.test(String(t.url || ''))) || pages[0];
  say('target: ' + page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('the websocket did not open in 20s')), 20000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(); });
    ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('the websocket reported an error before it opened')); });
  }).catch((e) => finish(3, 'could-not-measure', e.message));
  return new CDP(ws);
}

async function ev(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    throw new Error('the page threw -> ' + (d.exception && (d.exception.description || d.exception.value) || d.text));
  }
  return r.result ? r.result.value : undefined;
}

const cdp = await connect();
await cdp.send('Runtime.enable');

if (LIST) {
  if (SELECTORS.length === 0) finish(3, 'could-not-measure', 'this product declared no window-control selectors, so there is nothing here to look for and nothing to report about its buttons');
  /* NO BAR AND AN EMPTY BAR ARE DIFFERENT FACTS, AND THIS PROBE USED TO REPORT BOTH AS "the dots are null".
     Measured 2026-12-27 on LUCID 1.10.179's Windows leg: every dot came back null and nothing said whether the
     shell had drawn its bar at all - so the reader could not tell a preload that never injected from a bar whose
     buttons were removed, and the two have different fixes. RESULT.winbar now answers that separately, with the
     element's own rect and how many children it carries. */
  RESULT.winbar = await ev(cdp, `(function(){var b=document.getElementById('datum-winbar');if(!b)return null;var r=b.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),children:b.children.length,html:b.innerHTML.length};})()`);
  say('winbar: ' + JSON.stringify(RESULT.winbar));
  RESULT.dots = await ev(cdp, `(function(){var out={};${JSON.stringify(SELECTORS)}.forEach(function(s){var e=document.querySelector(s);if(!e){out[s]=null;return;}var r=e.getBoundingClientRect();out[s]={x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height),title:e.getAttribute('title')||''};});return out;})()`);
  say('dots: ' + JSON.stringify(RESULT.dots));
  finish(0, 'listed', '');
}

if (!SELECTOR) finish(3, 'could-not-measure', 'no --selector given, so nothing was pressed');

let box;
try {
  box = await ev(cdp, `(function(){var e=document.querySelector(${JSON.stringify(SELECTOR)});if(!e)return null;var r=e.getBoundingClientRect();if(!r.width||!r.height)return {zero:true};return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,disabled:!!e.disabled};})()`);
} catch (e) {
  finish(3, 'could-not-measure', 'the page could not be asked for ' + SELECTOR + ': ' + e.message);
}
if (!box) finish(1, 'measured-but-not-there', 'the element ' + SELECTOR + ' is not in the page, so the dot the user presses does not exist in this build');
if (box.zero) finish(1, 'measured-but-not-there', SELECTOR + ' has no size, so a press at it would land nowhere');
if (box.disabled) finish(1, 'measured-but-not-there', SELECTOR + ' is disabled');

RESULT.found = true;
RESULT.box = { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) };
const base = { x: RESULT.box.x, y: RESULT.box.y, button: 'left', clickCount: 1 };
await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: base.x, y: base.y, button: 'none' });
await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: 'mousePressed' }, base));
await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: 'mouseReleased' }, base));
RESULT.pressed = true;
say('pressed ' + SELECTOR + ' at ' + RESULT.box.x + ',' + RESULT.box.y + ' (element ' + RESULT.box.w + 'x' + RESULT.box.h + ')');
finish(0, 'pressed', '');
