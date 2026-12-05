const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aethonUpdater', {
  check: () => ipcRenderer.invoke('update:check'),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: cb => ipcRenderer.on('update:progress', (_e, p) => { try { cb(p); } catch (x) {} })
});
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', { url, method, auth, body }),
  beginAuth: () => ipcRenderer.invoke('aethon:beginAuth'),
  setTheme: (t) => ipcRenderer.invoke('lucid:theme', t),
  micStatus: () => ipcRenderer.invoke('lucid:micStatus'),
  askMic: () => ipcRenderer.invoke('lucid:askMic'),
  openPrivacy: () => ipcRenderer.invoke('lucid:openPrivacy'),
  platform: process.platform,
  win: (c) => ipcRenderer.send('win:cmd', c),
  onWinState: (fn) => ipcRenderer.on('win:state', (_e, m) => fn(m))
});
