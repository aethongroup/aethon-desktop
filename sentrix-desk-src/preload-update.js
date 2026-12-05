'use strict';
// Bridge for the in-app update card served from the local Sentrix console.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aethonUpdater', {
  check: () => ipcRenderer.invoke('update:check'),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: (cb) => ipcRenderer.on('update:progress', (_e, p) => { try { cb(p); } catch (x) {} })
});
