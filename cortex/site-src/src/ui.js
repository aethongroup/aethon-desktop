import { store } from './store.js';
import { detectTv } from './tv.js';
const P = (() => { try { return new URL(location.href).searchParams.get('desktop'); } catch { return null; } })();
/* THE NAMES THIS BUILD CAN RENDER, IN ONE PLACE. src/desk.js registers one renderer per name, and a name
   with no renderer is not a harmless extra: applyUi sets body[data-desk] for anything that is not
   'classic', the stylesheet hides the only other view under body[data-desk], and the page is empty.
   Older builds kept a boolean here - "true" meant the desk was on - so a stored value is used only when
   it names a layout. Measured 2027-01-02 on cortex-datum: omni.deskMode "true" left the screen blank and
   the opening screen told the person a file had failed to load. */
export const DESK_MODES = ['orbit', 'lanes', 'deck', 'mosaic', 'carousel', 'panels', 'classic'];
const FORCE = DESK_MODES.includes(P) ? P : null;
if (FORCE) { try { localStorage.setItem('omni.deskMode', JSON.stringify(FORCE)); } catch {} }
export function deskMode() {
  const m = store.get('deskMode', 'classic');
  return DESK_MODES.includes(m) ? m : 'classic';
}
export function uiMode() {
  if (FORCE) return 'desktop';
  const m = store.get('uiMode', 'auto');
  if (m === 'desktop' || m === 'phone' || m === 'tv') return m;
  if (detectTv()) return 'tv';
  return window.innerWidth > 760 && window.innerHeight >= 460 ? 'desktop' : 'phone';
}
export function isDesktop() { return uiMode() === 'desktop'; }
export function applyUi() { const m = uiMode(); document.body.dataset.ui = m; if (m === 'desktop' && deskMode() !== 'classic') document.body.dataset.desk = deskMode(); else delete document.body.dataset.desk; document.body.dataset.dock = store.get('dockPos', 'bottom'); document.body.classList.toggle('tv', m === 'tv'); }
