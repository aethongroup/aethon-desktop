'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tb', {
  close: () => ipcRenderer.send('tb:close'),
  minimize: () => ipcRenderer.send('tb:minimize'),
  toggleMaximize: () => ipcRenderer.send('tb:toggle'),
  onInit: (f) => ipcRenderer.on('tb:init', (_e, i) => f(i)),
  onState: (f) => ipcRenderer.on('tb:state', (_e, s) => f(s)),
});
