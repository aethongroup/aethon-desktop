const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', url, method, auth, body),
  datumSignIn: () => ipcRenderer.invoke('datum:signin'),
  beginAuth: () => ipcRenderer.invoke('aethon:begin'),
  // In-app updates. check() reports only; apply() downloads, verifies the published sha256 and
  // only then hands the installer to the OS.
  updateCheck: () => ipcRenderer.invoke('update:check'),
  updateApply: () => ipcRenderer.invoke('update:apply'),
  onUpdateProgress: (cb) => ipcRenderer.on('update:progress', (e, d) => cb(d))
});
