const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('tb', {min: () => ipcRenderer.send('tb:min'), max: () => ipcRenderer.send('tb:max'), close: () => ipcRenderer.send('tb:close')});
