import { t } from './i18n.js';
import { iconTile } from './icons.js';
import { isDesktop } from './ui.js';
import { openApp, listWindows, focusWindow, closeWindow, closeAllWindows, cycleWindows, closeFocused } from './windows.js';
import { searchAll } from './registry.js';
import { hasNative, nativeApps, nativeTile, wireNative, filterNative, launchNative } from './native.js';

/* THE POSITION ON THE KEYBOARD, NOT THE LETTER THE LAYOUT PRODUCES. Every shortcut below was matched on
   e.key.toLowerCase(), so on an Arabic keyboard Ctrl+K arrives as Ctrl+ن and Alt+W as Alt+ص and NOT ONE of them
   fires - the start menu, the window close and the window cycle, on the launcher's own front door. Measured
   2026-12-28. e.code is the physical key and is the same under every layout; e.key stays as the fallback for a
   WebView that reports no code. */
const phys = (e) => {
  const c = String(e.code || '');
  const m = /^Key([A-Z])$/.exec(c), d = /^Digit([0-9])$/.exec(c);
  if (m) return m[1].toLowerCase();
  if (d) return d[1];
  return String(e.key || '').toLowerCase();
};

function el(id, cls) {
  let n = document.getElementById(id);
  if (!n) { n = document.createElement('div'); n.id = id; n.className = cls; n.hidden = true; document.getElementById('root').appendChild(n); }
  return n;
}

export function initShell() {
  const start = el('start-menu', 'glass');
  const sw = el('switcher', 'glass-wrap');
  const closeAll = () => { start.hidden = true; sw.hidden = true; };

  function drawStart() {
    const { APPS } = window.__omni;
    const ids = Object.keys(APPS).filter(id => id !== 'home');
    start.innerHTML = `
      <input id="sm-q" placeholder="${t('Search apps, worlds, files, or type a cortex:// address')}" autocomplete="off">
      <div class="sm-grid" id="sm-grid">${ids.map(id => `<button class="app-icon" data-app="${id}">${iconTile(id)}<span class="ai-name">${t(APPS[id].nameKey)}</span></button>`).join('')}</div>
      ${hasNative() ? `<h3 class="os-sec">${t('Phone apps')}</h3><div class="sm-grid" id="sm-native">${nativeApps().map(nativeTile).join('')}</div>` : ''}
      <div class="sm-foot"><span class="muted small">${t('CORTEX is a web OS that runs in your browser, not a native operating system.')}</span>
        <span class="sm-actions"><button class="ghost small" id="sm-home">${t('Home screen')}</button><button class="ghost small" id="sm-reload">${t('Restart')}</button></span></div>`;
    wireNative(start, null);
    start.querySelectorAll('[data-app]').forEach(b => b.onclick = () => { closeAll(); openApp(b.dataset.app); });
    start.querySelectorAll('.app-icon.native').forEach(b => b.addEventListener('click', () => closeAll()));
    start.querySelector('#sm-home').onclick = () => { closeAll(); closeAllWindows(); document.getElementById('tb-home').click(); };
    start.querySelector('#sm-reload').onclick = () => location.reload();
    const q = start.querySelector('#sm-q');
    q.oninput = () => {
      const v = q.value.trim();
      const grid = start.querySelector('#sm-grid');
      if (!v) { drawStart(); start.querySelector('#sm-q').focus(); return; }
      const r = searchAll(v);
      const nat = start.querySelector('#sm-native'); if (nat) nat.hidden = true;
      const na = filterNative(v);
      grid.innerHTML = na.map(a => `<button class="sr block" data-pkg2="${a.pkg}"><b></b><span class="sr-type">${t('Phone app')}</span></button>`).join('') + (r.length ? r.slice(0, 12).map((x, i) => `<button class="sr block" data-i="${i}"><span>${x.icon}</span><b>${x.title}</b></button>`).join('') : (na.length ? '' : `<p class="muted">${t('No results.')}</p>`));
      grid.querySelectorAll('[data-pkg2]').forEach((b, i) => { b.querySelector('b').textContent = na[i].label; b.onclick = () => { closeAll(); launchNative(na[i].pkg); }; });
      grid.className = 'sm-list';
      grid.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const x = r[+b.dataset.i]; closeAll(); if (x.type === 'app') openApp(x.id); else if (x.address) window.__omni.openAddress(x.address); });
    };
    q.onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      const v = q.value.trim();
      if (v.startsWith('cortex://')) { closeAll(); window.__omni.openAddress(v); return; }
      const first = start.querySelector('[data-i]'); if (first) first.click();
    };
  }
  function toggleStart() {
    sw.hidden = true;
    if (start.hidden) { drawStart(); start.hidden = false; } else start.hidden = true;
  }
  document.addEventListener('omni:start', toggleStart);

  function drawSwitcher() {
    const list = listWindows();
    sw.innerHTML = `<div class="sw-head"><b>${t('Open apps')}</b><button class="ghost small" id="sw-clear">${t('Close all')}</button></div>
      <div class="sw-cards">${list.length ? list.map(w => `<div class="sw-card glass" data-id="${w.id}">
        ${iconTile(w.appId)}<b>${t(w.titleKey)}</b><button class="sw-x" data-x="${w.id}" aria-label="${t('Close')}">✕</button></div>`).join('')
        : `<p class="muted">${t('No apps are open.')}</p>`}</div>`;
    sw.querySelectorAll('.sw-card').forEach(c => c.onclick = (e) => {
      if (e.target.closest('[data-x]')) return;
      sw.hidden = true; focusWindow(c.dataset.id);
    });
    sw.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { closeWindow(b.dataset.x); drawSwitcher(); });
    sw.querySelector('#sw-clear').onclick = () => { closeAllWindows(); sw.hidden = true; };
  }
  document.getElementById('tb-switch').onclick = () => { start.hidden = true; if (sw.hidden) { drawSwitcher(); sw.hidden = false; } else sw.hidden = true; };
  sw.addEventListener('click', (e) => { if (e.target === sw) sw.hidden = true; });

  // keyboard (desktop): Ctrl/Cmd+K start, Alt+W close window, Alt+Q next window, Esc closes panels
  window.addEventListener('keydown', (e) => {
    const k = phys(e);
    if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); toggleStart(); return; }
    if (e.key === 'Escape') { closeAll(); return; }
    if (e.altKey && k === 'w') { e.preventDefault(); closeFocused(); }
    if (e.altKey && k === 'q') { e.preventDefault(); cycleWindows(); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!start.hidden && !e.target.closest('#start-menu') && !e.target.closest('#start-btn')) start.hidden = true;
  }, true);
}

// Launcher behaviour: when running as an installed/wrapped app (Android WebView,
// standalone or fullscreen PWA), hide browser-style chrome and keep Back inside
// the app: Back closes panels, then the top window, and never leaves the home screen.
export function initLauncher() {
  const ua = navigator.userAgent || '';
  const mm = (q) => window.matchMedia && window.matchMedia(q).matches;
  const launcher = /; wv\)/.test(ua) || /Version\/[\d.]+ Chrome/.test(ua) && /Android/.test(ua) && /wv/.test(ua) ||
    mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || new URL(location.href).searchParams.has('launcher');
  if (!launcher) return;
  document.body.classList.add('launcher');
  try { if (window.OmniNative && window.OmniNative.setImmersive) window.OmniNative.setImmersive(true); } catch {}
  const guard = () => { try { history.pushState({ omniGuard: 1 }, ''); } catch {} };
  try { history.replaceState({ omniBase: 1 }, ''); } catch {}
  guard(); guard();
  /* Back does one thing at a time: close what is open, then the top window, and at the home screen
     stay. This used to run only from popstate, which needed the shell to call goBack() first - and the
     shell decides that from WebView.canGoBack(), which does not count the entries this page pushes.
     Measured on the emulator: the page held three entries and canGoBack() was false, so the shell
     never walked and Back closed nothing. So the same step is exposed for the shell to call directly,
     and it answers with what it did instead of leaving the shell to guess from a history length. */
  const backOne = () => {
    const start = document.getElementById('start-menu'), sw = document.getElementById('switcher');
    const lm = document.getElementById('lang-modal'), np = document.getElementById('notif-panel');
    const sh = document.getElementById('shade');
    if (sh && sh.classList.contains('open')) { document.getElementById('sh-close').click(); return 'shade'; }
    if (lm && !lm.hidden) { lm.hidden = true; return 'language'; }
    if (np && !np.hidden) { np.hidden = true; return 'notifications'; }
    if (start && !start.hidden) { start.hidden = true; return 'start-menu'; }
    if (sw && !sw.hidden) { sw.hidden = true; return 'switcher'; }
    if (listWindows().length) { closeFocused(); return 'window'; }
    return 'home';
  };
  window.__omniBack = () => {
    const did = backOne();
    if (did === 'home') guard();
    console.log('back page=' + did);
    return did !== 'home';
  };
  window.addEventListener('popstate', () => { backOne(); guard(); });
}
