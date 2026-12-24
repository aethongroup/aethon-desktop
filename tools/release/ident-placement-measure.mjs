/* ident-placement-measure.mjs - the eight placement conditions, as numbers, on the IDENT console.
 *
 * The instrument, not an opinion: it opens the page the tree serves, walks every screen at each viewport,
 * theme and language, and reports
 *
 *   overhang   a button crossing the content edge of its container (button box vs the parent's PADDING box)
 *   grid       every button and every line of text measured from the edge of the painted container it sits
 *              in. The program has ONE inset, so the report names the value the program uses and every item
 *              that misses it. This is the condition a table answers and an eye does not.
 *   rows       heights inside a row (one height), gaps inside a row (one value), and whether the filled
 *              action is last in the reading direction
 *   text       a button beside a line of text, its vertical centre against that text's
 *   header     the header controls' insets and heights
 *   centre     a button centred while the block around it is not
 *
 * It changes nothing. Run it before and after a change: the same numbers mean nothing moved.
 *
 * node tools/release/ident-placement-measure.mjs --url http://127.0.0.1:PORT/ --widths 390,1440 \
 *      --themes dark,light --locales en,ar --json /tmp/ident-placement.json
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const arg = (n, d = '') => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const URL_ = arg('url', 'http://127.0.0.1:8788/');
const WIDTHS = arg('widths', '390,1440').split(',').map(Number);
const THEMES = arg('themes', 'dark,light').split(',');
const LOCALES = arg('locales', 'en').split(',');
const SCREENS = arg('screens', '').split(',').filter(Boolean);
const OUT = arg('json', '');
const SHOTS = arg('shots', '');
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const PORT = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), 'ident-place-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--hide-scrollbars', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = '';
chrome.stderr.on('data', (b) => { chromeErr += b.toString(); });

async function wsUrl() {
  for (let i = 0; i < 120; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* starting */ }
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

const MEASURE = String.raw`(() => {
  const px = (v) => Number.parseFloat(v) || 0;
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && r.width > 1 && r.height > 1; };
  const label = (el) => (el.id ? '#' + el.id : ((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 26) || String(el.className).slice(0, 18)));
  const rtl = getComputedStyle(document.body).direction === 'rtl';
  const btns = [...document.querySelectorAll('button,[role="button"],input[type=button],input[type=submit]')].filter(vis);
  const padBox = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    return { l: r.left + el.clientLeft + px(cs.paddingLeft), r: r.left + el.clientLeft + el.clientWidth - px(cs.paddingRight),
             t: r.top + el.clientTop + px(cs.paddingTop), b: r.top + el.clientTop + el.clientHeight - px(cs.paddingBottom) }; };
  const scrollerOf = (el) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY) && (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)) return n; } return null; };
  /* the painted container a control or a line of text sits in: the nearest ancestor that draws something */
  const painted = (el) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n);
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.borderTopWidth !== '0px' || cs.boxShadow !== 'none') return n; } return document.body; };
  const filled = (el) => el.matches('#wfb button, button.sx-lift, button:not(.g):not(.tabs *)');

  const overhang = [], scrolled = [];
  for (const el of btns) {
    const p = el.parentElement; if (!p) continue;
    if (scrollerOf(el)) { scrolled.push(label(el)); continue; }
    const b = el.getBoundingClientRect(), box = padBox(p);
    const o = { r: +(b.right - box.r).toFixed(1), l: +(box.l - b.left).toFixed(1), t: +(box.t - b.top).toFixed(1), b: +(b.bottom - box.b).toFixed(1) };
    const worst = Math.max(o.r, o.l, o.t, o.b);
    if (worst > 0.5) overhang.push({ button: label(el), parent: label(p), worst: +worst.toFixed(1), l: o.l, r: o.r, t: o.t, b: o.b });
  }
  /* the grid: every button and every first line of text, measured from its painted container's edge */
  const items = [];
  const add = (el, kind) => {
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
    const c = painted(el); const cr = c.getBoundingClientRect();
    const cs = getComputedStyle(c);
    const start = rtl ? cr.right - r.right : r.left - cr.left;
    const end = rtl ? r.left - cr.left : cr.right - r.right;
    items.push({ kind, label: label(el), container: c.tagName.toLowerCase() + (c.id ? '#' + c.id : '') + (c.className ? '.' + String(c.className).trim().split(/\s+/).join('.') : ''),
      start: +start.toFixed(1), end: +end.toFixed(1), pad: cs.paddingLeft, top: +r.top.toFixed(1), h: +r.height.toFixed(1) });
  };
  for (const el of btns) add(el, 'button');
  for (const el of document.querySelectorAll('h1,h2,h3,h4,p,label,span.mut,div.mut,li,b')) {
    if (!vis(el)) continue;
    const t = (el.textContent || '').trim(); if (!t) continue;
    /* the first line only: a block that has an element child is a wrapper, not a line */
    if ([...el.children].some((c) => ['DIV', 'P', 'UL', 'SECTION', 'ASIDE'].includes(c.tagName))) continue;
    add(el, 'text');
  }
  /* the grid, per painted container: the text's inset and the inset of each row-leading button.
     A button that is not first in its row is placed by the row, not by the inset - measuring it against
     the container edge is how a row of twelve tabs reports twelve violations. */
  const containers = new Map();
  for (const it of items) {
    const k = it.container;
    if (!containers.has(k)) containers.set(k, { container: k, pad: it.pad, texts: [], buttons: [] });
    (it.kind === 'text' ? containers.get(k).texts : containers.get(k).buttons).push(it);
  }
  const leading = (list) => list.filter((a) => !list.some((b) => b !== a &&
      Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top) > 0.5 * Math.min(a.h, b.h) &&
      (rtl ? b.start < a.start : b.start < a.start)));
  const grids = [];
  for (const c of containers.values()) {
    const textInset = c.texts.length ? Math.min(...c.texts.map((t) => t.start)) : null;
    const lead = leading(c.buttons).map((b) => b.start);
    const buttonInsets = [...new Set(lead.map((n) => Math.round(n * 10) / 10))];
    if (textInset === null && !buttonInsets.length) continue;
    grids.push({ container: c.container, pad: c.pad, textInset, buttonInsets, buttons: c.buttons.length });
  }
  const allInsets = grids.flatMap((g) => [g.textInset, ...g.buttonInsets]).filter((n) => n !== null);
  const counts = new Map();
  for (const n of allInsets) counts.set(Math.round(n), (counts.get(Math.round(n)) || 0) + 1);
  const grid = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || [0, 0];
  const offGrid = [];
  for (const g of grids) {
    if (g.textInset !== null && g.buttonInsets.some((b) => Math.abs(b - g.textInset) > 0.5))
      offGrid.push({ kind: 'button-vs-text', label: g.container, container: g.container, start: g.buttonInsets.join('/'), text: g.textInset });
    if (g.textInset !== null && Math.abs(g.textInset - grid[0]) > 0.5)
      offGrid.push({ kind: 'text-inset', label: g.container, container: g.container, start: g.textInset });
    for (const b of g.buttonInsets) if (Math.abs(b - grid[0]) > 0.5)
      offGrid.push({ kind: 'button-inset', label: g.container, container: g.container, start: b, text: g.textInset });
  }
  /* rows of sibling buttons */
  const rows = []; const used = new Set();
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
    const common = gaps.filter((g) => g <= 40);
    const fill = group.filter(filled);
    const order = rtl ? group.slice().reverse() : group;
    rows.push({ parent: label(group[0].parentElement), buttons: group.map(label), heights,
      heightSpread: +(Math.max(...heights) - Math.min(...heights)).toFixed(1), gaps,
      spacerGaps: gaps.filter((g) => g > 40), distinctGaps: [...new Set(common.map((g) => Math.round(g)))].length,
      filledCount: fill.length, filledLast: fill.length === 1 ? order[order.length - 1] === fill[0] : null });
  }
  /* a button beside a line of text */
  const textPairs = [];
  for (const el of btns) {
    const p = el.parentElement; if (!p) continue;
    const er = el.getBoundingClientRect();
    for (const sib of p.children) {
      if (sib === el || /^(BUTTON|SELECT|INPUT|TEXTAREA|IMG|SVG)$/.test(sib.tagName)) continue;
      const txt = (sib.textContent || '').trim(); if (!txt) continue;
      const sr = sib.getBoundingClientRect(); if (sr.height < 4) continue;
      if (Math.min(er.bottom, sr.bottom) - Math.max(er.top, sr.top) <= 0) continue;
      const d = +((er.top + er.height / 2) - (sr.top + sr.height / 2)).toFixed(1);
      if (Math.abs(d) > 1.5) textPairs.push({ button: label(el), text: txt.slice(0, 24), parent: label(p), delta: d });
      break;
    }
  }
  /* centred while the block is not */
  const centre = [];
  for (const el of btns) {
    const p = el.parentElement; if (!p) continue;
    const cs = getComputedStyle(p), ecs = getComputedStyle(el);
    const autoMargins = ecs.marginLeft === 'auto' && ecs.marginRight === 'auto';
    if (cs.textAlign === 'center' || autoMargins) {
      const others = [...p.children].filter((c) => c !== el && c.getBoundingClientRect().width > 1);
      const off = others.filter((c) => { const cr = c.getBoundingClientRect(); const pr = p.getBoundingClientRect();
        return Math.abs((cr.left - pr.left) - (pr.right - cr.right)) > 8; });
      if (off.length) centre.push({ button: label(el), parent: label(p), siblingsOffCentre: off.length });
    }
  }
  const head = document.querySelector('header');
  const tabs = document.querySelector('#tabs');
  return { dir: rtl ? 'rtl' : 'ltr', buttons: btns.length, scrolled: scrolled.length,
    grid: grid[0], gridCount: grid[1], items: items.length, grids, offGrid,
    overhang, rows, textPairs, centre,
    header: head ? [...head.querySelectorAll('button,select')].filter(vis).map((b) => { const r = b.getBoundingClientRect(); const hr = head.getBoundingClientRect();
      return { control: label(b), l: +(r.left - hr.left).toFixed(1), r: +(hr.right - r.right).toFixed(1), h: +r.height.toFixed(1) }; }) : null,
    tabsScroll: tabs ? { scrollW: tabs.scrollWidth, clientW: tabs.clientWidth } : null,
    docScroll: { w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth } };
})()`;

const url = await wsUrl();
if (!url) { console.log('COULD-NOT-MEASURE: chrome never exposed a debugging target. ' + chromeErr.split('\n')[0]); chrome.kill(); process.exit(3); }
const ws = new WebSocket(url);
await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', () => j(new Error('cdp socket failed'))); });
const send = cdp(ws);
await send('Page.enable');
await send('Runtime.enable');

const out = [];
for (const locale of LOCALES) {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 });
      await send('Page.navigate', { url: URL_ });
      await sleep(1200);
      await send('Runtime.evaluate', { expression: `(()=>{try{localStorage.setItem('sx-theme','${theme}');localStorage.setItem('sx-lang','${locale}')}catch(e){}})()` });
      await send('Page.navigate', { url: URL_ });
      await sleep(3200);
      let measured = false;
      const tabNames = SCREENS.length ? SCREENS : (await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('#tabs button')].map(b=>b.textContent.trim())`, returnByValue: true })).result.value || [];
      for (const name of tabNames) {
        await send('Runtime.evaluate', { expression: `(()=>{const b=[...document.querySelectorAll('#tabs button')].find(x=>x.textContent.trim()===${JSON.stringify(name)});if(b)b.click();return !!b})()`, returnByValue: true });
        await sleep(700);
        const r = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
        const v = r && r.result && r.result.value;
        if (!v) { console.log('COULD-NOT-MEASURE: the page did not evaluate on ' + name + ' at ' + width); ws.close(); chrome.kill(); process.exit(3); }
        out.push({ screen: name, width, theme, locale, ...v });
        measured = true;
        if (SHOTS && width === 390 && theme === 'dark') {
          const shot = await send('Page.captureScreenshot', { format: 'png' });
          if (shot && shot.data) writeFileSync(join(SHOTS, `ident-${locale}-${theme}-${width}-${name.replace(/\W+/g, '-')}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
      if (!SCREENS.length) {
        await send('Runtime.evaluate', { expression: `(()=>{const b=[...document.querySelectorAll('#tabs button')].find(x=>x.textContent.trim()==='Workflows');if(b)b.click();return 1})()`, returnByValue: true });
        await sleep(500);
        const clicked = (await send('Runtime.evaluate', { expression: `(()=>{const w=document.querySelector('.wf');if(w){w.click();return true}return false})()`, returnByValue: true })).result.value;
        if (clicked) {
          await sleep(1200);
          const r = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
          const v = r && r.result && r.result.value;
          if (v) { out.push({ screen: 'Workflow detail', width, theme, locale, ...v }); measured = true; }
        }
      }
      // A frame with no numbers beside it reads as agreement. This capture used to run whether or
      // not anything was measured on this iteration - when the Workflows detail click failed, the
      // picture was written and the row it belonged to was not, so a report pairing the two showed a
      // frame and an empty row. Measured on 2026-12-24: the numbers and the frame come from the same
      // page state (no navigation between them), and the only gap was this one.
      if (SHOTS && measured) {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        if (shot && shot.data) writeFileSync(join(SHOTS, `ident-${locale}-${theme}-${width}-last.png`), Buffer.from(shot.data, 'base64'));
      }
    }
  }
}
ws.close(); chrome.kill();

const allItems = out.flatMap((r) => r.offGrid.map((i) => i.start));
const gridCounts = new Map();
for (const r of out) { /* the program's grid is the mode of the per-screen modes */ }
const modeCounts = new Map();
for (const r of out) modeCounts.set(r.grid, (modeCounts.get(r.grid) || 0) + 1);
const programGrid = [...modeCounts.entries()].sort((a, b) => b[1] - a[1])[0] || [0, 0];

for (const r of out) {
  const rowH = r.rows.filter((x) => x.heightSpread > 0.5);
  const rowG = r.rows.filter((x) => x.distinctGaps > 1);
  const rowF = r.rows.filter((x) => x.filledLast === false);
  console.log(`== ${r.screen} ${r.width}px ${r.theme} ${r.locale} dir=${r.dir}: ${r.buttons} buttons, grid ${r.grid}px (${r.gridCount}/${r.items}), overhang ${r.overhang.length}, off-grid ${r.offGrid.length}`);
  for (const o of r.overhang.slice(0, 8)) console.log(`   OVERHANG ${o.button} in ${o.parent}: ${o.worst}px (L${o.l} R${o.r} T${o.t} B${o.b})`);
  for (const g of r.offGrid.slice(0, 8)) console.log(`   GRID ${g.kind} ${g.label}: ${g.start}px${g.text !== undefined ? ' (text ' + g.text + 'px)' : ''}`);
  for (const row of rowH) console.log(`   HEIGHT ${row.parent}: ${row.heights.join(',')} (${row.buttons.join(' | ')})`);
  for (const row of rowG) console.log(`   GAP ${row.parent}: ${row.gaps.join(',')} (${row.buttons.join(' | ')})`);
  for (const row of rowF) console.log(`   ORDER ${row.parent}: filled not last (${row.buttons.join(' | ')})`);
  for (const t of r.textPairs.slice(0, 5)) console.log(`   TEXT ${t.button} beside "${t.text}": centre off ${t.delta}px`);
  for (const c of r.centre.slice(0, 3)) console.log(`   CENTRE ${c.button} in ${c.parent}: ${c.siblingsOffCentre} sibling(s) not centred`);
  if (r.header) console.log('   HEADER ' + r.header.map((i) => `${i.control}: L${i.l} R${i.r} h${i.h}`).join(' | '));
  if (r.docScroll.w > r.docScroll.c + 1) console.log(`   PAGE scrolls horizontally ${r.docScroll.w} vs ${r.docScroll.c}`);
}
console.log(`\nprogram grid: ${programGrid[0]}px on ${programGrid[1]} of ${out.length} screen-states`);
if (OUT) { writeFileSync(OUT, JSON.stringify({ programGrid, screens: out }, null, 1)); console.log('wrote ' + OUT); }
process.exit(0);
