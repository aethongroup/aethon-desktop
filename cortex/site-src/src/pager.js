import { t } from './i18n.js';
import { store } from './store.js';
import { WALLPAPERS, wallCss, allWallIds } from './wallpapers.js';

// Pages: horizontal paged home screen with swipe effects and changing wallpapers.
export const EFFECTS = [['slide', 'Slide'], ['cube', 'Cube'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['cards', 'Cards'], ['wave', 'Wave']];
let stopPrev = null;
const rtl = () => document.documentElement.dir === 'rtl';

function setWall(id, instant) {
  let a = document.getElementById('wp'); if (!a) return;
  let b = document.getElementById('wp2');
  if (!b) { b = document.createElement('div'); b.id = 'wp2'; b.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:0;transition:opacity .8s'; a.after(b); }
  const css = wallCss(id); if (!css) return;
  document.body.classList.add('has-wp'); a.hidden = false;
  if (instant) { a.style.background = css; b.style.opacity = 0; return; }
  b.style.background = css; b.style.opacity = 1;
  setTimeout(() => { a.style.background = css; b.style.opacity = 0; }, 850);
}
function restoreWall() { const b = document.getElementById('wp2'); if (b) b.remove(); document.dispatchEvent(new CustomEvent('omni:wallpaper')); }

export function applyPager(screen) {
  if (stopPrev) { stopPrev(); stopPrev = null; }
  const home = screen.querySelector('.home.os');
  if (!home || store.get('homeScroll', 'vertical') !== 'pages' || document.body.dataset.ui === 'tv') return;
  const effect = store.get('pageEffect', 'slide');
  const wmode = store.get('pageWall', 'same');
  // collect icons (not dock, and not the phone-app shelves, which stay below the pages)
  const icons = [...home.querySelectorAll('.os-grid .app-icon')].filter(b => !b.closest('.os-dock') && !b.closest('#home-pins') && !b.closest('#home-native'));
  const widgets = home.querySelector('.os-widgets');
  // v5.2: pages mode used to delete My apps and Phone apps with the rest of the grid.
  const nativeBits = [];
  home.querySelectorAll('#home-pins, #home-native').forEach(el => {
    const h = el.previousElementSibling;
    if (h && h.classList.contains('os-sec')) nativeBits.push(h);
    nativeBits.push(el);
  });
  const keep = (e) => nativeBits.includes(e);
  ['.os-sec', '.os-worlds', '.home-foot', '.pins-empty', '.os-grid'].forEach(s => home.querySelectorAll(s).forEach(e => { if (!e.closest('.os-dock') && !keep(e)) e.remove(); }));
  // keep a hidden holder so native wiring that queries ids does not crash
  home.classList.add('pg-mode'); home.dataset.fx = effect;
  const wrap = document.createElement('div'); wrap.className = 'pg-wrap';
  const track = document.createElement('div'); track.className = 'pg-track';
  const dots = document.createElement('div'); dots.className = 'pg-dots';
  wrap.append(track, dots);
  const dock = home.querySelector('.os-dock'); home.insertBefore(wrap, dock);
  nativeBits.forEach(el => home.insertBefore(el, dock));
  /* The paged area's height is set, not left over. As a plain flex child it was the space the native
     shelves below did not take, and on 2026-12-19 at 412x684 that space was zero: the page box measured
     6px (its own padding), the inner wrapper 0, and `contain: paint` clipped every tile away - six pages
     of four tiles that laid out at 244-334 and painted nothing. The pages get the room between the top of
     the pager and the dock, and the shelves scroll below them, which is the shape the mode is for. */
  const setWrapHeight = () => {
    const top = wrap.getBoundingClientRect().top;
    const dockRect = dock ? dock.getBoundingClientRect() : null;
    const homeRect = home.getBoundingClientRect();
    let limit = homeRect.bottom;
    if (dockRect && dockRect.top > top + 40) limit = dockRect.top;
    const hpx = Math.max(200, Math.round(limit - top - 8));
    wrap.style.flex = '0 0 auto';
    wrap.style.height = hpx + 'px';
  };
  let lastH = 0; const H = () => (lastH = wrap.clientHeight || 420);
  const SZ = { s: [42, 70, 10], m: [56, 90, 11.5], l: [64, 104, 12] };
  const cols = Math.min(6, Math.max(3, +store.get('pgCols', 4) || 4));
  const sz = SZ[store.get('pgSize', 'm')] || SZ.m;
  wrap.style.setProperty('--pcols', cols); wrap.style.setProperty('--tile', sz[0] + 'px'); wrap.style.setProperty('--pitch', sz[1] + 'px'); wrap.style.setProperty('--pfont', sz[2] + 'px');
  let pages = [];
  /* The measured correction is per page, not one number for all of them: page one carries the search
     widget and has less room than the pages after it, and a single cap made every page as short as the
     tightest one (one row of four at 412x684). rowCaps[k] is page k's measured rows; absent means the
     computed capacity stands. */
  let rowCaps = [];
  const lastIcon = (pg) => {
    const g = pg.querySelector('.os-grid'); if (!g) return null;
    const a = g.querySelectorAll('.app-icon');
    return a.length ? a[a.length - 1] : null;
  };
  /* Measured on the last tile, not on the grid's box: the grid is a stretched flex item, so its box ends
     at the page's edge however far its rows run past it. The tile's own bottom is the thing that gets cut. */
  const fitsPage = (pg) => {
    const li = lastIcon(pg); if (!li) return true;
    return li.getBoundingClientRect().bottom <= pg.getBoundingClientRect().bottom + 0.5;
  };
  function build() {
    track.innerHTML = ''; pages = [];
    const fixed = store.get('pgRows', 'auto');
    const avail = H() - 12;
    let pitch = sz[1];
    if (fixed !== 'auto') { const want = Math.max(2, Math.min(10, +fixed || 6)); pitch = Math.max(56, Math.min(sz[1], Math.floor(avail / want))); }
    wrap.style.setProperty('--pitch', pitch + 'px'); wrap.style.setProperty('--tile', Math.min(sz[0], pitch - 26) + 'px');
    /* One row is allowed, not two: on a short viewport the honest answer is a single row per page, and a
       floor of two is what forces a row past the page's edge. The measured correction is rowCaps, below,
       applied per page in rowsOn. */
    const rowsFor = (extra) => {
      const byAuto = Math.floor((avail - extra) / pitch);
      const base = fixed === 'auto' ? byAuto : Math.min(+fixed || 6, byAuto);
      return Math.max(1, Math.min(10, base));
    };
    const wh = widgets ? (widgets.offsetHeight || 118) + 10 : 0;
    const rowsOn = (k) => Math.max(1, Math.min(rowsFor(k === 0 ? wh : 0), rowCaps[k] || 99));
    let i = 0, n = 0;
    while (i < icons.length || n === 0) {
      const pg = document.createElement('section'); pg.className = 'pg-page';
      const inn = document.createElement('div'); inn.className = 'pg-in'; pg.appendChild(inn);
      if (n === 0 && widgets) { inn.appendChild(widgets); }
      const g = document.createElement('div'); g.className = 'app-grid os-grid';
      const cap = cols * rowsOn(n);
      icons.slice(i, i + cap).forEach(b => g.appendChild(b)); i += cap;
      inn.appendChild(g); track.appendChild(pg); pages.push(pg); n++;
      if (i >= icons.length) break;
    }
    /* NEVER A PARTIAL ROW. The capacity above comes from the wrapper's height, and the page has its own
       padding while the grid has its own row boxes, so the last row can end a few pixels below the page -
       clipped mid-icon, which reads exactly like a row behind the dock (measured on 2026-12-19 at 411x731
       CSS px: the last row sat 27px under the page's edge and the dock's top edge was right beneath it).
       Modelling that precisely is a losing game against every phone size; measuring is not. Build, measure
       the first page, and if the grid ends below it, drop one row and build again - down to a single row. */
    /* How the slack is spent depends on how much of it there is. A page that nearly fills gets its rows
       spread to the edges (space-between); a page with a lot of room - the desktop width, where 24 tiles
       make three rows in a 700px panel - gets them centred instead, because spread rows there are three
       islands in a field of black. Measured per page, on the page that was just built. */
    pages.forEach((pg, k) => {
      const g = pg.querySelector('.os-grid'); if (!g) return;
      const n = g.querySelectorAll('.app-icon').length; if (!n) return;
      const rows = Math.ceil(n / cols);
      const pgH = pg.getBoundingClientRect().height - 8;
      const used = rows * pitch + (k === 0 && widgets ? (widgets.offsetHeight || 118) + 10 : 0);
      const slack = pgH - used;
      g.style.alignContent = (slack / Math.max(1, rows) > 26) ? 'center' : 'space-between';
    });
    for (let k = 0; k < pages.length; k++) {
      if (!fitsPage(pages[k])) {
        const cur = rowsOn(k);
        if (cur > 1) { rowCaps[k] = cur - 1; build(); return; }
      }
    }
    dots.classList.toggle('many', pages.length > 6);
    dots.innerHTML = pages.length > 6 ? `<b></b>` : pages.map((_, k) => `<i data-k="${k}"></i>`).join('');
    dots.querySelectorAll('i').forEach(d => d.onclick = () => { gesturePage = +d.dataset.k; track.scrollTo({ left: (rtl() ? -1 : 1) * +d.dataset.k * track.clientWidth, behavior: 'smooth' }); });
    fx();
  }
  const ids = () => { const a = allWallIds(); return a.length ? a : WALLPAPERS.map(w => w[0]); };
  let curPage = 0, lastWall = '';
  function fx() {
    const W = track.clientWidth || 1; const sl = Math.abs(track.scrollLeft); const f = sl / W; const sg = rtl() ? -1 : 1;
    pages.forEach((pg, i) => {
      const p = i - f; const ap = Math.min(1, Math.abs(p)); let s = pg.firstChild.style;
      s.transform = ''; s.opacity = ''; s.zIndex = ''; s.transformOrigin = '';
      if (effect === 'cube') { s.transformOrigin = p * sg > 0 ? 'left center' : 'right center'; s.transform = `perspective(900px) rotateY(${-p * sg * 55}deg)`; s.opacity = 1 - ap * .4; }
      else if (effect === 'fade') { s.transform = `translateX(${-p * W * sg}px)`; s.opacity = 1 - ap; }
      else if (effect === 'zoom') { s.transform = `scale(${1 - ap * .35})`; s.opacity = 1 - ap * .7; }
      else if (effect === 'cards') { if (p < 0) { s.transform = `translateX(${-p * W * .55 * sg}px) scale(${1 - ap * .12})`; s.opacity = 1 - ap; s.zIndex = 1; } else s.zIndex = 2; }
      if (effect === 'wave') pg.querySelectorAll('.app-icon').forEach((b, k) => { const c = k % cols, r = Math.floor(k / cols); b.style.transform = ap > 0.001 ? `translateY(${Math.sin((c + r * .7) * .9 + p * 3) * ap * 46}px) rotate(${Math.sin(c + p * 4) * ap * 14}deg)` : ''; });
    });
    const pi = Math.min(pages.length - 1, Math.round(f)); dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === pi)); const pl = dots.querySelector('b'); if (pl) pl.textContent = (pi + 1) + ' / ' + pages.length;
    if (pi !== curPage) { curPage = pi; if (wmode === 'custom') { const id = (store.get('pageWallMap', {}) || {})[pi] || store.get('wallpaper', 'aurora'); if (id !== lastWall) { lastWall = id; setWall(id); } } else if (wmode === 'perpage') { const a = ids(); const id = a[(store.get('pageWallOff', 0) + pi * 3) % a.length]; if (id !== lastWall) { lastWall = id; setWall(id); } } }
  }
  // One page per swipe: remember the page where the gesture started, then clamp the
  // settled scroll position to its neighbors so a fling can never skip pages.
  let gesturePage = 0, touching = false, settleT = null;
  track.addEventListener('pointerdown', () => { touching = true; gesturePage = Math.round(Math.abs(track.scrollLeft) / (track.clientWidth || 1)); }, { passive: true });
  window.addEventListener('pointerup', () => { touching = false; }, { passive: true });
  window.addEventListener('pointercancel', () => { touching = false; }, { passive: true });
  track.addEventListener('scroll', () => {
    if (!wrap.isConnected) return;
    fx();
    clearTimeout(settleT);
    settleT = setTimeout(() => {
      if (!wrap.isConnected) return;
      const W = track.clientWidth || 1;
      const now = Math.round(Math.abs(track.scrollLeft) / W);
      if (touching || track.dataset.drag) { gesturePage = now; return; } // icon drags flip pages deliberately
      const clamped = Math.max(gesturePage - 1, Math.min(gesturePage + 1, now));
      gesturePage = clamped;
      if (clamped !== now) track.scrollTo({ left: (rtl() ? -1 : 1) * clamped * W, behavior: 'smooth' });
    }, 160);
  }, { passive: true });
  const rs = () => { if (!wrap.isConnected) return; const k = curPage; rowCaps = []; setWrapHeight(); build(); track.scrollLeft = (rtl() ? -1 : 1) * k * track.clientWidth; };
  window.addEventListener('resize', rs);
  // wallpaper modes
  let iv = null;
  const first = ids();
  if (wmode === 'custom') { lastWall = (store.get('pageWallMap', {}) || {})[0] || store.get('wallpaper', 'aurora'); setWall(lastWall, true); }
  if (wmode === 'perpage') { lastWall = first[(store.get('pageWallOff', 0)) % first.length]; setWall(lastWall, true); }
  if (wmode === 'auto') {
    let k = Math.max(0, first.indexOf(store.get('wallpaper', 'aurora')));
    iv = setInterval(() => { if (!wrap.isConnected) return stop(); k = (k + 1) % ids().length; setWall(ids()[k]); }, Math.max(5, store.get('pageWallSec', 15)) * 1000);
  }
  const stop = () => { clearInterval(iv); window.removeEventListener('resize', rs); if (wmode !== 'same') restoreWall(); };
  stopPrev = stop;
  requestAnimationFrame(() => { setWrapHeight(); build(); });
  setTimeout(() => { if (wrap.isConnected && Math.abs(wrap.clientHeight - lastH) > 20) rs(); }, 600);
}
