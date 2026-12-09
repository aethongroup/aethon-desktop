import { openApp } from './windows.js';
import { resolveOmni } from './registry.js';

// cortex:// deep links: #/app/<id>
export function initRouter() {
  window.__omni = window.__omni || {};
  window.__omni.openAddress = openAddress;
  window.addEventListener('hashchange', route);
}

export function applyRoute() { route(); }

function route() {
  const h = location.hash;
  if (h.startsWith('#/app/')) openApp(h.slice(6));
}

export function openAddress(address) {
  if (/^https?:\/\//.test(address)) { openApp('browser', { params: { address } }); return; }
  const r = resolveOmni(address);
  if (!r) return;
  // cortex://home is the start page, so it opens in the Browser like every
  // other cortex:// document. Rendering it behind the desktop left a dead
  // end: the address resolved but no window appeared.
  if (r.type === 'home') openApp('browser', { params: { address } });
  else if (r.type === 'app') openApp(r.app);
  else openApp('browser', { params: { address } }); // world/user/missing render as cortex:// documents
}
