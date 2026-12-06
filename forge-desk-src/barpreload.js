const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('forgeBar', (what) => ipcRenderer.send('forge:bar', what));
