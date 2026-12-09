import { t } from './i18n.js';
import { store } from './store.js';
import { removePin } from './sitepins.js';
import { openIconMenu, openAppInfo, shareLink, appLink, hideApp, showOnHome, isHidden, buildLabel, toast } from './iconmenu.js';

// OMNI ICON MOVE: long-press an icon, then drag to reorder on the home grid, across pages,
// or in and out of the dock. Release without moving for the icon menu (dock, remove, tidy).
// Positions persist in store keys iconOrder (grid tokens) and dockItems (dock tokens).
// Tokens: app id ("browser"), site pin ("site:<url>"), dock system shortcut ("sys:phone").
export const DEFAULT_DOCK = ['sys:phone', 'sys:web', 'sys:msg', 'sys:camera'];
const EDGE = 30;      // px from screen edge that starts a page-flip dwell
const DWELL = 450;    // ms at the edge before flipping exactly one page
const CAP = 6;        // max dock items on a wide screen
const PAD = 14;       // px around the dock that still counts as "on the dock"

const rtl = () => document.documentElement.dir === 'rtl';
const rectOf = (el) => { try { return el.getBoundingClientRect(); } catch { return null; } };
const inRect = (x, y, r, pad) => !!r && r.width > 0 && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
// Dock capacity shrinks on narrow phones so the strip never overflows the screen.
export const dockCap = () => {
  const w = window.innerWidth || 360;
  return Math.max(4, Math.min(CAP, Math.floor((w - 34) / 64)));
};
export function tokenOf(b) {
  if (!b || !b.dataset) return null;
  if (b.dataset.app) return b.dataset.app;
  if (b.dataset.site) return 'site:' + b.dataset.site;
  if (b.dataset.sys) return 'sys:' + b.dataset.sys;
  return null;
}

export function wireIconMove(screen) {
  const home = screen.querySelector('.home.os');
  if (!home) return;
  const track = home.querySelector('.pg-track');
  const dock = home.querySelector('.os-dock');
  const layoutChanged = () => document.dispatchEvent(new CustomEvent('omni:iconlayout'));

  const gridSel = '.pg-track .app-icon[data-app], .pg-track .app-icon.site-pin, .home > .os-grid .app-icon[data-app], .home > .os-grid .app-icon.site-pin';
  const persist = () => {
    const gridToks = [...home.querySelectorAll(gridSel)].map(tokenOf).filter(Boolean);
    const dockToks = dock ? [...dock.querySelectorAll('.app-icon')].map(tokenOf).filter(Boolean) : DEFAULT_DOCK;
    store.set('iconOrder', gridToks);
    store.set('dockItems', dockToks.length ? dockToks : DEFAULT_DOCK);
    layoutChanged();
  };

  // one capture-phase click eater beats the per-icon onclick handlers set at render time
  home.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('.app-icon');
    if (b && b.__suppress) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  const nameOf = (b) => (b.querySelector('.ai-name') && b.querySelector('.ai-name').textContent) || b.getAttribute('aria-label') || '';
  const iconOf = (b) => (b.querySelector('.itile') && b.querySelector('.itile').outerHTML) || '';
  const APPS = () => (window.__omni && window.__omni.APPS) || {};

  // v5.1: Android-launcher style menu. Share and App info for CORTEX icons and site pins,
  // dock add/remove, remove from home, tidy up. Native phone apps get their own menu in native.js.
  const infoFor = (b, tok) => {
    const name = nameOf(b), iconHtml = iconOf(b);
    const openAct = { a: 'open', label: t('Open'), kind: 'cta', run: () => { b.__suppress = false; b.click(); } };
    if (tok.startsWith('site:')) {
      const url = tok.slice(5);
      return { name, iconHtml, kind: t('Website shortcut'), desc: '',
        rows: [[t('Address'), url], [t('Data'), t('Stored on this device')]],
        actions: [openAct, { a: 'share', label: t('Share'), run: () => shareLink(url, name) },
          { a: 'remove', label: t('Remove from home'), kind: 'danger', run: () => { removePin(b.dataset.site); layoutChanged(); } }] };
    }
    if (tok.startsWith('sys:')) {
      const id = tok.slice(4);
      const d = id === 'phone' ? t('Opens the phone app.') : id === 'web' ? t('Opens Browser.') : id === 'msg' ? t('Opens your messages app.') : id === 'camera' ? t('Opens the camera app.') : '';
      return { name, iconHtml, kind: t('System shortcut'), desc: d, rows: [[t('Data'), t('Built into CORTEX')]], actions: [openAct] };
    }
    const a = APPS()[tok] || {};
    return { name, iconHtml, kind: a.applet ? t('CORTEX applet') : t('Built into CORTEX'),
      desc: a.descKey ? t(a.descKey) : '',
      rows: [[t('Version'), buildLabel()], [t('Data'), t('Stored on this device')]],
      actions: [openAct, { a: 'share', label: t('Share'), run: () => shareLink(appLink(tok), name) },
        isHidden(tok) ? { a: 'show', label: t('Show on home screen'), run: () => showOnHome(tok) }
          : { a: 'hide', label: t('Remove from home'), kind: 'danger', run: () => hideApp(tok) }] };
  };

  const sheet = (b) => {
    const tok = tokenOf(b); if (!tok) return;
    const inDock = !!b.closest('.os-dock');
    const isSite = tok.startsWith('site:'), isSys = tok.startsWith('sys:');
    const name = nameOf(b);
    const addToDock = () => {
      const cur = store.get('dockItems', DEFAULT_DOCK).filter(x => x !== tok);
      if (cur.length >= dockCap()) { toast(t('Dock is full')); return; }
      store.set('dockItems', [...cur, tok]); layoutChanged();
    };
    const removeFromDock = () => { store.set('dockItems', store.get('dockItems', DEFAULT_DOCK).filter(x => x !== tok)); layoutChanged(); };
    const items = [
      { a: 'open', icon: 'open', label: t('Open'), run: () => { b.__suppress = false; b.click(); } },
      { a: 'info', icon: 'info', label: t('App info'), run: () => openAppInfo(infoFor(b, tok)) },
    ];
    if (!isSys) items.push({ a: 'share', icon: 'share', label: t('Share'), run: () => shareLink(isSite ? tok.slice(5) : appLink(tok), name) });
    items.push({ sep: true });
    if (inDock) items.push({ a: 'undock', icon: 'undock', label: t('Remove from dock'), run: removeFromDock });
    else if (!isSys) items.push({ a: 'dock', icon: 'dock', label: t('Add to dock'), run: addToDock });
    if (isSite) items.push({ a: 'remove', icon: 'trash', danger: true, label: t('Remove from home'), run: () => { removePin(b.dataset.site); layoutChanged(); } });
    else if (!isSys) items.push({ a: 'hide', icon: 'hide', danger: true, label: t('Remove from home'), run: () => hideApp(tok) });
    items.push({ sep: true },
      { a: 'tidy', icon: 'tidy', label: t('Tidy up home'), run: () => { store.remove('iconOrder'); store.set('dockItems', DEFAULT_DOCK); layoutChanged(); toast(t('Home screen tidied up')); } });
    openIconMenu(b, items);
  };

  const wire = (b) => {
    if (b.__im) return; b.__im = true;
    let timer = null, lifted = false, moved = false, sx = 0, sy = 0, lx = 0, ly = 0, edgeT = null, edgeDir = 0, warned = false;
    b.addEventListener('contextmenu', (e) => e.preventDefault());

    // Re-insert keeping the dragged icon under the finger.
    const moveTo = (parent, ref) => {
      if (!parent) return;
      const first = rectOf(b);
      parent.insertBefore(b, ref);
      const now = rectOf(b);
      if (first && now) { sx += now.left - first.left; sy += now.top - first.top; }
      b.style.transform = `translate(${lx - sx}px, ${ly - sy}px) scale(1.12)`;
    };
    const place = (parent, ref) => { // no-op when the icon already sits there
      if (!parent) return;
      if (b.parentNode === parent && (b.nextSibling === ref || (ref == null && !b.nextSibling))) return;
      moveTo(parent, ref);
    };
    const dockKids = () => dock ? [...dock.querySelectorAll('.app-icon')].filter(k => k !== b) : [];
    // Insert into the dock by horizontal position, in the reading direction.
    const dockPlace = (x) => {
      if (!dock) return;
      let ref = null;
      for (const k of dockKids()) {
        const r = rectOf(k); if (!r) continue;
        const mid = r.left + r.width / 2;
        if (rtl() ? x > mid : x < mid) { ref = k; break; }
      }
      place(dock, ref);
    };
    // Insert into the grid page under the pointer, next to the nearest icon.
    const gridPlace = (x, y) => {
      const pages = track ? [...track.querySelectorAll('.pg-page')] : [];
      let g = null;
      if (pages.length) {
        for (const p of pages) { const r = rectOf(p); if (r && x >= r.left - 2 && x <= r.right + 2) { g = p.querySelector('.os-grid'); break; } }
        if (!g) {
          let best = null, bd = Infinity;
          for (const p of pages) { const r = rectOf(p); if (!r) continue; const d = Math.abs(r.left + r.width / 2 - x); if (d < bd) { bd = d; best = p; } }
          g = best && best.querySelector('.os-grid');
        }
      } else g = home.querySelector('.os-grid');
      if (!g) return;
      let best = null, bd = Infinity;
      for (const k of g.querySelectorAll('.app-icon')) {
        if (k === b) continue;
        const r = rectOf(k); if (!r) continue;
        const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = k; }
      }
      if (!best) { place(g, null); return; }
      const r = rectOf(best);
      const after = rtl() ? (x < r.left + r.width / 2) : (x > r.left + r.width / 2);
      place(g, after ? best.nextSibling : best);
    };

    const flipOne = (dir) => { // exactly one adjacent page per dwell, never a jump
      if (!track) return;
      const W = track.clientWidth || 1;
      const pages = track.querySelectorAll('.pg-page').length;
      const cur = Math.round(Math.abs(track.scrollLeft) / W);
      const nxt = Math.max(0, Math.min(pages - 1, cur + dir * (rtl() ? -1 : 1)));
      if (nxt !== cur) track.scrollTo({ left: (rtl() ? -1 : 1) * nxt * W, behavior: 'smooth' });
    };
    const armEdge = (dir) => {
      clearTimeout(edgeT);
      edgeT = setTimeout(() => { flipOne(dir); if (edgeDir === dir) armEdge(dir); }, DWELL); // keep flipping, one page per dwell
    };

    // v4.7: the dock is a drop target by geometry (its box plus PAD), not by hit-testing.
    // Native WebViews can miss elementFromPoint over a fixed, blurred strip, which made
    // "drag an icon onto the dock" do nothing there. Box maths works everywhere.
    const onMove = (e) => {
      if (!lifted) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      lx = e.clientX; ly = e.clientY;
      b.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
      const dk = dock ? rectOf(dock) : null;
      const overDock = inRect(e.clientX, e.clientY, dk, PAD);
      const bInDock = !!b.closest('.os-dock');
      if (dock) dock.classList.toggle('im-over', overDock);
      if (overDock) {
        if (!bInDock && dockKids().length >= dockCap()) {
          if (!warned) { warned = true; toast(t('Dock is full')); }
        } else dockPlace(e.clientX);          // live: the icon visibly joins the dock before release
      } else {
        gridPlace(e.clientX, e.clientY);      // leaving the dock puts it back on the grid = drag out removes
      }
      // edge dwell flips one page at a time (pages mode only, not while over the dock)
      if (track && !overDock) {
        const x = e.clientX;
        const dir = x < EDGE ? -1 : (x > window.innerWidth - EDGE ? 1 : 0);
        if (dir !== 0) { if (edgeDir !== dir) { edgeDir = dir; armEdge(dir); } }
        else { edgeDir = 0; clearTimeout(edgeT); }
      } else { edgeDir = 0; clearTimeout(edgeT); }
    };

    b.addEventListener('pointerdown', (e) => {
      sx = e.clientX; sy = e.clientY; lx = sx; ly = sy; moved = false; lifted = false; warned = false;
      timer = setTimeout(() => {
        lifted = true; b.classList.add('im-lift');
        if (track) track.dataset.drag = '1';
        try { navigator.vibrate && navigator.vibrate(15); } catch {}
        // no setPointerCapture: re-inserting the icon in the DOM would release it.
        // Window-level listeners below keep the drag alive wherever the events land.
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
      }, 380);
    });
    b.addEventListener('pointermove', (e) => { // pre-lift only: a move cancels the long-press
      if (!lifted && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clearTimeout(timer);
    });
    const finish = (e) => {
      clearTimeout(timer); clearTimeout(edgeT); edgeDir = 0;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (!lifted) return;
      if (dock) dock.classList.remove('im-over');
      // Safety net: a release that lands on the dock still adds the icon even if the last
      // move event never reached the dock (WebView gesture capture, edge insets).
      if (moved && dock && !b.closest('.os-dock')) {
        const ev = e && typeof e.clientX === 'number' && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : { x: lx, y: ly };
        if (inRect(ev.x, ev.y, rectOf(dock), PAD) && dockKids().length < dockCap()) dockPlace(ev.x);
      }
      lifted = false; b.classList.remove('im-lift'); b.style.transform = '';
      if (track) delete track.dataset.drag;
      b.__suppress = true; setTimeout(() => { b.__suppress = false; }, 90);
      if (moved) persist();
      else sheet(b);
    };
    b.addEventListener('pointerup', finish);
    b.addEventListener('pointercancel', finish);
    b.addEventListener('touchmove', (e) => { if (lifted) e.preventDefault(); }, { passive: false });
  };

  const doWire = () => home.querySelectorAll(gridSel + ', .os-dock .app-icon').forEach(wire);
  if (track && !track.querySelector('.app-icon')) requestAnimationFrame(() => requestAnimationFrame(doWire)); // pager builds pages on rAF
  else doWire();
}
