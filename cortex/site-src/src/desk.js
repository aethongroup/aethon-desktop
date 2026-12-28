import { t } from './i18n.js';
import { store } from './store.js';
import { iconTile } from './icons.js';
import { listWindows, focusWindow, closeWindow, openApp } from './windows.js';
import { searchAll } from './registry.js';
import { warmTvData } from './apps/tvhome.js';

/* THE POSITION ON THE KEYBOARD, NOT THE LETTER THE LAYOUT PRODUCES. Every shortcut below was matched on
   e.key.toLowerCase(), so on an Arabic keyboard Ctrl+K arrives as Ctrl+ن and Alt+W as Alt+ص and NOT ONE of them
   fires - the start menu, the window close and the window cycle, on the launcher's own front door. Measured
   2026-12-28. e.code is the physical key and is the same under every layout; e.key stays as the fallback for a
   WebView that reports no code. */
const phys = (e) => {
  const c = String(e.code || '');
  const m = /^Key([A-Z])$/.exec(c), d = /^Digit([0-9])$/.exec(c);
  if (m) return m[1].toLowerCase();
  if (d) return d[1];
  return String(e.key || '').toLowerCase();
};

// Desktop STYLES (desktop mode only): six original window-management paradigms over the same windows.
// orbit (floating cards on an endless canvas + radial launcher), lanes (windows in horizontal lanes),
// deck (a hand of cards), mosaic (auto-tiling), carousel (3D flip-through), panels (slide-over stack).
const $ = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
const APPS = () => window.__omni.APPS;
const launchIds = () => Object.keys(APPS()).filter(id => id !== 'home' && id !== 'about' && id !== 'search');
const appName = (id) => t(APPS()[id].nameKey);
const appBtn = (id, cls = 'dk-app') => { const b = document.createElement('button'); b.className = cls; b.title = appName(id); b.innerHTML = iconTile(id, 'dock') + `<span>${appName(id)}</span>`; b.onclick = () => openApp(id); return b; };
const focused = () => listWindows().find(w => w.el.classList.contains('focus')) || null;
const vis = () => listWindows().filter(w => !w.el.classList.contains('min'));
const MODES = {};
let root = null, cur = null, api = null;

export const deskApi = {
  active: () => !!document.body.dataset.desk && !!api,
  host: () => (api && api.host()) || document.getElementById('screen'),
  onOpen: (e) => api && api.onOpen && api.onOpen(e),
  sync: () => api && api.sync && api.sync(),
  onMax: (e) => api && api.onMax && api.onMax(e),
  get noDrag() { return !!(api && api.noDrag); },
  scale: () => (api && api.scale ? api.scale() : 1),
  onMoved: () => api && api.onMoved && api.onMoved(),
};
Object.defineProperty(deskApi, 'scale', { value: () => (api && api.scale ? api.scale() : null) });

function rebuild() {
  const m = document.body.dataset.desk;
  if (root) { root.remove(); root = null; }
  api = null; cur = null;
  if (!m || !MODES[m]) return;
  cur = m; warmTvData();
  root = document.createElement('div'); root.id = 'deskroot'; root.className = 'desk-' + m;
  document.getElementById('root').appendChild(root);
  api = MODES[m](root);
  api.sync && api.sync();
}

export function initDesk() {
  window.__omniDesk = deskApi;
  rebuild();
  document.addEventListener('omni:ui', () => setTimeout(rebuild, 0));
  // Home button = show/hide all windows instead of closing them
  document.getElementById('tb-home').addEventListener('click', (e) => {
    if (!api) return; e.stopImmediatePropagation(); e.preventDefault();
    const all = listWindows(); const anyVis = all.some(w => !w.el.classList.contains('min'));
    all.forEach(w => w.el.classList.toggle('min', anyVis)); if (!anyVis && all[0]) focusWindow(all[all.length - 1].id); else api.sync && api.sync();
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!api) return;
    if (api.key && api.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}

function clock() { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function cachedVal(key) { try { const c = JSON.parse(localStorage.getItem(key) || 'null'); return c && c.v; } catch { return null; } }
function nextPrayer() {
  const p = cachedVal('omni.tvpray.' + new Date().toISOString().slice(0, 10)); if (!p) return '…';
  const now = new Date(); for (const n of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) { const [h, m] = p[n].split(':'); const d = new Date(); d.setHours(+h, +m, 0, 0); if (d > now) return t(n) + ' ' + p[n]; }
  return t('Fajr') + ' ' + p.Fajr;
}
function chips(box, extra) {
  box.innerHTML = '';
  listWindows().forEach(w => { const b = document.createElement('button'); b.className = 'dk-chip' + (w.el.classList.contains('focus') && !w.el.classList.contains('min') ? ' on' : '') + (w.el.classList.contains('min') ? ' min' : ''); b.innerHTML = iconTile(w.appId, 'mini') + `<span>${t(w.titleKey)}</span>`; b.onclick = () => { if (w.el.classList.contains('focus') && !w.el.classList.contains('min')) { w.el.classList.add('min'); api.sync(); } else focusWindow(w.id); }; box.appendChild(b); });
}

/* ---------------- ORBIT ---------------- */
MODES.orbit = (root) => {
  root.innerHTML = `<div class="ob-shell"><div class="ob-layer"></div><div class="ob-tray"></div><div class="ob-ring" hidden></div><button class="ob-orb" aria-label="Apps"><i></i></button><div class="ob-mini g"></div><div class="ob-hint muted small">${t('Drag the background to pan. Ctrl + wheel zooms. Hold the orb and flick toward an app.')}</div></div>`;
  const shell = root.querySelector('.ob-shell'), layer = root.querySelector('.ob-layer'), ring = root.querySelector('.ob-ring'), orb = root.querySelector('.ob-orb'), mini = root.querySelector('.ob-mini'), tray = root.querySelector('.ob-tray');
  let px = 0, py = 0, s = 1, lastFocus = null;
  const W = () => shell.clientWidth, H = () => shell.clientHeight;
  const apply = (anim) => { layer.style.transition = anim ? 'transform .45s cubic-bezier(.2,.9,.25,1)' : 'none'; layer.style.transform = `translate(${px}px,${py}px) scale(${s})`; shell.style.backgroundPosition = `${px}px ${py}px`; shell.style.backgroundSize = `${40 * s}px ${40 * s}px`; drawMini(); };
  const rect = (w) => ({ x: w.el.offsetLeft, y: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight });
  const centerOn = (w) => { const r = rect(w); px = W() / 2 - (r.x + r.w / 2) * s; py = H() / 2 - (r.y + r.h / 2) * s; apply(true); };
  const fit = (w) => { const r = rect(w); s = Math.min(1.5, Math.max(.35, Math.min(W() / (r.w + 80), H() / (r.h + 120)))); centerOn(w); };
  function drawMini() {
    const L = listWindows(); const vx0 = -px / s, vy0 = -py / s, vx1 = vx0 + W() / s, vy1 = vy0 + H() / s;
    let x0 = vx0, y0 = vy0, x1 = vx1, y1 = vy1; L.forEach(w => { const r = rect(w); x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
    const mw = 190, mh = 116, k = Math.min(mw / (x1 - x0), mh / (y1 - y0));
    mini.innerHTML = L.map(w => { const r = rect(w); return `<i style="left:${(r.x - x0) * k}px;top:${(r.y - y0) * k}px;width:${r.w * k}px;height:${r.h * k}px" class="${w.el.classList.contains('focus') ? 'f' : ''}"></i>`; }).join('') + `<i class="vp" style="left:${(vx0 - x0) * k}px;top:${(vy0 - y0) * k}px;width:${(vx1 - vx0) * k}px;height:${(vy1 - vy0) * k}px"></i>`;
    mini._m = { x0, y0, k };
  }
  mini.onpointerdown = (e) => { const m = mini._m; if (!m) return; const r = mini.getBoundingClientRect(); const go = (ev) => { const wx = (ev.clientX - r.left) / m.k + m.x0, wy = (ev.clientY - r.top) / m.k + m.y0; px = W() / 2 - wx * s; py = H() / 2 - wy * s; apply(false); }; go(e); const mv = (ev) => go(ev), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  // pan / zoom
  shell.addEventListener('pointerdown', (e) => { if (e.target !== shell && e.target !== layer) return; const x0 = e.clientX - px, y0 = e.clientY - py; ring.hidden = true; const mv = (ev) => { px = ev.clientX - x0; py = ev.clientY - y0; apply(false); }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  shell.addEventListener('wheel', (e) => { if (e.target.closest('.window .w-body')) return; e.preventDefault(); if (e.ctrlKey) { const ns = Math.min(1.6, Math.max(.3, s * (e.deltaY < 0 ? 1.1 : .9))); const wx = (e.clientX - px) / s, wy = (e.clientY - 48 - py) / s; s = ns; px = e.clientX - wx * s; py = e.clientY - 48 - wy * s; } else { px -= e.deltaX; py -= e.deltaY; } apply(false); }, { passive: false });
  // radial launcher
  const ids = launchIds().slice(0, 14);
  const place = () => { ring.innerHTML = ''; ids.forEach((id, i) => { const a = (200 + (140 * i) / (ids.length - 1)) * Math.PI / 180, R = Math.min(220, 120 + ids.length * 8); const b = appBtn(id, 'ob-app'); b.style.left = `calc(50% + ${(R * Math.cos(a)).toFixed(0)}px)`; b.style.bottom = `${(-R * Math.sin(a) + 12).toFixed(0)}px`; b.style.transitionDelay = (i * 18) + 'ms'; b.dataset.id = id; b.onclick = () => { openApp(id); ring.hidden = true; }; ring.appendChild(b); }); };
  place();
  let opened = false, moved = false;
  orb.onpointerdown = (e) => { moved = false; opened = ring.hidden; ring.hidden = false; requestAnimationFrame(() => ring.classList.add('on')); const x0 = e.clientX, y0 = e.clientY; const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) moved = true; if (moved) { const el = document.elementFromPoint(ev.clientX, ev.clientY); ring.querySelectorAll('.ob-app').forEach(a => a.classList.toggle('hot', a === (el && el.closest('.ob-app')))); } }; const up = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { const el = document.elementFromPoint(ev.clientX, ev.clientY); const a = el && el.closest('.ob-app'); if (a) openApp(a.dataset.id); ring.hidden = true; ring.classList.remove('on'); } else if (!opened) { ring.hidden = true; ring.classList.remove('on'); } }; addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  const o = { host: () => layer, noDrag: false, scale: () => s, onMoved: drawMini,
    onOpen(e) { const n = listWindows().length - 1; const cx = (W() / 2 - px) / s, cy = (H() / 2 - py) / s; e.el.style.left = (cx - 380 + (n % 4) * 46 - 60) + 'px'; e.el.style.top = (cy - 260 + (n % 4) * 36 - 30) + 'px'; },
    onMax(e) { fit(e); },
    sync() { chips(tray); const f = focused(); if (f && f !== lastFocus) { lastFocus = f; const r = rect(f); const x = r.x * s + px, y = r.y * s + py; if (x < 0 || y < 0 || x + r.w * s > W() || y + r.h * s > H()) centerOn(f); } drawMini(); },
    key(e) { if ((e.ctrlKey && phys(e) === 'k') || (e.key === ' ' && e.altKey)) { ring.hidden = !ring.hidden; ring.classList.toggle('on', !ring.hidden); return true; } if (e.key === 'Escape' && !ring.hidden) { ring.hidden = true; return true; } return false; } };
  apply(false);
  return o;
};

/* ---------------- LANES ---------------- */
MODES.lanes = (root) => {
  const LN = ['WORK', 'WORLD', 'MEDIA'];
  const dflt = { browser: 0, files: 0, market: 0, store: 0, settings: 0, world: 1, creator: 1, identity: 1, tv: 2, notes: 2, clock: 2, calc: 2 };
  root.innerHTML = `<div class="ln-shell"><div class="ln-bar g"><span>⌘</span><input class="ln-q" placeholder="${t('Search apps, windows, worlds, or type a cortex:// address')}" autocomplete="off"><kbd>Ctrl+K</kbd></div><div class="ln-res g" hidden></div><div class="ln-lanes">${LN.map((n, i) => `<section class="ln-lane empty" data-l="${i}"><div class="ln-h"><b>${t(n)}</b><span class="ln-chips"></span><span class="ln-sug"></span></div><div class="ln-row"></div></section>`).join('')}</div></div>`;
  const lanes = [...root.querySelectorAll('.ln-lane')]; const q = root.querySelector('.ln-q'), res = root.querySelector('.ln-res');
  const laneOf = (id) => { const m = store.get('laneOf', {}); return m[id] ?? dflt[id] ?? 0; };
  const sugg = ['browser world files', 'world creator identity', 'tv notes clock'];
  lanes.forEach((l, i) => { const box = l.querySelector('.ln-sug'); sugg[i].split(' ').filter(id => APPS()[id]).forEach(id => { const b = document.createElement('button'); b.className = 'dk-chip'; b.innerHTML = iconTile(id, 'mini') + `<span>${appName(id)}</span>`; b.onclick = () => { const m = store.get('laneOf', {}); m[id] = i; store.set('laneOf', m); openApp(id); }; box.appendChild(b); }); });
  const move = (w, dx, dy) => {
    const row = w.el.parentElement; const li = lanes.findIndex(l => l.contains(w.el));
    if (dy) { const ni = Math.min(lanes.length - 1, Math.max(0, li + dy)); lanes[ni].querySelector('.ln-row').appendChild(w.el); const m = store.get('laneOf', {}); m[w.appId] = ni; store.set('laneOf', m); }
    else { const sib = dx < 0 ? w.el.previousElementSibling : w.el.nextElementSibling; if (sib) dx < 0 ? row.insertBefore(w.el, sib) : row.insertBefore(sib, w.el); }
    o.sync(); w.el.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  };
  // command bar
  const draw = () => {
    const v = q.value.trim().toLowerCase(); if (!v) { res.hidden = true; return; }
    const items = [];
    listWindows().filter(w => t(w.titleKey).toLowerCase().includes(v)).forEach(w => items.push({ k: t('Switch to'), n: t(w.titleKey), f: () => focusWindow(w.id) }));
    launchIds().filter(id => appName(id).toLowerCase().includes(v)).forEach(id => items.push({ k: t('Open'), n: appName(id), f: () => openApp(id) }));
    searchAll(v).filter(x => x.type !== 'app').slice(0, 6).forEach(x => items.push({ k: t('Go'), n: x.title, f: () => x.address && window.__omni.openAddress(x.address) }));
    if (v.startsWith('cortex://')) items.unshift({ k: t('Go'), n: v, f: () => window.__omni.openAddress(v) });
    res.hidden = !items.length; res.innerHTML = items.slice(0, 9).map((x, i) => `<button data-i="${i}"><em>${x.k}</em><span></span></button>`).join('');
    res.querySelectorAll('button').forEach((b, i) => { b.querySelector('span').textContent = items[i].n; b.onclick = () => { items[i].f(); q.value = ''; res.hidden = true; }; });
    res._items = items;
  };
  q.oninput = draw; q.onkeydown = (e) => { if (e.key === 'Enter' && res._items && res._items[0]) { res._items[0].f(); q.value = ''; res.hidden = true; } if (e.key === 'Escape') { q.value = ''; res.hidden = true; q.blur(); } };
  const o = { host: () => lanes[0].querySelector('.ln-row'), noDrag: true,
    onOpen(e) { const li = laneOf(e.appId); lanes[li].querySelector('.ln-row').appendChild(e.el); const a = e.el.querySelector('.w-actions'); a.insertAdjacentHTML('afterbegin', '<button class="ln-mv" data-m="l" title="←">◀</button><button class="ln-mv" data-m="r" title="→">▶</button><button class="ln-mv" data-m="u" title="↑">▲</button><button class="ln-mv" data-m="d" title="↓">▼</button>'); a.querySelectorAll('.ln-mv').forEach(b => b.onclick = (ev) => { ev.stopPropagation(); const k = b.dataset.m; move(e, k === 'l' ? -1 : k === 'r' ? 1 : 0, k === 'u' ? -1 : k === 'd' ? 1 : 0); }); },
    onMax(e) { e.el.classList.toggle('wide'); e.el.scrollIntoView({ inline: 'nearest', behavior: 'smooth' }); },
    sync() { lanes.forEach(l => { const ws = [...l.querySelectorAll('.window')]; l.classList.toggle('empty', ws.filter(w => !w.classList.contains('min')).length === 0); const cb = l.querySelector('.ln-chips'); cb.innerHTML = ''; ws.filter(w => w.classList.contains('min')).forEach(el => { const w = listWindows().find(x => x.el === el); if (!w) return; const b = document.createElement('button'); b.className = 'dk-chip min'; b.innerHTML = iconTile(w.appId, 'mini') + `<span>${t(w.titleKey)}</span>`; b.onclick = () => focusWindow(w.id); cb.appendChild(b); }); l.classList.toggle('on', ws.some(w => w.classList.contains('focus') && !w.classList.contains('min'))); }); const f = focused(); if (f && !f.el.classList.contains('min')) f.el.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); },
    key(e) { if (e.ctrlKey && phys(e) === 'k') { q.focus(); q.select(); return true; } if (e.altKey && e.shiftKey && e.key.startsWith('Arrow')) { const f = focused(); if (f) { const k = e.key; move(f, k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0); return true; } } return false; } };
  return o;
};

/* ---------------- DECK ---------------- */
MODES.deck = (root) => {
  root.innerHTML = `<div class="dc-shell"><div class="dc-ribbon"><div class="g wd"><span>${t('Time')}</span><b class="dc-t"></b></div><div class="g wd"><span>${t('Next prayer')}</span><b class="dc-p"></b></div><div class="g wd"><span>${t('Weather')}</span><b class="dc-w"></b></div><div class="g wd dc-ctx"><span>${t('Front card')}</span><b class="dc-c"></b></div></div><div class="dc-main"></div><div class="dc-hand"></div></div>`;
  const main = root.querySelector('.dc-main'), hand = root.querySelector('.dc-hand');
  const pinned = new Set(); const hist = [];
  const tick = () => { root.querySelector('.dc-t').textContent = clock(); root.querySelector('.dc-p').textContent = nextPrayer(); const w = cachedVal('omni.tvwx'); root.querySelector('.dc-w').textContent = w ? w.c + '°C' : '…'; };
  tick(); const iv = setInterval(() => { if (!root.isConnected) return clearInterval(iv); tick(); }, 20000);
  const empty = () => { let e = main.querySelector('.dc-empty'); if (!e) { e = document.createElement('div'); e.className = 'dc-empty g'; e.innerHTML = `<h2>${t('Pick an app to deal your first card')}</h2><div class="dc-grid"></div>`; launchIds().forEach(id => e.querySelector('.dc-grid').appendChild(appBtn(id))); main.appendChild(e); } return e; };
  const o = { host: () => main, noDrag: true,
    onOpen(e) { const a = e.el.querySelector('.w-actions'); a.insertAdjacentHTML('afterbegin', `<button class="dc-pin" title="${t('Pin side by side')}">⇅</button>`); a.querySelector('.dc-pin').onclick = (ev) => { ev.stopPropagation(); o.onMax(e); }; },
    onMax(e) { pinned.has(e.id) ? pinned.delete(e.id) : pinned.add(e.id); o.sync(); },
    sync() {
      const L = listWindows(); const f = focused(); const front = f && !f.el.classList.contains('min') ? f : null;
      if (front) { const i = hist.indexOf(front.id); if (i >= 0) hist.splice(i, 1); hist.push(front.id); }
      const show = new Set(); L.forEach(w => { if (!w.el.classList.contains('min') && (pinned.has(w.id) || w === front)) show.add(w.id); });
      L.forEach(w => { w.el.classList.toggle('deck-off', !show.has(w.id)); w.el.classList.toggle('deck-front', w === front); });
      main.classList.toggle('has', show.size > 0); const em = main.querySelector('.dc-empty'); if (!show.size) empty().hidden = false; else if (em) em.hidden = true;
      const rest = L.filter(w => !show.has(w.id)).sort((a, b) => hist.indexOf(b.id) - hist.indexOf(a.id)); hand.innerHTML = '';
      const n = rest.length; rest.forEach((w, i) => { const c = document.createElement('button'); c.className = 'g dc-card'; const k = i - (n - 1) / 2; c.style.cssText = `left:calc(50% + ${k * 112 - 80}px);transform:rotate(${k * 5}deg) translateY(${Math.abs(k) * 7}px);z-index:${10 - Math.abs(Math.round(k))}`; c.innerHTML = `${iconTile(w.appId, 'mini')}<b>${t(w.titleKey)}</b><i></i><i></i><i style="width:60%"></i><u class="dc-x" title="${t('Close')}">✕</u>`; let y0 = 0; c.onpointerdown = (ev) => { y0 = ev.clientY; }; c.onpointerup = (ev) => { if (ev.target.closest('.dc-x')) { closeWindow(w.id); return; } if (y0 - ev.clientY > 50) { pinned.add(w.id); w.el.classList.remove('min'); focusWindow(w.id); } else focusWindow(w.id); }; hand.appendChild(c); });
      root.querySelector('.dc-c').textContent = front ? t(front.titleKey) + (show.size > 1 ? ` + ${show.size - 1}` : '') : '—';
    },
    key(e) { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const L = listWindows(); if (L.length < 2) return true; const f = focused(); const i = L.indexOf(f); focusWindow(L[(i + (e.key === 'ArrowRight' ? 1 : -1) + L.length) % L.length].id); return true; } return false; } };
  return o;
};

/* ---------------- MOSAIC ---------------- */
MODES.mosaic = (root) => {
  root.innerHTML = `<div class="ms-shell"><nav class="ms-dock g"></nav><div class="ms-grid"></div><div class="ms-empty g"><h2>${t('Windows tile themselves')}</h2><p class="muted">${t('Open apps from the left dock. They share the screen automatically. Double-click a title to make it the main tile.')}</p></div></div>`;
  const dock = root.querySelector('.ms-dock'), grid = root.querySelector('.ms-grid'), em = root.querySelector('.ms-empty');
  launchIds().forEach(id => { const b = appBtn(id, 'ms-ico'); b.innerHTML = iconTile(id, 'dock'); dock.appendChild(b); });
  return { host: () => grid, noDrag: true,
    onMax(e) { grid.insertBefore(e.el, grid.firstChild); this.sync(); },
    sync() { const v = [...grid.children].filter(el => !el.classList.contains('min')); const n = v.length; em.hidden = n > 0; grid.dataset.n = Math.min(n, 6); const c = Math.ceil(Math.sqrt(n)); grid.style.gridTemplateColumns = n === 3 ? '1.35fr 1fr' : n > 3 ? `repeat(${c}, 1fr)` : n === 2 ? '1fr 1fr' : '1fr'; grid.style.gridTemplateRows = n === 3 ? '1fr 1fr' : n > 3 ? `repeat(${Math.ceil(n / c)}, 1fr)` : '1fr'; v.forEach((el, i) => { el.style.gridRow = n === 3 && i === 0 ? '1 / span 2' : ''; }); dock.querySelectorAll('.ms-ico').forEach((b, i) => { const id = launchIds()[i]; b.classList.toggle('run', listWindows().some(w => w.appId === id)); }); } };
};

/* ---------------- CAROUSEL ---------------- */
MODES.carousel = (root) => {
  root.innerHTML = `<div class="cr-shell"><div class="cr-stage"></div><div class="cr-empty g"><h2>${t('Flip through your windows')}</h2><p class="muted">${t('Open an app from the bar below. Use Alt + Left and Right, or tap a side window, to flip.')}</p></div><div class="cr-bar g"></div></div>`;
  const stage = root.querySelector('.cr-stage'), bar = root.querySelector('.cr-bar'), em = root.querySelector('.cr-empty');
  launchIds().forEach(id => { const b = appBtn(id, 'cr-app'); b.innerHTML = iconTile(id, 'dock'); bar.appendChild(b); });
  stage.addEventListener('click', (e) => { const w = e.target.closest('.window'); if (w && !w.classList.contains('focus')) { e.stopPropagation(); e.preventDefault(); const x = listWindows().find(y => y.el === w); if (x) focusWindow(x.id); } }, true);
  return { host: () => stage, noDrag: true,
    onMax() { },
    sync() { const L = listWindows().filter(w => !w.el.classList.contains('min')); em.hidden = L.length > 0; const fi = Math.max(0, L.findIndex(w => w.el.classList.contains('focus'))); L.forEach((w, i) => { const k = i - fi; const el = w.el; el.style.transform = `translateX(${k * 62}%) translateZ(${-Math.abs(k) * 120}px) rotateY(${-Math.sign(k) * 30}deg)`; el.style.opacity = Math.abs(k) > 2 ? 0 : 1 - Math.abs(k) * .25; el.style.zIndex = 50 - Math.abs(k); el.style.pointerEvents = Math.abs(k) > 2 ? 'none' : ''; el.classList.toggle('cr-side', k !== 0); }); },
    key(e) { if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const L = listWindows().filter(w => !w.el.classList.contains('min')); if (L.length < 2) return true; const i = L.findIndex(w => w.el.classList.contains('focus')); focusWindow(L[(i + (e.key === 'ArrowRight' ? 1 : -1) + L.length) % L.length].id); return true; } return false; } };
};

/* ---------------- PANELS ---------------- */
MODES.panels = (root) => {
  root.innerHTML = `<div class="pn-shell"><div class="pn-board"><div class="g pn-w"><span>${t('Time')}</span><b class="pn-t"></b></div><div class="g pn-w"><span>${t('Next prayer')}</span><b class="pn-p"></b></div><div class="g pn-w"><span>${t('Weather')}</span><b class="pn-wx"></b></div><div class="pn-apps"></div></div><div class="pn-stack"></div></div>`;
  const stack = root.querySelector('.pn-stack'), apps = root.querySelector('.pn-apps');
  launchIds().forEach(id => apps.appendChild(appBtn(id)));
  const tick = () => { root.querySelector('.pn-t').textContent = clock(); root.querySelector('.pn-p').textContent = nextPrayer(); const w = cachedVal('omni.tvwx'); root.querySelector('.pn-wx').textContent = w ? w.c + '°C' : '…'; };
  tick(); const iv = setInterval(() => { if (!root.isConnected) return clearInterval(iv); tick(); }, 20000);
  return { host: () => stack, noDrag: true,
    onMax(e) { e.el.classList.toggle('pn-full'); },
    sync() { const L = listWindows().filter(w => !w.el.classList.contains('min')); const fi = L.findIndex(w => w.el.classList.contains('focus')); const order = L.map((w, i) => ({ w, i })).sort((a, b) => (a.i === fi) - (b.i === fi)); order.forEach(({ w }, r) => { const back = order.length - 1 - r; w.el.style.setProperty('--back', back); w.el.style.zIndex = 30 + r; w.el.classList.toggle('pn-back', back > 0); }); root.querySelector('.pn-board').classList.toggle('dim', L.length > 0); },
    key(e) { return false; } };
};
