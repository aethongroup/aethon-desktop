'use strict';
// The desktop shell's window bar, for every product.
//
// The window is frameless on Windows and Linux, so the page needs a way to close, minimize
// and maximize itself. This draws a transparent drag strip across the top with the three
// dots at the left, and does not move the page: EON's bar pushed the whole page down 34 px,
// which is fine for a page you own and wrong for a shell whose layout you do not. On macOS
// the system traffic lights are the controls and only the drag strip is added.
const { ipcRenderer } = require('electron');

const mac = process.platform === 'darwin';

window.aethonDesktop = {
  info: () => ipcRenderer.invoke('app:info'),
  openExternal: (u) => ipcRenderer.invoke('app:open', u)
};

/* THE UPDATE BRIDGE.
 *
 * Al-Hayat's page carries its own updater row, and the row only ever renders when the shell reports a
 * feed answer through window.__upd - that is how the phone half works, and the page has no other path to
 * it. Measured 2026-12-18 on the shipped Al-Hayat-2.6.21-x64.exe: the preload exposed aethonDesktop and
 * nothing else, so the page's nativeUpd() returned null, the row never rendered, and pressing Update did
 * nothing at all. The shell's own updater was fine the whole time; the page simply could not reach it.
 *
 * So the shell's answer is translated into the shape the page already speaks, with the version number in
 * it: a newer build arrives as a feed row the page can offer, "nothing newer" arrives as 'uptodate' with
 * the number it compared, and a failed check arrives as 'failed' with the reason. Silence is the one
 * answer this bridge never gives.
 *
 * versionCode() is the phone's ordering expressed in a desktop version: 2.6.21 is 20621. Both sides of the
 * page's comparison come from here, so a desktop build never offers itself an update it already has.
 */
let CURRENT_VERSION = '';
function verCode(v) {
  const m = String(v || '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
}
function report(kind, a, b, c) {
  try { if (typeof window.__upd === 'function') window.__upd(kind, a, b, c); } catch (e) { /* the page's own error, not the shell's */ }
}
const ready = ipcRenderer.invoke('app:info').then((i) => { CURRENT_VERSION = (i && i.version) || ''; }).catch(() => {});
let armedAt = 0;

window.AlHayatNative = {
  versionCode: () => verCode(CURRENT_VERSION),
  versionName: () => CURRENT_VERSION,
  /* The page's install button arms the shell first: an install that was not asked for from a press is
     refused, which is the same rule the phone half carries. */
  armUpdate: () => { armedAt = Date.now(); },
  checkUpdate: async () => {
    await ready;
    let r = null;
    try { r = await ipcRenderer.invoke('update:ask'); } catch (e) { r = { state: 'error', detail: 'the shell could not ask: ' + (e && e.message ? e.message : e) }; }
    if (!r || !r.state) r = { state: 'error', detail: 'the shell answered nothing' };
    if (r.state === 'available' || (r.state === 'uptodate' && r.entry)) {
      /* BOTH ANSWERS GO TO THE PAGE AS THE ROW THE SHELL READ. "Nothing newer" is the page's own comparison -
         it already holds its version and it already draws the state - so handing it the row lets every
         generation of the page say it in its own words, with the number in them. Measured 2026-12-18 on the
         published 2.6.22: its page handles 'feed' and 'nofeed' and nothing else, so an 'uptodate' report fell
         through a `if (!u.feed) return;` and the row stayed silent. The row is real; only the conclusion is
         the page's to draw. */
      const e = r.entry || {};
      const size = Number(e.size || e.bytes || 0);
      report('feed', JSON.stringify({
        apk: e.url, sha256: e.sha256, size: size > 0 ? size : 1, version: e.version, versionName: e.version,
        versionCode: verCode(e.version), notes: e.notes || ''
      }));
    } else if (r.state === 'uptodate') {
      report('uptodate', r.current, r.version);
    } else if (r.state === 'error') {
      report('failed', r.detail || 'the update check failed');
    } else {
      report('nofeed', r.state);
    }
    return r;
  },
  installUpdate: async (apk, sha256, size, version) => {
    if (!armedAt || Date.now() - armedAt > 60000) throw new Error('this install was not asked for from the update row');
    armedAt = 0;
    await ipcRenderer.invoke('update:apply', { url: apk, sha256: sha256, size: size, version: version });
    return true;
  }
};

window.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('datum-winbar')) return;
  const st = document.createElement('style');
  st.textContent = `
/* The bar's own row is left-to-right whatever the page's language is. macOS draws its lights at the left
   in every language and Windows draws its buttons at the right in every language; neither moves them when
   the interface switches to Arabic. Without this the row followed the document, so in RTL the dots were
   laid out from the right edge - measured at 1183-1265 on a 1280 window - and the window's controls moved
   to the other side of the screen because the language changed. */
#datum-winbar{position:fixed;top:0;left:0;right:0;height:30px;z-index:2147483600;display:flex;
  align-items:center;-webkit-app-region:drag;user-select:none;background:transparent;direction:ltr}
#datum-winbar .datum-dots{display:flex;direction:ltr;gap:8px;padding:0 6px 0 12px;-webkit-app-region:no-drag}
#datum-winbar .datum-dot{width:12px;height:12px;min-width:12px;border:0;border-radius:50%;padding:0;
  cursor:pointer;-webkit-app-region:no-drag}
#datum-winbar .datum-dot-close{background:#ff5f57}
#datum-winbar .datum-dot-min{background:#febc2e}
#datum-winbar .datum-dot-max{background:#28c840}
#datum-winbar .datum-dot:hover{filter:brightness(1.15)}
#datum-winbar .datum-dot:focus-visible{outline:2px solid #5fe3f7;outline-offset:2px}`;
  document.head.appendChild(st);
  const bar = document.createElement('div');
  bar.id = 'datum-winbar';
  if (!mac) {
    bar.innerHTML = '<div class="datum-dots">'
      + '<button class="datum-dot datum-dot-close" id="datum-close" title="Close" aria-label="Close"></button>'
      + '<button class="datum-dot datum-dot-min" id="datum-min" title="Minimize" aria-label="Minimize"></button>'
      + '<button class="datum-dot datum-dot-max" id="datum-max" title="Maximize" aria-label="Maximize"></button>'
      + '</div>';
  }
  document.body.appendChild(bar);
  const bind = (id, cmd) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => ipcRenderer.send('win:cmd', cmd);
  };
  bind('datum-min', 'min');
  bind('datum-max', 'max');
  bind('datum-close', 'close');
  bar.ondblclick = (e) => { if (e.target === bar) ipcRenderer.send('win:cmd', 'max'); };
});
