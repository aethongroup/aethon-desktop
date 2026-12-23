'use strict';
// Bridge for the in-app update card served from the local IDENT console.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aethonUpdater', {
  // THE ARGUMENT IS PASSED THROUGH, because the main process already reads it: updater.js's
  // ipcMain.handle('update:check', (_e, opts) => updateCheck(opts)) has taken opts.manual since it was written,
  // and this bridge was the one place that dropped it. Without it a caller cannot ask for a check that is
  // allowed to run, and the app's own startup check sets the cooldown, so a bare check() answers
  // {"skipped":true,"why":"checked-recently"} and measures nothing. Measured 2026-12-23 on release run
  // 51238320189: the in-app updater test judged a refusal the app was entitled to give. Added for that test;
  // the page's own card still calls check() with no argument and behaves exactly as before.
  check: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  apply: () => ipcRenderer.invoke('update:apply'),
  onProgress: (cb) => ipcRenderer.on('update:progress', (_e, p) => { try { cb(p); } catch (x) {} })
});
