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
  /* THE PAGE ASKS, THE SHELL DECIDES. Neither call takes an argument: which feed to read and which
   * bytes to install are the shell's, taken from the row it read itself for this platform. Until
   * 2026-12-23 checkUpdate took the page's url - the android route, on a computer - and installUpdate
   * did not exist at all, so the published desktop could look for an update and could never install
   * one. The answer still comes back through window.__upd in the page, one word at a time, exactly as
   * the phone reports it, so the page keeps one update path on every platform. */
  checkUpdate: () => ipcRenderer.send('ferry:update'),
  installUpdate: () => ipcRenderer.invoke('ferry:update-install')
});
