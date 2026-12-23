import { t } from './i18n.js';
import { overture } from './overture.js';
import { iconTile } from './icons.js';
import { isDesktop } from './ui.js';
import { setAppState, reportCoreError } from './core.js';
import { createResourceScope } from './resources.js';
import { createKernelSession } from './kernel.js';
import { createSecuritySession } from './security.js';
import { createProcess } from './processes.js';
import { createMemorySession } from './memory.js';
import { createStorageSession } from './storage.js';

// Desktop window manager. Draggable, resizable windows on wide screens;
// full-screen sheets with a back gesture on phones.
const wins = new Map();
let z = 10;
let seq = 0;
const stack = []; // open window ids, last = on top (the opener is the one directly below)
const top = () => { for (let i = stack.length - 1; i >= 0; i--) { const w = wins.get(stack[i]); if (w && !w.el.classList.contains('min')) return w; } return null; };
function markUnder() { const t = top(); for (const w of wins.values()) w.el.classList.toggle('under', !!t && w !== t); }

export const wm = {
  get open() { return [...wins.keys()]; },
  // What a caller needs to answer "did my launch land?": the apps that own a window now, and how many
  // launches are still queued for a screen that is not up yet. Without these a caller can only look at
  // its own placeholder and hope.
  get apps() { return [...wins.values()].map(w => w.appId); },
  get pending() { return waiting.length; },
};

const DK = () => { const D = window.__omniDesk; return D && D.active() ? D : null; };
function taskbar() { return document.getElementById('taskbar'); }

function renderTaskbar() {
  const bar = taskbar();
  const list = [...wins.values()];
  bar.hidden = list.length === 0 && !isDesktop();
  bar.innerHTML = '';
  if (isDesktop()) {
    const st = document.createElement('button');
    st.className = 'start-btn'; st.id = 'start-btn';
    st.innerHTML = iconTile('home', 'mini') + '<span>' + t('Start') + '</span>';
    st.onclick = () => toggleStart();
    bar.appendChild(st);
  }
  for (const w of list) {
    const b = document.createElement('button');
    b.className = 'task-item' + (w.el.classList.contains('min') ? ' min' : '');
    b.innerHTML = `${iconTile(w.appId, 'mini')}<span>${t(w.titleKey)}</span>`;
    b.onclick = () => {
      if (w.el.classList.contains('min')) { w.el.classList.remove('min'); focus(w); }
      else if (w.el.classList.contains('focus')) { w.el.classList.add('min'); w.process?.setState('background', 'minimized'); renderTaskbar(); }
      else focus(w);
    };
    bar.appendChild(b);
  }
  const D = DK(); if (D) D.sync();
}

function focus(w) {
  w.el.style.zIndex = ++z;
  const i = stack.indexOf(w.id); if (i >= 0) stack.splice(i, 1); stack.push(w.id);
  for (const o of wins.values()) {
    if (o !== w && o.el.classList.contains('focus')) { o.process?.setState('background', 'focus-changed'); o.el.classList.remove('focus'); }
  }
  w.el.classList.add('focus');
  if (!w.failed) { setAppState(w.appId, 'focused', { windowId: w.id }); w.kernel?.setState('focused'); w.process?.setState('running', 'focused'); }
  markUnder();
  renderTaskbar();
}
function focusTop() { const t = top(); if (t) { for (const o of wins.values()) { if (o !== t) { o.el.classList.remove('focus'); if (o.process?.active) o.process.setState('background', 'focus-changed'); } } t.el.classList.add('focus'); if (!t.failed) t.process?.setState('running', 'focus-restored'); } markUnder(); renderTaskbar(); }

export function listWindows() { return [...wins.values()]; }
export function focusWindow(id) { const w = wins.get(id); if (!w) return; w.el.classList.remove('min'); focus(w); }
export function cycleWindows() {
  const list = [...wins.values()];
  if (list.length < 2) return;
  const i = list.findIndex(w => w.el.classList.contains('focus'));
  focusWindow(list[(i + 1) % list.length].id);
}
export function closeFocused() { const w = top(); if (w) closeWindow(w.id); }
function toggleStart() { document.dispatchEvent(new CustomEvent('omni:start')); }

export function closeAllWindows() {
  for (const w of [...wins.values()]) closeWindow(w.id);
}

export function closeWindow(id) {
  const w = wins.get(id);
  if (!w) return;
  w.el.remove();
  try { w.resources?.dispose('window-closed'); } catch (error) { reportCoreError('resource-dispose', error); }
  try { w.kernel?.dispose('window-closed'); } catch (error) { reportCoreError('kernel-dispose', error); }
  try { w.process?.terminate('window-closed'); } catch (error) { reportCoreError('process-terminate', error); }
  wins.delete(id);
  setAppState(w.appId, 'closed', { windowId: id });
  const k = stack.indexOf(id); if (k >= 0) stack.splice(k, 1);
  focusTop(); // back to the opener (the window below), or the home screen when none is left
}


// Keep floating windows inside the visible area (small desktop windows, landscape, resized browser).
function fitWin(el, host, wantW, wantH, n) {
  const hr = (host && host.getBoundingClientRect && host.getBoundingClientRect()) || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const vw = Math.min(hr.width || window.innerWidth, window.innerWidth), vh = Math.min(hr.height || window.innerHeight, window.innerHeight);
  const padT = host && host.id === 'screen' ? 52 : 8, padB = host && host.id === 'screen' ? 48 : 8, padX = 8;
  const availW = Math.max(240, vw - padX * 2), availH = Math.max(200, vh - padT - padB);
  const w = Math.min(wantW, availW), h = Math.min(wantH, availH);
  el.style.width = w + 'px'; el.style.height = h + 'px';
  if (host && host.id === 'screen') {
    el.style.left = (padX + Math.min((n % 5) * 36, availW - w)) + 'px';
    el.style.top = (padT + Math.min((n % 4) * 30, availH - h)) + 'px';
  }
}
function refit() {
  for (const w of wins.values()) {
    const el = w.el; if (el.classList.contains('sheet') || el.classList.contains('max')) continue;
    const host = el.parentElement; const hr = host.getBoundingClientRect();
    const vw = Math.min(hr.width, window.innerWidth), vh = Math.min(hr.height, window.innerHeight);
    const cw = Math.min(el.offsetWidth, Math.max(240, vw - 16)), ch = Math.min(el.offsetHeight, Math.max(200, vh - 60));
    el.style.width = cw + 'px'; el.style.height = ch + 'px';
    const l = parseFloat(el.style.left), tp = parseFloat(el.style.top);
    if (!isNaN(l)) el.style.left = Math.max(0, Math.min(l, vw - cw - 8)) + 'px';
    if (!isNaN(tp)) el.style.top = Math.max(0, Math.min(tp, vh - ch - 48)) + 'px';
  }
}
window.addEventListener('resize', () => { clearTimeout(refit._t); refit._t = setTimeout(refit, 120); });

// openApp called before the home screen exists used to throw inside its own body: the caller's
// try/catch swallowed it, openApp returned null, and the caller reported "no window" with no clue
// why. Queue the call instead and flush it when the screen arrives; if it never does, say so once
// with a clear error rather than vanishing.
const waiting = [];
let waitingTimer = null;
function screenHost() { const D = DK(); return D ? D.host() : document.getElementById('screen'); }
function flushWaiting() {
  if (!screenHost() || !waiting.length) return;
  const q = waiting.splice(0);
  for (const it of q) { try { openApp(it.appId, it.opts); } catch (e) { reportCoreError('app-open', e); } }
}
function queueOpen(appId, opts) {
  waiting.push({ appId, opts, at: Date.now() });
  if (waitingTimer) return;
  waitingTimer = setInterval(() => {
    if (screenHost()) { clearInterval(waitingTimer); waitingTimer = null; flushWaiting(); return; }
    if (waiting.length && Date.now() - waiting[0].at > 10000) {
      clearInterval(waitingTimer); waitingTimer = null;
      const dead = waiting.splice(0).map((x) => x.appId);
      reportCoreError('app-open', new Error('The home screen never became available; could not open: ' + dead.join(', ')));
    }
  }, 100);
}

/* THE DOCK'S VISIBILITY MUST NOT DEPEND ON :has(). A WebView older than Chrome 105 drops any rule whose
   selector it cannot parse, and `#root:has(.window:not(.min))` is one of those - measured 2026-12-15, the
   open-proof emulator's own console said "Failed to execute 'querySelector' on 'Document':
   '#root:has(.window:not(.min))' is not a valid selector", and on that device the dock was drawn across an
   open settings sheet while the same build hid it on a newer WebView. So the page keeps one attribute,
   body[data-win], and the stylesheet reads that instead. One writer, every path: open, close, minimise,
   restore, and the desk's own sync, because the observer below watches the class of every element and the
   setter is the only thing that writes it. */
export function syncWinState() {
  try {
    const open = !!document.querySelector('.window:not(.min)');
    if (document.body) document.body.setAttribute('data-win', open ? 'open' : 'closed');
  } catch (e) { /* no body yet: the observer fires again once there is one */ }
}

if (typeof document !== 'undefined') {
  const boot = () => {
    syncWinState();
    try {
      new MutationObserver(syncWinState).observe(document.documentElement,
        { subtree: true, attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* no observer: openApp and closeWindow still write it */ }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}

export function openApp(appId, opts = {}) {
  const APPS = window.__omni?.APPS;
  const app = APPS?.[appId];
  if (!app || typeof app.render !== 'function') {
    reportCoreError('app-open', new Error(`Unknown or invalid app: ${String(appId || '')}`));
    return null;
  }
  if (!screenHost()) { queueOpen(appId, opts); return null; }
  try { const r = JSON.parse(localStorage.getItem('omni.recentApps') || '[]').filter(x => x.id !== 'app:' + appId); r.unshift({ id: 'app:' + appId, kind: 'app', ref: appId, t: Date.now() }); localStorage.setItem('omni.recentApps', JSON.stringify(r.slice(0, 8))); } catch {}
  // Opening an app clears the "new" dot the Store put on its Home tile.
  try { const nw = JSON.parse(localStorage.getItem('omni.newApps') || '[]'); if (Array.isArray(nw) && nw.includes(appId)) { localStorage.setItem('omni.newApps', JSON.stringify(nw.filter(x => x !== appId))); document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } })); } } catch {}
  // single instance per app
  for (const w of wins.values()) {
    if (w.appId === appId && !opts.multi) {
      w.el.classList.remove('min');
      if (opts.params) w.refresh && w.refresh(opts.params);
      focus(w);
      // Return the window that already exists. This used to return undefined, so a caller could not
      // tell "brought to the front" from "did not open" - and a page that had handed off to the
      // window manager sat on its own "Opening app…" for good.
      return w;
    }
  }
  const id = 'win' + (++seq);
  const el = document.createElement('div');
  el.className = 'window focus';
  el.style.zIndex = ++z;
  const wide = isDesktop();
  const D0 = wide ? DK() : null;
  if (D0) { fitWin(el, D0.host(), 760, 520, 0); }
  else if (wide) { fitWin(el, document.getElementById("screen"), 880, 600, seq); }
  else {
    el.classList.add('sheet');
  }
  el.innerHTML = `
    <div class="titlebar">
      <span class="w-icon">${iconTile(appId, 'mini')}</span>
      <span class="w-title">${t(app.nameKey)}</span>
      <span class="w-badge" hidden></span>
      <span class="w-actions w-dots">
        <button class="w-close" title="${t('Close')}" aria-label="${t('Close')}"></button>
        <button class="w-min" title="${t('Minimize')}" aria-label="${t('Minimize')}"></button>
        <button class="w-max" title="${t('Maximize')}" aria-label="${t('Maximize')}"></button>
      </span>
    </div>
    <div class="w-body"></div>
    <div class="w-resize"></div>`;
  (D0 ? D0.host() : document.getElementById('screen')).appendChild(el);
  syncWinState();

  /* DIAGNOSTIC 2026-12-15. On the phone the dock was drawn over the lower rows of an open sheet, while every
     local render at 411x731 and 360x640 hid it. The two facts that separate the candidates are here: whether
     the open window is inside #root (so `#root:has(.window:not(.min)) .os-dock` has something to match), and
     what the dock's own computed display is. Read it out of logcat as `console dockdiag ...`. Nothing visual. */
  if (el.classList.contains('sheet')) {
    /* Fired again when the panel is resized, because the 360-wide proof has to be the same open sheet at
       360: the phone's home grid is not in the accessibility tree at that width, so there is no way to open
       Settings there by its own words, and a second sheet is a different measurement. Inert: it reads the
       document and prints, and it runs only while a sheet is open. */
    const dockReport = (node = el) => {
      try {
        const root = document.getElementById('root');
        const dock = document.querySelector('.os-dock');
        const wins = root ? root.querySelectorAll('.window') : [];
        /* Every element that looks like a dock, not just the first .os-dock: the 2026-12-15 gate line said
           the first one is display:none while a frame from another instance showed a dock drawn over the
           sheet, so either a second element carries the same look or that instance's sheet was not a
           .window. Each is named with its parent and its computed display, which separates the two. */
        const docks = [];
        document.querySelectorAll('[class*="dock"]').forEach((d) => {
          const par = d.parentElement;
          docks.push((d.id ? '#' + d.id : d.tagName.toLowerCase())
            + '.' + (typeof d.className === 'string' ? d.className.trim().split(/\s+/).join('.') : '')
            + '@' + (par ? (par.id ? '#' + par.id : par.tagName.toLowerCase()) : 'none')
            + ':' + getComputedStyle(d).display);
        });
        const chain = [];
        for (let n = node.parentElement, i = 0; n && i < 6; i++, n = n.parentElement) {
          chain.push((n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).join('.') : ''));
        }
        console.log('dockdiag sheet="' + node.className + '" windowsUnderRoot=' + wins.length
          + ' sheetInRoot=' + !!(root && node.closest('#root'))
          + ' dockPresent=' + !!dock + ' dockDisplay=' + (dock ? getComputedStyle(dock).display : 'absent')
          + ' hasSupported=' + (() => { try { document.querySelector('#root:has(.window:not(.min))'); return true; } catch (e) { return false; } })()
          + ' dockParent=' + (dock && dock.parentElement ? (dock.parentElement.id ? '#' + dock.parentElement.id : dock.parentElement.tagName) : 'none')
          + ' bodyUi="' + (document.body.getAttribute('data-ui') || '') + '"'
          + ' docks=' + docks.length + '[' + docks.join(' | ') + ']'
          + ' root=' + (root ? (root.hidden ? 'hidden' : 'shown') : 'none')
          + ' chain=' + chain.join('<') + ' vw=' + window.innerWidth + 'x' + window.innerHeight);
      } catch (e) { console.log('dockdiag error ' + e); }
    };
    setTimeout(dockReport, 700);
    if (!window.__dockResizeHooked) {
      window.__dockResizeHooked = true;
      /* Reported when the viewport has STOPPED changing, not a fixed time after the resize event. Measured
         2026-12-15 (run 49480695987): a 900ms timer fired while the page was still relayouting and printed
         vw=138x305 for a 360x800 screen, so the line and the frame beside it described a half-resized page
         and the proof was refused. Two consecutive equal reads 300ms apart is the settled size; the cap
         stops a page that never settles from looping. */
      let iv = 0, ticks = 0, last = '';
      window.addEventListener('resize', () => {
        clearInterval(iv);
        ticks = 0;
        last = '';
        iv = setInterval(() => {
          ticks += 1;
          const now = window.innerWidth + 'x' + window.innerHeight;
          const open = document.querySelectorAll('.window.sheet:not(.min)');
          const node = open[open.length - 1];
          if (now === last && node) {
            clearInterval(iv);
            dockReport(node);
          } else if (ticks > 20) {
            clearInterval(iv);
          }
          last = now;
        }, 300);
      });
    }
  }
  const body = el.querySelector('.w-body');
  /* A panel that hides more below it has to say so: while there is content past the fold the window
     carries a soft bottom edge, and the cue goes away when the last row is reached. */
  const cue = () => { try { el.classList.toggle('has-more', body.scrollHeight - body.scrollTop - body.clientHeight > 4); } catch (e) {} };
  body.addEventListener('scroll', cue, { passive: true });
  try { new ResizeObserver(cue).observe(body); } catch (e) {}
  try { new MutationObserver(() => cue()).observe(body, { childList: true, subtree: true }); } catch (e) {}
  setTimeout(cue, 300); setTimeout(cue, 1200);
  const resources = createResourceScope(appId, { id: `window-${id}` });
  const kernel = createKernelSession(appId, id, resources);
  const permissions = createSecuritySession(appId, id, resources);
  const process = createProcess(appId, id, resources);
  const memory = createMemorySession(appId, id, resources);
  const storage = createStorageSession(appId, id, resources);
  const entry = { id, appId, el, icon: app.icon, titleKey: app.nameKey, refresh: null, failed: false, resources, kernel, permissions, process, memory, storage };
  try {
    entry.refresh = app.render(body, opts.params || {}, {
      close: () => closeWindow(id),
      openApp,
      resources,
      kernel,
      permissions,
      process,
      memory,
      storage,
      onCleanup: (fn) => resources.addCleanup(fn),
      /* A window's badge is for a state an app sets, not a label the shell paints on every window. The shell
         stamped "LOCAL" into every titlebar - a development marker that reads as a status and ends up in
         pictures of the product. The element stays, empty and hidden, so setBadge still has a target. */
      setBadge: (txt) => { const badge = el.querySelector('.w-badge'); if (!badge) return; const v = String(txt ?? '').trim(); badge.textContent = v; badge.hidden = v === ''; },
    });
  } catch (error) {
    reportCoreError(`app-render:${appId}`, error);
    process.crash(error);
    resources.dispose('render-failed');
    kernel.dispose('render-failed');
    entry.failed = true;
    body.textContent = 'This app could not be opened. Close it and try again.';
    body.setAttribute('role', 'alert');
  }
  if (!entry.failed) { try { overture(body, appId, t(app.nameKey), app.descKey ? t(app.descKey) : '', opts); } catch (e) { /* never block the app */ } }
  wins.set(id, entry); stack.push(id);
  setAppState(appId, entry.failed ? 'error' : 'open', { windowId: id });
  kernel.setState(entry.failed ? 'error' : 'running');
  if (D0) { D0.onOpen(entry); focus(entry); }

  el.querySelector('.w-close').onclick = () => closeWindow(id);
  el.querySelector('.w-min').onclick = () => { el.classList.add('min'); el.classList.remove('focus'); process.setState('background', 'minimized'); focusTop(); };
  const maxFn = () => { const D = DK(); if (D && D.onMax) D.onMax(entry); else el.classList.toggle('max'); };
  el.querySelector('.titlebar').ondblclick = (e) => { if (!e.target.closest('button') && isDesktop()) maxFn(); };
  el.querySelector('.w-max').onclick = maxFn;
  el.addEventListener('pointerdown', () => focus(wins.get(id) || entry), true);

  // drag
  const bar = el.querySelector('.titlebar');
  bar.addEventListener('pointerdown', (e) => {
    if (el.classList.contains('sheet') || el.classList.contains('max')) return;
    if (e.target.closest('button')) return;
    const Dk = DK(); if (Dk && Dk.noDrag) return;
    const sc = (Dk && Dk.scale && Dk.scale()) || 1;
    const ox = e.clientX, oy = e.clientY, l0 = el.offsetLeft, t0 = el.offsetTop;
    const move = (ev) => {
      el.style.left = (Dk && Dk.scale ? l0 + (ev.clientX - ox) / sc : Math.max(0, l0 + ev.clientX - ox)) + 'px';
      el.style.top = (Dk && Dk.scale ? t0 + (ev.clientY - oy) / sc : Math.max(44, t0 + ev.clientY - oy)) + 'px';
      if (Dk && Dk.onMoved) Dk.onMoved();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  // resize
  const rz = el.querySelector('.w-resize');
  rz.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const Dk = DK(); if (Dk && Dk.noDrag) return;
    const sc = (Dk && Dk.scale && Dk.scale()) || 1;
    const sw = el.offsetWidth, sh = el.offsetHeight, sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      el.style.width = Math.max(320, sw + (ev.clientX - sx) / sc) + 'px';
      el.style.height = Math.max(220, sh + (ev.clientY - sy) / sc) + 'px';
      if (Dk && Dk.onMoved) Dk.onMoved();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
  focus(entry);
  return entry;
}

// Serializable window layout snapshot; excludes DOM, app internals and sensitive session data.
export function snapshotWindows() {
  return [...wins.values()].map((w) => ({
    appId: w.appId,
    left: Number.parseFloat(w.el.style.left) || 0,
    top: Number.parseFloat(w.el.style.top) || 0,
    width: Number.parseFloat(w.el.style.width) || 0,
    height: Number.parseFloat(w.el.style.height) || 0,
    minimized: w.el.classList.contains('min'),
    maximized: w.el.classList.contains('max'),
  }));
}

export function restoreWindows(snapshot, options = {}) {
  if (!Array.isArray(snapshot)) return { ok: false, reason: 'invalid-window-snapshot', restored: 0 };
  const limit = Math.max(0, Math.min(20, Number(options.limit) || 10));
  let restored = 0;
  for (const item of snapshot.slice(0, limit)) {
    if (!item || typeof item.appId !== 'string' || !window.__omni?.APPS?.[item.appId]) continue;
    const entry = openApp(item.appId);
    if (!entry) continue;
    const numeric = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
    if (Number.isFinite(item.width) && item.width >= 240) entry.el.style.width = `${numeric(item.width, 760, 240, Math.max(240, window.innerWidth))}px`;
    if (Number.isFinite(item.height) && item.height >= 200) entry.el.style.height = `${numeric(item.height, 520, 200, Math.max(200, window.innerHeight))}px`;
    if (Number.isFinite(item.left)) entry.el.style.left = `${numeric(item.left, 8, 0, Math.max(0, window.innerWidth - 80))}px`;
    if (Number.isFinite(item.top)) entry.el.style.top = `${numeric(item.top, 52, 0, Math.max(0, window.innerHeight - 80))}px`;
    if (item.maximized) entry.el.classList.add('max');
    if (item.minimized) { entry.el.classList.add('min'); entry.el.classList.remove('focus'); }
    restored++;
  }
  renderTaskbar();
  return { ok: true, restored };
}
