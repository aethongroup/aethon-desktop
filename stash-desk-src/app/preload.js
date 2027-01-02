'use strict';
/* The renderer's whole surface: four calls and one event. Nothing else crosses, so a page cannot reach
   the filesystem, the engine or the shell except through what is listed here. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('stash', {
  start: (url) => ipcRenderer.invoke('stash:start', url),
  folder: () => ipcRenderer.invoke('stash:folder'),
  open: (p) => ipcRenderer.invoke('stash:open', p),
  choose: () => ipcRenderer.invoke('stash:choose'),
  onJob: (fn) => ipcRenderer.on('stash:job', (_e, j) => fn(j))
});
