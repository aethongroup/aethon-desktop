const { contextBridge, ipcRenderer, webFrame } = require('electron');
/* the app is loaded from file://, where service worker registration always throws; keep the page quiet */
if (location.protocol === 'file:') {
  try {
    webFrame.executeJavaScript("(function(){try{if(!navigator.serviceWorker)return;navigator.serviceWorker.register=function(){return new Promise(function(){});};}catch(e){}})()");
  } catch (e) {}
}
contextBridge.exposeInMainWorld('aethonDesktop', {
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', { url, method, auth, body }),
  beginAuth: () => ipcRenderer.invoke('aethon:beginAuth'),
  setTheme: (t) => ipcRenderer.invoke('lucid:theme', t),
  micStatus: () => ipcRenderer.invoke('lucid:micStatus'),
  askMic: () => ipcRenderer.invoke('lucid:askMic'),
  openPrivacy: () => ipcRenderer.invoke('lucid:openPrivacy'),
  winClose: () => ipcRenderer.invoke('win:close'),
  winMinimize: () => ipcRenderer.invoke('win:minimize'),
  winToggleMax: () => ipcRenderer.invoke('win:toggleMax'),
  platform: process.platform
});
