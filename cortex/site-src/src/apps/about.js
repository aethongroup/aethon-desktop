import { t, tf, isolateValue } from '../i18n.js';
import { iconTile, mark } from '../icons.js';
import { store as store2 } from '../store.js';
import { APPS } from '../main.js';
import { openApp } from '../windows.js';
import { startupHistory } from '../startup.js';

// About CORTEX: vision, honest build status and the phased roadmap
// from the CORTEX charter.
const PHASES = [
  { nameKey: 'Foundation', descKey: 'Identity, accounts, database, permissions, digital addresses, search, main interface.', state: 'building' },
  { nameKey: 'CORTEX OS', descKey: 'Desktop, windows, browser, files, apps, notifications, settings, sync.', state: 'building' },
  { nameKey: 'World', descKey: '2D maps, the 3D world, navigation, places, portals.', state: 'building' },
  { nameKey: 'Creator', descKey: 'Create and manage spaces, stores, apps and worlds.', state: 'building' },
  { nameKey: 'Network', descKey: 'Shared cortex:// directory live; external integration and developer interfaces planned.', state: 'building' },
  { nameKey: 'CORTEX ECOSYSTEM', descKey: 'Market, communities, education, work, subscription plans, developer system.', state: 'planned' },
  { nameKey: 'DATUM GLOBAL', descKey: 'Performance, geographic expansion, many languages, enterprise support, a standalone OS release when the platform matures.', state: 'planned' },
];

// Desktop updates. The card exists only where the shell exposes the bridge (window.aethonDesktop),
// so the web build is unchanged. Copy goes through t() like the rest of the app, and the layout
// uses logical properties so it mirrors with the page direction in Arabic and Hebrew.
const UPD = {state: 'idle', version: '', pct: 0, note: ''};

export function updMarkup() {
  if (!(window.aethonDesktop && window.aethonDesktop.updateCheck)) return '';
  return `
      <h2>${t('Updates')}</h2>
      <div class="upd-card" id="upd-card">
        <div class="upd-line" id="upd-line"></div>
        <div class="upd-bar" id="upd-bar" hidden><i id="upd-fill"></i></div>
        <div class="upd-actions" id="upd-actions"></div>
      </div>`;
}

export async function wireUpdates(body) {
  const bridge = window.aethonDesktop;
  if (!bridge || !bridge.updateCheck) return;
  const line = body.querySelector('#upd-line');
  const bar = body.querySelector('#upd-bar');
  const fill = body.querySelector('#upd-fill');
  const actions = body.querySelector('#upd-actions');
  if (!line || !actions) return;

  const draw = () => {
    const s = UPD.state;
    if (s === 'idle') { line.textContent = t('Check for updates'); actions.innerHTML = `<button class="cta small" id="upd-check">${t('Check for updates')}</button>`; bar.hidden = true; }
    else if (s === 'checking') { line.textContent = t('Checking for updates…'); actions.innerHTML = ''; bar.hidden = true; }
    else if (s === 'none') { line.textContent = t('You are on the latest version.'); actions.innerHTML = `<button class="ghost small" id="upd-check">${t('Check for updates')}</button>`; bar.hidden = true; }
    else if (s === 'available') { line.textContent = tf('Version {v} is available.', {v: UPD.version}); actions.innerHTML = `<button class="cta small" id="upd-get">${t('Download')}</button><button class="ghost small" id="upd-later">${t('Later')}</button>`; bar.hidden = true; }
    else if (s === 'downloading') { line.textContent = tf('Downloading… {pct}%', {pct: UPD.pct}); actions.innerHTML = ''; bar.hidden = false; fill.style.inlineSize = UPD.pct + '%'; }
    else if (s === 'ready') { line.textContent = t('Downloaded. Install and restart.'); actions.innerHTML = `<button class="cta small" id="upd-install">${t('Install and restart')}</button><button class="ghost small" id="upd-later">${t('Later')}</button>`; bar.hidden = true; }
    else if (s === 'offline') { line.textContent = t('Could not check for updates.'); actions.innerHTML = `<button class="ghost small" id="upd-check">${t('Check for updates')}</button>`; bar.hidden = true; }
    else if (s === 'noRelease') { line.textContent = t('No desktop release for this system.'); actions.innerHTML = ''; bar.hidden = true; }
    else if (s === 'failed') { line.textContent = UPD.note || t('The update could not be installed.'); actions.innerHTML = `<button class="ghost small" id="upd-check">${t('Check for updates')}</button>`; bar.hidden = true; }
    const check = body.querySelector('#upd-check');
    if (check) check.onclick = runCheck;
    const get = body.querySelector('#upd-get');
    if (get) get.onclick = runApply;
    const install = body.querySelector('#upd-install');
    if (install) install.onclick = runApply;
    const later = body.querySelector('#upd-later');
    if (later) later.onclick = () => { UPD.state = 'idle'; draw(); };
  };

  const runCheck = async () => {
    UPD.state = 'checking'; draw();
    try {
      const r = await bridge.updateCheck();
      if (!r) { UPD.state = 'offline'; }
      else if (r.available) { UPD.state = 'available'; UPD.version = r.version || ''; }
      else if (r.noRelease) { UPD.state = 'noRelease'; }
      else if (r.offline) { UPD.state = 'offline'; }
      else { UPD.state = 'none'; }
    } catch (e) { UPD.state = 'offline'; }
    draw();
  };

  const runApply = async () => {
    UPD.state = 'downloading'; UPD.pct = 0; draw();
    try {
      const r = await bridge.updateApply();
      if (r && r.ok) { UPD.state = 'ready'; }
      else { UPD.state = 'failed'; UPD.note = (r && r.reason === 'checksum') ? t('The download did not match its checksum.') : t('The update could not be installed.'); }
    } catch (e) { UPD.state = 'failed'; UPD.note = t('The update could not be installed.'); }
    draw();
  };

  if (bridge.onUpdateProgress) bridge.onUpdateProgress(d => { if (UPD.state === 'downloading') { UPD.pct = (d && d.pct) || 0; draw(); } });
  draw();
  runCheck();
}

export function renderAbout(body, params = {}) {
  const fillDev = async () => {
    const el = body.querySelector('#dev-card'); if (!el) return;
    // Composed values (two numbers, a slash, a unit) must be isolated once as a whole, or an RTL
    // paragraph reorders their parts: "1280 x 1024" reads as "x 1024 1280" without this.
    const val = v => isolateValue(v);
    const rows = [[t('Screen'), val(`${screen.width} x ${screen.height} @${window.devicePixelRatio || 1}x`)], /* The app's own language, not the device's (his rule, 2026-12-25): this row reports what the interface is in. */ [t('Language'), val(document.documentElement.getAttribute('lang') || 'en')], [t('Network'), navigator.onLine ? t('Online') : t('Offline')], [t('Platform'), val((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '')]];
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); rows.push([t('Storage used'), val(`${(e.usage / 1048576).toFixed(1)} MB / ${Math.round(e.quota / 1048576)} MB`)]); } } catch {}
    try { if (navigator.getBattery) { const b = await navigator.getBattery(); rows.push([t('Battery'), val(`${Math.round(b.level * 100)}%` + (b.charging ? mark('bolt') : ''))]); } } catch {}
    if (navigator.hardwareConcurrency) rows.push([t('CPU cores'), val(navigator.hardwareConcurrency)]);
    if (navigator.deviceMemory) rows.push([t('Memory'), val(navigator.deviceMemory + ' GB')]);
    el.innerHTML = rows.map(r => `<div class="dev-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  };
  /* Startup: how long this device took to put the shell on screen, one row per cold start, newest
     first. Numbers only, so it needs no new translation in any of the packs. The full row (first
     contentful paint, DOM ready, screen size, dpr) stays in localStorage for whoever reads it next. */
  const fillSpeed = () => {
    const el = body.querySelector('#speed-card');
    if (!el) return;
    const rows = startupHistory();
    if (!rows.length) {
      el.innerHTML = `<div class="dev-row"><span>${isolateValue('—')}</span><b>${isolateValue('—')}</b></div>`;
      return;
    }
    el.innerHTML = rows.map(r => {
      const build = isolateValue(String(r.build || '—'));
      const ms = isolateValue(`${r.shell} ms`);
      const title = r.fcp == null ? '' : ` title="${isolateValue(`fcp ${r.fcp} ms · dom ${r.dom == null ? '—' : r.dom + ' ms'} · ${r.w}x${r.h} @${r.dpr}x`)}"`;
      return `<div class="dev-row"${title}><span>${build}</span><b>${ms}</b></div>`;
    }).join('');
  };
  const draw = () => {
    body.innerHTML = `
    <div class="pad about">
      <h1>◮ <b>CORTEX</b><span class="by-aethon"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span></h1>
      <p class="tagline">${t('The Next Digital Civilization.')}</p>
      <p>${t('CORTEX is an integrated digital environment: one identity, one address space (cortex://), and six connected systems — CORTEX OS, WORLD, NETWORK, IDENTITY, CREATOR and MARKET.')}</p>
      <h2>${t('This device')}</h2>
      <div class="dev-card" id="dev-card"></div>
      ${updMarkup()}
      <h2>${t('Speed')}</h2>
      <div class="dev-card" id="speed-card"></div>
      <h2>${t('All apps')}</h2>
      <div class="app-grid small">
        ${Object.entries(APPS).filter(([id, a]) => id !== 'home' && !(a.applet && !(store2.get('installedApplets', []) || []).includes(id))).map(([id, a]) => `
          <button class="app-icon" data-app="${id}">${iconTile(id)}<span class="ai-name">${t(a.nameKey)}</span></button>`).join('')}
      </div>
      <h2>${t('Open to everyone')}</h2>
      <p>${t('Anyone will be able to create a world or a service under clear content and safety policies, with reporting and review. Freemium: the basic experience stays free; professional tools are paid later, never basic access.')}</p>
      <p class="muted small"><img class="datum-lock" src="/brand/datum-lockup-on-dark.svg" alt="A PRODUCT OF DATUM TECHNOLOGY GROUP"></p>
      <p class="about-legal"><span data-datum-legal="cortex"></span></p>
    </div>`;
    body.querySelectorAll('[data-app]').forEach(b => b.onclick = () => openApp(b.dataset.app));
    fillDev();
    fillSpeed();
    wireUpdates(body);
  };
  draw();
  return draw;
}
