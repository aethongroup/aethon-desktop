const {contextBridge, ipcRenderer} = require('electron');
/* THE PRODUCT'S OWN LANGUAGE, HANDED TO THE PAGE. These shells run with context isolation, so a global set here is not
   the page's - the declaration travels through the bridge instead. The page keeps its own stored choice, but its default
   has to be the product's language rather than a second opinion; main's rule, 2026-12-25, is that no app reads the device's
   language. */
const DECLARED_LANG = (() => {
  try { return String(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'package.json'), 'utf8')).lang || ''); }
  catch (e) { return ''; }
})();

contextBridge.exposeInMainWorld('aethonDesktop', {
  lang: DECLARED_LANG,
  fetch: (url, method, auth, body) => ipcRenderer.invoke('aethon:fetch', url, method, auth, body),
  datumSignIn: () => ipcRenderer.invoke('datum:signin'),
  beginAuth: () => ipcRenderer.invoke('aethon:begin'),
  // In-app updates. check() reports only; apply() downloads, verifies the published sha256 and
  // only then hands the installer to the OS.
  // The argument is passed through: cortex's handler has taken opts since it was written
  // (updater.cjs: ipcMain.handle('update:check', async (_e, opts) => ...)), and a bridge that drops it is why
  // the page's launch check could be answered with the startup check's cooldown.
  updateCheck: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  updateApply: () => ipcRenderer.invoke('update:apply'),
  onUpdateProgress: (cb) => ipcRenderer.on('update:progress', (e, d) => cb(d))
});
