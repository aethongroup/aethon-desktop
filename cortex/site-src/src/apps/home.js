import { t, currentLang } from '../i18n.js';
import { store } from '../store.js';
import { launchUpdateMarkup, wireLaunchUpdate } from '../update-launch.js';
import { recentWorlds, searchAll, worldName } from '../registry.js';
import { openApp, closeAllWindows } from '../windows.js';
import { renderTvHome } from './tvhome.js';
import { getPins, siteTile } from '../sitepins.js';
import { applyPager } from '../pager.js';
import { iconTile, mark, glyph } from '../icons.js';
/* The sign-in entry point is the shared one. This file used to import a local PKCE start; that copy
   is gone, so the button calls the shared module on datumhq and nothing here knows a client id, a
   redirect_uri or a verifier key. */
const startDatumSignIn = () => {
  const go = () => { if (window.DATUM_OAUTH) window.DATUM_OAUTH.start(location.pathname + location.search + location.hash); };
  if (window.DATUM_OAUTH) return go();
  const s = document.createElement('script');
  s.src = 'https://datumhq.pages.dev/datum-oauth.v1.js?v=72ad38ca';
  s.onload = go;
  document.head.appendChild(s);
};
import { hasNative, nativeApps, nativeTile, wireNative, filterNative, launchNative, pinned, setPinned, sheet } from '../native.js';
import { wireIconMove, DEFAULT_DOCK } from '../iconmove.js';
import { hiddenApps } from '../iconmenu.js';

// Home: global search, favorite apps, recent worlds, 3D shortcut.
// Home search bar: set the store key 'homeSearch' to false (or change this default) to remove it.
const SHOW_SEARCH = () => store.get('homeSearch', true) !== false;
// Installed from the Store and not opened yet: the tile carries a gold dot.
const isNewApp = (id) => (store.get('newApps', []) || []).includes(id);
export function renderHome(screen, keep) {
  if (!keep) closeAllWindows();
  const kept = keep ? [...screen.querySelectorAll(':scope > .window')] : [];
  kept.forEach(w => w.remove());
  if (document.body.dataset.ui === 'tv') return renderTvHome(screen);
  const { APPS } = window.__omni;
  const favs = store.get('favApps', ['browser', 'world', 'files', 'creator', 'marketplace', 'identity', 'store'].filter(id => APPS[id]));
  const recents = recentWorlds();
  const layout = store.get('appsLayout', 'all');
  const user = store.get('identity', null);
  const allIds = Object.keys(APPS).filter(id => id !== 'home');
  const pins0 = getPins();
  // Saved arrangement: iconOrder tokens (app ids and site:<url>) first, then anything new.
  const order = store.get('iconOrder', []);
  const pinToks = pins0.map(p => 'site:' + p.url);
  const seen = new Set(); const merged = [];
  for (const tok of order) if ((allIds.includes(tok) || pinToks.includes(tok)) && !seen.has(tok)) { seen.add(tok); merged.push(tok); }
  for (const id of allIds) if (!seen.has(id)) { seen.add(id); merged.push(id); }
  for (const tok of pinToks) if (!seen.has(tok)) { seen.add(tok); merged.push(tok); }
  // Dock: saved dockItems tokens, or the four system shortcuts. A docked icon lives only in the dock.
  const SYS_NAMES = { phone: 'Phone', web: 'Web browser', msg: 'Messages', camera: 'Camera' };
  const dockToks = (store.get('dockItems', null) || DEFAULT_DOCK).filter(tok => {
    if (tok.startsWith('sys:')) return !!SYS_NAMES[tok.slice(4)];
    if (tok.startsWith('site:')) return pinToks.includes(tok);
    return !!APPS[tok];
  });
  const inDock = new Set(dockToks);
  const hidden = new Set(hiddenApps());
  const grid = merged.filter(x => !x.startsWith('site:') && !inDock.has(x) && !hidden.has(x));
  const dockHtml = dockToks.filter(tok => !tok.startsWith('site:')).map(tok => {
    if (tok.startsWith('sys:')) { const id = tok.slice(4); const n = SYS_NAMES[id]; return `<button class="app-icon dock-icon" data-sys="${id}" aria-label="${t(n)}" title="${t(n)}">${iconTile(id, 'dock')}</button>`; }
    return `<button class="app-icon dock-icon" data-app="${tok}" aria-label="${t(APPS[tok].nameKey)}" title="${t(APPS[tok].nameKey)}">${iconTile(tok, 'dock')}</button>`;
  }).join('');
  const d = new Date();
  const timeStr = timeHtml(d);
  const dateStr = d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
  /* the shared account control is a live node, not markup: hold it across this re-render */
  const keepAcct = document.getElementById('datumAccountBtn');
  if (keepAcct) { try { keepAcct.remove(); } catch (e) {} }
  screen.innerHTML = `
  <div class="home os">
    <div class="os-orbs"></div>
    ${SHOW_SEARCH() ? `<div class="home-search os-search">
      <input id="hs-input" placeholder="${t('Search apps, worlds, files, or type a cortex:// address')}" autocomplete="off">
      <div class="hs-btns"><button class="hs-b" id="hs-apps" title="${t('All apps')}">⊞</button><button class="hs-b" id="hs-notif" title="${t('Notifications')}">${mark('bell')}</button><button class="hs-b" id="hs-lang" title="${t('Language')}"><b class="lang-glyph">A<small>文</small></b></button></div>
      <div id="hs-results" hidden></div>
    </div>
    <div class="hs-account-row"><span class="hs-account" data-datum-account></span></div>` : ''}
    ${launchUpdateMarkup()}
    <div class="app-grid os-grid">
      ${grid.map(id => `<button class="app-icon" data-app="${id}">
        ${iconTile(id)}${isNewApp(id) ? '<i class="ai-new" aria-hidden="true"></i>' : ''}<span class="ai-name">${(() => { const sk = APPS[id].shortKey; if (!sk) return t(APPS[id].nameKey); const short = t(sk);
  // English is the source, so its short label IS the key; in another language an untranslated short
  // label comes back as the English key, and then the full translated name is the honest fallback.
  return (short && (short !== sk || /^en\b/i.test(document.documentElement.lang || 'en'))) ? short : t(APPS[id].nameKey); })()}</span>
      </button>`).join('')}
    </div>
    ${hasNative() ? `<h3 class="os-sec">${t('My apps')}</h3>
      <div class="app-grid os-grid" id="home-pins">${pinned().map(p => nativeApps().find(a => a.pkg === p)).filter(Boolean).map(nativeTile).join('') || `<p class="muted small pins-empty">${t('Long-press a phone app and choose Add to home. Then hold it and drag to reorder.')}</p>`}</div>
      ${layout === 'all' ? `<h3 class="os-sec">${t('Phone apps')}</h3>
      <div class="app-grid os-grid" id="home-native">${nativeApps().map(nativeTile).join('')}</div>` : ''}`
      : ''}
    ${recents.length ? `<div class="world-row os-worlds" id="home-recents">${recents.slice(0, 4).map(w => `
      <button class="world-card" data-address="${w.address}">
        <span class="wc-kind">${kindIcon(w.kind)}</span><b>${worldName(w)}</b>
        ${w.demo ? `<span class="badge demo">${t('DEMO')}</span>` : `<span class="badge local">${t('LOCAL')}</span>`}
      </button>`).join('')}</div>` : ''}
    <div class="os-dock sys-dock">
      ${dockHtml}
    </div>
    <div class="os-legal"><span data-datum-legal="cortex"></span></div>
  </div>`;
  // Docked site pins keep their place in the strip: rebuild it in saved order.
  const dockEl = screen.querySelector('.os-dock');
  if (dockEl && dockToks.some(tok => tok.startsWith('site:'))) {
    dockEl.textContent = '';
    dockToks.forEach(tok => {
      if (tok.startsWith('site:')) { const p = pins0.find(x => 'site:' + x.url === tok); if (p) { const el = siteTile(p, true); el.classList.add('dock-icon'); dockEl.appendChild(el); } return; }
      if (tok.startsWith('sys:')) { const id = tok.slice(4); const n = SYS_NAMES[id]; dockEl.insertAdjacentHTML('beforeend', `<button class="app-icon dock-icon" data-sys="${id}" aria-label="${t(n)}" title="${t(n)}">${iconTile(id, 'dock')}</button>`); return; }
      dockEl.insertAdjacentHTML('beforeend', `<button class="app-icon dock-icon" data-app="${tok}" aria-label="${t(APPS[tok].nameKey)}" title="${t(APPS[tok].nameKey)}">${iconTile(tok, 'dock')}</button>`);
    });
  }
  wireNative(screen, null, { custom: '#home-pins' });
  wirePins(screen.querySelector('#home-pins'));
  const onPins = () => { if (!screen.querySelector('#home-pins')) return document.removeEventListener('omni:pins', onPins); renderHome(screen); };
  document.addEventListener('omni:pins', onPins);

  screen.querySelectorAll('[data-app]').forEach(b => {
    b.onclick = () => b.dataset.app === '__all' ? openApp('about', { params: { view: 'apps' } }) : openApp(b.dataset.app);
  });
  screen.querySelectorAll('[data-address]').forEach(b => {
    b.onclick = () => window.__omni.openAddress(b.dataset.address);
  });

  { // The account control: adopted into the search row, or drawn by CORTEX when the shared script is absent.
    // His rule is that nothing sits above the search box, so the control lives in the search row itself, and
    // it has to exist whether or not https://datumhq.pages.dev/datum-account.js loads: the shared script
    // owns the control, and when it is missing the slot used to stay empty, so the CSS that styles
    // .datum-account-btn had nothing to style and the sign-in entry vanished.
    /* The DATUM account control mounts itself at DOMContentLoaded, before this screen exists, so it
       lands wherever it can. Adopt it into the status strip the first time both are there, and strip
       the pinned-pill styles it uses when it has no host. */
    try {
      let tries = 0;
      const adopt = () => {
        // The slot is this render's own span inside the search row: it is recreated with every render, so
        // the control is adopted (or drawn) after each one, and no header slot is left behind in index.html to mount into
        // rather than moved into a subtree that the next render replaces.
        /* THE HEADER, NOT THE SEARCH ROW. The control used to be adopted into a slot beside the search field,
           which left it floating 14px under the panel, belonging to no container - a control with no place reads
           as one that got pushed out of something. The header already carries the screen's actions, so the
           account control joins them. */
        const host = document.getElementById('topbar') || document.querySelector('.home.os .hs-account');
        const btn = document.getElementById('datumAccountBtn') || keepAcct;
        if (host && btn && btn.parentElement !== host) {
          btn.style.position = ''; btn.style.top = ''; btn.style.insetInlineEnd = ''; btn.style.zIndex = '';
          btn.style.background = ''; btn.style.color = ''; btn.style.backdropFilter = '';
          host.appendChild(btn);
          /* The shared script's control opens the DATUM account panel, which sends people to
             datumhq to sign in. CORTEX signs in with its own PKCE flow now, so the control keeps
             its label and its look and starts this flow instead. */
          btn.onclick = (ev) => { ev.preventDefault(); startDatumSignIn(); };
          // The label is the shared script's business: it localises itself now, so this page only
          // adopts the control into the status strip and never touches its text.
        }
        if (!(host && btn) && ++tries < 40) setTimeout(adopt, 250);
      };
      adopt();
    } catch (e) {}
    const ownControl = () => {
      const host = document.getElementById('topbar') || document.querySelector('.home.os .hs-account');
      if (!host || host.querySelector('.datum-account-btn')) return;
      const b = document.createElement('button');
      b.className = 'datum-account-btn';
      b.type = 'button';
      b.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="lbl">' + t('Sign in') + '</span>';
      b.onclick = () => { startDatumSignIn(); };
      host.appendChild(b);
    };
    setTimeout(ownControl, 1200);
    setTimeout(ownControl, 3500);
  }
  // The opening screen's update card, when a launch check found one: wired here so a re-render of the
  // home keeps its buttons working rather than leaving a dead card behind.
  wireLaunchUpdate(screen);
  // The placeholder has to fit the box in every language: Arabic needs 416px for the full sentence
  // and a phone gives the field 110-162px, which cut it to "البحث في التطبيقات أو ال...". Measure the
  // real text in the field's own font and step down to the short word when it will not fit.
  /* The legal row comes from the shared DATUM script (one label in the active language). If that
     script is blocked or late, the slot would render empty on the first screen he sees, so fill it
     with the same two links after a beat. */
  const fillLegal = () => {
    // The shared script fills the slot once, when it runs; an SPA re-render brings the slot back
    // empty. Ask it to fill again after every render, then fall back to our own links if it is
    // absent or slow, so the legal row is never missing from the first screen he opens.
    try { if (window.DatumAccount && typeof window.DatumAccount.legalRow === 'function') window.DatumAccount.legalRow(); } catch (e) {}
    document.querySelectorAll('[data-datum-legal]').forEach((slot) => {
      if (slot.childElementCount || (slot.textContent || '').trim()) return;
      slot.innerHTML = `<a href="https://datum-legal.pages.dev/cortex/privacy" target="_blank" rel="noopener noreferrer">${t('Privacy')}</a>` +
        `<span class="os-legal-sep" aria-hidden="true">·</span>` +
        `<a href="https://datum-legal.pages.dev/cortex/terms" target="_blank" rel="noopener noreferrer">${t('Terms')}</a>`;
    });
  };
  fillLegal(); setTimeout(fillLegal, 1500); setTimeout(fillLegal, 4000);
  const fitPlaceholder = () => {
    const el = screen.querySelector('#hs-input');
    if (!el || !el.isConnected) return;
    const long = t('Search apps, worlds, files, or type a cortex:// address');
    const short = t('Search');
    let room = 0, ctx = null;
    try {
      const cs = getComputedStyle(el);
      room = el.clientWidth - parseFloat(cs.paddingInlineStart || cs.paddingLeft || 0) - parseFloat(cs.paddingInlineEnd || cs.paddingRight || 0) - 4;
      ctx = document.createElement('canvas').getContext('2d');
      ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    } catch { return; }
    if (!ctx || room <= 0) return;
    const fits = (s) => ctx.measureText(s).width <= room;
    el.placeholder = fits(long) ? long : short;
  };
  fitPlaceholder();
  { let rz = null; const onRz = () => { clearTimeout(rz); rz = setTimeout(fitPlaceholder, 120); };
    window.addEventListener('resize', onRz);
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!screen.querySelector('#hs-input')) ro.disconnect(); else fitPlaceholder(); }); const box = screen.querySelector('.home-search'); if (box) ro.observe(box); } }

  const input = screen.querySelector('#hs-input') || document.createElement('input');
  const results = screen.querySelector('#hs-results') || document.createElement('div');
  input.oninput = () => {
    const q = input.value;
    const r = searchAll(q);
    const na = filterNative(q);
    if (!q.trim()) { results.hidden = true; return; }
    results.hidden = false;
    results.innerHTML = na.map(a => `<button class="sr native-sr" data-pkg2="${a.pkg}"><span class="nt-mini"></span><b></b><span class="sr-type">${t('Phone app')}</span></button>`).join('') + (r.length ? r.map((x, i) => `
      <button class="sr" data-i="${i}"><span>${glyph(x.icon) || x.icon}</span><b>${x.title}</b>
      <span class="sr-type">${t(typeName(x.type))}</span></button>`).join('')
      : (na.length ? '' : `<div class="sr none">${t('No results.')}</div>`));
    results.querySelectorAll('[data-pkg2]').forEach((b, i) => { const a = na[i]; b.querySelector('b').textContent = a.label; b.onclick = () => launchNative(a.pkg); });
    results.querySelectorAll('.sr[data-i]').forEach(b => {
      b.onclick = () => openResult(r[+b.dataset.i]);
    });
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      const r = searchAll(input.value);
      if (input.value.trim().startsWith('cortex://')) { window.__omni.openAddress(input.value.trim()); return; }
      if (r.length) openResult(r[0]);
    }
  };
  const g0 = screen.querySelector('.home.os .os-grid');
  if (g0) { // arrange grid + site pins by the saved order
    const byTok = new Map();
    g0.querySelectorAll('.app-icon[data-app]').forEach(b => byTok.set(b.dataset.app, b));
    pins0.forEach(p => byTok.set('site:' + p.url, siteTile(p)));
    merged.forEach(tok => { if (inDock.has(tok)) return; const n = byTok.get(tok); if (n) g0.appendChild(n); });
  }
  const onSites = () => {
    const h = screen.querySelector('.home.os');
    if (!h) return document.removeEventListener('omni:sitepins', onSites);
    if (h.classList.contains('pg-mode')) return;
    const g = h.querySelector('.os-grid'); if (!g) return;
    g.querySelectorAll('.site-pin').forEach(x => x.remove()); getPins().forEach(p => { if (!inDock.has('site:' + p.url)) g.appendChild(siteTile(p)); });
  };
  document.addEventListener('omni:sitepins', onSites);
  screen.querySelectorAll('[data-sys]').forEach(b => b.onclick = () => openSys(b.dataset.sys));
  const hb = (id, f) => { const e = screen.querySelector(id); if (e) e.onclick = f; };
  hb('#hs-apps', () => document.dispatchEvent(new CustomEvent('omni:start')));
  hb('#hs-notif', () => document.getElementById('tb-notif').click());
  hb('#hs-lang', () => { document.getElementById('lang-modal').hidden = false; });
  applyPager(screen);
  wireIconMove(screen);
  /* The dock is chrome, not content, and it was being rendered inside .home.os - which is the scroll box.
     A scroll box clips what hangs below it, so at 390 wide the four dock icons sat past the clip line and
     never painted: the dock was a bare glass arc over the last row of labels, cut off by the screen edge.
     It belongs in the strip #screen leaves at the bottom, as a child of #root, where nothing scrolls over
     it. Moved after the wiring so pager and icon drag keep the same element. */
  const dockNode = screen.querySelector('.home.os .os-dock');
  const rootNode = document.getElementById('root');
  if (dockNode && rootNode) {
    rootNode.querySelectorAll(':scope > .os-dock').forEach(n => n.remove());
    rootNode.appendChild(dockNode);
  }
  const onLayout = () => { if (!screen.querySelector('.home.os')) return document.removeEventListener('omni:iconlayout', onLayout); renderHome(screen); };
  document.addEventListener('omni:iconlayout', onLayout);
  kept.forEach(w => screen.appendChild(w));
}

// Phone basics. APK: OmniNative.openSystemApp(kind) with kind phone|browser|messages|camera. Web: tel:, sms:, camera picker, new browser tab.
const SYS_KIND = { phone: 'phone', web: 'browser', msg: 'messages', camera: 'camera' };
function openSys(id) {
  /* Which path this tile took, said out loud. The gate tapped the Camera tile and the wrapper logged
     nothing at all - no ask, no grant, no file chooser - so the run could not tell a tile that never
     ran from one that ran and was swallowed. The wrapper has no openSystemApp, so on the phone this
     falls through to the page's own file input; the line below says whether that is what happened. */
  let bridge = 'no';
  try { const n = window.OmniNative; if (n && typeof n.openSystemApp === 'function') { bridge = 'yes'; if (n.openSystemApp(SYS_KIND[id]) !== false) { console.log('sys open=' + id + ' bridge=yes'); return; } } } catch (e) { console.log('sys open=' + id + ' bridge=threw'); }
  console.log('sys open=' + id + ' bridge=' + bridge + ' path=page');
  const link = (u) => { const a = document.createElement('a'); a.href = u; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); };
  if (id === 'phone') link('tel:');
  else if (id === 'msg') link('sms:');
  else if (id === 'web') window.open('https://www.google.com/', '_blank', 'noopener');
  else if (id === 'camera') { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.style.display = 'none'; document.body.appendChild(i); i.onchange = () => i.remove(); i.click(); }
}

export function openResult(x) {
  if (x.type === 'app') openApp(x.id);
  else if (x.type === 'file' && x.id) openApp('files', { params: { file: x.id } });
  else if (x.address) window.__omni.openAddress(x.address);
}

function typeName(ty) {
  return { app: 'App', world: 'World', file: 'File', address: 'Address', site: 'Website', web: 'Search the web' }[ty] || ty;
}
export function kindIcon(kind) {
  return mark({ community: 'campus', education: 'campus', commerce: 'gallery', entertainment: 'stage', science: 'lab' }[kind] || 'site');
}

function loc() { try { return [currentLang()]; } catch { return []; } }

// Pinned phone apps: tap = open, hold = lift (then drag to reorder, or release for the menu).
function wirePins(grid) {
  if (!grid) return;
  grid.querySelectorAll('.app-icon.native').forEach(b => {
    const pkg = b.dataset.pkg;
    let timer = null, lifted = false, sx = 0, sy = 0, moved = false;
    const tiles = () => [...grid.querySelectorAll('.app-icon.native')];
    const block = (e) => { if (lifted) e.preventDefault(); };
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('pointerdown', (e) => {
      sx = e.clientX; sy = e.clientY; moved = false; lifted = false;
      timer = setTimeout(() => { lifted = true; b.classList.add('lifted'); try { navigator.vibrate && navigator.vibrate(15); } catch {} try { b.setPointerCapture(e.pointerId); } catch {} }, 380);
    });
    b.addEventListener('pointermove', (e) => {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!lifted) { if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(timer); return; }
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      b.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`;
      b.style.pointerEvents = 'none';
      const under = document.elementFromPoint(e.clientX, e.clientY);
      b.style.pointerEvents = '';
      const over = under && under.closest && under.closest('#home-pins .app-icon.native');
      if (over && over !== b) {
        const list = tiles(), i = list.indexOf(b), j = list.indexOf(over);
        const first = b.getBoundingClientRect();
        grid.insertBefore(b, j > i ? over.nextSibling : over);
        const now = b.getBoundingClientRect();
        sx += now.left - first.left; sy += now.top - first.top;
        b.style.transform = `translate(${e.clientX - sx}px, ${e.clientY - sy}px) scale(1.12)`;
      }
    });
    const finish = () => {
      clearTimeout(timer);
      if (!lifted) return;
      lifted = false; b.classList.remove('lifted'); b.style.transform = '';
      if (moved) setPinnedSilently(tiles().map(x => x.dataset.pkg));
      else sheet(nativeApps().find(a => a.pkg === pkg), b);
      b.__suppress = true; setTimeout(() => { b.__suppress = false; }, 50);
    };
    b.addEventListener('pointerup', finish); b.addEventListener('pointercancel', finish);
    b.addEventListener('touchmove', block, { passive: false });
    b.addEventListener('click', (e) => { if (b.__suppress) return; launchNative(pkg); });
  });
}
function setPinnedSilently(a) { try { localStorage.setItem('omni:pinned', JSON.stringify(a)); } catch {} }

function timeHtml(d) {
  try {
    const l = (loc()[0] || 'en') + '-u-nu-latn';
    const parts = new Intl.DateTimeFormat(l, { hour: '2-digit', minute: '2-digit' }).formatToParts(d);
    return parts.map(p => p.type === 'dayPeriod' ? `<small class="os-ap">${p.value}</small>` : p.value).join('').replace(/\s+(<small)/, '$1');
  } catch { return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
}
