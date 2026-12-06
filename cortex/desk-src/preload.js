const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', url, method, auth, body),
  beginAuth: () => ipcRenderer.invoke('aethon:begin')
});
