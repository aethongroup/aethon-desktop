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
  // Returns the window the address ended up in, or null when none opened. A caller that shows
  // "Opening app…" needs that answer to settle its own page: the launch can land in a new window, in a
  // window that was already open, or nowhere at all.
  if (/^https?:\/\//.test(address)) return openApp('browser', { params: { address } });
  const r = resolveOmni(address);
  if (!r) return null;
  // cortex://home is the start page, so it opens in the Browser like every
  // other cortex:// document. Rendering it behind the desktop left a dead
  // end: the address resolved but no window appeared.
  if (r.type === 'home') return openApp('browser', { params: { address } });
  if (r.type === 'app') return openApp(r.app) || null;
  return openApp('browser', { params: { address } }); // world/user/missing render as cortex:// documents
}
