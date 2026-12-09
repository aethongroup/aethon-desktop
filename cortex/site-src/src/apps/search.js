import { t } from '../i18n.js';
import { worldName } from '../registry.js';
import { store } from '../store.js';
import { notesWithIds } from '../notes-store.js';
import { openApp } from '../windows.js';
const E = (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
import { searchAll } from '../registry.js';
import { openResult } from './home.js';
import { directory } from '../net.js';
import { kindIcon } from './home.js';
import { mark } from '../icons.js';

// Search: unified search over apps, worlds, files and cortex:// addresses,
// plus the live Network directory (network matches are labeled).
let netCache = { time: 0, list: null };
const APP_LABEL = { browser: 'Browser', files: 'Files', notes: 'Notes', todo: 'Tasks', settings: 'Settings' };
async function netWorlds() {
  if (Date.now() - netCache.time < 60000 && netCache.list) return netCache.list;
  const list = await directory();
  netCache = { time: Date.now(), list };
  return list;
}

export function renderSearch(body) {
  body.innerHTML = `
  <div class="pad">
    <div class="home-search wide">
      <input id="os-input" placeholder="${t('Search this device and the Network')}" autocomplete="off">
    </div>
    <div id="os-recent" class="sr-recent"></div>
    <div id="os-results"></div>
    <div id="os-data"></div>
    <div id="os-net"></div>
    <p class="muted small">${t('Local results come from this device; NETWORK results come from the shared directory.')}</p>
  </div>`;
  const input = body.querySelector('#os-input');
  // Same rule as the home field: measure the placeholder in the field's own font and step down to the
  // short word when the full sentence will not fit (285px in a 262px field at 360px).
  {
    const fit = () => {
      if (!input.isConnected) return;
      let room = 0, ctx = null;
      try {
        const cs = getComputedStyle(input);
        room = input.clientWidth - parseFloat(cs.paddingInlineStart || cs.paddingLeft || 0) - parseFloat(cs.paddingInlineEnd || cs.paddingRight || 0) - 4;
        ctx = document.createElement('canvas').getContext('2d');
        ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      } catch { return; }
      if (!ctx || room <= 0) return;
      const long = t('Search this device and the Network');
      input.placeholder = ctx.measureText(long).width <= room ? long : t('Search');
    };
    fit();
    window.addEventListener('resize', () => setTimeout(fit, 120));
  }
  const out = body.querySelector('#os-results');
  const netOut = body.querySelector('#os-net');
  let seq = 0;
  const recentEl = body.querySelector('#os-recent'), dataEl = body.querySelector('#os-data');
  const drawRecent = () => {
    const r = store.get('searchRecent', []);
    const empty = !input.value.trim();
    const suggest = empty && !r.length ? `<div class="muted small">${t('Start here')}</div><div class="sr-chips">${['browser', 'files', 'notes', 'todo', 'settings'].map(a => `<button class="ghost small" data-go="${a}">${t(APP_LABEL[a])}</button>`).join('')}</div><p class="muted small">${t('Type at least two letters to search apps, worlds, files, notes and tasks.')}</p>` : '';
    recentEl.innerHTML = empty && r.length ? `<div class="muted small">${t('Recent searches')} <button class="ghost small" id="sr-clr">${t('Clear')}</button></div><div class="sr-chips">${r.map((x, i) => `<button class="ghost small" data-r="${i}">${E(x)}</button>`).join('')}</div>` : suggest;
    recentEl.querySelectorAll('[data-go]').forEach(b => b.onclick = () => openApp(b.dataset.go));
    recentEl.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { input.value = r[+b.dataset.r]; run(); });
    const c = recentEl.querySelector('#sr-clr'); if (c) c.onclick = () => { store.set('searchRecent', []); drawRecent(); };
  };
  const remember = (v) => { v = v.trim(); if (v.length < 2) return; const r = [v, ...store.get('searchRecent', []).filter(x => x !== v)].slice(0, 6); store.set('searchRecent', r); };
  const run = () => {
    hi = -1;
    const q = input.value.trim().toLowerCase();
    const my = ++seq;
    const r = searchAll(input.value);
    // The site and web-search rows always exist, so count only real local hits
    // before deciding to say that nothing on this device matched.
    const localHits = r.filter(x => x.type !== 'site' && x.type !== 'web');
    // Notes and tasks are listed below the results, so they count as local hits too.
    const dq = input.value.trim().toLowerCase();
    const dh = [];
    if (dq.length >= 2) {
      notesWithIds().forEach(n => { if (String(n.text).toLowerCase().includes(dq)) dh.push({ app: 'notes', icon: '📝', text: n.text, id: n.id || '' }); });
      store.get('todos', []).forEach(n => { if (String(n.text).toLowerCase().includes(dq)) dh.push({ app: 'todo', icon: '✅', text: n.text }); });
    }
    out.innerHTML = r.map((x, i) => `
      <button class="sr block" data-i="${i}"><span class="sr-mk">${mark(x.type === 'address' ? 'site' : x.type)}</span><b>${E(x.title)}</b>
      <span class="mono small" dir="ltr">${E(x.address)}</span></button>`).join('')
      || (q ? `<p class="muted">${t('No local results.')}</p>` : '');
    if (q && !localHits.length && !dh.length) {
      const note = document.createElement('p');
      note.className = 'muted';
      note.textContent = t('No local results.');
      out.insertBefore(note, out.firstChild);
    }
    out.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { remember(input.value); openResult(r[+b.dataset.i]); });
    netOut.innerHTML = '';
    drawRecent();
    dataEl.innerHTML = dh.length ? `<h3>${t('In your notes and tasks')}</h3>` + dh.slice(0, 8).map((x, i) => `<button class="sr block" data-da="${x.app}" data-q="${E(String(x.text).slice(0, 60))}" data-nid="${E(x.id || '')}"><span class="sr-mk">${mark(x.app === 'todo' ? 'task' : 'note')}</span><b>${E(String(x.text).slice(0, 80))}</b></button>`).join('') : '';
    dataEl.querySelectorAll('[data-da]').forEach(b => b.onclick = () => { remember(input.value); openApp(b.dataset.da, { params: { q: b.dataset.q, noteId: b.dataset.nid || null } }); });
    if (q.length >= 2) {
      netWorlds().then(list => {
        if (my !== seq || !list) return;
        const hits = list.filter(w => (w.name.toLowerCase().includes(q) || worldName(w).toLowerCase().includes(q)) || w.address.includes(q) || (w.desc || '').toLowerCase().includes(q)).slice(0, 10);
        if (!hits.length) return;
        netOut.innerHTML = `<h3>${t('On the Network')}</h3>` + hits.map(w => `
          <button class="sr block" data-nav="${E(w.address)}"><span>${kindIcon(w.kind)}</span><b>${E(worldName(w))}</b>
          <span class="badge net">${t('NETWORK')}</span>
          <span class="mono small" dir="ltr">${E(w.address)}</span></button>`).join('');
        netOut.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => { remember(input.value); window.__omni.openAddress(b.dataset.nav); });
      });
    }
  };
  // Arrow keys walk the result rows, Enter opens the highlighted one (or the first).
  let hi = -1;
  const rows = () => [...out.querySelectorAll('[data-i]')];
  const paint = () => rows().forEach((b, i) => b.classList.toggle('sel', i === hi));
  input.oninput = run;
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const n = rows().length;
      if (!n) return;
      e.preventDefault();
      hi = e.key === 'ArrowDown' ? (hi + 1) % n : (hi <= 0 ? n - 1 : hi - 1);
      paint();
      const cur = rows()[hi];
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter') {
      remember(input.value);
      if (input.value.trim().startsWith('cortex://')) window.__omni.openAddress(input.value.trim());
      else { const r = rows(); const f = (hi >= 0 && r[hi]) || r[0]; if (f) f.click(); }
    }
  };
  drawRecent();
  setTimeout(() => input.focus(), 50);
}
