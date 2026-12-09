import { t } from './i18n.js';

/* One-time first-open screen for CORTEX itself, once per device.
   The flag is written before anything is drawn, so an update can never show it twice. */
const KEY = 'omni.welcome';

export function showWelcome() {
  return; /* OFF (2026-12-07): the first-run dialog was a second screen in a row after the opening
             screen, which the user ruled out. Delete this line to bring it back. */
  try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch (e) { /* storage off: show once this session */ }
  const el = document.createElement('div');
  el.className = 'welcome';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'CORTEX');
  el.innerHTML = '<div class="wl-in">'
    + '<span class="wl-mark"><img src="/icon-512.png" alt=""></span>'
    + '<b class="wl-name">CORTEX</b>'
    + '<span class="wl-rule"></span>'
    + '<p class="wl-line">' + t('This screen is yours. Everything you open stays on this device.') + '</p>'
    + '<button class="wl-go" type="button">' + t('Step in') + '</button>'
    + '<span class="wl-by"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span>'
    + '</div>';
  document.body.appendChild(el);
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    clearTimeout(tm);
    document.removeEventListener('keydown', onKey, true);
    el.classList.add('out');
    setTimeout(() => el.remove(), 380);
  };
  const onKey = (e) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') close(); };
  el.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  const tm = setTimeout(close, 12000);
}
