// preload.js - the frameless window's own chrome, and the bridge the update card calls.
//
// main.js sets frame:false and points webPreferences.preload at this file, so without it the
// window has no minimise, maximise or close control at all, and window.aethonUpdater does not
// exist for app/ota.js to call. It must ship inside the asar: it is listed in package.json
// build.files and desktopguard.mjs fails the payload if it is not.
const { contextBridge, ipcRenderer } = require('electron');

const BAR_H = 26;
const send = (cmd) => { try { ipcRenderer.send('win:cmd', cmd); } catch (e) {} };

function buildTitleBar() {
  if (document.getElementById('pTb')) return;
  const style = document.createElement('style');
  style.textContent = [
    `html{padding-top:${BAR_H}px!important;box-sizing:border-box!important}`,
    `body{height:calc(100vh - ${BAR_H}px)!important}`,
    `#pTb{position:fixed;top:0;left:0;right:0;height:${BAR_H}px;display:flex;align-items:center;justify-content:flex-start;gap:9px;padding:0 11px;background:#07040a;border-bottom:1px solid rgba(255,255,255,.07);-webkit-app-region:drag;z-index:2147483647;user-select:none;direction:ltr!important;unicode-bidi:isolate!important}`,
    `#pTb .pbd{width:11px!important;height:11px!important;min-width:11px!important;min-height:0!important;flex:0 0 auto!important;border-radius:50%!important;border:0;padding:0;background:#3b3341;-webkit-app-region:no-drag;cursor:default;transition:filter .12s,transform .12s}`,
    `#pTb .pbd:hover{transform:scale(1.14)}`,
    `#pTb .pbc{background:#ff5f57!important}`,`#pTb .pbm{background:#febc2e!important}`,`#pTb .pbx{background:#28c840!important}`,`#pTb .pbd:hover{filter:brightness(1.18)}`,
    
    
    `#pTb .pbd:focus-visible{outline:1px solid #ff2d95;outline-offset:2px}`
  ].join('');
  document.head.appendChild(style);
  const bar = document.createElement('div');
  bar.id = 'pTb';
  bar.setAttribute('dir', 'ltr');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Window');
  const mk = (cls, label, cmd) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pbd ' + cls;
    /* No title: the dot is the control and colours only. A native tooltip is text appearing on
       hover, which is the thing being removed. aria-label keeps the meaning for a screen reader. */
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => send(cmd));
    bar.appendChild(b);
  };
  mk('pbc', 'Close', 'close');
  mk('pbm', 'Minimise', 'min');
  mk('pbx', 'Maximise', 'max');
  (document.body || document.documentElement).appendChild(bar);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildTitleBar);
else buildTitleBar();

/* The Drive consent bridge. The page checks window.PrismNative.driveConnect to know it is in a shell and
   hands the consent step to it; the token comes back through __DRIVE._setToken in the page. */
contextBridge.exposeInMainWorld('PrismNative', {
  driveConnect: () => { try { ipcRenderer.send('drive:connect'); } catch (e) {} }
});

contextBridge.exposeInMainWorld('aethonUpdater', {
  check: () => ipcRenderer.invoke('update:check'),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: (cb) => { try { ipcRenderer.on('update:progress', (_e, d) => { try { cb(d); } catch (err) {} }); } catch (e) {} }
});
