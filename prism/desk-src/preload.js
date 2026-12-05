'use strict';
// Custom AETHON title bar for the frameless window: drag area, minimize, maximize, close.
const { ipcRenderer, contextBridge } = require('electron');
contextBridge.exposeInMainWorld('aethonUpdater', {
  check: () => ipcRenderer.invoke('update:check'),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: cb => ipcRenderer.on('update:progress', (e, p) => { try { cb(p); } catch (x) {} })
});
window.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = `#pTb{position:fixed;top:0;left:0;right:0;height:36px;direction:ltr;z-index:2147483600;display:flex;align-items:stretch;background:#0b080d;-webkit-app-region:drag;user-select:none;font:600 12.5px/1 system-ui,-apple-system,"Segoe UI",Ubuntu,sans-serif;color:#f5e9dd}
#pTb::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(255,138,61,.30) 18%,rgba(255,138,61,.30) 82%,transparent)}
#pTb .t{flex:1;padding:0 13px;display:flex;align-items:center;gap:9px;min-width:0;letter-spacing:.3px}
#pTb img{width:17px;height:17px;border-radius:4.5px;box-shadow:0 0 0 1px rgba(255,138,61,.38)}
#pTb span.b{font-weight:700;letter-spacing:.14em;white-space:nowrap}
#pTb small{letter-spacing:.2em;color:#a393ab;font-size:9px;font-weight:400;white-space:nowrap}
#pTb .tick{width:3px;height:14px;border-radius:2px;background:#ff8a3d}
#pTb .wcs{display:flex;align-items:center;gap:8px;padding-inline-start:12px;-webkit-app-region:no-drag}
#pTb .wcs button{width:12px!important;height:12px!important;min-height:0!important;min-width:0!important;max-height:12px!important;max-width:12px!important;flex:0 0 12px!important;border-radius:50%!important;box-shadow:none!important;border:1px solid rgba(0,0,0,.18);padding:0;display:grid;place-items:center;cursor:default;transition:filter .14s ease}
#pTb .wcs #pbc{background:#ff5f57}#pTb .wcs #pbm{background:#febc2e}#pTb .wcs #pbx{background:#28c840}
#pTb .wcs button:active{filter:brightness(.85)}
#pTb .wcs:hover .g{opacity:1}
#pTb .g{position:relative;display:block;opacity:0;transition:opacity .12s ease;color:rgba(0,0,0,.62)}
#pTb .g-min{width:8px;height:1.5px;border-radius:1px;background:currentColor}
#pTb .g-max{width:7px;height:7px;border:1.2px solid currentColor;border-radius:1.5px}
#pTb .g-close{width:8px;height:8px}
#pTb .g-close::before,#pTb .g-close::after{content:"";position:absolute;left:0;top:3.2px;width:8px;height:1.3px;border-radius:1px;background:currentColor}
#pTb .g-close::before{transform:rotate(45deg)}#pTb .g-close::after{transform:rotate(-45deg)}
body.is-desktop #topbar{padding-inline-end:12px!important}
html{padding-top:36px}body{min-height:calc(100vh - 36px)!important}`;
  document.head.appendChild(st);
  const tb = document.createElement('div'); tb.id = 'pTb';
  tb.innerHTML = '<span class="wcs"><button id="pbc" title="Close" aria-label="Close"><span class="g g-close"></span></button><button id="pbm" title="Minimize" aria-label="Minimize"><span class="g g-min"></span></button><button id="pbx" title="Maximize" aria-label="Maximize"><span class="g g-max"></span></button></span><div class="t"><img src="icon-192.png" alt=""><span class="b">PRISM</span><small>BY AETHON</small><i class="tick"></i></div>';
  document.body.appendChild(tb);
  document.getElementById('pbm').onclick = () => ipcRenderer.send('win:cmd', 'min');
  document.getElementById('pbx').onclick = () => ipcRenderer.send('win:cmd', 'max');
  document.getElementById('pbc').onclick = () => ipcRenderer.send('win:cmd', 'close');
  tb.ondblclick = e => { if (e.target === tb || e.target.closest('.t')) ipcRenderer.send('win:cmd', 'max'); };
});
