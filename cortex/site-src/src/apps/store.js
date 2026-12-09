import { t } from '../i18n.js';
import { iconTile, mark } from '../icons.js';
import { markOf } from '../overture.js';
import { store } from '../store.js';
import { APPLETS } from '../applets.js';
import { openApp } from '../windows.js';
import { toast } from '../iconmenu.js';

// Store: the app catalog. In this build apps install from the built-in
// catalog onto Home. Developer publishing and payments are later
// milestones; everything here is free and runs on-device.

// One honest line per system app, so the catalog describes the whole OS and
// not only the installable applets.
const DESCS = {
  browser: 'Web pages plus the CORTEX Network directory.',
  files: 'Your files, kept on this device.',
  search: 'Search apps, worlds, files, notes and tasks.',
  world: '2D maps, the 3D world, places and portals.',
  identity: 'Your cortex:// identity and profile.',
  creator: 'Build a space from a template and get a shareable address.',
  tv: 'Play your own M3U or JSON playlists.',
  settings: 'Language, appearance, layout, permissions and data.',
  about: 'What CORTEX is, version, credits and the app list.',
  system: 'Processes, memory, storage, backups and recovery.',
  network: 'Connection status, request queue and diagnostics.',
  packages: 'Installed packages, updates and rollback history.',
  developer: 'App manifests, starter projects and validation.',
  runtime: 'Run developer HTML in an isolated sandbox and manage sessions.',
  marketplace: 'Local listings: submit, review, install and rate.',
  accounts: 'Local publisher profiles for projects and listings.',
  cloud: 'Cloud endpoint, sign-in, devices and sync.',
};

// The detail page is a view inside the Store window, not a second window: one card opens, Back
// returns to the catalog. It carries only facts the build can prove - the CORTEX build the app
// shipped in, and a live render of the app itself. There is no per-app byte size in this build, so
// no size is shown: a plausible number would be the same defect as a hardcoded string.
let detailId = null;
let buildId = null;
let prevWinHeight = null;
async function loadBuildId(force) {
  if (buildId && !force) return buildId;
  try {
    const r = await fetch('/manifest-files.json', { cache: 'no-store' });
    if (r.ok) { const m = await r.json(); const next = m && m.build ? String(m.build) : null; if (next) buildId = next; }
  } catch {}
  // A failed read keeps the last known build id. A version number that blanks on a flaky network is
  // worse than one a build behind, and both are worse than one that is silently shown as current.
  return buildId;
}

// Android build published by the builds agent; same package id and signing key.
const APK_URL = 'https://datum-dl.pages.dev/latest/cortex/android';

export function isInstalled(id) {
  return (store.get('installedApplets', []) || []).includes(id);
}

// Install and remove live here, not inside a click handler, because the catalog card and the detail
// page both do it and two copies of this would drift.
export function installApplet(id) {
  const list = store.get('installedApplets', []);
  if (!list.includes(id)) list.push(id);
  store.set('installedApplets', list);
  const favs = store.get('favApps', ['browser', 'world', 'files', 'creator', 'marketplace', 'identity', 'store'].filter(x => APPS[x]));
  if (!favs.includes(id)) favs.push(id);
  store.set('favApps', favs);
  // An install has to be visible. Home shows every app by default, so the tile gets a gold dot
  // until the app is opened; the dot is cleared in openApp.
  const nw = store.get('newApps', []) || [];
  if (!nw.includes(id)) store.set('newApps', [...nw, id]);
  document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } }));
  toast(t('Installed. The new app has a gold dot on Home.'));
}

export function removeApplet(id) {
  store.set('installedApplets', (store.get('installedApplets', []) || []).filter(x => x !== id));
  store.set('favApps', (store.get('favApps', []) || []).filter(x => x !== id));
  store.set('newApps', (store.get('newApps', []) || []).filter(x => x !== id));
  document.dispatchEvent(new CustomEvent('omni:ui', { detail: { keep: true } }));
  toast(t('Removed from home'));
}

export function renderStore(body) {
  const draw = () => {
    const installed = store.get('installedApplets', []);
    if (detailId) { drawDetail(installed); return; }
    body.innerHTML = `
    <div class="pad">
      <h2>${mark('store','gold')} ${t('Store')}</h2>
      <p class="muted">${t('Install built-in apps onto your Home. Free; everything runs on this device.')}</p>
      ${store.get('appsLayout', 'all') === 'all' ? `<p class="muted small">${t('Home is set to show every app, so installing marks it as yours. Settings > Layout > Only my picked apps shows just the ones you install.')}</p>` : ''}
      <div class="banner demo-banner">${mark('lab')} ${t('Early catalog: apps are built-in modules. Third-party developer publishing and paid apps arrive with CORTEX ECOSYSTEM milestones.')}</div>
      <h3>${t('Apps you can install')}</h3>
      <div class="store-list">
        ${Object.entries(APPLETS).map(([id, a]) => `
          <div class="store-item">
            <span class="store-icon">${mark(markOf(id))}</span>
            <div class="store-meta" data-detail="${id}" role="button" tabindex="0"><b>${t(a.nameKey)}</b><p>${t(a.descKey)}</p>
              <span class="badge net">${t('FREE')}</span></div>
            ${installed.includes(id)
              ? `<div class="store-actions"><button class="cta small" data-open="${id}">${t('Open')}</button>
                 <button class="ghost small" data-un="${id}">${t('Remove')}</button></div>`
              : `<div class="store-actions"><button class="cta small" data-in="${id}">${t('Install')}</button></div>`}
          </div>`).join('')}
      </div>
      <h3>CORTEX · ${t('Android app')}</h3>
      <p class="muted small">${t('The same CORTEX on your phone as an installed app. Signed release build, checked on an emulator; it installs over older CORTEX Android builds because the package id and signing key stay the same.')}</p>
      <div class="store-list">
        <div class="store-item store-item-wide">
          <span class="store-icon">${mark('device')}</span>
          <div class="store-meta"><b data-apk-ver>${t('CORTEX for Android')}</b>
            <p>${['CORTEX for Android comes in two builds.',
                 'The plain build installs from your browser like any other app.',
                 'Android may ask you to allow installs from this source the first time.',
                 'The full build adds the notification centre.',
                 'Play Protect blocks a browser install of the full build, so install it with adb or Obtainium.',
                 'Both builds are signed with the same key and update independently.'].map(t).join(' ')}</p>
            <span class="badge net">${t('APK')}</span> <span class="muted small apk-meta" data-apk-meta dir="ltr"></span></div>
          <div class="store-actions"><button class="cta small" data-apk="1">${t('Download')}</button></div>
        </div>
      </div>
      <h3>${t('System apps — always available')}</h3>
      <p class="muted small">${t('These ship with CORTEX and stay on the device. They cannot be removed.')}</p>
      <div class="store-list">
        ${Object.entries(window.__omni?.APPS || {}).filter(([id, a]) => id !== 'home' && !a.applet).map(([id, a]) => `
          <div class="store-item">
            <span class="store-icon">${mark(markOf(id))}</span>
            <div class="store-meta" data-detail="${id}" role="button" tabindex="0"><b>${t(a.nameKey)}</b><p>${t(DESCS[id] || '')}</p>
              <span class="badge local">${t('Built in')}</span></div>
            <div class="store-actions"><button class="cta small" data-open="${id}">${t('Open')}</button></div>
          </div>`).join('')}
      </div>
    </div>`;
    body.querySelectorAll('[data-in]').forEach(b => b.onclick = () => { installApplet(b.dataset.in); draw(); });
    body.querySelectorAll('[data-un]').forEach(b => b.onclick = () => { removeApplet(b.dataset.un); draw(); });
    body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openApp(b.dataset.open));
    body.querySelectorAll('[data-detail]').forEach(el => {
      el.onclick = () => { detailId = el.dataset.detail; draw(); };
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detailId = el.dataset.detail; draw(); } };
    });
    // The version and size on the card are read from the download worker at render time, never
    // typed in: a literal here went stale by two releases and the card kept offering the old build.
    const verEl = body.querySelector('[data-apk-ver]'), metaEl = body.querySelector('[data-apk-meta]');
    if (verEl && metaEl) {
      fetch('/api/apk-meta', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(m => {
        if (!m || !m.ok || !m.version) return; // no numbers is honest; a remembered number is not
        verEl.textContent = t('CORTEX for Android') + ' ' + m.version;
        const mb = m.size ? (m.size / 1048576).toFixed(1) + ' MB · ' : '';
        metaEl.textContent = mb + (m.sha256 ? 'SHA-256 ' + m.sha256.slice(0, 8) + '…' : '');
      }).catch(() => {});
    }
    const apk = body.querySelector('[data-apk]');
    if (apk) apk.onclick = () => {
      // The APK has to download, so hand it to the real browser (or the Android shell) rather than a framed page.
      try { if (window.OmniNative && typeof window.OmniNative.openBrowser === 'function') { window.OmniNative.openBrowser(APK_URL); return; } } catch { /* fall through */ }
      try { window.open(APK_URL, '_blank', 'noopener'); } catch { window.__omni.openAddress(APK_URL); }
    };
  };

  const drawDetail = (installed) => {
    const id = detailId;
    const applet = APPLETS[id];
    const app = (window.__omni && window.__omni.APPS ? window.__omni.APPS[id] : null) || null;
    const name = applet ? t(applet.nameKey) : (app ? t(app.nameKey) : id);
    const desc = applet ? t(applet.descKey) : t(DESCS[id] || '');
    const isIn = installed.includes(id);
    body.innerHTML = `
    <div class="pad store-detail-page">
      <button class="ghost small" data-back>${t('Back')}</button>
      <div class="store-detail">
        <span class="store-icon">${mark(markOf(id))}</span>
        <div><h2>${name}</h2>
          <span class="badge ${applet ? 'net' : 'local'}">${applet ? t('FREE') : t('Built in')}</span></div>
      </div>
      <div class="store-detail-body">
        ${applet ? `<div class="store-detail-left">
          <h3>${t('Preview')}</h3>
          <div class="store-preview"><div class="store-preview-inner" data-preview></div></div>
        </div>` : ''}
        <div class="store-detail-right">
          <h3>${t('Description')}</h3>
          <p class="muted store-detail-desc">${desc}</p>
          <div class="store-detail-meta"><span>${t('Version')}</span><b dir="ltr" data-build>${buildId || '\u2014'}</b></div>
          <div class="row store-detail-actions" style="gap:8px;flex-wrap:wrap;margin-top:14px">
            ${applet
              ? (isIn ? `<button class="cta small" data-open="${id}">${t('Open')}</button><button class="ghost small" data-un="${id}">${t('Remove')}</button>`
                      : `<button class="cta small" data-in="${id}">${t('Install')}</button>`)
              : `<button class="cta small" data-open="${id}">${t('Open')}</button>`}
          </div>
        </div>
      </div>
    </div>`;
    body.querySelector('[data-back]').onclick = () => {
      detailId = null;
      const w = body.closest('.window');
      if (w && prevWinHeight !== null) { w.style.height = prevWinHeight; prevWinHeight = null; }
      draw();
    };
    body.querySelectorAll('[data-in]').forEach(b => b.onclick = () => { installApplet(b.dataset.in); detailId = null; draw(); });
    body.querySelectorAll('[data-un]').forEach(b => b.onclick = () => { removeApplet(b.dataset.un); detailId = null; draw(); });
    body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openApp(b.dataset.open));
    const pv = body.querySelector('[data-preview]');
    if (pv) {
      // A live render of the app, not a screenshot: it cannot go stale against the app it describes.
      try { APPLETS[id].render(pv); } catch { pv.textContent = t('Unavailable'); }
      // The preview must fit the window it lives in. Rendering at a fixed 400px and hoping the box is
      // big enough clipped the calculator mid-keypad on a normal desktop window.
      const box = pv.parentElement;
      // The app is laid out in a fixed phone-sized frame and the frame is scaled to fit. Measuring
      // the app and resizing its own container in the same pass fed the output back in and the scale
      // drifted every time; a fixed frame cannot drift. FRAME_H is taller than the tallest applet at
      // this width (the calculator needs 624px), so nothing is clipped by construction.
      const FRAME_W = 380, FRAME_H = 660;
      const fit = () => {
        const win = box.closest('.window') || document.body;
        const host = box.closest('.store-detail-body') || box.parentElement || body;
        // Capture the box's top ONCE, before any resizing, and reuse it: measuring the box and then
        // feeding its own new size back into the measurement is what made the scale drift before.
        const top0 = box.getBoundingClientRect().top;
        const wr = win.getBoundingClientRect();
        const bodyW = host.clientWidth || 320;
        // Side by side the right column keeps its own 260px; wrapped, the preview may use the whole body.
        const availW = Math.max(140, (bodyW >= 520 ? bodyW - 268 - 22 : bodyW) - 10);
        // 56px stays clear below the preview so the page's own Install or Open button is visible.
        // Stacked on a narrow screen the description, version and actions sit BELOW the preview, so
        // the height they take has to come out of the preview's budget too, or the Install button
        // ends up below the fold. Side by side only the action row (56px) needs reserving.
        const stack = bodyW < 520;
        const rightEl = host.querySelector ? host.querySelector('.store-detail-right') : null;
        // +30 on a phone keeps the action row clear of the taskbar at the bottom edge, not just inside it.
        const reserve = stack && rightEl ? rightEl.getBoundingClientRect().height + 22 + 30 : 56;
        const availH = Math.max(140, wr.bottom - top0 - 16 - reserve - 2);
        // The box is shaped to the app's own size instead of the app being stretched into a fixed
        // frame: measure the render at scale 1, then scale whichever of width or height binds first.
        pv.style.transform = 'none'; pv.style.width = ''; pv.style.height = '';
        const natW = Math.max(pv.scrollWidth, pv.offsetWidth, 200);
        const natH = Math.max(pv.scrollHeight, pv.offsetHeight, 200);
        const apply = (s) => {
          pv.style.width = natW + 'px'; pv.style.height = natH + 'px';
          pv.style.overflow = 'hidden'; pv.style.transformOrigin = 'top left';
          pv.style.transform = `scale(${s})`;
          // border-box plus the 2px of border: with content-box the 1px frame put the render 1px
          // outside the box on the right and bottom, which is the overhang that kept showing up.
          box.style.boxSizing = 'border-box';
          box.style.width = Math.ceil(natW * s) + 2 + 'px';
          box.style.height = Math.ceil(natH * s) + 2 + 'px';
          box.style.maxWidth = '100%';
        };
        let scale = Math.min(1, availW / natW, availH / natH);
        apply(scale);
        // One correction pass, against the real rendered edges, using the same top0.
        const br = box.getBoundingClientRect();
        let mb = -1e9, mr = -1e9;
        for (const el of pv.querySelectorAll('*')) {
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) continue;
          mb = Math.max(mb, r.bottom); mr = Math.max(mr, r.right);
        }
        const shrunk = Math.min(
          (box.clientHeight - 1) / Math.max(1, mb - br.top - 1),
          (box.clientWidth - 1) / Math.max(1, mr - br.left - 1),
        );
        if (shrunk < 1) apply(Math.max(0.05, scale * shrunk));
      };
      // The window grows to the space between its own top and the viewport bottom so the preview has
      // room to be legible; Back puts the height back. Without this the fixed frame was scaled to
      // 0.31 and the calculator was a postage stamp.
      const win = box.closest('.window');
      if (win) {
        if (prevWinHeight === null) prevWinHeight = win.style.height || '';
        const wtop = win.getBoundingClientRect().top;
        const want = Math.max(320, Math.min(Math.round(window.innerHeight - wtop - 12), 900));
        if (win.getBoundingClientRect().height < want) win.style.height = want + 'px';
      }
      fit();
      // The window sizes to the detail page instead of to the viewport: a page that fills its
      // window is the point, and the preview has already been scaled for the taller box above.
      if (win) {
        let bottom = 0;
        for (const el of box.closest('.w-body') ? box.closest('.w-body').children : []) {
          const r = el.getBoundingClientRect();
          if (r.height) bottom = Math.max(bottom, r.bottom);
        }
        if (bottom) {
          const wr2 = win.getBoundingClientRect();
          const needed = Math.round(bottom - wr2.top + 14);
          const cap = Math.round(window.innerHeight - wr2.top - 12);
          win.style.height = Math.max(320, Math.min(needed, cap)) + 'px';
        }
      }
      const onResize = () => { clearTimeout(fit._t); fit._t = setTimeout(fit, 150); };
      window.addEventListener('resize', onResize, { once: false });
    }
    // Re-read on every open: the file is read at boot and a page that outlives a deploy would
    // otherwise show the previous build as if it were current.
    loadBuildId(true).then(b => { const el = body.querySelector('[data-build]'); if (b && el && detailId === id) el.textContent = b; });
  };

  draw();
  return draw;
}
