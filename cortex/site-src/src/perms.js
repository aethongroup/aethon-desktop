import { t, tf } from './i18n.js';
import { hasNative, hasFilesApi, filesAccess, requestFilesAccess, isLauncherShell, openHomeSettings } from './native.js';

// Permission center: each row shows ON / OFF / UNAVAILABLE and has a working grant / retry / open-settings action.
/* THE HOST REGISTERS TWO BRIDGES AND THEY ARE NOT THE SAME OBJECT. MainActivity registers class Bridge as
   "OmniApp" and class Native (NativeFull on the full edition) as "OmniNative" (MainActivity.java:1333-1336).
   permState, requestPerm and openPermSettings live on Bridge, so they are on OmniApp; Native has the apps,
   files and launcher calls. This file looked only at OmniNative, so has('requestPerm') was false on every
   build, the Allow button fell through to the browser's getUserMedia path, and in a WebView that is a refusal
   with no dialog - which the gate measured as "tapping the app's own CAMERA row raised no system permission
   sheet" (run 49486974790), and which the screen showed as CANNOT TELL beside an Allow that could not work.
   One resolver, both names, whichever object actually exposes the method; a missing method stays missing and
   the row says so instead of offering a button that does nothing. */
const BRIDGES = () => [window.OmniApp, window.OmniNative].filter(Boolean);
const call = (m, ...a) => {
  for (const n of BRIDGES()) { try { if (typeof n[m] === 'function') return n[m](...a); } catch { /* next */ } }
  return undefined;
};
const has = (m) => BRIDGES().some((n) => { try { return typeof n[m] === 'function'; } catch { return false; } });

/* What the browser said the last time a row's ask failed, by row id. permList() rebuilds its rows on every
   draw, so this cannot live in the row: the sentence has to outlive the redraw that shows it. Cleared by the
   next ask on that row that works. */
const SAID = new Map();
/* The browser's own answer, as a sentence a person can act on. Its error names are the only thing that tells
   "you blocked it" from "this device has nothing to give", and neither name is something anyone can read.
   Until now the rejection was swallowed: the row stayed OFF, the screen did not change, and a press that
   failed looked exactly like a press that was ignored. */
const whyNot = (e, label) => {
  const n = (e && e.name) || '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return t('The browser refused it. Allow it in the site settings, then tap Retry.');
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return tf('This device offers no {0} to the browser, so nothing was granted.', { 0: String(label).toLowerCase() });
  return tf('The browser could not answer the request ({0}), so nothing was granted.', { 0: n || 'Error' });
};

export function permList() {
  const L = [];
  const webNotif = typeof Notification !== 'undefined';
  L.push({
    id: 'notif', label: t('Notifications'), why: t('Show alerts from CORTEX on this device.'),
    state: () => !webNotif ? 'na' : Notification.permission === 'granted' ? 'on' : Notification.permission === 'denied' ? 'denied' : 'off',
    ask: async () => { if (webNotif) { try { await Notification.requestPermission(); } catch {} } },
    settings: () => has('openAppSettings') ? call('openAppSettings') : false,
    canSettings: has('openAppSettings'),
    hint: t('Blocked. Open the site or app settings and allow notifications, then tap Retry.'),
  });
  if (hasNative() && has('listNotifications')) L.push({
    id: 'nacc', label: t('Notification access'), why: t('Read your phone notifications in the CORTEX notification panel.'),
    state: () => call('hasNotificationAccess') ? 'on' : 'off',
    ask: () => call('requestNotificationAccess'), settings: () => call('requestNotificationAccess'), canSettings: true,
    /* The listener binds and receives nothing until BOTH of these are on: the Android 13 restricted-settings
       allowance (which a file-installed app cannot pass without going through App info) and Notification
       access itself. The row says both, and what happens if neither is done. */
    hint: t('Turn on CORTEX in Notification access. If it is greyed out, open App info first: the three dots, then Allow restricted settings. Until then CORTEX shows only its own notifications.'),
  });
  // The all-files permission is gone from the manifest: its only call site was a switch that
  // ticked itself. The picker row is what the user actually meets now.
  L.push({
    id: 'files', label: t('Files and photos'), why: t('The browser file picker asks each time you pick a file or photo. No permanent permission is needed.'),
    state: () => 'always', ask: () => {}, settings: () => false, canSettings: false, hint: '',
  });
  if (hasNative()) L.push({
    id: 'home', label: t('Default home app'), why: t('Use CORTEX as your phone home screen.'),
    state: () => isLauncherShell() ? 'on' : 'off',
    ask: () => openHomeSettings(), settings: () => openHomeSettings(), canSettings: true,
    hint: t('Choose CORTEX in the Home app screen, then come back.'),
  });

  // v5.3: the full set. Web uses the Permissions API; the Android shell answers through the generic bridge
  // OmniNative.permState(id) -> "on"|"off"|"denied", OmniNative.requestPerm(id), OmniNative.openPermSettings(id).
  const wp = {};
  const q = (name) => { try { if (navigator.permissions && !wp[name]) { wp[name] = 'off'; navigator.permissions.query({ name }).then(r => { const f = () => { wp[name] = r.state === 'granted' ? 'on' : r.state === 'denied' ? 'denied' : 'off'; }; f(); r.onchange = f; }).catch(() => { wp[name] = 'unk'; }); } } catch {} return wp[name] || 'off'; };
  /* A bridge that answers nothing usable is not a permission that does not exist. Until 2026-12-14 this returned
     'na' for any answer it did not recognise, and 'na' renders NOT SUPPORTED with no Allow button at all - so the
     CORTEX gate found a Camera row saying NOT SUPPORTED on a package whose manifest declares
     android.permission.CAMERA and whose MainActivity.permState('camera') can only answer on, off or denied
     (run 49388125291, ev-perms/ui-before-CAMERA.xml). A row that claims a permission does not exist cannot be
     tapped into asking for it, which is the one thing the screen is for. 'unknown' is a state the screen can be
     wrong about and admit: it says it cannot tell, and it offers the action that resolves it. */
  const nat = (id) => { const v = call('permState', id); return v === 'on' || v === 'denied' || v === 'off' ? v : 'unknown'; };
  const mk = (id, label, why, web, nativeId, webAsk) => {
    const ns = hasNative();
    /* Whether this row has any way to ask at all. A row that cannot ask must not draw an Allow: the tap would
       do nothing, and a control that does nothing is worse than a sentence saying why. */
    const canAsk = (ns && has('requestPerm')) || typeof webAsk === 'function';
    L.push({ id, label, why, canAsk,
      state: () => ns ? (has('permState') ? nat(nativeId) : 'unknown') : (web ? (q(web) === 'unk' ? 'off' : q(web)) : 'na'),
      /* What the browser said the last time this row's ask failed, or '' when it worked. Rendered under the
         row, and part of the redraw signature, so a failed press draws a sentence instead of nothing. */
      said: () => SAID.get(id) || '',
      /* Ask through the shell when it actually has the method, otherwise ask the browser directly.
         The old line asked the shell whenever hasNative() was true, so on a shell without
         requestPerm the Allow button did nothing at all: no dialog, no error, no change of state. */
      ask: async () => {
        if (!canAsk) return;
        if (ns && has('requestPerm')) { call('requestPerm', nativeId); return; }
        if (webAsk) {
          try { await webAsk(); SAID.delete(id); }
          catch (e) { SAID.set(id, whyNot(e, label)); }
        }
      },
      settings: () => ns ? (has('openPermSettings') ? call('openPermSettings', nativeId) : call('openAppSettings')) : false,
      canSettings: ns ? (has('openPermSettings') || has('openAppSettings')) : false,
      hint: t('Blocked. Open the site or app settings, allow it, then tap Retry.') });
  };
  /* What these two rows say is what the app can do: the browser's sites ask, and the system's own sheet
     decides each time. They used to promise "scan with the camera" and "record audio and voice", and there
     is no scanner and no recorder in CORTEX - two rows granting a permission for a feature the app did not
     have, which is the "looks complete" shape. The camera tile on the home screen opens the phone's own
     camera app through the file picker, and that path needs no permission at all. */
  mk('cam', t('Camera'), t('Sites you open in the browser can use the camera. Android asks you each time.'), 'camera', 'camera', async () => { const s = await navigator.mediaDevices.getUserMedia({ video: true }); s.getTracks().forEach(x => x.stop()); });
  mk('mic', t('Microphone'), t('Sites you open in the browser can use the microphone. Android asks you each time.'), 'microphone', 'microphone', async () => { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(x => x.stop()); });
  mk('loc', t('Location'), t('Use your location for maps and weather.'), 'geolocation', 'location', () => new Promise(r => navigator.geolocation.getCurrentPosition(r, r)));
  if (hasNative()) {
    mk('contacts', t('Contacts'), t('Pick people from your contacts.'), null, 'contacts');
    mk('overlay', t('Display over other apps'), t('Show floating panels above other apps.'), null, 'overlay');
    mk('battery', t('Battery optimization'), t('Keep CORTEX running in the background.'), null, 'battery');
    mk('usage', t('Usage access'), t('Show app usage and screen time.'), null, 'usage');
  }
  return L;
}

const BADGE = () => ({ on: [t('ON'), 'ok'], off: [t('OFF'), 'off'], denied: [t('BLOCKED'), 'off'], na: [t('NOT SUPPORTED'), 'na'], unknown: [t('CANNOT TELL'), 'off'], always: [t('NO PERMISSION NEEDED'), 'ok'] });
export function renderPerms(host) {
  // v4.9: a tap must never land on rows that are being rebuilt under it. Focus and
  // visibility re-renders wait until no finger is down, and an unchanged state skips the redraw.
  let down = false, queued = false, settle = 0, stuck = 0, last = '';
  const sig = () => permList().map(p => p.id + ':' + p.state() + (p.said && p.said() ? ':!' : '')).join('|');
  const draw = () => {
    if (!host.isConnected) return;
    const s = sig();
    if (s === last) return;   // nothing changed: leave the live rows (and any tap in flight) alone
    last = s;
    /* THE LEAD ROW IS NAMED, NOT COUNTED. The card treatment used to be .perm-row:first-child, which made the
       look of the top permission depend on array order: reorder permList() and the card silently lands on a
       different permission. The renderer now says which row is the lead one, and the stylesheet styles that
       name. tools/checks/positional-rules.mjs refuses the positional form and allows this one by name. */
    host.innerHTML = permList().map((p, i) => {
      const s = p.state(); const [b, c] = BADGE()[s] || BADGE().off;
      // The system page for a permission is reachable from every row that has one, not only from a row that is
      // already blocked: a permission the app has never been asked for is exactly when the user needs to see
      // where it lives. The Allow / Retry button asks; the Open settings button goes to the phone's own page.
      // These two attributes are namespaced on purpose. `data-ps` was already taken by the page-wallpaper
      // seconds buttons in Settings, which bind every [data-ps] on the screen and overwrote the permission
      // handler with the wallpaper one: the Open settings button was drawn, wired, and dead (found by
      // clicking it through a simulated shell bridge, 2026-12-08).
      const canOpen = p.canSettings === true;
      /* No Allow on a row that has nothing to call: the sentence below it says what is true instead. */
      const ask = s === 'on' || s === 'always' || s === 'na' || p.canAsk === false ? '' : `<button class="cta small" data-perms-ask="${p.id}">${s === 'denied' ? t('Retry') : t('Allow')}</button>`;
      const cannot = p.canAsk === false && s !== 'on' && s !== 'always' ? `<p class="small perm-hint">${t('This build of CORTEX cannot ask for this permission.')}</p>` : '';
      const open = canOpen ? `<button class="ghost small" data-perms-open="${p.id}">${t('Open settings')}</button>` : '';
      const btn = ask + (open ? ' ' + open : '');
      return `<div class="perm-row${i === 0 ? ' lead' : ''}"><div class="perm-t"><b>${p.label}</b><span class="perm-b ${c}">${b}</span></div><p class="muted small">${p.why}</p>${s === 'denied' ? `<p class="small perm-hint">${p.hint}</p>` : ''}${s !== 'denied' && p.said && p.said() ? `<p class="small perm-hint">${p.said()}</p>` : ''}${cannot}${btn}</div>`;
    }).join('');
    host.querySelectorAll('[data-perms-ask]').forEach(b => b.onclick = async () => {
      const p = permList().find(x => x.id === b.dataset.permsAsk); if (!p) return;
      await p.ask(); setTimeout(flush, 400); setTimeout(flush, 2500);
    });
    host.querySelectorAll('[data-perms-open]').forEach(b => b.onclick = () => { const p = permList().find(x => x.id === b.dataset.permsOpen); if (p) p.settings(); setTimeout(flush, 1500); });
  };
  const flush = () => {           // redraw a beat later, so a click that follows the finger still lands
    if (down) { queued = true; return; }
    clearTimeout(settle);
    settle = setTimeout(() => { if (!down) draw(); }, 150);
  };
  const press = () => {
    down = true; clearTimeout(settle);
    clearTimeout(stuck); stuck = setTimeout(() => { down = false; if (queued) { queued = false; flush(); } }, 4000);
  };
  const release = () => { down = false; clearTimeout(stuck); if (queued) { queued = false; flush(); } };
  host.addEventListener('pointerdown', press, true);
  host.addEventListener('mousedown', press, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('mouseup', release, true);
  draw();
  const re = () => {
    if (host.isConnected) flush();
    else {
      document.removeEventListener('visibilitychange', re);
      window.removeEventListener('focus', re);
      window.removeEventListener('cortex-permissions-changed', re);
    }
  };
  document.addEventListener('visibilitychange', re); window.addEventListener('focus', re);
  // Android's modal can finish without changing JS visibility or focus. This event carries no state:
  // re-read the native permission just as on focus, and keep the old path for browsers and older APKs.
  window.addEventListener('cortex-permissions-changed', re);
  return draw;
}

/* Ask for one permission from wherever it is needed: a feature opening, a retry tap, first run.
   Returns the state after the ask so the caller can tell "granted" from "denied for good" - only the
   latter earns a line pointing at App info. */
export async function ensurePerm(id) {
  const p = permList().find((x) => x.id === id);
  if (!p) return 'unknown';
  const before = p.state();
  if (before === 'on' || before === 'always' || before === 'na') return before;
  if (before === 'denied') return 'denied';
  if (p.canAsk === false) return before;
  try { await p.ask(); } catch {}
  return p.state();
}
