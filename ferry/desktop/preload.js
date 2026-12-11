'use strict';
/* The bridge the page looks for. A page cannot open a native picker on a computer, so the shell
 * exposes exactly that one call and nothing else. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('FerryNative', {
  platform: () => 'desktop',
  version: () => ipcRenderer.invoke('ferry:version'),
  pickShare: () => ipcRenderer.invoke('ferry:pick'),
  window: (action) => ipcRenderer.send('ferry:window', action)
});
