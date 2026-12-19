// Seed the home mode a layout run is proving, and make the page report what it drew.
//
// The launcher draws two different homes: the scrolling grid (homeScroll "vertical", the default) and the
// paged one (homeScroll "pages", a Settings choice). A layout frame is only evidence about the mode it was
// taken in, and three runs came back byte-identical because the mode nobody named was vertical both times.
// So the mode is seeded before the app boots - an inline script in the head, ahead of the module - and the
// page prints what it actually laid out, every 1.5 seconds, so the numbers come from the page rather than
// from my reading of a screenshot.
//
//   node cortex_layout_probe.mjs <index.html> <vertical|pages>
//
// This edits the assets of a gate build only. It is never part of what ships.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [file, mode] = process.argv.slice(2);
if (!file || !mode) {
  console.error('usage: cortex_layout_probe.mjs <index.html> <vertical|pages>');
  process.exit(2);
}
if (mode !== 'vertical' && mode !== 'pages') {
  console.error(`FAIL: "${mode}" is not a home mode; the two the launcher has are vertical and pages`);
  process.exit(1);
}

const probe = `
(function(){
  try { localStorage.setItem('omni.homeScroll', JSON.stringify(__MODE__)); } catch (e) {}
  var n = 0;
  var t = setInterval(function () {
    n++;
    try {
      var wrap = document.querySelector('.pg-wrap');
      var dock = document.querySelector('.os-dock');
      var grid = document.querySelector('.home.os .os-grid');
      var pages = [].slice.call(document.querySelectorAll('.pg-page'));
      var per = pages.map(function (p) { return p.querySelectorAll('.app-icon').length; });
      var cols = wrap ? getComputedStyle(wrap).getPropertyValue('--pcols').trim() : '-';
      var out = 'layout-gate mode=' + String(localStorage.getItem('omni.homeScroll') || 'unset').replace(/"/g, '') +
                ' pages=' + pages.length + ' perPage=' + (per.join(',') || '-') + ' cols=' + cols;
      if (dock) out += ' dockTop=' + Math.round(dock.getBoundingClientRect().top);
      if (grid) {
        var items = [].slice.call(grid.querySelectorAll('.app-icon'));
        var lb = items.length ? Math.round(items[items.length - 1].getBoundingClientRect().bottom) : -1;
        out += ' gridTop=' + Math.round(grid.getBoundingClientRect().top) +
               ' lastIconBottom=' + lb +
               ' gridScrollH=' + grid.scrollHeight + ' gridClientH=' + grid.clientHeight;
      }
      console.log(out);
      // Where the height goes missing: every box in the chain from the fixed #screen down to a page.
      var scr = document.getElementById('screen'), home = document.querySelector('.home.os');
      var wrapEl = document.querySelector('.pg-wrap'), trackEl = document.querySelector('.pg-track');
      var pg0 = document.querySelector('.pg-page'), in0 = document.querySelector('.pg-page > .pg-in');
      var h = function (el) { return el ? Math.round(el.getBoundingClientRect().height) : '-'; };
      var hs = home ? getComputedStyle(home) : null, ws = wrapEl ? getComputedStyle(wrapEl) : null, ts = trackEl ? getComputedStyle(trackEl) : null;
      console.log('layout-chain screen=' + h(scr) + ' home=' + h(home) + ' wrap=' + h(wrapEl) + ' track=' + h(trackEl) + ' page=' + h(pg0) + ' inn=' + h(in0) +
        ' homeDisplay=' + (hs ? hs.display : '-') + ' homeHeight=' + (hs ? hs.height : '-') + ' homeDir=' + (hs ? hs.flexDirection : '-') +
        ' wrapFlex=' + (ws ? ws.flex : '-') + ' wrapDisplay=' + (ws ? ws.display : '-') + ' wrapMinH=' + (ws ? ws.minHeight : '-') +
        ' trackFlex=' + (ts ? ts.flex : '-') + ' trackDisplay=' + (ts ? ts.display : '-') +
        ' screenH=' + (scr ? Math.round(scr.getBoundingClientRect().height) : '-'));
      var wdg = document.querySelector('.os-widgets');
      var rct = function (el) { if (!el) return '-'; var r = el.getBoundingClientRect(); return Math.round(r.top) + '-' + Math.round(r.bottom); };
      console.log('layout-boxes widget=' + rct(wdg) + ' widgetParent=' + (wdg && wdg.parentElement ? wdg.parentElement.className : '-') +
        ' wrap=' + rct(wrapEl) + ' page0=' + rct(pg0) + ' dots=' + rct(document.querySelector('.pg-dots')) +
        ' dock=' + rct(dock) + ' viewport=' + window.innerHeight);
      var first = document.querySelector('.pg-page .os-grid .app-icon');
      if (first) {
        var cs = getComputedStyle(first), pg = first.closest('.pg-page'), inn = first.closest('.pg-in');
        var pcs = getComputedStyle(pg), ics = inn ? getComputedStyle(inn) : null;
        var r = first.getBoundingClientRect(), tr = first.querySelector('.itile');
        console.log('layout-icon name=' + ((first.querySelector('.ai-name') || {}).textContent || '-') +
          ' rect=' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + 'x' + Math.round(r.height) +
          ' opacity=' + cs.opacity + ' visibility=' + cs.visibility + ' display=' + cs.display +
          ' color=' + cs.color + ' transform=' + cs.transform +
          ' tile=' + (tr ? Math.round(tr.getBoundingClientRect().width) + 'x' + Math.round(tr.getBoundingClientRect().height) : 'none') +
          ' pageH=' + Math.round(pg.getBoundingClientRect().height) + ' pageOverflow=' + pcs.overflow +
          ' innH=' + (ics ? Math.round(inn.getBoundingClientRect().height) : '-') + ' innTransform=' + (ics ? ics.transform : '-') +
          ' innOpacity=' + (ics ? ics.opacity : '-'));
      }
    } catch (e) { console.log('layout-gate error ' + (e && e.message)); }
    if (n >= 26) clearInterval(t);
  }, 1500);
})();`;

const html = readFileSync(file, 'utf8');
if (!html.includes('</head>')) {
  console.error('FAIL: index.html has no </head>, so the mode cannot be seeded before the app boots');
  process.exit(1);
}
const js = probe.replace('__MODE__', JSON.stringify(mode));
// The page carries a Content-Security-Policy with an allowlist, so an inline script without its hash is
// blocked and the page looks exactly like a page whose mode was never seeded. The hash is computed from
// the bytes actually inserted, so the two cannot drift.
const hash = createHash('sha256').update(js, 'utf8').digest('base64');
const csp = /script-src([^;]*);/;
if (!csp.test(html)) {
  console.error('FAIL: index.html has no script-src directive to allow the probe through');
  process.exit(1);
}
let out = html.replace(csp, (m, list) => `script-src${list} 'sha256-${hash}';`);
out = out.replace('</head>', `<script>${js}</script></head>`);
writeFileSync(file, out);
console.log(`layout probe seeded: homeScroll=${mode}, inline script allowed by sha256-${hash}`);
