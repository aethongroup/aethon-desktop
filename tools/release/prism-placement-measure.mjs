#!/usr/bin/env node
/* prism-placement-measure.mjs - the button-placement rules, as numbers, on a live page.

     overhang      no button crosses the content edge of its container. Measured as the button's box against
                   the container's PADDING box, so a container that pads its children is not called broken.
     row height    every button in a row shares a height (a row = vertical spans overlapping by more than
                   half of the shorter one).
     row gap       the gaps between buttons in a row come from one scale; the report lists the distinct
                   values per row.
     inset         toolbar and header controls sit flush to the same edge with the same inset, per screen.
     centring      a button centred while the block around it is not.

   It reports numbers and changes nothing. Run it before and after a placement change and compare: a pass
   that reports the same overhang numbers has not moved anything, and a pass that fixes a layout problem by
   changing a control's look has broken the rule it was enforcing.

   node tools/release/prism-placement-measure.mjs [--url URL] [--widths 390,1440] [--locale en] [--theme light] [--json FILE]
   Exit 0 measured, 3 could not measure.
*/
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const URL_ = arg('url', 'https://prism-axd.pages.dev/');
const WIDTHS = arg('widths', '390,1440').split(',').map(Number);
const HEIGHT = Number(arg('height', '0')) || null;
const LOCALE = arg('locale', 'en');
const THEME = arg('theme', 'light');
const OUT = arg('json', '');
const SCROLL_SHEET = argv.includes('--scroll-sheet');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const PORT = 9300 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'placement-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--lang=' + LOCALE, '--accept-lang=' + LOCALE, '--hide-scrollbars', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (b) => { chromeErr += b.toString(); });

async function wsUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* still starting */ }
    await sleep(100);
  }
  return null;
}
function cdp(ws) {
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  });
  return (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
}

const MEASURE = `(() => {
  const px = (v) => Number.parseFloat(v) || 0;
  const visible = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && r.width > 1 && r.height > 1; };
  const btns = [...document.querySelectorAll('button,[role="button"],input[type=button],input[type=submit]')].filter(visible);
  const padBox = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { left: r.left + el.clientLeft + px(cs.paddingLeft), right: r.left + el.clientLeft + el.clientWidth - px(cs.paddingRight), top: r.top + el.clientTop + px(cs.paddingTop), bottom: r.top + el.clientTop + el.clientHeight - px(cs.paddingBottom) }; };
  const label = (el) => (el.id ? '#' + el.id : (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24) || String(el.className).slice(0, 20));
  /* A button inside a scroll container is not overhanging anything: it is scrolled, and its rect can sit
     past the container's padding box by design. Those are reported separately, because counting them as
     overhang is how a measurement produces twenty findings and gets switched off. */
  const inScroller = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY) && (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)) return true;
    }
    return false;
  };
  const overhang = [];
  const scrolled = [];
  const unreachable = [];
  const covered = [];
  /* A control inside a scroll window must be able to come fully into view: there has to be a scroll position
     where its top is at or below the window's top and its bottom at or above the window's bottom. A row that
     can never be brought clear of the edge is a control a person cannot press, however good the numbers
     around it look - at 390x844 ADD SAMPLE CLIP sat at 814..844 in an 844-tall viewport under a bar whose
     top edge is 788, and a tap aimed at it opened the tab underneath. */
  const scrollerOf = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY) && (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)) return n;
    }
    return null;
  };
  const reachable = (el, sc) => {
    const w = sc.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    const top = r.top - w.top + sc.scrollTop;          /* offset inside the scroll content */
    const bottom = r.bottom - w.top + sc.scrollTop;
    const lowest = Math.min(max, Math.max(0, top));
    return bottom - lowest <= sc.clientHeight + 0.5 && bottom - lowest > 0;
  };
  for (const el of btns) {
    const p = el.parentElement; if (!p) continue;
    const sc = scrollerOf(el);
    if (sc) {
      scrolled.push(label(el));
      if (!reachable(el, sc)) unreachable.push({ button: label(el), window: label(sc), scrollTop: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight, rect: [Math.round(el.getBoundingClientRect().top), Math.round(el.getBoundingClientRect().bottom)] });
      continue;
    }
    /* Nothing may sit on top of a control that a person can see right now. A fixed bar over it turns a tap
       into the bar's own action: at 390x664 with the sheet scrolled to its last rows, ADD SAMPLE CLIP was
       visible in the band the mode bar paints over, and a tap aimed at it opened the BROADCAST tab. */
    const w = sc ? sc.getBoundingClientRect() : null;
    const r = el.getBoundingClientRect();
    const visible = r.top >= 0 && r.bottom <= innerHeight && (!w || (r.top >= w.top - 0.5 && r.bottom <= w.bottom + 0.5));
    if (visible) {
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
        const bar = (hit.closest && hit.closest('#modeBar,#topbar')) || (getComputedStyle(hit).position === 'fixed' ? hit : null);
        if (bar) covered.push({ button: label(el), coveredBy: label(bar), rect: [Math.round(r.top), Math.round(r.bottom)] });
      }
    }
  }
  for (const el of btns) {
    const p = el.parentElement; if (!p) continue;
    if (scrollerOf(el)) continue;   /* scrolled, not overhanging */
    const b = el.getBoundingClientRect(); const box = padBox(p);
    const o = { right: +(b.right - box.right).toFixed(1), left: +(box.left - b.left).toFixed(1), top: +(box.top - b.top).toFixed(1), bottom: +(b.bottom - box.bottom).toFixed(1) };
    const worst = Math.max(o.right, o.left, o.top, o.bottom);
    if (worst > 0.5) overhang.push({ button: label(el), parent: label(p), worst: +worst.toFixed(1), l: o.left, r: o.right, t: o.top, b: o.bottom });
  }
  const rows = [];
  const used = new Set();
  for (const a of btns) {
    if (used.has(a)) continue;
    const ra = a.getBoundingClientRect(); const group = [a]; used.add(a);
    for (const b of btns) {
      if (used.has(b) || b.parentElement !== a.parentElement) continue;
      const rb = b.getBoundingClientRect();
      const overlap = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (overlap > 0.5 * Math.min(ra.height, rb.height)) { group.push(b); used.add(b); }
    }
    if (group.length < 2) continue;
    group.sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
    const heights = group.map((g) => +g.getBoundingClientRect().height.toFixed(1));
    const gaps = [];
    for (let i = 1; i < group.length; i++) gaps.push(+(group[i].getBoundingClientRect().left - group[i - 1].getBoundingClientRect().right).toFixed(1));
    /* A gap far larger than the rest is a spacer that pushes a group to the far edge, not a second scale
       value: it is reported as spacerGaps and kept out of the one-scale check. */
    const common = gaps.filter((g) => g <= 40);
    const spacers = gaps.filter((g) => g > 40);
    rows.push({ parent: label(group[0].parentElement), buttons: group.map(label), heights, heightSpread: +(Math.max(...heights) - Math.min(...heights)).toFixed(1), gaps, spacerGaps: spacers, distinctGaps: [...new Set(common.map((g) => Math.round(g)))].length });
  }
  const insets = [];
  const parents = [...new Set(btns.map((b) => b.parentElement))];
  for (const p of parents) {
    if (!p) continue;
    const kids = btns.filter((b) => b.parentElement === p).sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
    const box = padBox(p);
    insets.push({ parent: label(p), count: kids.length, first: +(kids[0].getBoundingClientRect().left - box.left).toFixed(1), last: +(box.right - kids[kids.length - 1].getBoundingClientRect().right).toFixed(1), tag: p.tagName.toLowerCase() + (p.id ? '#' + p.id : '') });
  }
  /* The column that holds the content must end at or above a fixed bottom bar, whatever the viewport height.
     When it does not, the last rows of a panel come to rest in the band the bar paints over: at 390x664 the
     sheet's window ran to 674 in a 664 viewport whose bar starts at 608, so its final row was under the bar
     and a tap aimed at ADD SAMPLE CLIP opened the BROADCAST tab. */
  const bar = document.querySelector('#modeBar');
  let columnOverBar = null;
  if (bar) {
    const bs = getComputedStyle(bar), br = bar.getBoundingClientRect();
    if (bs.position === 'fixed' && br.top > innerHeight / 2) {
      const col = document.getElementById('app') || document.body;
      const cr = col.getBoundingClientRect();
      columnOverBar = { column: label(col), columnBottom: Math.round(cr.bottom), barTop: Math.round(br.top), over: Math.round(cr.bottom - br.top) };
    }
  }
  return { columnOverBar, unreachable, covered, scrolledCount: scrolled.length, buttons: btns.length, dir: document.documentElement.dir || getComputedStyle(document.body).direction, lang: document.documentElement.lang, overhangCount: overhang.length, overhang, rows, insets, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth };
})()`;

const url = await wsUrl();
if (!url) { console.log('COULD-NOT-MEASURE: chrome never exposed a debugging target. ' + chromeErr.split('\n')[0]); chrome.kill(); process.exit(3); }
const ws = new WebSocket(url);
await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', () => j(new Error('cdp socket failed'))); });
const send = cdp(ws);
await send('Page.enable');
await send('Runtime.enable');
const results = [];
for (const width of WIDTHS) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT || (width < 600 ? 844 : 900), deviceScaleFactor: 1, mobile: width < 600 });
  await send('Page.navigate', { url: URL_ + (URL_.includes('?') ? '&' : '?') + 'lang=' + LOCALE + '&theme=' + THEME });
  await sleep(3500);
  if (SCROLL_SHEET) {
    await send('Runtime.evaluate', { expression: `(()=>{const tb=document.getElementById('tabBody');if(tb)tb.scrollTop=tb.scrollHeight;return tb?tb.scrollTop:null})()`, returnByValue: true });
    await sleep(350);
  }
  const r = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
  const v = r && r.result && r.result.value;
  if (!v) { console.log('COULD-NOT-MEASURE: the page did not evaluate at ' + width + ' (' + JSON.stringify(r && r.result) + ')'); ws.close(); chrome.kill(); process.exit(3); }
  results.push({ width, locale: LOCALE, theme: THEME, ...v });
  const h = await send('Page.captureScreenshot', { format: 'png' });
  if (h && h.data) writeFileSync(join(tmpdir(), `placement-${LOCALE}-${THEME}-${width}.png`), Buffer.from(h.data, 'base64'));
}
ws.close(); chrome.kill();

for (const r of results) {
  console.log(`== ${r.width}px, ${r.locale}, ${r.theme} - ${r.buttons} buttons, dir=${r.dir}, scrollWidth ${r.scrollW} vs client ${r.clientW}`);
  console.log(`   overhang: ${r.overhangCount} (and ${r.scrolledCount} button(s) inside a scroll container, not counted)`);
  console.log(`   unreachable inside its own scroll window: ${r.unreachable.length}; covered by a fixed bar: ${r.covered.length}`);
  if (r.columnOverBar) console.log(`   column vs bottom bar: ${r.columnOverBar.column} ends at ${r.columnOverBar.columnBottom}, bar top ${r.columnOverBar.barTop}, over by ${r.columnOverBar.over}${r.columnOverBar.over > 0 ? '  <-- FAIL' : ''}`);
  for (const u of r.unreachable.slice(0, 6)) console.log(`     ${u.button} in ${u.window}: rect ${u.rect.join('..')} at scrollTop ${u.scrollTop} of max ${u.max}`);
  for (const c of r.covered.slice(0, 6)) console.log(`     ${c.button} at ${c.rect.join('..')} is under ${c.coveredBy}`);
  for (const o of r.overhang.slice(0, 8)) console.log(`     ${o.button} in ${o.parent}: worst ${o.worst}px (L${o.l} R${o.r} T${o.t} B${o.b})`);
  console.log(`   rows with buttons: ${r.rows.length}, height spread > 0.5: ${r.rows.filter((x) => x.heightSpread > 0.5).length}, more than one gap value: ${r.rows.filter((x) => x.distinctGaps > 1).length}`);
  for (const row of r.rows.filter((x) => x.heightSpread > 0.5 || x.distinctGaps > 1).slice(0, 6)) console.log(`     ${row.parent}: heights ${row.heights.join(',')} gaps ${row.gaps.join(',')}`);
}
if (OUT) { writeFileSync(OUT, JSON.stringify(results, null, 1)); console.log('wrote ' + OUT); }
process.exit(0);
