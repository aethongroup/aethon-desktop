const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', url, method, auth, body),
  datumSignIn: () => ipcRenderer.invoke('datum:signin'),
  beginAuth: () => ipcRenderer.invoke('aethon:begin'),
  // In-app updates. check() reports only; apply() downloads, verifies the published sha256 and
  // only then hands the installer to the OS.
  // The argument is passed through: cortex's handler has taken opts since it was written
  // (updater.cjs: ipcMain.handle('update:check', async (_e, opts) => ...)), and a bridge that drops it is why
  // the page's launch check could be answered with the startup check's cooldown.
  updateCheck: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  updateApply: () => ipcRenderer.invoke('update:apply'),
  onUpdateProgress: (cb) => ipcRenderer.on('update:progress', (e, d) => cb(d))
});
