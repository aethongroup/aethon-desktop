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
  /* WHICH SYSTEM THIS IS decides the order of the three dots. process.platform is the answer the main
     process already gave the window, so the bar does not have to guess from a user agent. */
  document.documentElement.dataset.os = process.platform === 'darwin' ? 'darwin'
    : process.platform === 'win32' ? 'win32' : 'linux';
  const style = document.createElement('style');
  style.textContent = [
    `html{padding-top:${BAR_H}px!important;box-sizing:border-box!important}`,
    `body{height:calc(100vh - ${BAR_H}px)!important}`,
    `#pTb{position:fixed;top:0;left:0;right:0;height:${BAR_H}px;display:flex;align-items:center;justify-content:flex-start;gap:9px;padding:0 11px;background:#07040a;border-bottom:1px solid rgba(255,255,255,.07);-webkit-app-region:drag;z-index:2147483647;user-select:none;direction:ltr!important;unicode-bidi:isolate!important}`,
    /* 12px, the size every other product's bar draws: these were 11px and a neutral grey, so PRISM was the one
       program whose window controls were not three colours of anything. */
    `#pTb .pbd{width:12px!important;height:12px!important;min-width:12px!important;min-height:0!important;flex:0 0 auto!important;border-radius:50%!important;border:0;padding:0;background:#3b3341;-webkit-app-region:no-drag;cursor:default;transition:filter .12s,transform .12s}`,
    `#pTb .pbd:hover{transform:scale(1.14)}`,
    /* One fixed trio in every program - violet, blue, cyan from the inline start - so the three buttons are
       not an imitation of any other system's. Fixed values: they do not move with the product or the theme. */
    `#pTb .pbc{background:#6c5bff!important}`,`#pTb .pbm{background:#5b8cff!important}`,`#pTb .pbx{background:#5bceff!important}`,`#pTb .pbd:hover{filter:brightness(1.18)}`,
    
    
    `#pTb .pbd:focus-visible{outline:1px solid #ff2d95;outline-offset:2px}`,
    /* HIS FINAL READING (2026-12-25): the order reads minimise, maximise, close on Windows and Linux, and the
       two end dots exchange colours - close takes the minimise dot's colour, minimise takes the close dot's,
       the middle dot keeps its own. macOS keeps its own order and its own colours. */
    `html:not([data-os="darwin"]) #pTb .pbm{order:1;background:#6c5bff!important}`,`html:not([data-os="darwin"]) #pTb .pbx{order:2;background:#5b8cff!important}`,`html:not([data-os="darwin"]) #pTb .pbc{order:3;background:#5bceff!important}`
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
/* The update row's own way in. The page's About surface draws "Check for updates" only when
   PrismNative.checkUpdate is a function, and it was not: the bridge carried driveConnect alone while the
   updater sat on a separate aethonUpdater object, so the link never rendered and the About panel offered no
   update at all. Measured 2026-12-18 on the desk page. Same handler the tray uses - one check, one answer -
   and the page speaks the verdict with the numbers in it. */
/* THE PRODUCT'S OWN LANGUAGE, HANDED TO THE PAGE. This shell runs with context isolation, so a global set here is not the
   page's - the declaration travels through the bridge instead. The page keeps its own stored choice, but its default has to
   be the product's language rather than a second opinion; main's rule, 2026-12-25, is that no app reads the device's
   language. */
const DECLARED_LANG = (() => {
  try { return String(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'package.json'), 'utf8')).lang || ''); }
  catch (e) { return ''; }
})();

contextBridge.exposeInMainWorld('PrismNative', {
  lang: DECLARED_LANG,
  driveConnect: () => { try { ipcRenderer.send('drive:connect'); } catch (e) {} },
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:apply')
});

contextBridge.exposeInMainWorld('aethonUpdater', {
  // The argument is passed through: the main process has read opts.manual since it was written, and a bridge
  // that drops it is why a card asking as a person still got the startup check's cooldown answer.
  check: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: (cb) => { try { ipcRenderer.on('update:progress', (_e, d) => { try { cb(d); } catch (err) {} }); } catch (e) {} }
});
