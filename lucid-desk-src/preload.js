const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', { url, method, auth, body }),
  beginAuth: () => ipcRenderer.invoke('aethon:beginAuth'),
  setTheme: (t) => ipcRenderer.invoke('lucid:theme', t),
  micStatus: () => ipcRenderer.invoke('lucid:micStatus'),
  askMic: () => ipcRenderer.invoke('lucid:askMic'),
  openPrivacy: () => ipcRenderer.invoke('lucid:openPrivacy'),
  winClose: () => ipcRenderer.send('lucid:winClose'),
  winMinimize: () => ipcRenderer.send('lucid:winMinimize'),
  winToggleMax: () => ipcRenderer.send('lucid:winToggleMax'),
  update: {
    state: () => ipcRenderer.invoke('lucid:update:state'),
    check: () => ipcRenderer.invoke('lucid:update:check'),
    download: () => ipcRenderer.invoke('lucid:update:download'),
    onState: (cb) => { ipcRenderer.on('lucid:update:state', (_e, s) => { try { cb(s); } catch (e) {} }); }
  },
  platform: process.platform
});
