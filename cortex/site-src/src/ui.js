import { store } from './store.js';
import { detectTv } from './tv.js';
const P = (() => { try { return new URL(location.href).searchParams.get('desktop'); } catch { return null; } })();
const FORCE = ['orbit','lanes','deck','mosaic','carousel','panels','classic'].includes(P) ? P : null;
if (FORCE) { try { localStorage.setItem('omni.deskMode', JSON.stringify(FORCE)); } catch {} }
export function deskMode() { return store.get('deskMode', 'classic'); }
export function uiMode() {
  if (FORCE) return 'desktop';
  const m = store.get('uiMode', 'auto');
  if (m === 'desktop' || m === 'phone' || m === 'tv') return m;
  if (detectTv()) return 'tv';
  return window.innerWidth > 760 && window.innerHeight >= 460 ? 'desktop' : 'phone';
}
export function isDesktop() { return uiMode() === 'desktop'; }
export function applyUi() { const m = uiMode(); document.body.dataset.ui = m; if (m === 'desktop' && deskMode() !== 'classic') document.body.dataset.desk = deskMode(); else delete document.body.dataset.desk; document.body.dataset.dock = store.get('dockPos', 'bottom'); document.body.classList.toggle('tv', m === 'tv'); }
