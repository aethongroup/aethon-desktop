import { glyph } from './icons.js';
import { t } from './i18n.js';
import { store } from './store.js';
import { ensurePerm } from './perms.js';

// OMNI notifications: real device events (identity registered, space
// published, sync problems). Stored locally; the panel marks all as read
// when opened. The two seeded entries explain the build honestly.
export function seedDemoNotifs() {
  if (store.get('notifs', null)) return;
  store.set('notifs', []);
  updateDot();
}

// Push a real notification. Pass titleKey/bodyKey for translated strings.
// The moment of use for the notification permission: the first time CORTEX actually wants to raise a
// notification, ask there instead of leaving a row in Settings for the user to find. Once per session,
// and only when the browser has never been asked - asking again after a denial is what makes people
// block it for good, and a blocked permission is the one case that earns a line pointing at App info.
let notifAsked = false;
export function notify({ icon = '🔔', titleKey, bodyKey, bodyText, app = 'CORTEX' }) {
  if (!notifAsked && typeof Notification !== 'undefined' && Notification.permission === 'default') {
    notifAsked = true;
    try { ensurePerm('notif'); } catch (e) {}
  }
  const n = store.get('notifs', []);
  // bodyText carries a line that is already composed (a version number, a count). The keys are still
  // translated at render time; this is for the case where the words cannot be a key because they carry a
  // value the app only knows at the moment it raises the notification.
  n.unshift({ id: 'n' + Date.now().toString(36), time: Date.now(), icon, titleKey, bodyKey, bodyText, app, read: false });
  store.set('notifs', n.slice(0, 50));
  updateDot();
}

export function notifList() { return store.get('notifs', []); }
export function setNotifs(a) { store.set('notifs', a); updateDot(); }
export function markAllRead() { setNotifs(notifList().map(x => ({ ...x, read: true }))); }
function updateDot() {
  const n = store.get('notifs', []);
  const dot = document.getElementById('notif-dot');
  if (dot) dot.hidden = !n.some(x => !x.read);
}

export function initNotifs() {
  const btn = document.getElementById('tb-notif');
  const panel = document.getElementById('notif-panel');
  document.addEventListener('click', (e) => {
    if (!panel.hidden && !e.target.closest('#notif-panel') && !e.target.closest('#tb-notif')) panel.hidden = true;
  });
  document.addEventListener('omni:lang', () => { if (!panel.hidden) fill(panel); });
}

export function ago(ts) {
  if (ts == null || !isFinite(+ts) || +ts <= 0) return '';
  const m = Math.max(0, Math.round((Date.now() - +ts) / 60000));
  if (m < 1) return t('just now');
  if (m < 60) return m + ' ' + t('min ago');
  const h = Math.round(m / 60);
  if (h < 24) return h + ' ' + t('h ago');
  return Math.round(h / 24) + ' ' + t('d ago');
}

function fill(panel) {
  const n = store.get('notifs', []);
  panel.innerHTML = `<div class="np-card">
    <div class="np-head">${t('Notifications')}
      ${n.length ? `<button class="ghost small" id="np-clear">${t('Clear all')}</button>` : ''}</div>
    ${n.map(x => `<div class="np-item">
      <span class="np-icon">${glyph(x.icon) || x.icon}</span>
      <div><b>${t(x.titleKey)}</b><p>${x.bodyText != null ? x.bodyText : t(x.bodyKey)}</p><span class="np-time">${ago(x.time)}</span></div>
    </div>`).join('') || `<div class="np-item">${t('No notifications.')}</div>`}
  </div>`;
  const clear = panel.querySelector('#np-clear');
  if (clear) clear.onclick = () => { store.set('notifs', []); updateDot(); fill(panel); };
  store.set('notifs', n.map(x => ({ ...x, read: true })));
  updateDot();
}
