'use strict';
/* The bridge the page looks for. A page cannot open a native picker on a computer, so the shell
 * exposes exactly that one call and nothing else. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('FerryNative', {
  platform: () => 'desktop',
  version: () => ipcRenderer.invoke('ferry:version'),
  pickShare: () => ipcRenderer.invoke('ferry:pick'),
  window: (action) => ipcRenderer.send('ferry:window', action),
  /* The page reads this one's answer as a string and shows it, so it is answered synchronously the
   * way the phone answers it: where the settings were written, or nothing. */
  saveSettings: (json) => ipcRenderer.sendSync('ferry:settings', json),
  /* The answer comes back through window.__upd in the page, one word at a time, exactly as the
   * phone reports it - so the page has one update path on every platform. */
  checkUpdate: (url) => ipcRenderer.send('ferry:update', url)
});
