'use strict';
// contextIsolation is off so the bundled app can use these directly. Only our own bundled file:// page ever loads.
const { ipcRenderer } = require('electron');
const cache = ipcRenderer.sendSync('store:all') || {};
const ls = {
  getItem: k => (k in cache ? cache[k] : null),
  setItem: (k, v) => { cache[k] = String(v); ipcRenderer.send('store:set', k, cache[k]); },
  removeItem: k => { delete cache[k]; ipcRenderer.send('store:del', k); },
  clear: () => { Object.keys(cache).forEach(k => ls.removeItem(k)); },
  key: i => Object.keys(cache)[i] || null,
  get length() { return Object.keys(cache).length; }
};
// one-time carry over if an old file:// localStorage exists
try { const real = window.localStorage; if (real && real.length && !Object.keys(cache).length) { for (let i = 0; i < real.length; i++) { const k = real.key(i); ls.setItem(k, real.getItem(k)); } } } catch (e) {}
Object.defineProperty(window, 'localStorage', { value: ls, configurable: true });
const nativeFetch = window.fetch.bind(window);
window.fetch = (u, o) => {
  if (typeof u === 'string' && u.startsWith('/api/')) {
    o = o || {};
    return ipcRenderer.invoke('api', u, o.method || 'GET', o.headers || {}, o.body || '').then(r => {
      if (!r.status) throw new TypeError('offline');
      return new Response(r.text, { status: r.status, headers: { 'content-type': 'application/json' } });
    });
  }
  return nativeFetch(u, o);
};
window.aethonDesktop = {
  openSettings: id => ipcRenderer.send('perm:settings', id),
  permStatus: () => ipcRenderer.invoke('perm:status'),
  permRequest: id => ipcRenderer.invoke('perm:request', id),
  fetch: (url, method, auth, body) => ipcRenderer.invoke('auth:fetch', url, method, auth, body),
  beginAuth: () => ipcRenderer.invoke('auth:begin'),
  info: () => ipcRenderer.invoke('app:info')
};
window.eonDesktopExport = async () => {
  const data = { app: 'EON', format: 1, exported: new Date().toISOString(), entities: cache.eon_v1 ? JSON.parse(cache.eon_v1) : {}, keys: cache.eon_keys_v1 ? JSON.parse(cache.eon_keys_v1) : {} };
  const ok = await ipcRenderer.invoke('file:export', JSON.stringify(data), 'eon-backup-' + new Date().toISOString().slice(0, 10) + '.json');
  if (ok) alert('Backup saved. It contains your entity keys: keep it private.');
};
window.eonDesktopImport = async () => {
  const t = await ipcRenderer.invoke('file:import'); if (!t) return;
  try {
    const d = JSON.parse(t); if (d.app !== 'EON' || !d.entities || !d.entities.entities) throw 0;
    if (!confirm('Replace the entities on this computer with the backup?')) return;
    ls.setItem('eon_v1', JSON.stringify(d.entities)); ls.setItem('eon_keys_v1', JSON.stringify(d.keys || {})); location.reload();
  } catch (e) { alert('That file is not an EON backup.'); }
};

// Custom title bar (the window is frameless): drag area, minimize, maximize, close.
window.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = `#eonTb{position:fixed;top:0;left:0;right:0;height:36px;direction:ltr;z-index:2147483600;display:flex;align-items:stretch;background:#030c1b;-webkit-app-region:drag;user-select:none;font:600 12.5px/1 system-ui,-apple-system,"Segoe UI",Ubuntu,sans-serif;color:#eaf9ff}
#eonTb::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(125,225,245,.28) 18%,rgba(125,225,245,.28) 82%,transparent)}
#eonTb .t{flex:1;padding:0 13px;display:flex;align-items:center;gap:9px;min-width:0;letter-spacing:.3px}#eonTb img{width:17px;height:17px;border-radius:4.5px;box-shadow:0 0 0 1px rgba(125,225,245,.38)}#eonTb span{font-weight:700;letter-spacing:.14em;white-space:nowrap}#eonTb small{letter-spacing:.2em;color:#8fb3c4;font-size:9px;font-weight:400;white-space:nowrap}#eonTb .tick{width:3px;height:14px;border-radius:2px;background:#7de1f5}
#eonTb .wcs{display:flex;align-items:center;gap:8px;padding-inline-start:12px;-webkit-app-region:no-drag}
#eonTb .wcs button{width:12px;height:12px;border-radius:50%;border:1px solid rgba(0,0,0,.18);padding:0;display:grid;place-items:center;cursor:default;transition:filter .14s ease}
#eonTb .wcs #tbc{background:#ff5f57}#eonTb .wcs #tbm{background:#febc2e}#eonTb .wcs #tbx{background:#28c840}
#eonTb .wcs button:active{filter:brightness(.85)}
#eonTb .wcs:hover .g{opacity:1}
#eonTb .g{position:relative;display:block;opacity:0;transition:opacity .12s ease;color:rgba(0,0,0,.62)}
#eonTb .g-min{width:8px;height:1.5px;border-radius:1px;background:currentColor}
#eonTb .g-max{width:7px;height:7px;border:1.2px solid currentColor;border-radius:1.5px}
#eonTb .g-close{width:8px;height:8px}
#eonTb .g-close::before,#eonTb .g-close::after{content:"";position:absolute;left:0;top:3.2px;width:8px;height:1.3px;border-radius:1px;background:currentColor}
#eonTb .g-close::before{transform:rotate(45deg)}#eonTb .g-close::after{transform:rotate(-45deg)}
html{padding-top:36px}body{min-height:calc(100vh - 36px)!important}@media(min-width:1000px){.nav{top:36px!important;height:calc(100vh - 36px)!important}}`;
  document.head.appendChild(st);
  const tb = document.createElement('div'); tb.id = 'eonTb';
  tb.innerHTML = '<span class="wcs"><button id="tbc" title="Close" aria-label="Close"><span class="g g-close"></span></button><button id="tbm" title="Minimize" aria-label="Minimize"><span class="g g-min"></span></button><button id="tbx" title="Maximize" aria-label="Maximize"><span class="g g-max"></span></button></span><div class="t"><img src="icon-192.png" alt=""><span>EON</span><small>BY AETHON</small><i class="tick"></i></div>';
  document.body.appendChild(tb);
  document.getElementById('tbm').onclick = () => ipcRenderer.send('win:cmd', 'min');
  document.getElementById('tbx').onclick = () => ipcRenderer.send('win:cmd', 'max');
  document.getElementById('tbc').onclick = () => ipcRenderer.send('win:cmd', 'close');
  tb.ondblclick = e => { if (e.target === tb || e.target.closest('.t')) ipcRenderer.send('win:cmd', 'max'); };
});
