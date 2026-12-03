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
  st.textContent = `#eonTb{position:fixed;top:0;left:0;right:0;height:36px;z-index:2147483600;display:flex;align-items:stretch;background:#030c1b;-webkit-app-region:drag;user-select:none;font:600 12.5px/1 system-ui,-apple-system,"Segoe UI",Ubuntu,sans-serif;color:#eaf9ff}
#eonTb::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(125,225,245,.28) 18%,rgba(125,225,245,.28) 82%,transparent)}
#eonTb .t{flex:1;padding:0 13px;display:flex;align-items:center;gap:9px;min-width:0;letter-spacing:.3px}#eonTb img{width:17px;height:17px;border-radius:4.5px;box-shadow:0 0 0 1px rgba(125,225,245,.38)}#eonTb span{font-weight:700;letter-spacing:.14em;white-space:nowrap}#eonTb small{letter-spacing:.2em;color:#8fb3c4;font-size:9px;font-weight:400;white-space:nowrap}#eonTb .tick{width:3px;height:14px;border-radius:2px;background:#7de1f5}
#eonTb button{-webkit-app-region:no-drag;width:46px;height:36px;border:0;padding:0;background:transparent;color:#8fb3c4;cursor:default;position:relative;display:grid;place-items:center;transition:background .14s ease,color .14s ease}
#eonTb button::after{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:#7de1f5;transform:scaleX(0);transition:transform .16s ease}
#eonTb button:hover{background:rgba(125,225,245,.13);color:#eaf9ff}#eonTb button:hover::after{transform:scaleX(1)}
#eonTb button:active{background:rgba(125,225,245,.24)}
#eonTb button.x:hover{background:#7de1f5;color:#030c1b}
#eonTb .g{position:relative;display:block}
#eonTb .g-min{width:12px;height:2px;border-radius:1px;background:currentColor}
#eonTb .g-max{width:10px;height:10px;border:1.6px solid currentColor;border-radius:2px}
#eonTb .g-close{width:13px;height:13px}
#eonTb .g-close::before,#eonTb .g-close::after{content:"";position:absolute;left:0;top:5.6px;width:13px;height:1.7px;border-radius:1px;background:currentColor}
#eonTb .g-close::before{transform:rotate(45deg)}#eonTb .g-close::after{transform:rotate(-45deg)}
html{padding-top:36px}body{min-height:calc(100vh - 36px)!important}@media(min-width:1000px){.nav{top:36px!important;height:calc(100vh - 36px)!important}}`;
  document.head.appendChild(st);
  const tb = document.createElement('div'); tb.id = 'eonTb';
  tb.innerHTML = '<div class="t"><img src="icon-192.png" alt=""><span>EON</span><small>BY AETHON</small><i class="tick"></i></div><button id="tbm" title="Minimize" aria-label="Minimize"><span class="g g-min"></span></button><button id="tbx" title="Maximize" aria-label="Maximize"><span class="g g-max"></span></button><button class="x" id="tbc" title="Close" aria-label="Close"><span class="g g-close"></span></button>';
  document.body.appendChild(tb);
  document.getElementById('tbm').onclick = () => ipcRenderer.send('win:cmd', 'min');
  document.getElementById('tbx').onclick = () => ipcRenderer.send('win:cmd', 'max');
  document.getElementById('tbc').onclick = () => ipcRenderer.send('win:cmd', 'close');
  tb.ondblclick = e => { if (e.target === tb || e.target.closest('.t')) ipcRenderer.send('win:cmd', 'max'); };
});
