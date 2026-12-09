import { t } from './i18n.js';
import { store } from './store.js';

// OMNI ICON MENU: the launcher-style long-press menu for home icons, the app info card it
// opens, and the share/copy helper both use. Everything here is web-side; when the Android
// shell exposes share, app-info or uninstall intents the callers use them instead.

const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const GLYPH = {
  open: S('<path d="M14 4h6v6"/><path d="M20 4l-8.5 8.5"/><path d="M18 14v4.5A1.5 1.5 0 0116.5 20h-11A1.5 1.5 0 014 18.5v-11A1.5 1.5 0 015.5 6H10"/>'),
  info: S('<circle cx="12" cy="12" r="8.5"/><path d="M12 11.2v5.4"/><circle cx="12" cy="7.9" r=".95" fill="currentColor" stroke="none"/>'),
  share: S('<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.4 10.8l7.2-3.9M8.4 13.2l7.2 3.9"/>'),
  dock: S('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 3.5v8M8.8 8.3L12 11.5l3.2-3.2"/>'),
  undock: S('<rect x="3" y="14.5" width="18" height="6.5" rx="2"/><path d="M12 11.5v-8M8.8 6.7L12 3.5l3.2 3.2"/>'),
  hide: S('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8"/>'),
  show: S('<path d="M4 11.5L12 5l8 6.5"/><path d="M6.2 11v7.6h11.6V11"/><path d="M9.6 14.6h4.8M12 12.2v4.8"/>'),
  tidy: S('<path d="M11 3.4l1.6 4.1 4.1 1.6-4.1 1.6L11 14.8 9.4 10.7 5.3 9.1l4.1-1.6z"/><path d="M17.4 14.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  trash: S('<path d="M4 7h16"/><path d="M9.2 7V4.8h5.6V7"/><path d="M6.6 7l.9 12.2h9L17.4 7"/><path d="M10.2 10.6v5.4M13.8 10.6v5.4"/>'),
  close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
};

// Small floating note, same look the icon drag code used before.
export function toast(msg) {
  const d = document.createElement('div'); d.className = 'im-toast'; d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => { d.style.transition = 'opacity .4s'; d.style.opacity = 0; setTimeout(() => d.remove(), 450); }, 2400);
}

let keyHandler = null;
let closeHandler = null;
export function closeIconMenu() {
  document.querySelectorAll('.im-scrim, .icon-menu').forEach(e => e.remove());
  if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
  if (closeHandler) { window.removeEventListener('resize', closeHandler); window.removeEventListener('orientationchange', closeHandler); closeHandler = null; }
}
export const iconMenuOpen = () => !!document.querySelector('.icon-menu');

// Anchored popup next to the icon. Opens above the icon when there is room (dock icons sit at
// the bottom), otherwise below, and never leaves the screen on a narrow phone in either direction.
export function openIconMenu(anchor, items) {
  closeIconMenu();
  if (!items || !items.length) return;
  const scrim = document.createElement('div'); scrim.className = 'im-scrim';
  const menu = document.createElement('div'); menu.className = 'icon-menu'; menu.setAttribute('role', 'menu');
  for (const it of items) {
    if (!it) continue;
    if (it.sep) { const s = document.createElement('div'); s.className = 'im-sep'; menu.appendChild(s); continue; }
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.a = it.a;
    b.className = it.danger ? 'danger' : '';
    b.innerHTML = GLYPH[it.icon] || GLYPH.info;
    const sp = document.createElement('span'); sp.textContent = it.label; b.appendChild(sp);
    b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); closeIconMenu(); try { it.run && it.run(); } catch {} };
    menu.appendChild(b);
  }
  scrim.onclick = closeIconMenu;
  scrim.oncontextmenu = (e) => { e.preventDefault(); closeIconMenu(); };
  document.body.appendChild(scrim); document.body.appendChild(menu);

  const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
  const W = Math.min(236, window.innerWidth - 24);
  menu.style.width = W + 'px';
  const mh = menu.getBoundingClientRect().height || 240;
  const rtl = document.documentElement.dir === 'rtl';
  let left = r ? (rtl ? r.left : r.right - W) : (window.innerWidth - W) / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - W - 12));
  let top = r ? r.top - mh - 10 : (window.innerHeight - mh) / 2;
  if (!r || top < 12) top = r ? r.bottom + 10 : top;
  top = Math.max(12, Math.min(top, window.innerHeight - mh - 12));
  menu.style.left = Math.round(left) + 'px';
  menu.style.top = Math.round(top) + 'px';

  keyHandler = (e) => { if (e.key === 'Escape') closeIconMenu(); };
  document.addEventListener('keydown', keyHandler);
  closeHandler = () => closeIconMenu();
  window.addEventListener('resize', closeHandler); window.addEventListener('orientationchange', closeHandler);
  const first = menu.querySelector('button'); if (first && first.focus) first.focus({ preventScroll: true });
}

// ---- app info card -------------------------------------------------------
export function openAppInfo(info) {
  document.querySelectorAll('.ai-sheet').forEach(e => e.remove());
  const scrim = document.createElement('div'); scrim.className = 'im-scrim';
  const el = document.createElement('div'); el.className = 'ai-sheet glass'; el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="ai-h"><span class="ai-ico"></span><div class="ai-ht"><b></b><span class="muted small"></span></div>
    <button class="ai-x" type="button" aria-label="${t('Close')}">✕</button></div>
    <p class="ai-desc muted small"></p><dl class="ai-rows"></dl><div class="row ai-acts"></div>`;
  if (info.iconHtml) el.querySelector('.ai-ico').innerHTML = info.iconHtml;
  el.querySelector('.ai-ht b').textContent = info.name || '';
  el.querySelector('.ai-ht span').textContent = info.kind || '';
  const desc = el.querySelector('.ai-desc');
  if (info.desc) desc.textContent = info.desc; else desc.remove();
  const dl = el.querySelector('.ai-rows');
  for (const [k, v] of (info.rows || [])) {
    if (!v) continue;
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    dl.appendChild(dt); dl.appendChild(dd);
  }
  if (!dl.children.length) dl.remove();
  const acts = el.querySelector('.ai-acts');
  for (const a of (info.actions || [])) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = (a.kind || 'ghost') + ' small'; b.dataset.a = a.a; b.textContent = a.label;
    b.onclick = () => { closeAppInfo(); try { a.run && a.run(); } catch {} };
    acts.appendChild(b);
  }
  const x = el.querySelector('.ai-x'); x.onclick = closeAppInfo;
  scrim.onclick = closeAppInfo;
  document.body.appendChild(scrim); document.body.appendChild(el);
  keyHandler = (e) => { if (e.key === 'Escape') closeAppInfo(); };
  document.addEventListener('keydown', keyHandler);
}
export function closeAppInfo() {
  document.querySelectorAll('.ai-sheet').forEach(e => e.remove());
  document.querySelectorAll('.im-scrim').forEach(e => e.remove());
  if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
}

// ---- sharing -------------------------------------------------------------
export function appLink(id) {
  try { return location.origin + '/#/app/' + encodeURIComponent(id); } catch { return ''; }
}
export function buildLabel() {
  // The stamp the build wrote into this page is the only statement about which build this is. The ?v=
  // counter is hand-maintained and can lag a deploy, so it is the fallback, not the source.
  try {
    const meta = document.querySelector('meta[name="build"]');
    const stamp = meta && meta.content;
    const s = [...document.querySelectorAll('script[src*="app.js?v="]')].pop();
    const m = s && s.src.match(/[?&]v=(\d+)/);
    if (stamp && m) return 'web v' + m[1] + ' · ' + stamp;
    if (stamp) return 'web ' + stamp;
    return m ? 'web v' + m[1] : '';
  } catch { return ''; }
}
// Returns 'shared' | 'copied' | 'failed'. Uses the Android shell or the browser share sheet
// when one exists; otherwise copies the link, and says so.
export async function shareLink(url, title) {
  const text = title ? title + ' — ' + url : url;
  const n = window.OmniNative;
  if (n && typeof n.shareText === 'function') {
    try { const ok = n.shareText(text); if (ok !== false) { toast(t('Shared')); return 'shared'; } } catch {}
  }
  if (navigator.share) {
    try { await navigator.share({ title: title || '', text, url }); toast(t('Shared')); return 'shared'; }
    catch (e) { if (e && e.name === 'AbortError') return 'shared'; }
  }
  try { await navigator.clipboard.writeText(text); toast(t('Link copied')); return 'copied'; } catch {}
  try {
    const ta = document.createElement('textarea'); ta.value = text;
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0'; document.body.appendChild(ta);
    ta.select(); const ok = document.execCommand('copy'); ta.remove();
    if (ok) { toast(t('Link copied')); return 'copied'; }
  } catch {}
  toast(t('Could not share the link'));
  return 'failed';
}

// ---- hiding apps from the home grid --------------------------------------
const HIDDEN = 'hiddenApps';
export function hiddenApps() {
  const a = store.get(HIDDEN, []);
  return Array.isArray(a) ? a : [];
}
export function isHidden(id) { return hiddenApps().includes(id); }
const refreshHome = () => document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } }));
export function hideApp(id) {
  const a = hiddenApps(); if (a.includes(id)) return;
  store.set(HIDDEN, [...a, id]); refreshHome();
  toast(t('Removed from home'));
}
export function showOnHome(id) {
  store.set(HIDDEN, hiddenApps().filter(x => x !== id)); refreshHome();
  toast(t('Back on the home screen'));
}
