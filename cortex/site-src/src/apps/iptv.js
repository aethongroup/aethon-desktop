import { t } from '../i18n.js';
import { askText } from '../asktext.js';
import { store } from '../store.js';
import { attachBtn, showChips } from '../attach.js';

// TV: plays the user's OWN M3U / JSON playlists (no channels are supplied by CORTEX).
// Playlist is parsed on-device and kept in IndexedDB. HLS plays natively where the webview can, else via hls.js (lazy).
const DB = 'omni-tv';
function idb() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function kvGet(k) { try { const d = await idb(); return await new Promise(r => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); } catch { return null; } }
async function kvSet(k, v) { try { const d = await idb(); await new Promise(r => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = r; tx.onerror = r; }); } catch {} }

export function parsePlaylist(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const out = [];
  const s = text.trim();
  if (s[0] === '[' || s[0] === '{') {
    try { let j = JSON.parse(s); if (!Array.isArray(j)) j = j.channels || j.items || []; j.forEach(c => { const url = c.url || c.stream || c.link; if (url) out.push({ n: String(c.name || c.title || url), u: String(url), g: String(c.group || c.category || ''), l: String(c.logo || c.icon || '') }); }); return out; } catch {}
  }
  let cur = null, grp = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const name = line.includes(',') ? line.slice(line.lastIndexOf(',') + 1).trim() : '';
      const attr = (k) => { const m = line.match(new RegExp(k + '="([^"]*)"', 'i')); return m ? m[1] : ''; };
      cur = { n: name || attr('tvg-name') || '', g: attr('group-title') || grp, l: attr('tvg-logo') };
    } else if (line.startsWith('#EXTGRP:')) { grp = line.slice(8).trim(); if (cur) cur.g = cur.g || grp; }
    else if (line[0] === '#') continue;
    else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(line)) { out.push({ n: (cur && cur.n) || line.split('/').pop().slice(0, 40) || line, u: line, g: (cur && cur.g) || '', l: (cur && cur.l) || '' }); cur = null; }
    else if (line.includes(',') && /https?:\/\//i.test(line)) { const i = line.indexOf(','); const a = line.slice(0, i), b = line.slice(i + 1); const [nm, u] = /^https?:/i.test(a) ? [b, a] : [a, b]; out.push({ n: nm.trim(), u: u.trim(), g: '', l: '' }); }
  }
  return out;
}

let hlsLoading = null;
function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!hlsLoading) hlsLoading = new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/hls.min.js'; s.onload = () => res(window.Hls); s.onerror = rej; document.head.appendChild(s); });
  return hlsLoading;
}

export function renderIptv(body) {
  let chans = [], cat = 'all', q = '', limit = 150, player = null;
  const favs = () => new Set(store.get('tvfav', []));
  const setFav = (u) => { const f = favs(); f.has(u) ? f.delete(u) : f.add(u); store.set('tvfav', [...f]); };
  const groups = () => { const m = new Map(); chans.forEach(c => m.set(c.g || t('Other'), (m.get(c.g || t('Other')) || 0) + 1)); return [...m.entries()]; };
  const list = () => { const f = favs(); const s = q.trim().toLowerCase(); return chans.filter(c => (cat === 'all' || (cat === 'fav' ? f.has(c.u) : (c.g || t('Other')) === cat)) && (!s || c.n.toLowerCase().includes(s))); };

  async function load(text, name) {
    const p = parsePlaylist(text);
    if (!p.length) { toast(t('No channels found in this file.')); return; }
    chans = p; await kvSet('channels', p); await kvSet('name', name || ''); store.set('tvname', name || ''); cat = 'all'; limit = 150; draw();
  }
  function toast(m) { const e = body.querySelector('.tv-msg'); if (e) { e.textContent = m; } }

  function draw() {
    const f = favs(), L = list(), gs = groups();
    body.innerHTML = `<div class="iptv">
      <div class="ip-top"><b>${t('TV')}</b><span class="muted small tv-name">${store.get('tvname', '') || ''}</span></div>
      <div class="ip-top ip-tools"><input class="ip-q" placeholder="${t('Search channels')}" autocomplete="off"></div>
      <div class="ip-top ip-acts">${attachBtn({ id: 'ip-file', label: t('Import'), accept: '.m3u,.m3u8,.txt,.json,audio/x-mpegurl,application/vnd.apple.mpegurl', title: t('Import playlist') })}<button class="ghost small" id="ip-url">${t('From link')}</button><button class="ghost small" id="ip-paste">${t('Paste text')}</button></div>
      <div class="at-chips" id="ip-chips"></div>
      <div class="tv-msg muted small"></div>
      ${chans.length ? `<div class="ip-body">
        <div class="ip-cats"><button class="ip-cat ${cat === 'all' ? 'cur' : ''}" data-cat="all">${t('All channels')} <i>${chans.length}</i></button>
          <button class="ip-cat ${cat === 'fav' ? 'cur' : ''}" data-cat="fav">★ ${t('Favorites')} <i>${f.size}</i></button>
          ${gs.map(([g, n]) => `<button class="ip-cat ${cat === g ? 'cur' : ''}" data-g="${encodeURIComponent(g)}"><span class="ip-gn"></span> <i>${n}</i></button>`).join('')}</div>
        <div class="ip-list">${L.slice(0, limit).map((c, i) => `<button class="ip-ch" data-i="${i}"><span class="ip-no">${chans.indexOf(c) + 1}</span><img class="ip-logo" alt="" loading="lazy"><b class="ip-n"></b>${f.has(c.u) ? '<span class="ip-star">★</span>' : ''}</button>`).join('') || `<p class="muted pad">${t('No channels here.')}</p>`}
          ${L.length > limit ? `<button class="ghost ip-more">${t('Show more')} (${L.length - limit})</button>` : ''}</div></div>`
      : `<div class="ip-empty"><h2>${t('Add your channels')}</h2>
          <p class="muted">${t('TV plays your own playlist (M3U, M3U8 or JSON). CORTEX does not provide any channels. Import a file, paste a link, or paste the playlist text.')}</p>
          <div class="tv-example"><b class="small">${t('Playlist format example')}</b>
            <pre class="mono small">#EXTM3U
#EXTINF:-1,Channel name
https://example.com/stream.m3u8</pre></div>
          <div class="ip-bundled"></div></div>`}
    </div>`;
    body.querySelector('.ip-q').value = q;
    body.querySelector('.ip-q').oninput = (e) => { q = e.target.value; limit = 150; drawListOnly(); };
    body.querySelector('#ip-file').onchange = (e) => { const fl = e.target.files[0]; if (!fl) return; const r = new FileReader(); r.onload = async () => { await load(r.result, fl.name); showChips(body.querySelector('#ip-chips'), [fl]); }; r.readAsText(fl); };
    body.querySelector('#ip-url').onclick = async () => { const u = await askText(t('Playlist link (https://...)')); if (!u) return; try { const r = await fetch(u); if (!r.ok) throw 0; load(await r.text(), u); } catch { toast(t('Could not load this link (blocked or offline). Import the file instead.')); } };
    body.querySelector('#ip-paste').onclick = async () => { const x = await askText(t('Paste the playlist text'), '', { multiline: true }); if (x) load(x, t('Pasted playlist')); };
    wireList(L, gs);
    if (!chans.length) bundled();
  }
  function drawListOnly() { draw(); const i = body.querySelector('.ip-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  function wireList(L, gs) {
    body.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; limit = 150; draw(); });
    body.querySelectorAll('[data-g]').forEach(b => { const g = decodeURIComponent(b.dataset.g); b.querySelector('.ip-gn').textContent = g; b.onclick = () => { cat = g; limit = 150; draw(); }; });
    body.querySelectorAll('.ip-ch').forEach(b => { const c = L[+b.dataset.i]; b.querySelector('.ip-n').textContent = c.n; const im = b.querySelector('img'); if (c.l && /^https?:/i.test(c.l)) { im.src = c.l; im.onerror = () => im.remove(); } else im.remove(); b.onclick = () => play(L, +b.dataset.i); });
    const m = body.querySelector('.ip-more'); if (m) m.onclick = () => { limit += 300; draw(); };
  }
  async function bundled() {
    try {
      const r = await fetch('/playlists/index.json', { cache: 'no-store' }); if (!r.ok) return; const idx = await r.json(); const box = body.querySelector('.ip-bundled'); if (!box || !Array.isArray(idx) || !idx.length) return;
      box.innerHTML = `<h3>${t('Included with this install')}</h3>` + idx.map((x, i) => `<button class="cta" data-b="${i}"></button>`).join(' ');
      box.querySelectorAll('[data-b]').forEach(b => { const x = idx[+b.dataset.b]; b.textContent = x.name || x.file; b.onclick = async () => { const rr = await fetch('/playlists/' + x.file); load(await rr.text(), x.name || x.file); }; });
    } catch {}
  }

  // ---- player ----
  function play(L, i) {
    closePlayer();
    const el = document.createElement('div'); el.className = 'ip-player';
    el.innerHTML = `<video playsinline autoplay></video><div class="ip-hud"><div class="ip-info"><b class="ip-pn"></b><span class="ip-pg muted"></span><span class="ip-st muted"></span></div>
      <div class="ip-ctl"><button class="ghost" data-a="prev">▲ ${t('Prev')}</button><button class="ghost" data-a="next">▼ ${t('Next')}</button><button class="ghost" data-a="fav">★</button><button class="ghost" data-a="full">⛶</button><button class="ghost" data-a="x">✕</button></div></div><div class="ip-num" hidden></div>`;
    body.appendChild(el);
    const v = el.querySelector('video'); const hud = el.querySelector('.ip-hud'); const num = el.querySelector('.ip-num');
    let hide = null, buf = '', bt = null, hls = null, idx = i;
    const show = () => { hud.classList.add('on'); clearTimeout(hide); hide = setTimeout(() => hud.classList.remove('on'), 3500); };
    const stat = (m) => { el.querySelector('.ip-st').textContent = m || ''; };
    const go = async (n) => {
      idx = (n + L.length) % L.length; const c = L[idx];
      el.querySelector('.ip-pn').textContent = (chans.indexOf(c) + 1) + '  ' + c.n; el.querySelector('.ip-pg').textContent = c.g || '';
      store.set('tvlast', c.u); stat(t('Loading...')); show();
      if (hls) { hls.destroy(); hls = null; }
      const isHls = /\.m3u8(\?|$)/i.test(c.u);
      try {
        if (isHls && !v.canPlayType('application/vnd.apple.mpegurl')) { const H = await loadHls(); if (H && H.isSupported()) { hls = new H({ lowLatencyMode: true }); hls.on(H.Events.ERROR, (_, d) => { if (d.fatal) stat(t('Stream failed. Press next.')); }); hls.loadSource(c.u); hls.attachMedia(v); } else v.src = c.u; }
        else v.src = c.u;
        await v.play();
      } catch { stat(t('Cannot play this stream.')); }
    };
    v.onplaying = () => stat(''); v.onwaiting = () => stat(t('Buffering...')); v.onerror = () => stat(t('Stream failed. Press next.'));
    el.onclick = (e) => { const a = e.target.closest('[data-a]'); if (!a) { hud.classList.contains('on') ? hud.classList.remove('on') : show(); return; } const k = a.dataset.a; show();
      if (k === 'next') go(idx + 1); else if (k === 'prev') go(idx - 1); else if (k === 'x') closePlayer(); else if (k === 'fav') { setFav(L[idx].u); } else if (k === 'full') { (el.requestFullscreen ? el.requestFullscreen() : v.webkitEnterFullscreen && v.webkitEnterFullscreen()); } };
    const key = (e) => {
      if (!el.isConnected) return document.removeEventListener('keydown', key, true);
      const k = e.key; let used = true;
      if (k === 'ArrowUp' || k === 'ChannelUp' || k === 'PageUp') go(idx + 1);
      else if (k === 'ArrowDown' || k === 'ChannelDown' || k === 'PageDown') go(idx - 1);
      else if (k === 'Enter' || k === ' ') { hud.classList.contains('on') ? (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.a ? document.activeElement.click() : hud.classList.remove('on')) : show(); }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') { show(); const bs = [...el.querySelectorAll('[data-a]')]; const ci = bs.indexOf(document.activeElement); const ni = ci < 0 ? 0 : (ci + (k === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length; bs[ni].focus(); }
      else if (k === 'Escape' || k === 'Backspace' || k === 'BrowserBack' || k === 'GoBack') closePlayer();
      else if (String(e.code || '') === 'KeyF' || k === 'f' || k === 'F') { setFav(L[idx].u); show(); }
      /* THE DIGIT KEYS ARE NOT '0'-'9' ON EVERY LAYOUT: an Arabic keyboard produces ٠١٢٣ for the same keys, so a
         number typed to jump to a channel never matched. The physical key is what the person pressed. */
      else if (/^Digit[0-9]$/.test(String(e.code || '')) || /^\d$/.test(k)) { const dg = /^Digit([0-9])$/.exec(String(e.code || '')); buf += dg ? dg[1] : k; num.hidden = false; num.textContent = buf; clearTimeout(bt); bt = setTimeout(() => { const n = +buf - 1; buf = ''; num.hidden = true; const ix = L.findIndex(c => chans.indexOf(c) === n); if (ix >= 0) go(ix); }, 1400); }
      else used = false;
      if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    document.addEventListener('keydown', key, true);
    player = { el, v, close() { document.removeEventListener('keydown', key, true); if (hls) hls.destroy(); try { v.pause(); v.removeAttribute('src'); v.load(); } catch {} el.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } };
    go(i);
  }
  function closePlayer() { if (player) { player.close(); player = null; draw(); } }

  (async () => { const c = await kvGet('channels'); if (Array.isArray(c) && c.length) chans = c; draw(); })();
  return draw;
}
