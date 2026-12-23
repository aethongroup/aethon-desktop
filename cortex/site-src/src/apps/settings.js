import { t } from '../i18n.js';
import { twoPress } from '../twopress.js';
import { iconTile } from '../icons.js';
import { hasNative, isLauncherShell, openHomeSettings } from '../native.js';
import { hiddenApps, showOnHome } from '../iconmenu.js';
import { store } from '../store.js';
import { renderPerms } from '../perms.js';
import { lockEnabled } from '../lock.js';
import { attachBtn, showChips } from '../attach.js';
import { getPins, addPin, removePin, importText } from '../sitepins.js';
import { EFFECTS } from '../pager.js';
import { WALLPAPERS, wallCss } from '../wallpapers.js';
import { photoCss } from '../mywalls.js';
import { listPhotos, getPhoto, addPhoto, updatePhoto, removePhoto, removeAllPhotos } from '../mywalls.js';

let selPhoto = null;
function photoPreview(p) { return photoCss(p.id, 90, 160); }
function photoEditor(p) {
  return `<div class="ph-ed"><div class="ph-prev" id="ph-prev"></div><div class="ph-ctl">
    <div class="row">${[['cover', 'Fill'], ['contain', 'Fit']].map(([id, n]) => `<button class="chip ${p.fit === id ? 'cur' : ''}" data-fit="${id}">${t(n)}</button>`).join('')}</div>
    <label class="muted small">${t('Zoom')}<input type="range" id="ph-zoom" min="100" max="300" value="${p.zoom}"></label>
    <label class="muted small">${t('Left / right')}<input type="range" id="ph-x" min="0" max="100" value="${p.x}"></label>
    <label class="muted small">${t('Up / down')}<input type="range" id="ph-y" min="0" max="100" value="${p.y}"></label>
    <button class="cta small" id="ph-home">${t('Use as home wallpaper')}</button>
    <p class="muted small">${t('Use on page')}</p>
    <div class="row">${[0, 1, 2, 3, 4, 5].map(i => `<button class="chip ${((store.get('pageWallMap', {}) || {})[i]) === 'my:' + p.id ? 'cur' : ''}" data-pp="${i}">${i + 1}</button>`).join('')}</div>
    <button class="ghost small" id="ph-del">${t('Delete this photo')}</button></div></div>`;
}
// Settings: language, accent, wallpaper, data reset.
const ACCENTS = ['#10b981', '#f5c542', '#2fd4c4', '#5b8cff', '#9b5bff', '#ff8a5b'];
const THEMES = [['emerald', 'Emerald Gold', '#10b981,#f5c542'], ['glass', 'Aurora Glass', '#274a86,#14c8b4'], ['aurora-night', 'Aurora Night', '#7c9bff,#122454'], ['aurora-day', 'Aurora Day', '#3b5bdb,#ead6ea'], ['neon', 'Midnight Neon', '#8a2bff,#ff2e93'], ['frost', 'Light Frost', '#cfe0ff,#bff5ea'],
  ['sunset', 'Sunset', '#ff7a45,#c2185b'], ['forest', 'Forest', '#1f8a5b,#0b3d2e'], ['ocean', 'Ocean', '#0a6cff,#00d4ff'],
  ['amoled', 'AMOLED Black', '#000000,#1a1a1a'], ['sakura', 'Sakura', '#ff8fb8,#b86bff'],
  ['crimson', 'Crimson Arena', '#ff2d55,#5a0a1c'], ['gold', 'Royal Gold', '#ffcf4d,#6a4a00'], ['mint', 'Mint Fresh', '#2fe0b4,#0b8fd6'], ['lavender', 'Lavender', '#b9a2ff,#6a4bd8'],
  ['graphite', 'Graphite', '#5a6275,#1b1f2a'], ['cyber', 'Cyber Yellow', '#fff200,#1a1a00'], ['desert', 'Desert Sand', '#e0a85a,#6a3a0a'], ['arctic', 'Arctic Blue', '#bfe6ff,#3a86c8']];
const WALLS = ['aurora', 'deep', 'dune'];

export function renderSettings(body) {
  const draw = () => {
    const accent = store.get('accent', ACCENTS[0]);
    const wall = store.get('wallpaper', 'aurora');
    const uiM = store.get('uiMode', 'auto');
    const theme = store.get('theme', 'emerald');
    const startApp = store.get('startApp', 'home');
    const startIds = ['home', ...Object.keys(window.__omni.APPS).filter(id => id !== 'home' && id !== 'about')];
    const favs = store.get('favApps', ['browser', 'world', 'files', 'creator', 'marketplace', 'identity'].filter(id => window.__omni.APPS[id]));
    body.innerHTML = `
    <div class="pad">
      <h3>${t('Language')}</h3>
      <button class="ghost" id="st-lang"><b class="lang-glyph">A<small>文</small></b> ${t('Change language')}</button>
      <h3>${t('Permissions')}</h3>
      <div id="st-perms"></div>
      <h3>${t('Home screen')}</h3>
      <p class="muted small">${t('Choose the style of the home screen and which app opens first.')}</p>
      <div class="row theme-row">${THEMES.map(([id, n, c]) => `<button class="chip ${id === theme ? 'cur' : ''}" data-theme="${id}"><i class="chip-dot" style="background:linear-gradient(135deg,${c.split(',')[0]},${c.split(',')[1]})"></i>${t(n)}</button>`).join('')}</div>
      <label class="muted small" style="display:block;margin-top:10px">${t('Open at start')}
        <select id="st-start" class="start-sel">${startIds.map(id => `<option value="${id}" ${id === startApp ? 'selected' : ''}>${id === 'home' ? t('Home screen') : t(window.__omni.APPS[id].nameKey)}</option>`).join('')}</select></label>
      <h3>${t('Interface')}</h3>
      <p class="muted small">${t('Desktop mode has movable windows, a Start menu and keyboard shortcuts. Phone mode has full-screen apps and an app switcher. CORTEX is a web OS in your browser, not a native operating system.')}</p>
      <div class="row">${[['auto', 'Auto'], ['desktop', 'Desktop'], ['phone', 'Phone'], ['tv', 'TV']].map(([id, n]) => `<button class="chip ${id === uiM ? 'cur' : ''}" data-ui="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Desktop style')}</p>
      <div class="row">${[['classic', 'Classic'], ['orbit', 'Orbit'], ['lanes', 'Lanes'], ['deck', 'Deck'], ['mosaic', 'Mosaic'], ['carousel', 'Carousel'], ['panels', 'Panels']].map(([id, n]) => `<button class="chip ${id === store.get('deskMode', 'classic') ? 'cur' : ''}" data-dk="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Orbit: floating cards on an endless canvas. Lanes: windows in horizontal lanes. Deck: a hand of cards. Applies in desktop mode.')}</p>
      <p class="muted small">${t('Shortcuts: Ctrl+K Start and search, Alt+W close window, Alt+Q next window, double-click a title bar to maximize.')}</p>
      ${hasNative() ? `<button class="ghost" id="st-homeapp">${t('Set CORTEX as the default home app')}</button>
        <p class="muted small">${isLauncherShell() ? t('CORTEX is running as a launcher shell.') : t('Opens Android settings so you can choose CORTEX as the home app.')}</p>` : ''}
      <h3>${t('Apps layout')}</h3>
      <p class="muted small">${t('Choose how your phone apps are arranged on the home screen.')}</p>
      <div class="row">${[['all', 'All apps on home'], ['picked', 'Only my picked apps'], ['drawer', 'Drawer only']].map(([id, n]) => `<button class="chip ${id === store.get('appsLayout', 'all') ? 'cur' : ''}" data-al="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Dock position')}</p>
      <div class="row">${[['bottom', 'Bottom'], ['top', 'Top']].map(([id, n]) => `<button class="chip ${id === store.get('dockPos', 'bottom') ? 'cur' : ''}" data-dp="${id}">${t(n)}</button>`).join('')}</div>
      <h3>${t('Home scroll')}</h3>
      <p class="muted small">${t('Scroll your apps up and down, or swipe sideways between pages.')}</p>
      <div class="row">${[['vertical', 'Vertical'], ['pages', 'Horizontal pages']].map(([id, n]) => `<button class="chip ${id === store.get('homeScroll', 'vertical') ? 'cur' : ''}" data-hsc="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Page effect')}</p>
      <div class="row">${EFFECTS.map(([id, n]) => `<button class="chip ${id === store.get('pageEffect', 'slide') ? 'cur' : ''}" data-pe="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Icon size')}</p>
      <div class="row">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([id, n]) => `<button class="chip ${id === store.get('pgSize', 'm') ? 'cur' : ''}" data-pgz="${id}">${t(n)}</button>`).join('')}</div>
      <p class="muted small">${t('Columns')}</p>
      <div class="row">${[3, 4, 5, 6].map(n => `<button class="chip ${n === store.get('pgCols', 4) ? 'cur' : ''}" data-pgc="${n}">${n}</button>`).join('')}</div>
      <p class="muted small">${t('Rows per page')}</p>
      <div class="row">${['auto', 4, 5, 6, 7, 8].map(n => `<button class="chip ${String(n) === String(store.get('pgRows', 'auto')) ? 'cur' : ''}" data-pgr="${n}">${n === 'auto' ? t('Auto (fill screen)') : n}</button>`).join('')}</div>
      <p class="muted small">${t('Changing backgrounds')}</p>
      <div class="row">${[['same', 'Off'], ['perpage', 'Different on each page'], ['custom', 'My choice per page'], ['auto', 'Slideshow']].map(([id, n]) => `<button class="chip ${id === store.get('pageWall', 'same') ? 'cur' : ''}" data-pw="${id}">${t(n)}</button>`).join('')}</div>
      <div class="row">${[8, 15, 30, 60].map(n => `<button class="chip ${n === store.get('pageWallSec', 15) ? 'cur' : ''}" data-ps="${n}">${n} ${t('sec')}</button>`).join('')}</div>
      <h3>${t('My photos as wallpaper')}</h3>
      <p class="muted small">${t('Pick photos from your phone gallery. They stay on this device. Tap a photo to adjust it and choose where to use it.')}</p>
      <div class="row">${listPhotos().map(p => `<span class="mw"><button class="wall-th ${selPhoto === p.id ? 'cur' : ''}" data-ph="${p.id}"></button></span>`).join('')}${attachBtn({ id: 'st-mywall', label: t('Add photos'), accept: 'image/*', multiple: true, icon: 'plus' })}${window.OmniNative && (window.OmniNative.pickImage || window.OmniNative.getSystemWallpaper) ? `<button class="chip" id="ph-native">${t('Pick from gallery')}</button>` : ''}</div>
      <div class="at-chips" id="ph-chips"></div>
      <div class="row"><input id="ph-url" class="ph-url" dir="ltr" placeholder="${t('https:// image link')}"><button class="ghost small" id="ph-url-go">${t('Use link')}</button></div><p class="muted small" id="ph-msg"></p>
      ${selPhoto && getPhoto(selPhoto) ? photoEditor(getPhoto(selPhoto)) : ''}
      <div class="row"><button class="ghost small" id="ph-reset">${t('Reset to default wallpaper')}</button>${listPhotos().length ? `<button class="ghost small" id="ph-clear">${t('Delete all my photos')}</button>` : ''}</div>
      <h3>${t('Pinned sites')}</h3>
      <p class="muted small">${t('Pinned sites appear as icons on your home screen. CORTEX cannot read the pins or bookmarks inside Chrome, Firefox or other browsers. Export your bookmarks from that browser and import the file here, paste links, or add a site by address.')}</p>
      <div class="row"><input id="ps-url" placeholder="${t('Site address, e.g. youm7.com')}" autocomplete="off"><button class="cta small" id="ps-add">${t('Pin')}</button></div>
      <div class="row">${attachBtn({ id: 'ps-file', label: t('Import bookmarks file'), accept: '.html,.htm,.txt,text/html,text/plain' })}</div>
      <div class="at-chips" id="ps-chips"></div>
      <textarea id="ps-paste" rows="3" placeholder="${t('Or paste links here, one per line')}"></textarea>
      <div class="row"><button class="ghost small" id="ps-imp">${t('Import pasted links')}</button> <span class="muted small" id="ps-msg"></span></div>
      <div class="ps-list">${getPins().map((p, i) => `<div class="ps-it"><b></b><span class="mono small"></span><u data-pr="${i}">✕</u></div>`).join('')}</div>
      <h3>${t('Volume panel')}</h3>
      <p class="muted small">${t('The look of the panel that appears when you change the volume. It follows the home screen style.')}</p>
      <div class="row">${[['pill', 'Pill'], ['side', 'Side bar'], ['ring', 'Ring']].map(([id, n]) => `<button class="chip ${id === store.get('volstyle', 'pill') ? 'cur' : ''}" data-vs="${id}">${t(n)}</button>`).join('')}<button class="ghost small" id="st-volprev">${t('Preview')}</button></div>
      <h3>${t('Accent color')}</h3>
      <div class="row">${ACCENTS.map(c =>
        `<button class="swatch ${c === accent ? 'cur' : ''}" style="--sw:${c}" data-c="${c}"></button>`).join('')}</div>
      <h3>${t('Wallpaper')}</h3>
      <div class="row"><button class="chip ${wall === 'aurora' || !wallCss(wall) ? 'cur' : ''}" data-w="aurora">${t('Theme default')}</button></div>
      ${[...new Set(WALLPAPERS.map(x => x[2]))].map(cat => `<div class="wall-cat">${t(cat)}</div><div class="wall-grid">${WALLPAPERS.filter(x => x[2] === cat).map(([id, n]) => `<button class="wall-th ${id === wall ? 'cur' : ''}" data-w="${id}"><span>${t(n)}</span></button>`).join('')}</div>`).join('')}
      <h3>${t('Icon shape')}</h3>
      <div class="row">${[['auto', 'Theme default'], ['circle', 'Circle'], ['squircle', 'Squircle'], ['square', 'Square'], ['leaf', 'Leaf'], ['hex', 'Hexagon']].map(([id, n]) => `<button class="chip ${id === store.get('iconShape', 'auto') ? 'cur' : ''}" data-is="${id}">${t(n)}</button>`).join('')}</div>
      <h3>${t('TV hero panel')}</h3>
      <div class="row">${[['gradient', 'Gradient'], ['pitch', 'Match night pitch'], ['arena', 'Arena (red and white)'], ['victory', 'Victory rays'], ['nebula', 'Nebula'], ['city-night', 'City night'], ['mount-dusk', 'Mountains dusk']].map(([id, n]) => `<button class="chip ${id === store.get('heroStyle', 'gradient') ? 'cur' : ''}" data-hs="${id}">${t(n)}</button>`).join('')}</div>
      <h3>${t('App')}</h3>
      <p class="muted small">${t('CORTEX works offline: the apps you opened and your language stay available without a connection.')}</p>
      <h3>${t('Desktop installer')}</h3>
      <!-- THE INSTALLER ROW IS THE PLATFORMS THE FEED ACTUALLY CARRIES.
           2026-12-21: this block offered one Windows link beside a sentence saying "Mac and Linux builds are not
           available yet", while the feed carried cortex at 5.162.16 for windows, mac, mac-intel, linux, linux-deb
           and android and every hub route answered 200 with a hash matching the feed's own row. A page that
           refuses to hand over files that exist is the same defect as a dead link, and the person reading it
           believes us. The row is built from the same six names the feed uses, so a platform with no build can
           be seen missing here rather than described wrongly. The browser's install prompt went with the button
           that fed it: a web-app prompt is the substitute he refuses, and the real file is the install path. -->
      <div class="row" style="flex-wrap:wrap;gap:8px">
        ${[['windows', 'Windows'], ['mac', 'macOS (Apple silicon)'], ['mac-intel', 'macOS (Intel)'], ['linux', 'Linux (AppImage)'], ['linux-deb', 'Linux (.deb)'], ['android', 'Android']].map(([pf, name]) => `<a class="ghost" href="https://datum-dl.pages.dev/dl/cortex/${pf}" target="_blank" rel="noopener noreferrer" style="display:inline-block;text-decoration:none">${name}</a>`).join('')}
      </div>
      <p class="muted small">${t('Download the APK from the DATUM release page. Android may ask you to allow installs from this source the first time.')}</p>
      <h3>${t('Update & Package Manager')}</h3>
      <button class="ghost" id="st-updates">${t('Open')} · ${t('Update & Package Manager')}</button>
      <h3>${t('Favorite apps')}</h3>
      <div class="fav-edit">
        ${Object.entries(window.__omni.APPS).map(([id, a]) => `
          <label class="fav-row">${iconTile(id, 'mini')} <span class="fav-name">${t(a.nameKey)}</span><input type="checkbox" data-fav="${id}" ${favs.includes(id) ? 'checked' : ''}></label>
        `).join('')}
      </div>
      <p class="muted small">${t('The privacy policy and the terms of use, in English and Arabic. They open in a new tab.')}</p>
      <div class="os-legal" style="justify-content:flex-start"><span data-datum-legal="cortex"></span></div>
      ${hiddenApps().length ? `<h3>${t('Hidden apps')}</h3>
      <p class="muted small">${t('These apps were removed from the home screen. They are still in the app list and in search.')}</p>
      <div class="row">${hiddenApps().map(id => window.__omni.APPS[id] ? `<button class="chip" data-showapp="${id}">${t(window.__omni.APPS[id].nameKey)} · ${t('Restore')}</button>` : '').join('')}</div>` : ''}
      <h3>${t('Lock screen')}</h3>
      <p class="muted small">${t('Show the lock screen when the app starts.')}</p>
      <label class="fav-row"><span class="fav-name">${t('Lock screen')}</span><input type="checkbox" id="st-lock" ${lockEnabled() ? 'checked' : ''}></label>
      <button class="ghost small" id="st-lock-now">${t('Lock now')}</button>
      <h3>${t('Account')}</h3>
      <p class="muted small" id="st-account-line">${t('Sign in to your DATUM account.')}</p>
      <button class="cta small" id="st-signin">${t('Sign in')}</button>
      <h3>${t('Data')}</h3>
      <p class="muted small">${t('All CORTEX data in this build is stored in this browser only.')}</p>
      <button class="danger" id="st-reset">${t('Erase all local CORTEX data')}</button>
    </div>`;
    renderPerms(body.querySelector('#st-perms'));
    { const lc = body.querySelector('#st-lock'); if (lc) lc.onchange = () => store.set('lockScreen', lc.checked); const ln = body.querySelector('#st-lock-now'); if (ln) ln.onclick = () => window.__omniLock && window.__omniLock(); }
    { const sb = body.querySelector('#st-signin'); if (sb) sb.onclick = () => { try { window.AethonAuth.open(); } catch {} }; }
    /* The row shows who is signed in, from the provider's answer rather than from whatever is in
       storage: the same check the shared control makes, so "signed in" means one thing in both places.
       A definite 401 leaves the row as it was; a network failure does too, because a check that could
       not look must not claim a session or deny one. The avatar is initials in a circle - a rendering
       decision, not a dependency - and a real image can replace it later. */
    (function paintAccount() {
      var line = body.querySelector('#st-account-line'), sb = body.querySelector('#st-signin');
      var tok = null;
      try { tok = localStorage.getItem('aethon_token'); } catch (e) { return; }
      if (!tok || !line) return;
      fetch('https://datumhq.pages.dev/api/auth/me', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' })
        .then(function (r) { return r && r.ok ? r.json() : null; })
        .then(function (d) {
          if (!d || !(d.email || d.sub || d.id)) return;
          var label = d.email || d.name || d.sub || '';
          var local = String(d.email || d.name || '').split('@')[0].replace(/[^A-Za-z\u0600-\u06FF]/g, '');
          var ini = local ? local.slice(0, 2).toUpperCase() : '';
          var hue = 0; for (var i = 0; i < label.length; i++) hue = (hue * 31 + label.charCodeAt(i)) % 6;
          var colours = ['#3b6cf6', '#0f9d58', '#c2410c', '#7c3aed', '#0e7490', '#b91c1c'];
          var av = document.createElement('span');
          av.setAttribute('aria-hidden', 'true');
          av.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;' +
            'font:600 12px/1 system-ui,sans-serif;color:#fff;margin-inline-end:8px;vertical-align:middle;background:' + colours[hue];
          av.textContent = ini || 'D';
          line.textContent = '';
          line.appendChild(av);
          line.appendChild(document.createTextNode(label));
          if (sb) sb.hidden = true;
        })
        .catch(function () {});
    })();
    body.querySelector('#st-lang').onclick = () => { document.getElementById('lang-modal').hidden = false; };
    body.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => {
      store.set('theme', b.dataset.theme); store.set('accent', '');
      document.dispatchEvent(new CustomEvent('omni:theme'));
      draw();
    });
    body.querySelectorAll('[data-al]').forEach(b => b.onclick = () => { store.set('appsLayout', b.dataset.al); document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } })); draw(); });
    body.querySelectorAll('[data-dp]').forEach(b => b.onclick = () => { store.set('dockPos', b.dataset.dp); document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } })); draw(); });
    body.querySelectorAll('[data-vs]').forEach(b => b.onclick = () => { store.set('volstyle', b.dataset.vs); draw(); import('../shade.js').then(m => m.showVolume(0.6)); });
    body.querySelector('#st-volprev').onclick = () => import('../shade.js').then(m => m.showVolume(0.6));
    body.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => { store.set('deskMode', b.dataset.dk); document.dispatchEvent(new CustomEvent('omni:ui')); });
    body.querySelectorAll('[data-ui]').forEach(b => b.onclick = () => {
      store.set('uiMode', b.dataset.ui);
      document.dispatchEvent(new CustomEvent('omni:ui'));
    });
    const ha = body.querySelector('#st-homeapp'); if (ha) ha.onclick = () => openHomeSettings();
    body.querySelector('#st-start').onchange = (e) => store.set('startApp', e.target.value);
    body.querySelectorAll('.swatch').forEach(b => b.onclick = () => {
      store.set('accent', b.dataset.c);
      document.dispatchEvent(new CustomEvent('omni:accent'));
      draw();
    });
    body.querySelectorAll('.wall-th').forEach(b => { b.style.background = wallCss(b.dataset.w); });
    const ev = (k, v, ui) => { store.set(k, v); document.dispatchEvent(new CustomEvent(ui ? 'omni:ui' : 'omni:wallpaper', { detail: { keep: true } })); draw(); };
    body.querySelectorAll('[data-hsc]').forEach(b => b.onclick = () => ev('homeScroll', b.dataset.hsc, true));
    body.querySelectorAll('[data-pe]').forEach(b => b.onclick = () => ev('pageEffect', b.dataset.pe, true));
    body.querySelectorAll('[data-pgz]').forEach(b => b.onclick = () => ev('pgSize', b.dataset.pgz, true));
    body.querySelectorAll('[data-pgc]').forEach(b => b.onclick = () => ev('pgCols', +b.dataset.pgc, true));
    body.querySelectorAll('[data-pgr]').forEach(b => b.onclick = () => ev('pgRows', b.dataset.pgr === 'auto' ? 'auto' : +b.dataset.pgr, true));
    body.querySelectorAll('[data-pw]').forEach(b => b.onclick = () => ev('pageWall', b.dataset.pw, true));
    body.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => ev('pageWallSec', +b.dataset.ps, true));
    body.querySelectorAll('.wall-th[data-ph]').forEach(b => { const p = getPhoto(b.dataset.ph); if (p) b.style.background = `url("${p.url}") center/cover`; b.onclick = () => { selPhoto = selPhoto === +b.dataset.ph ? null : +b.dataset.ph; draw(); }; });
    const ph = getPhoto(selPhoto);
    const applyHome = () => document.dispatchEvent(new CustomEvent('omni:wallpaper'));
    const pv = body.querySelector('#ph-prev'); const refreshPrev = () => { if (pv && ph) pv.style.background = photoPreview(ph); };
    refreshPrev();
    body.querySelectorAll('[data-fit]').forEach(b => b.onclick = async () => { await updatePhoto(ph.id, { fit: b.dataset.fit }); applyHome(); draw(); });
    ['zoom', 'x', 'y'].forEach(k => { const r = body.querySelector('#ph-' + k); if (r) { r.oninput = () => { ph[k] = +r.value; refreshPrev(); if (store.get('wallpaper', '') === 'my:' + ph.id) applyHome(); }; r.onchange = () => updatePhoto(ph.id, { [k]: +r.value }); } });
    const hm = body.querySelector('#ph-home'); if (hm) hm.onclick = () => { store.set('wallpaper', 'my:' + ph.id); applyHome(); draw(); };
    body.querySelectorAll('[data-pp]').forEach(b => b.onclick = () => { const map = store.get('pageWallMap', {}) || {}; const k = b.dataset.pp; if (map[k] === 'my:' + ph.id) delete map[k]; else map[k] = 'my:' + ph.id; store.set('pageWallMap', map); if (store.get('pageWall', 'same') !== 'custom') store.set('pageWall', 'custom'); document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } })); draw(); });
    const dl = body.querySelector('#ph-del'); if (dl) dl.onclick = async () => { await removePhoto(ph.id); selPhoto = null; applyHome(); draw(); };
    body.querySelector('#ph-reset').onclick = () => { store.set('wallpaper', 'aurora'); store.set('pageWall', 'same'); store.set('pageWallMap', {}); applyHome(); document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } })); draw(); };
    const pc = body.querySelector('#ph-clear'); if (pc) pc.onclick = async () => { await removeAllPhotos(); selPhoto = null; applyHome(); draw(); };
    const mw = body.querySelector('#st-mywall');
    const pmsg = (m) => { const e = body.querySelector('#ph-msg'); if (e) e.textContent = m; };
    const useFile = async (files) => { let last = null, bad = 0; for (const f of files) { try { last = await addPhoto(f); } catch (e) { bad++; } } if (last) { selPhoto = last.id; store.set('wallpaper', 'my:' + last.id); applyHome(); } draw(); showChips(body.querySelector('#ph-chips'), files); if (bad && !last) setTimeout(() => pmsg(t('Could not read that image.')), 0); };
    if (mw) mw.onchange = () => useFile([...mw.files]);
    const urlGo = body.querySelector('#ph-url-go');
    if (urlGo) urlGo.onclick = async () => {
      const u = body.querySelector('#ph-url').value.trim();
      if (!/^https:\/\//i.test(u)) { pmsg(t('Use a full https link to an image.')); return; }
      try { const r = await fetch(u); if (!r.ok) throw 0; const b = await r.blob(); if (!/^image\//.test(b.type)) throw 0; await useFile([new File([b], 'link.jpg', { type: b.type })]); }
      catch { pmsg(t('That link could not be loaded as an image. Download the picture and use Add photos instead.')); }
    };
    const nat = body.querySelector('#ph-native');
    if (nat) nat.onclick = () => {
      window.__omniImage = (b64, mime) => { try { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); useFile([new File([a], 'photo.jpg', { type: mime || 'image/jpeg' })]); } catch { pmsg(t('Could not read that image.')); } };
      try { if (window.OmniNative.pickImage) window.OmniNative.pickImage(); else window.__omniImage(window.OmniNative.getSystemWallpaper(), 'image/jpeg'); } catch { pmsg(t('Could not read that image.')); }
    };
    const msg = (n) => { const m = body.querySelector('#ps-msg'); if (m) m.textContent = n + ' ' + t('sites pinned'); };
    body.querySelectorAll('.ps-it').forEach((r, i) => { const p = getPins()[i]; r.querySelector('b').textContent = p.name; r.querySelector('span').textContent = p.url; });
    body.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { removePin(getPins()[+b.dataset.pr].url); draw(); });
    body.querySelector('#ps-add').onclick = () => { if (addPin(body.querySelector('#ps-url').value)) draw(); else msg(0); };
    body.querySelector('#ps-imp').onclick = () => { const n = importText(body.querySelector('#ps-paste').value); draw(); setTimeout(() => msg(n), 0); };
    body.querySelector('#ps-file').onchange = (e) => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const n = importText(String(r.result)); draw(); showChips(body.querySelector('#ps-chips'), [f]); setTimeout(() => msg(n), 0); }; r.readAsText(f); };
    body.querySelectorAll('[data-is]').forEach(b => b.onclick = () => { store.set('iconShape', b.dataset.is); document.dispatchEvent(new CustomEvent('omni:wallpaper')); draw(); });
    body.querySelectorAll('[data-hs]').forEach(b => b.onclick = () => { store.set('heroStyle', b.dataset.hs); draw(); });
    body.querySelectorAll('.wallpick, [data-w]').forEach(b => b.onclick = () => {
      store.set('wallpaper', b.dataset.w);
      document.dispatchEvent(new CustomEvent('omni:wallpaper'));
      draw();
    });
    body.querySelectorAll('[data-showapp]').forEach(b => b.onclick = () => { showOnHome(b.dataset.showapp); draw(); });
        body.querySelectorAll('[data-fav]').forEach(cb => cb.onchange = () => {
      const sel = [...body.querySelectorAll('[data-fav]:checked')].map(x => x.dataset.fav);
      store.set('favApps', sel.length ? sel : ['browser']);
    });
    const up = body.querySelector('#st-updates');
    if (up) up.onclick = () => window.__omni.openAddress('cortex://app/packages');
    // Two presses, not confirm(): a WebView blocks the dialog, so the press would do nothing and say
    // nothing while the person believed their device had been erased.
    const resetBtn = body.querySelector('#st-reset');
    resetBtn.onclick = () => twoPress(resetBtn, t('Press again to erase everything on this device'), () => {
      Object.keys(localStorage).filter(k => k.startsWith('omni.')).forEach(k => localStorage.removeItem(k));
      location.reload();
    });
  };
  draw();
  return draw;
}

/* canInstall() and installNote() fed the browser's install button, which is gone (2026-12-21). The strings they
   asked for stay in the packs; nothing asks them now, and the install path is the row of real files above. */

function wallName(w) {
  return { aurora: 'Aurora (default)', deep: 'Deep Space', dune: 'Dune' }[w] || w;
}
