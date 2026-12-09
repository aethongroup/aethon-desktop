import { t, currentLang } from './i18n.js';
import { store } from './store.js';
import { notifList } from './notifs.js';
// Lock screen: real clock, date, battery, unread count. Swipe up (or tap Unlock) to enter.
// Off by default everywhere, phone included, and never on a deep link. Settings has the switch.
// Off unless he turns it on. On 6 December he said the system should open by itself, without him
// pressing anything, and that it opens on the desktop directly - no lock screen, no tap. A lock screen
// once per launch contradicts that, so the default is off and the switch in Settings is how it comes
// back. The screen itself is kept, with its two console lines, so nothing is lost if he wants it again.
export function lockEnabled() { const v = store.get('lockScreen', null); return v === null ? false : !!v; }
export function showLock(force) {
  if (document.getElementById('lockscreen')) return;
  if (!force) { if (!lockEnabled() || location.hash.length > 2 || document.body.dataset.ui === 'desktop' || document.body.classList.contains('tv') || sessionStorage.getItem('omni.unlocked')) return; }
  const L = (() => { try { return [currentLang()]; } catch { return []; } })();
  const el = document.createElement('div'); el.id = 'lockscreen';
  el.innerHTML = `<div class="lk-top"><span class="lk-bat"></span></div><div class="lk-mid"><div class="lk-time"></div><div class="lk-date"></div><div class="lk-n"></div></div><div class="lk-hint"><span class="lk-bar"></span><p>${t('Swipe up to unlock')}</p><button class="lk-btn" type="button">${t('Unlock')}</button></div>`;
  let bat = null;
  const paint = () => {
    const n = new Date();
    el.querySelector('.lk-time').textContent = n.toLocaleTimeString(L, { hour: '2-digit', minute: '2-digit', hour12: false });
    el.querySelector('.lk-date').textContent = n.toLocaleDateString(L, { weekday: 'long', day: 'numeric', month: 'long' });
    const u = notifList().filter(x => !x.read).length;
    el.querySelector('.lk-n').textContent = u ? `🔔 ${u}` : '';
    el.querySelector('.lk-bat').textContent = bat ? Math.round(bat.level * 100) + '%' + (bat.charging ? ' ⚡' : '') : '';
  };
  try { navigator.getBattery && navigator.getBattery().then(b => { bat = b; paint(); }).catch(() => {}); } catch {}
  paint(); const iv = setInterval(paint, 5000);
  let y0 = null, dy = 0;
  const unlock = () => { clearInterval(iv); sessionStorage.setItem('omni.unlocked', '1'); console.log('lock dismissed'); el.style.transition = 'transform .3s ease, opacity .3s'; el.style.transform = 'translateY(-100%)'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); };
  el.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; });
  el.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.min(0, e.clientY - y0); el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; if (dy < -90) unlock(); else { el.style.transition = 'transform .25s'; el.style.transform = ''; } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.querySelector('.lk-btn').onclick = unlock;
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') unlock(); });
  document.body.appendChild(el); el.querySelector('.lk-btn').focus({ preventScroll: true });
  // Said out loud, because the app's own lock screen and the device's keyguard look alike in a
  // screenshot: a clock, a date, a battery, "swipe up". A gate that has to tell them apart should not
  // be guessing from pixels, and the wrapper already forwards every console line into logcat.
  console.log('lock shown');
}
window.__omniLock = () => { sessionStorage.removeItem('omni.unlocked'); showLock(true); };
