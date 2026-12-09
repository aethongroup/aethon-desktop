import { closeFocused, listWindows } from './windows.js';
// TV mode: detection + D-pad (arrow keys / remote) spatial navigation.
export function detectTv() {
  try {
    const q = new URL(location.href).searchParams;
    if (q.get('tv') === '1') return true;
    const n = window.OmniNative;
    if (n && typeof n.isTv === 'function' && n.isTv()) return true;
    const ua = navigator.userAgent || '';
    if (/Android TV|SMART-?TV|SmartTV|Tizen|Web0S|WebOS|AFTM|BRAVIA|GoogleTV|HbbTV|CrKey|MiTV|\bTV\b/i.test(ua)) return true;
    const mm = (s) => window.matchMedia && window.matchMedia(s).matches;
    if (innerWidth >= 1200 && innerWidth / innerHeight > 1.6 && mm('(hover: none)') && !navigator.maxTouchPoints) return true;
  } catch {}
  return false;
}
function layer() {
  const vis = (id) => { const e = document.getElementById(id); return e && !e.hidden && e.offsetParent !== null ? e : null; };
  const sh = document.getElementById('shade'); if (sh && sh.classList.contains('open')) return sh;
  const lm = vis('lang-modal'); if (lm) return lm;
  const st = vis('start-menu'); if (st) return st;
  const w = [...document.querySelectorAll('.window')].filter(x => !x.classList.contains('min')).pop(); if (w) return w;
  return document.querySelector('.home') || document.getElementById('screen');
}
function focusables(root) {
  return [...root.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && e.offsetParent !== null && e.getClientRects().length);
}
function move(dir) {
  const root = layer(); if (!root) return false;
  const items = focusables(root);
  if (!items.length) return false;
  let cur = document.activeElement;
  if (!cur || !root.contains(cur) || cur === document.body) { items[0].focus(); return true; }
  const r = cur.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bs = Infinity;
  for (const e of items) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const dx = x - cx, dy = y - cy;
    let along, across;
    if (dir === 'right') { along = dx; across = Math.abs(dy); } else if (dir === 'left') { along = -dx; across = Math.abs(dy); }
    else if (dir === 'down') { along = dy; across = Math.abs(dx); } else { along = -dy; across = Math.abs(dx); }
    if (along <= 4) continue;
    const s = along + across * 2.2;
    if (s < bs) { bs = s; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); return true; }
  return false;
}
export function initTv() {
  document.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('tv')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    const map = { ArrowRight: 'right', ArrowLeft: 'left', ArrowDown: 'down', ArrowUp: 'up' };
    if (map[e.key]) {
      if ((tag === 'input' || tag === 'textarea') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      if (tag === 'select' || (tag === 'input' && e.target.type === 'range' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) return;
      e.preventDefault(); move(map[e.key]);
    } else if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'GoBack') {
      e.preventDefault(); goBack();
    }
  });
  document.addEventListener('omni:ui', () => setTimeout(() => { if (document.body.classList.contains('tv')) { const r = layer(); const f = r && focusables(r)[0]; if (f) f.focus(); } }, 300));
}
export function tvFocusFirst() { const r = layer(); const f = r && focusables(r)[0]; if (f) f.focus(); }

function goBack() {
  const sh = document.getElementById('shade'); if (sh && sh.classList.contains('open')) return document.getElementById('sh-close').click();
  const dlg = document.querySelector('.tv-dialog'); if (dlg) { dlg.remove(); return tvFocusFirst(); }
  const lm = document.getElementById('lang-modal'); if (lm && !lm.hidden) { lm.hidden = true; return; }
  const st = document.getElementById('start-menu'); if (st && !st.hidden) { st.hidden = true; return tvFocusFirst(); }
  if (listWindows().length) { closeFocused(); setTimeout(tvFocusFirst, 250); }
}
