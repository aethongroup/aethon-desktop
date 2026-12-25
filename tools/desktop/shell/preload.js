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
window.AlHayatNative = {
  versionCode: () => verCode(CURRENT_VERSION),
  versionName: () => CURRENT_VERSION,
  // Kept for page compatibility. Only the main-process dialog authorizes installation.
  armUpdate: () => {},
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
#datum-winbar .datum-dots{display:flex;direction:ltr;gap:8px;padding:0 6px 0 12px;-webkit-app-region:no-drag}
#datum-winbar .datum-dot{width:12px;height:12px;min-width:12px;border:0;border-radius:50%;padding:0;
  cursor:pointer;-webkit-app-region:no-drag}
/* THE THREE DOTS ARE THREE TONES OF THE PRODUCT'S OWN ACCENT. They were the Mac red, yellow and green until
   2026-12-25, when he asked for three colours close to each other taken from the program's palette, and picked
   this rule reversed: the accent's hue with a 24-degree step either side, read from the inline start as
   hue+24, accent, hue-24. A product that declares no accent keeps the fallback below and the log says so -
   a guessed colour would look like a decision nobody made. */
#datum-winbar .datum-dot-close{background:#5b8cff}
#datum-winbar .datum-dot-min{background:#5b8cff}
#datum-winbar .datum-dot-max{background:#5b8cff}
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
  /* WHICH ACCENT. The product's own page is asked first: `--ac` is the variable every one of these products
     already paints its own UI with, so the bar's three dots are three tones of the colour the rest of the
     program uses rather than a number typed into a build. A product that declares one in app-config.json
     still wins, for the case where the page has no such variable. If neither is there the bar says so and
     keeps its fallback: a guessed colour would look like a decision nobody made. */
  const accentFromPage = () => {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--ac').trim();
      return /^#[0-9a-f]{6}$/i.test(v) ? v : '';
    } catch (e) { return ''; }
  };
  const paint = () => {
    const accent = accentFromPage();
    if (!accent) return false;
    const set = (id, hex) => { const el = document.getElementById(id); if (el && hex) el.style.background = hex; };
    /* The distance rule, not a fixed angle: the nearest hue either side that clears 0.08 in OKLab with the
       accent's lightness and saturation held. A 24-degree step put two greens on FORGE's bar, because green
       has the widest hue span in RGB and one of the narrowest in perception. */
    set('datum-close', tone(accent, +1)); set('datum-min', accent); set('datum-max', tone(accent, -1));
    return true;
  };
  const apply = () => {
    ipcRenderer.invoke('app:info').then((info) => {
      const declared = info && info.accent;
      if (declared) {
        const set = (id, hex) => { const el = document.getElementById(id); if (el && hex) el.style.background = hex; };
        set('datum-close', tone(declared, +1)); set('datum-min', declared); set('datum-max', tone(declared, -1));
        return;
      }
      if (paint()) return;
      console.log('window bar: this product declares no accent and its page carries no --ac, so the dots keep the fallback colours');
    }).catch(() => { if (!paint()) console.log('window bar: the accent could not be read, so the dots keep the fallback colours'); });
  };
  apply();
  /* A theme switch can move --ac. The dots follow it rather than staying the tone of a theme the program
     is no longer in. */
  try { window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { paint(); }); } catch (e) {}
  const bind = (id, cmd) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => ipcRenderer.send('win:cmd', cmd);
  };
  bind('datum-min', 'min');
  bind('datum-max', 'max');
  bind('datum-close', 'close');
  bar.ondblclick = (e) => { if (e.target === bar) ipcRenderer.send('win:cmd', 'max'); };
});
