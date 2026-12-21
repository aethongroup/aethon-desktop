import { t } from './i18n.js';

/* In-app update card. One card, shown when a newer build is reported, dismissible,
   and it comes back on the next check. Testable from outside through window.__aethonOtaState. */
let state = 'idle';
let info = { version: '', notes: '', url: '' };
let el = null;

function mount() {
  if (el) return el;
  el = document.createElement('div');
  el.className = 'ota-card';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="ota-mk"><img src="/icon-192.png" alt=""></span>'
    + '<div class="ota-txt"><b class="ota-v"></b><span class="ota-n"></span></div>'
    + '<button class="ota-go" type="button"></button>'
    + '<button class="ota-x" type="button" aria-label="' + t('Close') + '">✕</button>';
  el.querySelector('.ota-x').onclick = dismiss;
  el.querySelector('.ota-go').onclick = () => {
    // THE PRESS IS THE INSTALL, not a trip to a download page. The shell exposes updateApply (preload.js,
    // ipcRenderer.invoke('update:apply')), and until 2026-12-21 this button never called it: it opened the release
    // page in a browser, or reloaded the page, and left the old build installed. A card whose button cannot
    // install is the same defect as a card nobody can see.
    try {
      const bridge = window.aethonDesktop && window.aethonDesktop.updateApply;
      if (bridge) { bridge(); return; }
    } catch (e) { /* fall through to the old paths below */ }
    try {
      if (info.url && window.OmniNative && window.OmniNative.openBrowser) { window.OmniNative.openBrowser(info.url); return; }
    } catch (e) { /* fall through */ }
    location.reload();
  };
  (document.getElementById('screen') || document.body).appendChild(el);
  return el;
}

function paint() {
  if (state !== 'available') { if (el) { el.classList.remove('on'); } return; }
  const c = mount();
  c.querySelector('.ota-v').textContent = 'CORTEX ' + info.version;
  c.querySelector('.ota-n').textContent = info.notes || '';
  c.querySelector('.ota-go').textContent = t('Update now');
  requestAnimationFrame(() => c.classList.add('on'));
}

export function check(payload) {
  if (payload && payload.version) {
    info = { version: String(payload.version), notes: String(payload.notes || ''), url: String(payload.url || '') };
    state = 'available';
  } else {
    state = 'idle';
  }
  paint();
  return state;
}
export function show() { if (info.version) { state = 'available'; paint(); } return state; }
export function dismiss() { state = 'dismissed'; paint(); return state; }
export function reset() { state = 'idle'; info = { version: '', notes: '', url: '' }; if (el) el.remove(); el = null; return state; }
export function snapshot() { return { state, version: info.version, notes: info.notes, url: info.url }; }

export function initOta() {
  const api = {
    get state() { return state; },
    get version() { return info.version; },
    get notes() { return info.notes; },
    check, show, dismiss, reset, snapshot,
  };
  window.__aethonOtaState = api;
  window.__cortexOta = api;
  return api;
}
