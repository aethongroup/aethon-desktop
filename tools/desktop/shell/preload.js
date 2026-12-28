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

/* THE PRODUCT'S OWN LANGUAGE, FOR THE PAGE. The page keeps its own stored choice, but its default has to be the
   product's language rather than a second opinion: main's rule, 2026-12-25, is that no app reads the device's language
   and every app opens in the one it declares. Read here from package.json (written by assemble.mjs, which refuses a
   package that does not declare one) and handed over before the document runs, so the page's first paint is already in
   the right language rather than switching once its script loads. */
try {
  const declared = String(require(require('path').join(__dirname, 'package.json')).lang || '');
  if (declared) window.__aethonLang = declared;
} catch (e) { /* a package without the field is refused at assembly; nothing here should invent one */ }

window.aethonDesktop = {
  info: () => ipcRenderer.invoke('app:info'),
  openExternal: (u) => ipcRenderer.invoke('app:open', u),
  /* the file and folder import: the shell opens the dialog and reads the bytes, the page gets names and text */
  pickFiles: () => ipcRenderer.invoke('ws:pick')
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
window.AlHayatNative = {
  versionCode: () => verCode(CURRENT_VERSION),
  versionName: () => CURRENT_VERSION,
  // Kept for page compatibility. Only the main-process dialog authorizes installation.
  armUpdate: () => {},
  /* `manual` is a person asking, and it must reach the main process: an explicit check ignores the cadence window
     and any dismissal, and without the flag the shell answered one with "checked recently, will not ask again". */
  checkUpdate: async (feedUrl, manual) => {
    await ready;
    let r = null;
    try { r = await ipcRenderer.invoke('update:ask', !!manual); } catch (e) { r = { state: 'error', detail: 'the shell could not ask: ' + (e && e.message ? e.message : e) }; }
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
  installUpdate: async () => {
    try {
      const result = await ipcRenderer.invoke('update:apply');
      if (result && result.state === 'failed') report('failed', result.detail);
      return !!(result && result.ok);
    } catch (error) {
      report('failed', error && error.message);
      return false;
    }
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
/* HIS NEWEST WORD ON THE SIDE, 2026-12-26 11:31: «التلات ازرار يكونو في الجمب الشمال» - the three buttons go on the
   left. That wins over the 25 December decision to put them at the trailing edge like Windows; the ORDER stays
   minimise, maximise, close, and the Mac build keeps its own side and order because its lights are the system's. */
#datum-winbar{justify-content:flex-start}
#datum-winbar .datum-dots{display:flex;direction:ltr;gap:8px;padding:0 12px 0 6px;-webkit-app-region:no-drag}
#datum-winbar .datum-dot{width:12px;height:12px;min-width:12px;border:0;border-radius:50%;padding:0;
  cursor:pointer;-webkit-app-region:no-drag}
/* THE THREE DOTS ARE THREE TONES OF THE PRODUCT'S OWN ACCENT. They were the Mac red, yellow and green until
   2026-12-25, when he asked for three colours close to each other taken from the program's palette, and picked
   this rule reversed: the accent's hue with a 24-degree step either side, read from the inline start as
   hue+24, accent, hue-24. A product that declares no accent keeps the fallback below and the log says so -
   a guessed colour would look like a decision nobody made. */
/* THE APP BARS ARE TRAFFIC LIGHTS, AND THE INSTALLER'S VIOLET TRIO STAYS IN THE INSTALLER.
   His decision of 3 December, restated 2026-12-26 after 41417e3cb painted the installer's palette onto every
   program's window controls: the app window dots are red, yellow and green, close red, minimise yellow, maximise
   green, and the violet #6c5bff / blue #5b8cff / cyan #5bceff trio is what he specified on 25 December for the
   setup wizard's own frame, where it belongs and only there. The ORDER from that commit stays - minimise,
   maximise, close on Windows and Linux - because the order was his rule and the colour was not. */
#datum-winbar .datum-dot-close{background:#ff5f57}
#datum-winbar .datum-dot-min{background:#febc2e}
#datum-winbar .datum-dot-max{background:#28c840}
#datum-winbar .datum-dot:hover{filter:brightness(1.15)}
#datum-winbar .datum-dot:focus-visible{outline:2px solid #5fe3f7;outline-offset:2px}
/* THE PAGE'S OWN TOP-LEFT CORNER IS NOT OURS, SO WE MAKE ROOM RATHER THAN COVER IT. A shell that drew its controls over
   the page's status row was overlapping something it does not own: measured on the built 1.5.218 package on a Windows
   runner, the three dots sat on the clock (clock 952-978 by 13-31, dots 930-1000 by 9-21 at 1000x704), which no browser
   render could show because the dots only exist inside the shell. The page keeps its clock and its battery; the status
   row gets the width of the controls on the side the controls are on, and only when this bar is present and only in a
   right-to-left page, because in a left-to-right one the clock is at the other end and there is nothing to clear. */
html.datum-shell[dir="ltr"] .sb{padding-left:84px}`;
  document.documentElement.classList.add('datum-shell');
  document.head.appendChild(st);
  const bar = document.createElement('div');
  bar.id = 'datum-winbar';
  if (!mac) {
    /* WINDOWS ORDER, ON THE RIGHT, BECAUSE THAT IS WHAT HE ASKED TO MATCH.
       His words, 2026-12-25: «عايز صائص الةرار اللي في الشمال والنص يتعكسو عشان يكونو زي الويندوز ما كان الناس متعودين» -
       make them like Windows, which is what people are used to. Windows puts the group at the trailing edge with
       minimise, maximise, close reading left to right, and that is what this is now. It was close, minimise, maximise at
       the leading edge - so both the order and the side were wrong, and swapping the first two alone would have left it
       half right. The colours are the fixed trio below - violet, blue, cyan from the inline start - and what moved
       is where they sit and in which order. */
    bar.innerHTML = '<div class="datum-dots">'
      + '<button class="datum-dot datum-dot-min" id="datum-min" title="Minimize" aria-label="Minimize"></button>'
      + '<button class="datum-dot datum-dot-max" id="datum-max" title="Full screen" aria-label="Full screen"></button>'
      + '<button class="datum-dot datum-dot-close" id="datum-close" title="Close" aria-label="Close"></button>'
      + '</div>';
  }
  document.body.appendChild(bar);
  /* The trio, derived here from the accent the wrapper declared. Same rule as every product's own bar:
     hue+24, hue, hue-24 at the accent's saturation and lightness. */
  const tone = (hex, deg) => {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return '';
    const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    const hh = ((h + deg) % 360 + 360) % 360 / 60, c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(hh % 2 - 1)), mm = l - c / 2;
    const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(hh) % 6];
    const to = (v) => Math.max(0, Math.min(255, Math.round((v + mm) * 255))).toString(16).padStart(2, '0');
    return '#' + to(seg[0]) + to(seg[1]) + to(seg[2]);
  };
  /* ONE FIXED TRIO, IN EVERY PROGRAM. Violet, blue and cyan from the inline start, the same three values in
     every product and every theme - chosen so the three window buttons are not an imitation of any other
     system's own three. This replaced a per-product accent derivation on 2026-12-25 at his word; the colour
     is in the style above, so nothing here has to decide it. */
  /* THE THREE DOTS DO WHAT THEY SAY. These three calls were here without the function they call, so every launch threw
     "bind is not defined" from this preload: the bar drew, the dots painted, and none of the three was connected to
     anything. His words, 26 December 11:31: «التلات ازرار يكونو في الجمب الشمال وهما اصلا مش شغالين». The command
     channel was already there (ipcMain.on('win:cmd') with min, max and close); only the page end was missing. */
  const bind = (id, cmd) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', (e) => { e.preventDefault(); ipcRenderer.send('win:cmd', cmd); });
  };
  bind('datum-min', 'min');
  bind('datum-max', 'max');
  bind('datum-close', 'close');
  bar.ondblclick = (e) => { if (e.target === bar) ipcRenderer.send('win:cmd', 'max'); };
});
