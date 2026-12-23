const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('aethonUpdater', {
  // Passes the argument through: the main process reads opts.manual, and dropping it here is what let the
  // startup check's cooldown answer a card that a person was looking at.
  check: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: cb => ipcRenderer.on('update:progress', (e, p) => { try { cb(p); } catch (x) {} })
});
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', url, method, auth, body),
  beginAuth: () => ipcRenderer.invoke('aethon:begin')
});
// First launch after install: use the language chosen in the setup wizard.
try {
  const c = ipcRenderer.sendSync('forge:setuplang');
  if (c && !localStorage.getItem('forge-setup-applied')) {
    localStorage.setItem('forge-setup-applied', c);
    if (c === 'en' || c === 'ar') {
      let ui = {}; try { ui = JSON.parse(localStorage.getItem('forge-ui') || '{}') || {}; } catch (e) {}
      ui.lang = c; localStorage.setItem('forge-ui', JSON.stringify(ui)); localStorage.removeItem('forge-tl');
    } else { localStorage.setItem('forge-tl', c); }
  }
} catch (e) {}
