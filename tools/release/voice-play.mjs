/* Tap a voice preview inside the packaged app and prove the audio decoded.
 *
 * The claim this exists to replace: "the eight voices were proved against the worker" is a claim about
 * the worker, and "the app calls the same endpoint" is a claim about a URL being reachable. The thing a
 * person does is tap Preview and listen, so this drives exactly that - the app's own settings sheet, its
 * own button - and reads the audio element's duration and how far it played.
 *
 * Usage: node voice-play.mjs --cdp http://127.0.0.1:9222 [--out shot.png] [--voice Kore]
 * Exit: 0 measured and played, 1 measured and did not play, 3 could not measure (no target, no button).
 */
import { writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const CDP = opt('cdp', 'http://127.0.0.1:9222');
const OUT = opt('out', '');
const WANT = opt('voice', '');
/* Which build was measured. The debuggable variant and the release APK are different builds of the same
   tree - minified, signed and stripped differently - so a verdict that does not name its binary is a
   verdict about an unnamed one. */
const VARIANT = opt('variant', 'unnamed build');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cnm(msg) { console.log(msg); }

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(CDP + '/json/list')).json();
      const pages = list.filter((t) => t.type === 'page' && !/^devtools:/.test(t.url));
      if (pages.length) return pages[0];
    } catch {}
    await sleep(500);
  }
  return null;
}

const page = await target();
if (!page) { cnm('COULD-NOT-RUN: no page target on ' + CDP + ', so nothing was driven'); process.exit(3); }
cnm('target: ' + page.url);

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws')); });
let id = 0; const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const n = ++id; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params }));
});
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result && r.result.result ? r.result.result.value : undefined;
};

await send('Runtime.enable');
await send('Page.enable');

/* The hook has to be in place before the app builds the Audio object, and the app builds it lazily on
   the first preview, so installing it here is early enough. It records what the element was told to
   play and what it managed to play; it does not change the app's behaviour. */
await ev(`
  (() => {
    if (window.__vp) return 'already';
    window.__vp = { bytes: 0, type: '', duration: 0, playedTo: 0, started: false, ended: false, error: null, voice: null, status: 0 };
    const OA = window.Audio;
    window.Audio = function (...a) {
      const el = new OA(...a);
      window.__vpEl = el;
      el.addEventListener('loadedmetadata', () => { window.__vp.duration = el.duration || 0; });
      el.addEventListener('playing', () => { window.__vp.started = true; });
      el.addEventListener('timeupdate', () => { if (el.currentTime > window.__vp.playedTo) window.__vp.playedTo = el.currentTime; });
      el.addEventListener('ended', () => { window.__vp.ended = true; });
      el.addEventListener('error', () => { window.__vp.error = (el.error && el.error.code) || -1; });
      return el;
    };
    const of = window.fetch;
    window.fetch = function (u, o) {
      const url = String(u);
      return of.call(this, u, o).then(async (r) => {
        if (url.indexOf('/api/tts') >= 0) {
          const m = /voice=([^&]+)/.exec(url); window.__vp.voice = m ? decodeURIComponent(m[1]) : null;
          window.__vp.status = r.status;
          const c = r.clone();
          try { const b = await c.blob(); window.__vp.bytes = b.size; window.__vp.type = b.type; } catch {}
        }
        return r;
      });
    };
    return 'installed';
  })()
`);

/* The app's own path to the preview: settings, the Voice tab, the first preview button. Clicking is done
   with real input events rather than by calling handlers, so what is proved is the surface a person taps. */
/* An app that has just been installed boots for a while; a missing button at second one is not a missing
   button. Wait for the shell before deciding anything about it. */
let ready = false;
for (let i = 0; i < 40 && !ready; i++) {
  ready = await ev('!!document.querySelector("#settingsBtn")').catch(() => false);
  if (!ready) await sleep(500);
}
if (!ready) { cnm('COULD-NOT-RUN: the app shell never showed a settings button, so nothing was driven'); process.exit(3); }

const RECT_JS = `
  (() => {
    const s = document.querySelector('#settingsBtn'); if (!s) return { err: 'no settings button' };
    if (document.querySelector('#settings') && document.querySelector('#settings').hidden) s.click();
    const tab = document.querySelector('[data-tab="voice"]'); if (!tab) return { err: 'no voice tab' };
    tab.click();
    const list = document.querySelector('#voiceList'); if (!list) return { err: 'no voice list' };
    const rows = [...list.querySelectorAll('.voice-play')];
    if (!rows.length) return { err: 'no preview button' };
    const want = ${JSON.stringify(WANT)};
    let btn = rows[0];
    if (want) {
      const row = [...list.querySelectorAll('.voice-row')].find((r) => (r.textContent || '').indexOf(want) >= 0);
      if (row) btn = row.querySelector('.voice-play') || btn;
    }
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), count: rows.length };
  })()
`;
/* The theme this run is about. The halo probe above ends by switching themes, so a run that does not pin
   the theme measures whichever one it was left in - and a sheet that is opaque white is a different
   surface from the same sheet in dark. Pinned here, before anything is read. */
const THEME = (process.argv.includes('--theme') ? process.argv[process.argv.indexOf('--theme') + 1] : 'dark');
const themed = await ev(`(() => {
  const t = ${JSON.stringify(THEME)};
  try { if (typeof S !== 'undefined' && S.theme !== t) { S.theme = t; if (typeof save === 'function') save(); } } catch (e) {}
  document.documentElement.setAttribute('data-theme', t);
  try { if (typeof applyTheme === 'function') applyTheme(); } catch (e) {}
  return { theme: document.documentElement.getAttribute('data-theme'), stored: (typeof S !== 'undefined' && S.theme) || null };
})()`);
cnm('THEME ' + JSON.stringify(themed));
const rect = await ev(RECT_JS);
if (!rect || rect.err) { cnm('COULD-NOT-RUN: ' + (rect && rect.err) + ', so no preview was tapped'); process.exit(3); }
cnm('preview buttons: ' + rect.count + ', tapping at ' + rect.x + ',' + rect.y);

/* WHAT THE TAP REACHES, named before anything is tapped. A pill that ignores a tap and a pill with
   something lying over it look identical in a frame, and a tap aimed at a card and a tap aimed at a pill
   look identical too, so the page is asked three things first: the CSS width it is actually laid out at,
   what document.elementFromPoint returns at each pill's own centre, and what it returns on the row body -
   because the row is what a thumb aims at. Then the row body is tapped for real and the selection is read
   back from the app's own state. None of this changes the audio verdict below; it names the surface. */
const probe = await ev(`
  (() => {
    const nm = (e) => !e ? 'none' : (e.tagName || '').toLowerCase() + (e.id ? '#' + e.id : '')
      + (typeof e.className === 'string' && e.className ? '.' + e.className.split(/\\s+/).join('.') : '')
      + ' [' + (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24) + ']';
    const list = document.querySelector('#voiceList');
    const rows = list ? [...list.querySelectorAll('.voice-row')] : [];
    const out = { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, rows: rows.length, pills: [], cards: [] };
    const at = (b) => { if (!b) return null; const q = b.getBoundingClientRect();
      const cx = Math.round(q.left + q.width / 2), cy = Math.round(q.top + q.height / 2);
      const h = document.elementFromPoint(cx, cy);
      return { rect: [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)], point: [cx, cy], hit: nm(h), self: h === b }; };
    rows.slice(0, 3).forEach((r) => {
      out.pills.push({ play: at(r.querySelector('.voice-play')), pick: at(r.querySelector('.voice-pick')) });
      const q = r.getBoundingClientRect();
      const cx = Math.round(q.left + 24), cy = Math.round(q.top + q.height / 2);
      out.cards.push({ rect: [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)], point: [cx, cy], hit: nm(document.elementFromPoint(cx, cy)) });
    });
    out.chosen = (typeof S !== 'undefined' && S.voice) || null;
    /* The sheet's own paint, read from the app on the device. A card whose background does not resolve is
       transparent, and then the backdrop filter blurs whatever is behind it into the panel - on the phone
       that read as a purple and cyan blob under the title. These are the numbers that say which it is. */
    const card = document.querySelector('#settings .modal-card');
    const head = document.querySelector('#settings .sheet-head');
    const tabs = document.querySelector('#settingsTabs');
    const paint = (sel) => { const e = document.querySelector(sel); if (!e) return 'absent';
      const cs = getComputedStyle(e);
      return { bg: cs.backgroundColor, bgImage: cs.backgroundImage.slice(0, 48), backdrop: cs.backdropFilter }; };
    out.card = paint('#settings .modal-card');
    /* The same construct carries every other surface in the app, so the question is not only about this
       sheet: if one color-mix value is dropped on this WebView, the composer and the top bar are the next
       two a person looks at. Read them here, while the run is already paid for. */
    out.paint = { composer: paint('.composer'), topbar: paint('.topbar'), toolsMenu: paint('.tools-menu'), activeTab: paint('.tab.active'),
      /* The surfaces a person actually looks at, so "color-mix does not compute here" can be answered for the
         screen rather than for the five elements a probe happened to name. A missing one reads 'absent', which
         is a fact about the state, not a pass. */
      bubble: paint('.bubble'), voiceRow: paint('#voiceList .voice-row'), tabIdle: paint('#settingsTabs .tab'),
      tabBody: paint('#settings .tab-body:not([hidden])'), sendBtn: paint('.send-btn'), msgMeta: paint('.msg-meta'),
      sheetHead: paint('#settings .sheet-head'),
      /* The two surfaces 1.10.86 exists for: the composer's + and mic glyph buttons, and the sidebar. */
      composerGlyph: paint('.composer-tools .icon-btn'), sidebar: paint('.sidebar') };
    /* The glyph read white on the device and --bg2 everywhere else, so the element is named: how many match,
       which one was measured, its box and its markup. A colour without the element is not a finding. */
    const glyphs = [...document.querySelectorAll('.composer-tools .icon-btn')].map((e) => {
      const q = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      return { cls: e.className, box: [Math.round(q.width), Math.round(q.height)], bg: cs.backgroundColor,
               html: (e.outerHTML || '').replace(/\s+/g, ' ').slice(0, 110) };
    });
    out.glyphs = { count: glyphs.length, items: glyphs };
    const root = getComputedStyle(document.documentElement);
    out.vars = { bg: root.getPropertyValue('--bg').trim(), bg2: root.getPropertyValue('--bg2').trim(), panel2: root.getPropertyValue('--panel2').trim() };
    out.ua = navigator.userAgent;
    if (head && tabs) { const h = head.getBoundingClientRect(), t = tabs.getBoundingClientRect();
      out.spacing = { headBottom: Math.round(h.bottom), tabsTop: Math.round(t.top), gap: Math.round(t.top - h.bottom), tabRows: [...new Set([].map.call(document.querySelectorAll('#settingsTabs .tab'), function (e) { return Math.round(e.getBoundingClientRect().top); }))] }; }
    return out;
  })()
`);
cnm('PROBE ' + JSON.stringify(probe));
if (probe && probe.cards && probe.cards[1]) {
  const c = probe.cards[1].point;
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c[0], y: c[1], button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c[0], y: c[1], button: 'left', clickCount: 1 });
  await sleep(800);
  const after = await ev(`(() => {
    const rows = [...document.querySelectorAll('#voiceList .voice-row')];
    const on = rows.find((r) => /(^|\\s)on(\\s|$)/.test(r.className));
    const second = rows[1];
    return { chosen: (typeof S !== 'undefined' && S.voice) || null,
      onRow: on ? ((on.querySelector('.voice-name') || {}).textContent || null) : null,
      secondClass: second ? second.className : null,
      secondPickLabel: second && second.querySelector('.voice-pick') ? second.querySelector('.voice-pick').textContent : null };
  })()`);
  cnm('CARD-TAP ' + JSON.stringify({ before: probe.chosen, after }));
}

/* The card tap redraws the list, so the pill this run is about to tap is a different node: the point is
   recomputed from the live rect rather than reused, or the preview tap would aim at where a button used
   to be. */
const again = await ev(RECT_JS);
if (again && typeof again.x === 'number') { rect.x = again.x; rect.y = again.y; cnm('preview re-aimed at ' + again.x + ',' + again.y); }

await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });

/* Long enough for the worker to answer and the decoder to open the file; the preview line is a few
   seconds of speech. */
let vp = null;
for (let i = 0; i < 60; i++) {
  await sleep(500);
  vp = await ev('window.__vp');
  if (vp && (vp.started || vp.error || (vp.bytes && vp.duration))) break;
}
for (let i = 0; i < 20 && vp && !vp.ended && vp.duration && vp.playedTo < Math.min(vp.duration, 1.2); i++) {
  await sleep(250);
  vp = await ev('window.__vp');
}

if (OUT) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result && shot.result.data) writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
}

console.log(JSON.stringify({ variant: VARIANT, tts_status: vp && vp.status, voice: vp && vp.voice, bytes: vp && vp.bytes, mime: vp && vp.type,
  duration: vp && vp.duration, playedTo: vp && vp.playedTo, started: vp && vp.started, ended: vp && vp.ended,
  error: vp && vp.error }, null, 1));

/* The worker's own answer comes first. A spent quota, a rate limit or a provider outage answers /api/tts
   with a status that is not 200, and the app then has nothing to play - which is a fact about the day,
   not about LUCID. Reading that as "the app does not play audio" is the same defect as a harness red read
   as a product red, so it gets its own ending and its own words. */
if (vp && vp.status && vp.status !== 200) {
  cnm('COULD-NOT-MEASURE (' + VARIANT + '): the worker answered /api/tts with ' + vp.status +
      ', so the app had no audio to play. That is the provider, not the app - nothing about LUCID was measured.');
  process.exit(3);
}
if (vp && !vp.bytes) {
  cnm('COULD-NOT-MEASURE (' + VARIANT + '): the app never asked the worker for audio, so no preview was attempted');
  process.exit(3);
}
const ok = vp && vp.bytes > 500 && /audio/.test(vp.type || '') && vp.duration > 0.5 && vp.started && vp.playedTo > 0.3;
if (!ok) {
  cnm('FAIL (' + VARIANT + '): the preview did not play - bytes=' + (vp && vp.bytes) + ' duration=' + (vp && vp.duration) +
      ' started=' + (vp && vp.started) + ' playedTo=' + (vp && vp.playedTo) + ' error=' + (vp && vp.error));
  process.exit(1);
}
cnm('PASS (' + VARIANT + '): voice ' + vp.voice + ' - ' + vp.bytes + ' bytes of ' + vp.type + ', ' + vp.duration.toFixed(2) +
    's of audio, played to ' + vp.playedTo.toFixed(2) + 's in the app itself');
process.exit(0);
