import { glyph } from './icons.js';
import { t } from './i18n.js';
import { store } from './store.js';
import { notifList, setNotifs, markAllRead, ago } from './notifs.js';

// Shade: pull-down curtain (notifications grouped by app + quick settings) and the volume panel.
// Device volume/brightness use optional OmniNative methods; the adapter below tolerates several shapes
// and degrades to a disabled slider in a normal browser.
const N = () => window.OmniNative || null;
const has = (k) => { const n = N(); return !!(n && typeof n[k] === 'function'); };
const call = (k, ...a) => { try { return has(k) ? N()[k](...a) : undefined; } catch { return undefined; } };
const jp = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } };
export const dev = {
  hasVolume() { return has('getVolume'); },
  hasBrightness() { return has('getBrightness'); },
  getVolume(stream = 'music') { const r = jp(call('getVolume', stream)); if (r == null) return null; if (typeof r === 'number') return r / 100; return r.percent != null ? r.percent / 100 : (r.max ? r.level / r.max : null); },
  setVolume(f, stream = 'music') { call('setVolume', stream, Math.round(f * 100)); },
  getBrightness() { const r = call('getBrightness'); return r == null ? null : +r / 100; },
  setBrightness(f) { call('setBrightness', Math.max(1, Math.round(f * 100))); },
  canWrite() { const r = call('canWriteSettings'); return r === undefined ? true : !!r; },
  notifAccess() { return has('listNotifications') && !!call('hasNotificationAccess'); },
  notifs() { const r = jp(call('listNotifications')); return Array.isArray(r) ? r : []; },
};
const ico = {
  bell: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7z"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/></svg>',
  vol: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  palette: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2c3.6 4.1 6 7 6 9.6a6 6 0 0 1-12 0c0-2.6 2.4-5.5 6-9.6z"/><path d="M9.4 13.7a2.7 2.7 0 0 0 2.6 3"/></svg>',
  lang: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.4 2.6 3.7 5.6 3.7 9s-1.3 6.4-3.7 9c-2.4-2.6-3.7-5.6-3.7-9s1.3-6.4 3.7-9z"/></svg>',
  full: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.1 13.4a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3.2a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3.2a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
  /* The six panel tiles drew the Settings gear until 2026-12-14: the template named ico.gear for all of
     them, so Style, Language, Fullscreen, Home screen and Flashlight were the only tiles with a picture of
     their own and seven tiles out of thirteen were one cog. These are the glyphs those tiles name now. */
  wifi: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.6a14.5 14.5 0 0 1 18 0"/><path d="M6.3 12.3a9.8 9.8 0 0 1 11.4 0"/><path d="M9.5 15.9a5 5 0 0 1 5 0"/><circle cx="12" cy="19.3" r="1.2" fill="currentColor" stroke="none"/></svg>',
  bt: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7.2l8 9.6-4 3.2V4l4 3.2-8 9.6"/></svg>',
  air: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.4c.7 0 1.2.5 1.2 1.2v5.1l6.6 3.9v1.9l-6.6-2v4.1l2.2 1.7v1.4L12 20.1l-3.4.6v-1.4l2.2-1.7v-4.1l-6.6 2v-1.9l6.6-3.9V4.6c0-.7.5-1.2 1.2-1.2z"/></svg>',
  hotspot: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="10.4" width="9.6" height="6.6" rx="1.8"/><path d="M15.6 11.9a4.8 4.8 0 0 1 0 3.8"/><path d="M18.6 10a8.4 8.4 0 0 1 0 7.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.6 8.6 0 1 0 11 11z"/></svg>',
  display: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="4.4" width="18.4" height="12.4" rx="2.2"/><path d="M9 20.4h6"/><path d="M12 16.8v3.6"/><path d="M8.4 10.6h7.2"/></svg>',
  home: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
/* Every quick tile names its glyph, and a name with no glyph in `ico` is said out loud rather than drawn as
   something plausible. Measured 2026-12-14: six panel tiles and Settings drew the same cog, because the tile
   template typed ico.gear for each of them, and nothing anywhere would have told you a tile had no picture of
   its own. In development the missing name throws where it is made; a packaged build draws nothing for that
   tile and logs why, instead of substituting the gear. */
const TILE_GLYPHS = ['palette', 'lang', 'full', 'home', 'gear', 'phone', 'sun', 'wifi', 'bt', 'air', 'hotspot', 'moon', 'display'];
function missingGlyphs() { return TILE_GLYPHS.filter((n) => !ico[n]); }
function qsIcon(name) {
  const svg = ico[name];
  if (svg) return svg;
  const msg = 'shade.js: quick tile glyph "' + name + '" is not drawn in ico';
  if (!window.OmniNative) throw new Error(msg);
  console.error(msg);
  return '';
}
if (typeof window !== 'undefined') {
  const missing = missingGlyphs();
  if (missing.length) {
    const msg = `shade.js: ${missing.length} quick tile ${missing.length === 1 ? 'glyph' : 'glyphs'} not drawn in ico: ` + missing.join(', ');
    if (!window.OmniNative) throw new Error(msg);
    console.error(msg);
  }
}
const THEME_IDS = ['emerald', 'glass', 'aurora-night', 'aurora-day', 'neon', 'frost', 'sunset', 'forest', 'ocean', 'amoled', 'sakura'];

let shade, scrim;
function build() {
  scrim = document.createElement('div'); scrim.id = 'shade-scrim'; scrim.hidden = true;
  shade = document.createElement('div'); shade.id = 'shade'; shade.setAttribute('aria-hidden', 'true');
  document.getElementById('root').append(scrim, shade);
  scrim.onclick = () => close();
}
export function isOpen() { return shade && shade.classList.contains('open'); }
/* What the panel actually drew, read back from the elements it filled. The `shade card` line says what the
   page was given; this one says what went on the glass - group, key, the rendered title and text, and whether
   the card is inside the viewport. Measured 2026-12-14: the proof's PASS grepped the data line and called it
   "the card the panel drew" while the frame showed the empty card, because the cards carrying the text sat
   below the fold. A proof that reads the data and calls it the drawing is a gate supplying what the product
   lacks, one layer down. */
function logDrawn() {
  if (!shade) return;
    [...shade.querySelectorAll('.nt-card')].forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const b = c.querySelector('b'), p = c.querySelector('p');
      const sec = c.closest('.nt-group');
      console.log('shade drawn ' + i + ' group=' + JSON.stringify(sec && sec.dataset ? (sec.dataset.napp || sec.dataset.app || '') : '') + ' key=' + JSON.stringify(c.dataset.key || '') + ' title=' + JSON.stringify(b ? b.textContent : null) + ' text=' + JSON.stringify(p ? p.textContent : null) + ' onscreen=' + (r.top < window.innerHeight && r.bottom > 0) + ' top=' + Math.round(r.top));
    });
}
export function open() {
  pressing = 0; refill = false;   // a fresh open can never have a finger inside it yet
  fill(); scrim.hidden = false;
  requestAnimationFrame(() => {
    shade.classList.add('open'); scrim.classList.add('open'); shade.style.transform = '';
    /* Measured with the panel where a person sees it. The fill-time line says what was built; this one is
       taken once the panel is in place, so `onscreen` is about the glass and not about a curtain still
       hanging above the viewport. */
    logDrawn();
  });
  shade.setAttribute('aria-hidden', 'false');
  markAllRead();
}
export function close() {
  if (!shade) return;
  pressing = 0; refill = false;
  shade.classList.remove('open'); scrim.classList.remove('open'); shade.style.transform = ''; shade.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!isOpen()) scrim.hidden = true; }, 320);
}
export function toggle() { isOpen() ? close() : open(); }

function slider(id, icon, label, val, enabled) {
  return `<div class="qs-slider ${enabled ? '' : 'off'}" data-s="${id}"><span class="qs-ic">${icon}</span><div class="qs-track"><i style="width:${Math.round((val ?? 0.5) * 100)}%"></i><input type="range" min="0" max="100" value="${Math.round((val ?? 0.5) * 100)}" ${enabled ? '' : 'disabled'} aria-label="${label}"></div></div>`;
}
// Phone notifications arrive from the Android bridge, and the exact field names differ
// between wrapper versions. Normalise every shape we have seen before rendering.
const num = (v) => { if (v == null) return 0; const n = typeof v === 'number' ? v : +new Date(v); return isFinite(n) ? n : 0; };
function normNat(x, i) {
  x = x || {};
  const pkg = x.package || x.packageName || x.pkg || '';
  return {
    key: x.key != null ? String(x.key) : (x.id != null ? String(x.id) : pkg + ':' + num(x.time || x.timeStamp || x.postTime) + ':' + i),
    pkg,
    app: x.app || x.appName || x.appLabel || pkg || t('Phone'),
    title: x.title || x.notificationTitle || '',
    text: x.text || x.body || x.content || x.bigText || '',
    time: num(x.time || x.timeStamp || x.postTime || x.when),
    clearable: x.clearable !== false && !(x.ongoing && x.clearable !== true),
    hasIntent: x.hasIntent === undefined ? true : !!x.hasIntent,
    raw: x,
  };
}
function natGroups(a) { const g = {}; a.forEach(x => { (g[x.app] ||= []).push(x); }); return g; }
let pressing = 0, refill = false;
// The empty shade says what will land here, but only in a language that has the sentence. A key with no
// translation falls back to English, and an English sentence under an Arabic empty state is the same
// unfinished look as English sample cards. Until the languages lane fills it, those packs get the bell
// and the line they do have.
const EMPTY_SUB = 'Notifications from CORTEX and your apps appear here.';
function emptySub(accessHint) {
  if (accessHint) return `<p class="nt-empty-s">${t('Show your phone notifications here by allowing notification access.')}</p>`;
  const en = /^en\b/i.test(document.documentElement.lang || 'en');
  const raw = t(EMPTY_SUB).replace(/[\u2066-\u2069]/g, '');
  return (en || raw !== EMPTY_SUB) ? `<p class="nt-empty-s">${t(EMPTY_SUB)}</p>` : '';
}

function fill() {
  if (pressing) { refill = true; return; }
  const list = notifList();
  const groups = {};
  list.forEach(x => { (groups[x.app || 'CORTEX'] ||= []).push(x); });
  const v = dev.getVolume(), b = dev.getBrightness();
  const native = !!N();
  const bat = jp(call('getBattery')); const wifi = call('isWifiEnabled');
  // hasNotificationCentre() is the wrapper's own answer to "can this build read the phone's notifications".
  // A shell older than that hook has no such method, so fall back to the method-presence inference.
  const phoneCentre = has('hasNotificationCentre') ? !!call('hasNotificationCentre') : has('listNotifications');
  const nAcc = phoneCentre && has('listNotifications');
  const nHas = nAcc && dev.notifAccess();
  const asked = nHas ? dev.notifs().map(normNat).filter(x => x.clearable) : [];
  /* A card with nothing to say is not a card. Measured 2026-12-14: the first card in the group was the shell's
     ranker_group summary, a grouping record with no title and no text, so the first thing on the glass was an
     empty row - and it was also the card a proof could mistake for the one it had planted. Android's own shade
     does not draw a row for a notification that has nothing to say. What is dropped is named in the log rather
     than disappearing quietly: a filter nobody can audit is the same defect as a fallback nobody can see. */
  const silent = asked.filter(x => !((x.title || '').trim() || (x.text || '').trim()));
  const nat = asked.filter(x => (x.title || '').trim() || (x.text || '').trim());
  /* What the panel is about to draw, in the log. A card that renders only an app name and a time looks the
     same whether the wrapper sent no title or the page lost it, and the release WebView gives the gate no
     text to read: measured 2026-12-14, run 49243549401's shade frame showed SHELL and "just now" with an
     empty body, and nothing in the run could say which side dropped the text. One line per card settles it
     from logcat, which the wrapper already forwards. */
  console.log('shade fill native=' + native + ' access=' + nAcc + ' has=' + nHas + ' cards=' + nat.length + ' silent=' + silent.length);
  silent.forEach((x, i) => console.log('shade dropped ' + i + ' key=' + JSON.stringify(x.key) + ' app=' + JSON.stringify(x.app) + ' why=nothing to say'));
  nat.forEach((x, i) => console.log('shade card ' + i + ' app=' + JSON.stringify(x.app) + ' title=' + JSON.stringify(x.title) + ' text=' + JSON.stringify(x.text) + ' time=' + x.time));
  const d = new Date();
  const loc = (() => { try { return [document.documentElement.lang || undefined]; } catch { return []; } })();
  shade.innerHTML = `<div class="shade-in">
    <div class="shade-head"><div><div class="sh-time">${d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}</div><div class="sh-date">${d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' })}</div>${bat ? `<div class="sh-bat">${bat.percent}%${bat.charging ? ' ⚡' : ''}${wifi === true ? ' · Wi-Fi' : ''}</div>` : ''}</div>
      <button class="sh-x" id="sh-close" aria-label="${t('Close')}">${ico.x}</button></div>
    <div class="qs-tiles">
      <button class="qs-tile" data-q="theme">${qsIcon('palette')}<span>${t('Style')}</span></button>
      <button class="qs-tile" data-q="lang">${qsIcon('lang')}<span>${t('Language')}</span></button>
      <button class="qs-tile" data-q="full">${qsIcon('full')}<span>${t('Fullscreen')}</span></button>
      <button class="qs-tile" data-q="home">${qsIcon('home')}<span>${t('Home screen')}</span></button>
      <button class="qs-tile" data-q="settings">${qsIcon('gear')}<span>${t('Settings')}</span></button>
      ${native ? `<button class="qs-tile" data-q="android">${qsIcon('phone')}<span>${t('Phone settings')}</span></button>` : ''}
      ${has('setFlashlight') ? `<button class="qs-tile ${call('isFlashlightOn') ? 'on' : ''}" data-q="flash">${qsIcon('sun')}<span>${t('Flashlight')}</span></button>` : ''}
      ${has('openPanel') ? [['internet', 'Internet', 'wifi'], ['bluetooth', 'Bluetooth', 'bt'], ['airplane', 'Airplane', 'air'], ['hotspot', 'Hotspot', 'hotspot'], ['dnd', 'Do not disturb', 'moon'], ['display', 'Display', 'display']].map(([k, n, g]) => `<button class="qs-tile" data-q="panel:${k}">${qsIcon(g)}<span>${t(n)}</span></button>`).join('') : ''}
    </div>
    <div class="qs-sliders">
      ${slider('vol', ico.vol, t('Volume'), v, dev.hasVolume())}
      ${slider('bri', ico.sun, t('Brightness'), b, dev.hasBrightness() && dev.canWrite())}
      ${dev.hasBrightness() && !dev.canWrite() ? `<button class="ghost small" id="bri-grant">${t('Allow brightness control')}</button>` : ''}
      ${!dev.hasVolume() && !dev.hasBrightness() ? `<p class="muted small">${t('Volume and brightness control the phone only inside the CORTEX Android app.')}</p>` : ''}
    </div>
    <div class="nt-head"><b>${t('Notifications')}</b>${list.length || nat.length ? `<button class="ghost small" id="nt-clear">${t('Clear all')}</button>` : ''}</div>
    ${nAcc && !nHas ? `<div class="nt-group nt-access">
      <p><b>${t('Turn on phone notifications - two screens')}</b></p>
      <p>${t('1. Settings > Apps > CORTEX > the three dots (top right) > Allow restricted settings.')}</p>
      <p class="ar" lang="ar">الإعدادات > التطبيقات > CORTEX > النقاط الثلاث (أعلى اليمين) > السماح بالإعدادات المقيّدة.</p>
      <p class="muted small">${t('Android 13 and newer keeps the next step greyed out until this is on, because CORTEX was installed from a file rather than from Play.')}</p>
      <button class="ghost small" id="nt-appinfo">${t('Open app info')}</button>
      <p>${t('2. Settings > Notifications > Notification access > CORTEX > On, then Allow.')}</p>
      <p class="ar" lang="ar">الإعدادات > الإشعارات > الوصول إلى الإشعارات > CORTEX > تشغيل > السماح.</p>
      <button class="cta small" id="nt-grant">${t('Allow notification access')}</button>
      <p class="muted small">${t('Skip this and the panel stays empty: CORTEX shows its own notifications only, and nothing from your phone reaches it.')}</p>
    </div>` : ''}
    ${native && !phoneCentre ? `<div class="nt-group nt-access nt-na"><p>${t('This build shows only its own notifications.')}</p><p class="muted small">${t('Phone notifications are in')} <b>CORTEX Full</b></p></div>` : ''}
    ${Object.entries(natGroups(nat)).map(([app, items]) => `<section class="nt-group nat" data-napp="${app.replace(/"/g, '')}"><div class="nt-gh"><span class="g-name"></span></div>${items.map((x, i) => `<div class="nt-card nat-card" data-key="${x.key}"><span class="nt-ic"><img alt=""></span><div class="nt-tx"><b></b><p></p></div><span class="nt-ago"></span></div>`).join('')}</section>`).join('')}
    <div class="nt-groups">${Object.entries(groups).map(([app, items]) => `<section class="nt-group" data-app="${app}">
      <div class="nt-gh"><span>${app}</span><button class="nt-gx" data-clear="${app}">${t('Clear')}</button></div>
      ${items.map(x => `<div class="nt-card" data-id="${x.id}"><span class="nt-ic">${glyph(x.icon) || x.icon}</span><div class="nt-tx"><b>${x.title || t(x.titleKey)}</b><p>${x.body || t(x.bodyKey)}</p></div><span class="nt-ago">${ago(x.time)}</span></div>`).join('')}
    </section>`).join('') || (native && !phoneCentre ? '' : `<div class="nt-empty"><span class="nt-empty-ic">${ico.bell}</span><p class="nt-empty-t">${t('No notifications.')}</p>${emptySub(nAcc && !nHas)}</div>`)}</div>
    <div class="sh-grab"></div>
  </div>`;
  shade.querySelector('#sh-close').onclick = close;
  const ng = shade.querySelector('#nt-grant'); if (ng) ng.onclick = () => call('requestNotificationAccess');
  const ni = shade.querySelector('#nt-appinfo'); if (ni) ni.onclick = () => call('appInfo', 'com.aethon.omniverse');
  const bg = shade.querySelector('#bri-grant'); if (bg) bg.onclick = () => call('requestWriteSettings');
  shade.querySelectorAll('.nt-group.nat').forEach(sec => {
    const items = natGroups(nat)[sec.dataset.napp] || [];
    sec.querySelector('.g-name').textContent = sec.dataset.napp;
    sec.querySelectorAll('.nat-card').forEach((c, i) => {
      const x = items[i]; if (!x) return;
      c.querySelector('b').textContent = x.title || ''; c.querySelector('p').textContent = x.text || '';
      c.querySelector('.nt-ago').textContent = x.time ? ago(x.time) : '';
      const im = c.querySelector('img');
      let ic = null;
      try { ic = call('getIcon', x.pkg, 64); } catch { ic = null; }
      if (ic) im.src = /^data:|^https?:/.test(ic) ? ic : 'data:image/png;base64,' + ic;
      else {
        /* An icon the wrapper cannot give used to leave an empty glass square where the picture goes, which is
           unfinished in the first place a person looks. The wrapper answers getIcon with a base64 bitmap for the
           shell's own notifications - the device frame draws the Android mark - so the empty square is the case
           where the call returns nothing or throws. A letter of the app's own name is drawn instead, so a card
           always carries something that identifies it. */
        im.remove();
        const letter = document.createElement('span');
        letter.className = 'nt-letter';
        letter.textContent = ((x.app || x.pkg || '?').trim().charAt(0) || '?').toUpperCase();
        letter.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:15px;font-weight:600;line-height:1;';
        const box = c.querySelector('.nt-ic'); if (box) box.appendChild(letter);
      }
      c.dataset.key = x.key;
      c.onclick = () => { if (c.__sw) return; if (x.hasIntent) { close(); call('openNotification', x.key); } };
      c.dataset.id = 'n:' + x.key; c.dataset.clearable = x.clearable ? '1' : '';
    });
  });
  /* What the panel actually drew, read back from the elements it just filled. The `shade card` line above says
     what the page was given; this one says what went on the glass. Measured 2026-12-14: the proof's PASS grepped
     the `shade card` line and called it "the card the panel drew", while the frame it captured showed the first
     card in the group - the shell's ranker_group summary, which has no title and no text - because the cards that
     carry the text sat below the fold. A proof that reads the data and calls it the drawing is the same defect as
     a gate that supplies what the product lacks, one layer down. */
  requestAnimationFrame(logDrawn);
  const clr = shade.querySelector('#nt-clear'); if (clr) clr.onclick = () => { setNotifs([]); call('dismissAllNotifications'); fill(); };
  shade.querySelectorAll('[data-clear]').forEach(b => b.onclick = () => { setNotifs(notifList().filter(x => (x.app || 'CORTEX') !== b.dataset.clear)); fill(); });
  shade.querySelectorAll('.qs-tile').forEach(b => b.onclick = () => {
    const q = b.dataset.q;
    if (q === 'theme') { const c = store.get('theme', 'emerald'); store.set('theme', THEME_IDS[(THEME_IDS.indexOf(c) + 1) % THEME_IDS.length]); store.set('accent', ''); document.dispatchEvent(new CustomEvent('omni:theme')); return; }
    if (q === 'flash') { const on = !call('isFlashlightOn'); call('setFlashlight', on); b.classList.toggle('on', on); return; }
    close();
    if (q.startsWith('panel:')) call('openPanel', q.slice(6));
    else if (q === 'lang') document.getElementById('lang-modal').hidden = false;
    else if (q === 'full') document.getElementById('tb-full').click();
    else if (q === 'home') document.getElementById('tb-home').click();
    else if (q === 'settings') { try { (window.__omni.wm && window.__omni.wm.openApp ? window.__omni.wm : window.__omni).openApp('settings'); } catch {} }
    else if (q === 'android') call('openSettings');
  });
  shade.querySelectorAll('.qs-slider input').forEach(inp => {
    const k = inp.closest('.qs-slider').dataset.s;
    inp.oninput = () => { const f = inp.value / 100; inp.previousElementSibling.style.width = inp.value + '%'; k === 'vol' ? (dev.setVolume(f), showVolume(f, true)) : dev.setBrightness(f); };
  });
  // swipe a card sideways to dismiss it
  shade.querySelectorAll('.nt-card').forEach(c => {
    let x0 = 0, dx = 0, on = false;
    c.addEventListener('pointerdown', (e) => { x0 = e.clientX; dx = 0; on = true; });
    c.addEventListener('pointermove', (e) => { if (!on) return; dx = e.clientX - x0; if (Math.abs(dx) > 8) { c.style.transition = 'none'; c.style.transform = `translateX(${dx}px)`; c.style.opacity = String(1 - Math.min(1, Math.abs(dx) / 220)); } });
    const end = () => { if (!on) return; on = false; c.style.transition = ''; if (Math.abs(dx) > 90) { c.classList.add('gone'); c.style.transform = `translateX(${dx > 0 ? 400 : -400}px)`; c.style.opacity = '0'; setTimeout(() => { if (c.dataset.key) call('dismissNotification', c.dataset.key); else setNotifs(notifList().filter(x => x.id !== c.dataset.id)); fill(); }, 220); } else { c.style.transform = ''; c.style.opacity = ''; } };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); c.addEventListener('pointerleave', end);
  });
}

// ---- volume panel ----
let vp, vt;
export function showVolume(f, quiet) {
  if (f == null) f = dev.getVolume() ?? 0.5;
  if (!vp) { vp = document.createElement('div'); vp.id = 'vol-panel'; document.getElementById('root').appendChild(vp); }
  vp.dataset.style = store.get('volstyle', 'pill');
  const pct = Math.round(f * 100);
  vp.style.setProperty('--v', pct + '%'); vp.style.setProperty('--vn', f);
  vp.innerHTML = `<span class="vp-ic">${pct === 0 ? ico.mute : ico.vol}</span><div class="vp-bar"><i></i></div><b class="vp-n">${pct}</b>
    <svg class="vp-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" /><circle class="vp-arc" cx="22" cy="22" r="18" style="stroke-dasharray:${(113 * f).toFixed(1)} 113"/></svg>`;
  vp.classList.add('show');
  clearTimeout(vt); vt = setTimeout(() => vp.classList.remove('show'), 1800);
}

export function initShade() {
  build();
  const btn = document.getElementById('tb-notif');
  if (btn) btn.onclick = (e) => { e.stopPropagation(); toggle(); };
  // swipe down from the top edge to open, swipe up to close
  let y0 = null, x0 = 0, mode = '';
  // The top 34px of the page sits under the phone's own status bar, so a real finger can
  // never start there. Open from anywhere in the top band of the home screen instead,
  // but never from an icon, the dock, a search field or an open window.
  const band = () => Math.max(64, Math.min(150, Math.round(window.innerHeight * 0.16)));
  const homeBg = (t) => {
    if (document.querySelector('.window:not(.min)')) return false;
    return !(t && t.closest && t.closest('.app-icon, .os-dock, button, .qs-tile'));
  };
  document.addEventListener('touchstart', (e) => {
    const p = e.touches[0]; if (!p) return;
    if (isOpen()) { y0 = p.clientY; x0 = p.clientX; mode = 'close'; return; }
    if (p.clientY < band() && homeBg(e.target)) { y0 = p.clientY; x0 = p.clientX; mode = 'open'; return; }
    y0 = null;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (mode === 'open' && dy > 50 && Math.abs(e.touches[0].clientX - x0) < dy) {
      y0 = null;
      try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch {}
      open();
    }
    else if (mode === 'close' && dy < -70 && !e.target.closest('.nt-groups')) { y0 = null; close(); }
  }, { passive: true });
  document.addEventListener('touchend', () => { y0 = null; }, { passive: true });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) close(); });
  // a redraw while a finger is on the shade would wipe the card being swiped: hold it
  let stuck = 0;
  const press = (e) => {
    if (!isOpen() || !(e.target && e.target.closest && e.target.closest('#shade'))) return;
    pressing++; clearTimeout(stuck);
    stuck = setTimeout(() => { pressing = 0; if (refill) { refill = false; fill(); } }, 4000);
  };
  const release = () => {
    if (!pressing) return;
    pressing = 0; clearTimeout(stuck);
    if (refill) { refill = false; setTimeout(() => { if (!pressing && isOpen()) fill(); }, 80); }
  };
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  window.addEventListener('omni-volume', (e) => { const d = e.detail || {}; const f = d.percent != null ? d.percent / 100 : (d.max ? d.level / d.max : dev.getVolume()); showVolume(f ?? undefined); });
  window.addEventListener('omni-notifications', (e) => {
    /* Say out loud that the event arrived, and whether the panel was there to take it. A notification that
       reaches the page while the panel is closed used to leave no trace at all: the listener looked green
       and the phone's notification vanished from the record. WebView console lines reach logcat. */
    const d = e.detail || {}; const open = isOpen();
    console.log('notif event action=' + (d.action || '') + ' key=' + (d.key || '') + ' shade=' + (open ? 'open' : 'closed'));
    if (open) fill();
  });
  window.addEventListener('focus', () => { if (isOpen()) fill(); });
  document.addEventListener('omni:lang', () => { if (isOpen()) fill(); });
  document.addEventListener('omni:theme', () => { if (isOpen()) fill(); });
}
