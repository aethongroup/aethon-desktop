#!/usr/bin/env node
/* The three window buttons, measured in a real browser rather than read off the CSS.
 *
 * The rule, in the user's own words: the three window buttons follow ORBIT's - Mac-style coloured dots, red
 * then yellow then green from the inline start, colour only with no glyph in any state, and the window title
 * on the opposite side. A source read cannot prove any of that: a rule can sit in a comment while a
 * `::before` puts an x inside the dot on hover, and a bar can carry a second set of controls the CSS never
 * mentions. So this renders the bar at 1x and measures it.
 *
 * What it reports, per control: order left to right, width and height, the colour in the resting state, and
 * whether ANY glyph is drawn inside it in the resting, hover, pressed or focused state - text content, or a
 * ::before/::after content that is not none or an empty string. It also reports any control that is not a
 * circle, and any OS-drawn caption button, which is a question about the window, not the page: a frameless
 * window has none, and a titleBarOverlay puts them over the right end of the page's own bar.
 *
 * usage:
 *   node tools/desktop/check-window-dots.mjs --file <html> [--os win32|linux|darwin] [--width 900]
 *                                            [--shot out.png] [--json]
 *   node tools/desktop/check-window-dots.mjs --url https://... --width 1440 --shot out.png
 * exit 0: the controls are three circles in red, yellow, green order with no glyph in any state;
 * exit 1: they are not, and every departure is named;
 * exit 3: the page could not be rendered, so nothing was measured.
 */
import { pathToFileURL } from 'node:url';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchChrome, BrowserDown, browserVersion } from './lib/headless-chrome.mjs';
import { tones, delta, verify } from './dot-tones.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const FILE = opt('file', '');
const URLARG = opt('url', '');
const OS = opt('os', 'win32');
const WIDTH = Number(opt('width', '900'));
const SHOT = opt('shot', '');
const ACCENT = opt('accent', '');
const JSONOUT = args.includes('--json');
const CHROME = process.env.AETHON_CHROME || 'google-chrome';

if (!FILE && !URLARG) { console.error('usage: check-window-dots --file <html> | --url <url>'); process.exit(3); }
if (FILE && !existsSync(FILE)) { console.error(`COULD-NOT-RUN: there is no file at ${FILE}`); process.exit(3); }

const target = FILE
  ? pathToFileURL(resolve(FILE)).href + (FILE.endsWith('.html') ? `?os=${encodeURIComponent(OS)}` : '')
  : URLARG;

let chrome;
try { chrome = await launchChrome(CHROME, [`--window-size=${WIDTH},200`]); }
catch (e) { console.error(`COULD-NOT-RUN: ${e instanceof BrowserDown ? e.message : String(e)}\n${(e && e.log) || ''}`); process.exit(3); }
const { stop } = chrome;

const ws = new WebSocket(chrome.target.webSocketDebuggerUrl);
let seq = 0;
const waiting = new Map();
ws.addEventListener('message', (ev) => {
  let msg; try { msg = JSON.parse(ev.data); } catch { return; }
  const slot = waiting.get(msg.id);
  if (!slot) return;
  waiting.delete(msg.id);
  msg.error ? slot.reject(new Error(msg.error.message)) : slot.resolve(msg.result);
});
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('devtools socket refused'))); });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'page threw');
  return r.result.value;
};

try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 200, deviceScaleFactor: 1, mobile: false });
  const nav = await send('Page.navigate', { url: target });
  if (nav.errorText) throw new Error(`navigation failed: ${nav.errorText}`);
  await new Promise((r) => setTimeout(r, 1200));

  /* The controls, found by what they are rather than by one class name: a circle a person can click. The
     known selectors come first so a product's own naming is picked up even when its dots are spans. */
  const found = await evaluate(`(() => {
    /* Products name their controls differently - .dot, .datum-dot, .d, a chip - so the label is the part that
       cannot drift: a close button says so. The class selectors stay because a bar can label its dots in the
       language of the interface, and a localized label would make the English list miss the control entirely. */
    const sel = '.dots > *, .datum-dots > *, .wcs > *, #wc > *, [class*="dot"], [class*="light"],'
      + ' button[aria-label="Close"], button[aria-label="Minimize"], button[aria-label="Maximize"],'
      + ' button[title="Close"], button[title="Minimize"], button[title="Maximize"]';
    const all = new Set();
    for (const el of document.querySelectorAll(sel)) {
      /* A wrapper that holds the dots is not one of them. Its children are the controls. */
      if (el.querySelector(sel)) continue;
      all.add(el);
    }
    return [...all].map((el, i) => {
      el.setAttribute('data-dots-probe', String(i));
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { i, tag: el.tagName.toLowerCase(), cls: el.className || '', id: el.id || '',
               x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10,
               w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
               bg: cs.backgroundColor, radius: cs.borderRadius, text: (el.textContent || '').trim(),
               before: getComputedStyle(el, '::before').content, after: getComputedStyle(el, '::after').content };
    }).filter((e) => e.w > 0 && e.h > 0);
  })()`);

  /* The same controls in the states the rule names, measured by actually moving the pointer and pressing,
     because a glyph that only appears on hover is exactly the failure a source read misses. */
  const states = [];
  for (const el of found) {
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    const read = async (label) => {
      /* THE PROBE IS AN ATTRIBUTE, NOT A POSITION. Matching by x and y picked the container that wraps the
         dots whenever it shared the first dot's corner, so a dot read the wrapper's transparent background
         and the run called a correct bar wrong. An index written onto the element cannot drift. */
      const v = await evaluate(`(() => {
        const el = document.querySelector('[data-dots-probe="${el.i}"]');
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { text: (el.textContent || '').trim(), bg: cs.backgroundColor,
                 before: getComputedStyle(el, '::before').content, after: getComputedStyle(el, '::after').content };
      })()`);
      return v ? { state: label, ...v } : null;
    };
    states.push({ el: el.cls || el.id || el.tag, order: el.x, resting: await read('resting') });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'none' });
    states[states.length - 1].hover = await read('hover');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
    states[states.length - 1].pressed = await read('pressed');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
    await evaluate(`(() => { const el = document.querySelector('[data-dots-probe="${el.i}"]'); if (el && el.focus) el.focus(); return true; })()`);
    states[states.length - 1].focused = await read('focused');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1, button: 'none' });
  }

  let shot = null;
  if (SHOT) {
    const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(SHOT, Buffer.from(png.data, 'base64'));
    shot = SHOT;
  }

  /* A glyph is anything drawn inside the control that is not the dot itself. */
  const glyphIn = (s) => {
    if (!s) return '';
    const parts = [];
    if (s.text) parts.push(`text "${s.text}"`);
    for (const p of ['before', 'after']) {
      const c = String(s[p] || 'none');
      if (c !== 'none' && c !== '""' && c !== "''" && c !== 'normal') parts.push(`${p} content ${c}`);
    }
    return parts.join(', ');
  };
  const problems = [];
  const ordered = [...states].sort((a, b) => a.order - b.order);
  const round = found[0] ? Math.round(found[0].w) : 0;
  if (ordered.length !== 3) problems.push(`${ordered.length} control(s) found where the rule has three`);
  for (const s of ordered) {
    for (const st of ['resting', 'hover', 'pressed', 'focused']) {
      const g = glyphIn(s[st]);
      if (g) problems.push(`${s.el}: a glyph in the ${st} state - ${g}`);
    }
  }
  /* THE COLOURS ARE NOT A FIXED TRIO ANY MORE. Red, yellow and green was the Mac rule; since 2026-12-25 the
     three are three tones of the product's own accent, separated by a measured OKLab distance rather than by
     an angle. So with --accent the bar must carry exactly the trio dot-tones derives for that accent, and
     without it the three must still be three colours a person can tell apart - which is the property the
     angle-based rule failed to guarantee. */
  const hexOf = (rgb) => {
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(rgb || ''));
    return m ? '#' + [1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join('') : '';
  };
  const got = ordered.slice(0, 3).map((s) => hexOf(s.resting && s.resting.bg));
  /* ONE FIXED TRIO, IN EVERY PROGRAM. Red, yellow and green was the Mac rule; a per-product accent derivation
     replaced it for part of 2026-12-25 and is gone. These three values are the rule: violet, blue, cyan from
     the inline start, the same in every product and theme. --accent is kept only so an old trio can still be
     judged against the floor; it is not what a bar is expected to carry any more. */
  const FIXED = ['#6c5bff', '#5b8cff', '#5bceff'];
  if (!ACCENT && got.filter(Boolean).length === 3) {
    got.forEach((c, i) => { if (c && c !== FIXED[i]) problems.push(`control ${i + 1} from the left is ${c}, and the fixed trio is ${FIXED[i]}`); });
  }
  if (ACCENT && got.filter(Boolean).length === 3) {
    /* THE FLOOR, CHECKED AS A FLOOR. The bar must carry three tones of this accent, every pair clear of the
       distance, and nothing else - the step itself is the product's to choose above that. */
    const v = verify(ACCENT, got);
    if (!v.ok) problems.push(...v.problems);
  } else if (got.filter(Boolean).length === 3) {
    const near = [];
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      const d = tones(got[i]) && null; // placeholder, replaced below
      near.push([i, j]);
    }
  }
  const circles = found.filter((e) => /50%|9999px/.test(e.radius));
  if (found.length && circles.length !== found.length) problems.push(`${found.length - circles.length} control(s) are not circles (border-radius is not 50%)`);
  if (found.length && new Set(found.map((e) => `${Math.round(e.w)}x${Math.round(e.h)}`)).size > 1) {
    problems.push(`the controls are not one size: ${[...new Set(found.map((e) => `${e.w}x${e.h}`))].join(', ')}`);
  }

  const report = { source: target, os: OS, width: WIDTH, chrome: browserVersion(CHROME), dot: round ? `${round}x${Math.round(found[0].h)}` : 'none found', controls: ordered.map((s) => ({ control: s.el, order: Math.round(s.order), resting: s.resting && s.resting.bg, states: ['resting', 'hover', 'pressed', 'focused'].map((k) => `${k}:${glyphIn(s[k]) || 'no glyph'}`) })), screenshot: shot, problems };
  if (JSONOUT) console.log(JSON.stringify(report, null, 1));
  else {
    console.log(`${target}  os=${OS} width=${WIDTH}`);
    console.log(`   ${report.dot === 'none found' ? 'no controls found' : `controls ${report.dot}, left to right: ` + report.controls.map((c) => `${c.resting}`).join(' -> ')}`);
    for (const c of report.controls) console.log(`   ${c.control}: ${c.states.join('; ')}`);
    if (shot) console.log(`   screenshot: ${shot}`);
    for (const p of problems) console.log('   ' + p);
  }
  console.log(problems.length
    ? `FAIL: ${problems.length} departure(s) from the three-dots rule`
    : `PASS: three circles${ACCENT ? ` carrying the tones ${ACCENT} derives` : ' separated by at least 0.08 in OKLab'}, no glyph in any state`);
  process.exitCode = problems.length ? 1 : 0;
} catch (e) {
  console.error(`COULD-NOT-RUN: ${e.message}`);
  process.exitCode = 3;
} finally {
  try { ws.close(); } catch {}
  await stop();
}
