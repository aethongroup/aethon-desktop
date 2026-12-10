import { mark, iconTile, glyph } from '../icons.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { resolveOmni, allWorlds, visitWorld, visitCount, slug, worldName } from '../registry.js';
import { directory, resolveWorld, resolveIdentity, visitWorldRemote, esc } from '../net.js';
import { kindIcon } from './home.js';
import { searchAll } from '../registry.js';
import { addPin, removePin, isPinned } from '../sitepins.js';
import { addHistory } from '../sites.js';

// Browser: one address bar for cortex:// documents and the classic web.
// cortex:// addresses resolve locally through the CORTEX protocol registry.
// https:// pages load in a frame when the site allows embedding; otherwise
// the browser says so honestly and offers to open the page externally.
/* The start page draws from the app registry, never from a list of ids it hopes are still there.
   It used to index a removed app out of a hardcoded row, so deleting that app threw and left the
   whole screen blank - a dead list is not a tile, it is a blank page. Preferred order first, then
   whatever else the registry carries, and every id checked against the registry before it is used. */
const START_ORDER = ['browser', 'world', 'files', 'creator', 'marketplace', 'identity', 'search', 'settings'];
export function startTiles(registry) {
  const apps = registry || (window.__omni && window.__omni.APPS) || {};
  const out = START_ORDER.filter(id => apps[id]);
  for (const id of Object.keys(apps)) {
    if (out.length >= 10) break;
    if (!out.includes(id) && !apps[id].applet) out.push(id);
  }
  return out;
}

export function renderBrowser(body, params = {}) {
  let current = params.address || 'cortex://home';
  let navFn = null;
  // v5.10: tabs with their own back/forward stacks, bookmarks, and a history list.
  const tabs = [{ cur: current, hist: [current], idx: 0 }]; let at = 0;
  const BM = () => { const a = store.get('bookmarks', []); return Array.isArray(a) ? a : []; };
  const isBm = (u) => BM().some(b => b.url === u);
  const toggleBm = (u) => { const a = BM(); const i = a.findIndex(b => b.url === u); if (i >= 0) a.splice(i, 1); else a.unshift({ url: u, t: Date.now() }); store.set('bookmarks', a.slice(0, 200)); };

  // Tab labels: the start page reads as a page name, not as the word "home".
  const tabLabel = (a) => { const v = String(a || ''); if (/^cortex:\/\/(home|start)?\/?$/i.test(v)) return t('Start page'); return v.replace(/^https?:\/\//, '').replace(/^cortex:\/\//, '').slice(0, 18) || t('New tab'); };
  const draw = () => {
    body.innerHTML = `
    <div class="browser">
      <div class="b-tabs" id="b-tabs">${tabs.map((x, i) => `<span class="b-tab ${i === at ? 'cur' : ''}" data-tab="${i}"><span class="b-tt">${esc(tabLabel(x.cur))}</span>${tabs.length > 1 ? `<button class="b-tx" data-tx="${i}" aria-label="${t('Close tab')}">×</button>` : ''}</span>`).join('')}<button class="b-tnew" id="b-tnew" aria-label="${t('New tab')}">+</button></div>
      <div class="b-bar">
        <button class="ghost small" id="b-back" title="${t('Back')}">‹</button><button class="ghost small" id="b-fwd" title="${t('Forward')}">›</button><button class="ghost small" id="b-rel" title="${t('Reload')}">${mark('refresh')}</button>
        <button class="ghost small" id="b-home" title="${t('Start page')}">◮</button>
        <input id="b-addr" value="${current}" spellcheck="false" autocomplete="off">
        <button class="ghost small" id="b-bm" title="${t('Bookmark')}">${mark('bookmark')}</button><button class="ghost small" id="b-list" title="${t('Bookmarks and history')}">${mark('menu')}</button>
        <button class="ghost small" id="b-pin" title="${t('Pin to home screen')}">${mark('star')}</button>
        <button class="cta small" id="b-go">${t('Go')}</button>
      </div>
      <div id="b-page" class="b-page"></div>
    </div>`;
    const addr = body.querySelector('#b-addr');
    const go = () => navigate(addr.value.trim());
    body.querySelector('#b-go').onclick = go;
    const pin = body.querySelector('#b-pin'); const pinSync = () => { const w = /^https?:/.test(current); pin.hidden = !w; pin.innerHTML = mark('star') + (isPinned(current) ? '<i class="bm-on"></i>' : ''); };
    pin.onclick = () => { if (isPinned(current)) removePin(current); else addPin(current); pinSync(); };
    body.querySelector('#b-home').onclick = () => navigate('cortex://home');
    const T = () => tabs[at];
    const go2 = (d) => { const x = T(); const n = x.idx + d; if (n < 0 || n >= x.hist.length) return; x.idx = n; navigate(x.hist[n], true); };
    body.querySelector('#b-back').onclick = () => go2(-1); body.querySelector('#b-fwd').onclick = () => go2(1);
    body.querySelector('#b-rel').onclick = () => navigate(current, true);
    const bmb = body.querySelector('#b-bm'); const bmSync = () => { bmb.innerHTML = mark('bookmark') + (isBm(current) ? '<i class="bm-on"></i>' : ''); };
    bmb.onclick = () => { toggleBm(current); bmSync(); }; bmSync(); window.__bmSync = bmSync;
    body.querySelector('#b-tnew').onclick = () => { tabs.push({ cur: 'cortex://home', hist: ['cortex://home'], idx: 0 }); at = tabs.length - 1; current = 'cortex://home'; draw(); };
    body.querySelectorAll('[data-tab]').forEach(e => e.onclick = (ev) => { if (ev.target.closest('[data-tx]')) return; at = +e.dataset.tab; current = tabs[at].cur; draw(); });
    body.querySelectorAll('[data-tx]').forEach(e => e.onclick = () => { const i = +e.dataset.tx; tabs.splice(i, 1); at = Math.min(at, tabs.length - 1); current = tabs[at].cur; draw(); });
    body.querySelector('#b-list').onclick = () => {
      const pg = body.querySelector('#b-page'); let hs = []; try { hs = (store.get('webHist', []) || []).slice(0, 30); } catch {}
      const bm = BM();
      pg.innerHTML = `<div class="pad"><h3>${t('Bookmarks')}</h3>${bm.length ? bm.map((b, i) => `<div class="f-line"><button class="f-row" data-go="${esc(b.url)}"><span>${mark('bookmark')}</span><span class="f-meta"><b>${esc(b.url)}</b></span></button><button class="ghost small" data-bx="${i}" aria-label="${t('Delete')}">${mark('trash')}</button></div>`).join('') : `<p class="muted">${t('No bookmarks yet. Tap the bookmark button on any page.')}</p>`}<h3>${t('History')}</h3>${hs.length ? hs.map(h => { const u = typeof h === 'string' ? h : (h.url || ''); return `<button class="f-row" data-go="${esc(u)}"><span>${mark('history')}</span><span class="f-meta"><b>${esc(u)}</b></span></button>`; }).join('') : `<p class="muted">${t('No history yet.')}</p>`}</div>`;
      pg.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
      pg.querySelectorAll('[data-bx]').forEach(b => b.onclick = () => { const a = BM(); a.splice(+b.dataset.bx, 1); store.set('bookmarks', a); body.querySelector('#b-list').onclick(); bmSync(); });
    };
    const dd = document.createElement('div'); dd.className = 'b-sug glass'; dd.hidden = true; body.querySelector('.b-bar').appendChild(dd);
    let items = [], sel = -1;
    const pick = (x) => { dd.hidden = true; navigate(x.address); };
    const showSug = () => {
      const v = addr.value.trim(); if (!v || v === current) { dd.hidden = true; return; }
      items = searchAll(v).filter(x => x.type !== 'file').slice(0, 9); sel = -1;
      dd.hidden = !items.length;
      dd.innerHTML = items.map((x, i) => `<button class="sr" data-i="${i}"><span>${glyph(x.icon) || x.icon}</span><b></b><span class="sr-type">${t(x.type === 'site' ? 'Website' : x.type === 'web' ? 'Search the web' : x.type === 'app' ? 'App' : x.type === 'world' ? 'World' : 'Address')}</span></button>`).join('');
      dd.querySelectorAll('.sr').forEach((b, i) => { b.querySelector('b').textContent = items[i].title; b.onmousedown = (e) => { e.preventDefault(); pick(items[i]); }; });
    };
    addr.oninput = showSug; addr.onfocus = () => { addr.select(); }; addr.onblur = () => setTimeout(() => { dd.hidden = true; }, 120);
    addr.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (dd.hidden) return; e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; dd.querySelectorAll('.sr').forEach((b, i) => b.classList.toggle('sel', i === sel)); return; }
      if (e.key === 'Escape') { dd.hidden = true; return; }
      if (e.key === 'Enter') { if (!dd.hidden && sel >= 0) pick(items[sel]); else { dd.hidden = true; go(); } }
    };
    navFn = navigate; window.__pinSync = pinSync;
    render(current); pinSync();
  };

  const navigate = (to, noPush) => {
    if (!to) return;
    to = to.replace(/^omni:\/\//, 'cortex://');
    if (!/^(cortex|https?):\/\//.test(to)) {
      if (to.includes('.') && !to.includes(' ')) to = 'https://' + to;
      else if (to.includes(' ')) to = 'https://duckduckgo.com/?q=' + encodeURIComponent(to);
      else to = 'cortex://' + to.replace(/^\/+/, '');
    }
    current = to; { const x = tabs[at]; x.cur = to; if (!noPush && x.hist[x.idx] !== to) { x.hist = x.hist.slice(0, x.idx + 1); x.hist.push(to); x.idx++; } } addHistory(to);
    { const tt = body.querySelector('.b-tab.cur .b-tt'); if (tt) tt.textContent = tabLabel(to); if (window.__bmSync) window.__bmSync(); } if (window.__pinSync) setTimeout(window.__pinSync, 0);
    body.querySelector('#b-addr').value = to;
    render(to);
  };

  const render = (address) => {
    const page = body.querySelector('#b-page');
    if (address.startsWith('cortex://')) renderOmni(page, address, navigate);
    else renderWeb(page, address);
  };

  draw();
  return (p) => { if (p && p.address && navFn) navFn(p.address); };
}

function renderWeb(page, url) {
  let u;
  try { u = new URL(url); if (u.protocol !== 'http:' && u.protocol !== 'https:') throw 0; }
  catch { page.textContent = ''; const d = document.createElement('div'); d.className = 'pad center'; d.textContent = t('Address not found'); page.appendChild(d); return; }
  const inApp = !!window.OmniNative;
  // The Android shell exposes a separate, bridge-free BrowserActivity. When it
  // is there, external pages open in that window instead of an in-app frame.
  const canNative = inApp && typeof window.OmniNative.openBrowser === 'function';
  const w = document.createElement('div'); w.className = 'web-note';
  const bd = document.createElement('span'); bd.className = 'badge ext'; bd.textContent = t('EXTERNAL WEB');
  const p = document.createElement('p'); p.className = 'muted small';
  p.textContent = inApp
    ? t(canNative
      ? 'This page is outside CORTEX. It opens in a separate, sandboxed browser window.'
      : 'This page is outside CORTEX. For your safety it opens in your browser, not inside the app.')
    : t('This page is outside CORTEX. Some sites refuse to open inside a frame; if the page below stays blank, open it externally.');
  const l = document.createElement('a'); l.className = 'ghost small'; l.href = u.href; l.target = '_blank'; l.rel = 'noopener'; l.textContent = t('Open externally') + ' ↗';
  w.append(bd, p);
  if (canNative) {
    const ob = document.createElement('button'); ob.type = 'button'; ob.className = 'ghost';
    ob.textContent = t('Open in CORTEX Browser');
    ob.addEventListener('click', () => { try { window.OmniNative.openBrowser(u.href); } catch { /* stay put */ } });
    w.appendChild(ob);
  }
  w.appendChild(l); page.textContent = ''; page.appendChild(w);
  if (!inApp) { const f = document.createElement('iframe'); f.className = 'web-frame'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups'); f.src = u.href; page.appendChild(f); }
}

function renderOmni(page, address, navigate) {
  const r = resolveOmni(address);
  if (r && r.type === 'missing' && address.startsWith('cortex://world/')) {
    return renderNetWorld(page, address, navigate);
  }
  if (!r || r.type === 'missing') {
    page.innerHTML = `<div class="pad center">
      <h2>🛰 ${t('Address not found')}</h2>
      <p class="mono">${esc(address)}</p>
      <p class="muted">${t('No world, app or identity is registered at this address on this device.')}</p>
    </div>`;
    return;
  }
  if (r.type === 'home') {
    const worlds = allWorlds();
    page.innerHTML = `<div class="pad">
      <h1 class="b-logo">◮ <b>CORTEX</b><span class="by-aethon"><img class="datum-mk" src="/brand/datum-mark-mono-light.svg" alt="">by DATUM</span></h1>
      <p class="muted">${t('The start page of the cortex:// network.')}</p>
      <h3>${t('Apps')}</h3>
      <div class="link-grid">${startTiles()
        .map(a => `<button class="link-card" data-nav="cortex://app/${a}">${iconTile(a)} ${t(window.__omni.APPS[a].nameKey)}</button>`).join('')}</div>
      <h3>${t('Registered worlds')}</h3>
      <div class="link-grid">${worlds.map(w => `
        <button class="link-card" data-nav="${w.address}">${kindIcon(w.kind)} ${worldName(w)}
        ${w.demo ? `<span class="badge demo">${t('DEMO')}</span>` : `<span class="badge local">${t('LOCAL')}</span>`}</button>`).join('')}</div>
      <h3>${t('Network directory')}</h3>
      <div class="link-grid" id="net-dir"><p class="muted small">${t('Loading the shared directory...')}</p></div>
      <p class="muted small">${t('The cortex:// network is live: worlds people publish appear in the shared directory. Yours publish automatically once you create an identity.')}</p>
    </div>`;
    fillNetDir(page, navigate);
  } else if (r.type === 'app') {
    launchApp(page, r.app, navigate);
    return;
  } else if (r.type === 'world') {
    visitWorld(r.world.id);
    const w = r.world;
    page.innerHTML = `<div class="pad">
      <div class="wp-head"><span class="wp-icon">${kindIcon(w.kind)}</span>
        <div><h2>${worldName(w)}</h2><p class="mono small">${w.address}</p></div>
        ${w.demo ? `<span class="badge demo">${t('DEMO WORLD')}</span>` : `<span class="badge local">${t('LOCAL — created on this device')}</span>`}
      </div>
      <p>${w.desc ? w.desc : t(w.descKey || 'A space in CORTEX.')}</p>
      <p class="muted small">${visitCount(w.address)} ${t('visits on this device')}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${w.kind}"></div>
        <p class="muted small">${t('Preview scene. The full 3D version of this world arrives with World milestones.')}</p>
      </div>
      ${w.demo ? `<p class="muted small">${t('Demo world: content is a sample, not a live service.')}</p>` : ''}
      <div class="row">
        <button class="cta small" id="wp-open3d">${mark('map')} ${t('Open in 3D')}</button>
        ${!w.demo ? `<button class="ghost small" id="wp-edit">${mark('tool')} ${t('Edit in Studio')}</button>` : ''}
      </div>
    </div>`;
    const b3 = page.querySelector('#wp-open3d');
    if (b3) b3.onclick = () => { const { openApp } = window.__omni.wm; openApp('world', { params: { world: w.id } }); };
    const be = page.querySelector('#wp-edit');
    if (be) be.onclick = () => { const { openApp } = window.__omni.wm; openApp('creator', { params: { edit: w.id } }); };
  } else if (r.type === 'user') {
    const id = r.user;
    page.innerHTML = `<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(id.name || '?')[0].toUpperCase()}</div>
        <h2>${id.name}</h2>
        <p class="mono small">${id.address || address}</p>
        ${(store.get('netkey', null) || {}).handle === id.handle
          ? `<span class="badge net">${t('NETWORK IDENTITY - listed in the CORTEX directory')}</span>
          <p class="muted small">${t('Your handle is registered in the early Network directory. Sign-in across devices comes later.')}</p>`
          : `<span class="badge local">${t('LOCAL IDENTITY - this device')}</span>
          <p class="muted small">${t('Global identity and presence arrive with Network.')}</p>`}
        <button class="ghost small" id="wp-id">${mark('idcard')} ${t('Open CORTEX ID')}</button>
      </div>
    </div>`;
    page.querySelector('#wp-id').onclick = () => window.__omni.wm.openApp('identity');
  } else if (r.type === 'user-missing') {
    return renderNetIdentity(page, address, navigate);
  }
  page.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => navigate(b.dataset.nav));
}

/* Handing an app to the window manager used to be the end of this page: it wrote "Opening app…" and
   returned, and nothing ever replaced that line. Three launches leave no new window - the target is the
   Browser itself, the app is already open and only comes to the front, or the screen is not up yet - and
   in all three the placeholder was the last thing anyone saw: a spinner that cannot end, with no way out
   but reloading the whole shell. Closing an app opened this way made it worse, because focus came back to
   this window and found the same dead line.
   So the page always settles. A launch that lands sends the Browser back to its start page, which is a
   place a person can act from; a launch that does not land says so, with Retry and Back. The labels are
   existing translated keys on purpose: a new English string here would ship untranslated in 103 packs. */
function launchApp(page, appId, navigate) {
  // The Browser cannot open itself in a second window; that request means the start page.
  if (appId === 'browser') { navigate('cortex://home'); return; }
  page.innerHTML = `<div class="pad center"><p class="muted">${t('Opening app…')}</p></div>`;
  const entry = window.__omni.openAddress('cortex://app/' + appId);
  if (entry) { navigate('cortex://home'); return; }
  // A launch queued for a screen that is not up yet lands a moment later. Wait for it, but not forever:
  // a page that waits without an end is the defect this replaced.
  const deadline = Date.now() + 3000;
  const tick = setInterval(() => {
    const apps = (window.__omni.wm && window.__omni.wm.apps) || [];
    if (apps.includes(appId)) { clearInterval(tick); navigate('cortex://home'); return; }
    if (Date.now() > deadline) { clearInterval(tick); launchFailed(page, appId, navigate); }
  }, 150);
}

function launchFailed(page, appId, navigate) {
  const apps = (window.__omni && window.__omni.APPS) || {};
  const name = t((apps[appId] && apps[appId].nameKey) || appId);
  page.innerHTML = `<div class="pad center">
    <h2>${esc(name)}</h2>
    <p class="muted">${t('Launch failed')}</p>
    <p class="mono small">cortex://app/${esc(appId)}</p>
    <div class="row">
      <button class="cta small" id="launch-retry">${t('Retry')}</button>
      <button class="ghost small" id="launch-back">${t('Back')}</button>
    </div>
  </div>`;
  const retry = page.querySelector('#launch-retry');
  const back = page.querySelector('#launch-back');
  if (retry) retry.onclick = () => launchApp(page, appId, navigate);
  if (back) back.onclick = () => navigate('cortex://home');
}

function fillNetDir(page, navigate) {
  const box = page.querySelector('#net-dir');
  if (!box) return;
  directory().then(list => {
    if (!box.isConnected) return;
    if (!list) {
      box.innerHTML = `<p class="muted small">${t('The Network is unreachable right now. Local worlds keep working.')}</p>`;
      return;
    }
    if (!list.length) {
      box.innerHTML = `<p class="muted small">${t('No published worlds yet. Create an identity and a space to be the first.')}</p>`;
      return;
    }
    box.innerHTML = list.map(w => `
      <button class="link-card" data-nav="${w.address}">${kindIcon(w.kind)} ${worldName(w)}
      <span class="badge net">${t('NETWORK')}</span>${w.visits ? `<span class="np-time">${w.visits} ${t('visits')}</span>` : ''}</button>`).join('');
    box.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => navigate(b.dataset.nav));
  });
}

function renderNetWorld(page, address, navigate) {
  const parts = address.slice('cortex://world/'.length).split('/').filter(Boolean);
  page.innerHTML = `<div class="pad center"><p class="muted">${t('Searching the Network...')}</p><p class="mono small">${esc(address)}</p></div>`;
  resolveWorld(parts[0] || '', parts[1] || '').then(async w => {
    if (!page.isConnected) return;
    if (!w) {
      page.innerHTML = `<div class="pad center">
        <h2>🛰 ${t('Address not found')}</h2>
        <p class="mono">${esc(address)}</p>
        <p class="muted">${t('No world is registered at this address on this device or on the Network.')}</p>
      </div>`;
      return;
    }
    const vc = await visitWorldRemote(address);
    if (!page.isConnected) return;
    page.innerHTML = `<div class="pad">
      <div class="wp-head"><span class="wp-icon">${kindIcon(w.kind)}</span>
        <div><h2>${worldName(w)}</h2><p class="mono small">${w.address}</p></div>
        <span class="badge net">${t('NETWORK WORLD')}</span>
      </div>
      <p>${w.desc || t('A space in CORTEX.')}</p>
      <div class="wp-stage">
        <div class="wp-scene" data-kind="${w.kind}"></div>
        <p class="muted small">${t('Preview scene. The full 3D version of this world arrives with World milestones.')}</p>
      </div>
      <p class="muted small">${t('Published by')} <b>@${w.owner}</b> · ${vc === null ? '' : vc + ' ' + t('network visits') + ' · '}${t('Read-only in this build: visiting inside shared 3D spaces comes with World milestones.')}</p>
    </div>`;
  });
}

function renderNetIdentity(page, address, navigate) {
  const handle = address.slice('cortex://user/'.length).split('/').filter(Boolean)[0] || '';
  page.innerHTML = `<div class="pad center"><p class="muted">${t('Searching the Network...')}</p><p class="mono small">${esc(address)}</p></div>`;
  resolveIdentity(handle).then(d => {
    if (!page.isConnected) return;
    if (!d) {
      page.innerHTML = `<div class="pad center">
        <h2>${mark('idcard')} ${t('No identity at this address')}</h2>
        <p class="mono">${esc(address)}</p>
        <p class="muted">${t('This handle is not registered on the Network yet.')}</p>
        <button class="cta small" id="mk-id">${t('Create your CORTEX identity')}</button>
      </div>`;
      const b = page.querySelector('#mk-id');
      if (b) b.onclick = () => window.__omni.wm.openApp('identity');
      return;
    }
    const id = d.identity;
    page.innerHTML = `<div class="pad center">
      <div class="id-card">
        <div class="id-avatar">${(id.name || '?')[0].toUpperCase()}</div>
        <h2>${id.name}</h2>
        <p class="mono small">${id.address}</p>
        <span class="badge net">${t('NETWORK IDENTITY')}</span>
      </div>
      ${(d.worlds && d.worlds.length) ? `<h3>${t('Published worlds')}</h3>
      <div class="link-grid">${d.worlds.map(w => `
        <button class="link-card" data-nav="${w.address}">${kindIcon(w.kind)} ${worldName(w)}</button>`).join('')}</div>` : ''}
    </div>`;
    page.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => navigate(b.dataset.nav));
  });
}
