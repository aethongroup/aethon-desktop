import { t } from '../i18n.js';
import { twoPress } from '../twopress.js';
import { store } from '../store.js';
import { createWorld, findWorld, updateWorld, deleteWorld } from '../registry.js';
import { netKey, publishWorld, unpublishWorld, directory } from '../net.js';
import { kindIcon } from './home.js';
import { mark } from '../icons.js';
import { KIND_COLORS } from '../scenes.js';

// Creator v0.2: Quick Builder templates plus a first Studio:
// a top-down 2D editor that places objects into your space's 3D scene.
const TEMPLATES = [
  { id: 'community', icon: '🏛', mark: 'campus', nameKey: 'Community space', descKey: 'A gathering place with rooms and announcements.' },
  { id: 'commerce', icon: '🛍', mark: 'store', nameKey: 'Storefront', descKey: 'A shop front for products. Trading is not enabled in this build.' },
  { id: 'education', icon: '🎓', mark: 'lab', nameKey: 'Classroom', descKey: 'A teaching space with a stage and seats.' },
  { id: 'gallery', icon: '🖼', mark: 'gallery', nameKey: 'Gallery', descKey: 'A showroom for images and creations.' },
  { id: 'meeting', icon: '💬', mark: 'msg', nameKey: 'Meeting room', descKey: 'A private room for your team.' },
];
const OBJECTS = [
  { id: 'stage', icon: '🎤', mark: 'stage', nameKey: 'Stage' },
  { id: 'seats', icon: '🪑', mark: 'arena', nameKey: 'Seats' },
  { id: 'stall', icon: '🛍', mark: 'market', nameKey: 'Stall' },
  { id: 'screen', icon: '🖥', mark: 'tv', nameKey: 'Screen' },
  { id: 'pillar', icon: '🏛', mark: 'site', nameKey: 'Pillar' },
  { id: 'plant', icon: '🌿', mark: 'spark', nameKey: 'Plant' },
  { id: 'light', icon: '💡', mark: 'bolt', nameKey: 'Light' },
];
const GRID = 12, SPAN = 30; // grid cells, world units (-15..15)

export function renderCreator(body, params = {}, api) {
  api.setBadge(t('QUICK BUILDER'));
  const draw = () => {
    if (params.edit) return drawEditor(params.edit);
    const mine = store.get('worlds', []);
    body.innerHTML = `
    <div class="pad">
      <h2>${t('Create a space')}</h2>
      <p class="muted">${t('Quick Builder: pick a template and get a shareable cortex:// address. Saved on this device in this build.')}</p>
      <div class="tpl-grid">
        ${TEMPLATES.map(tp => `<button class="tpl" data-tp="${tp.id}">
          <span class="tpl-icon">${mark(tp.mark, 'tpl-mk')}</span><b>${t(tp.nameKey)}</b><p>${t(tp.descKey)}</p>
        </button>`).join('')}
      </div>
      <h3>${t('Your spaces')}</h3>
      ${mine.length ? `<div class="mine">${mine.map(w => `
        <div class="mine-row" data-addr="${w.address}">
          <span>${kindIcon(w.kind)}</span><b>${w.name}</b>
          <span class="mono small">${w.address}</span>
          <span class="badge local" data-role="netstate">${t('LOCAL')}</span>
          ${netKey() ? `<button class="ghost small" data-pub="${w.id}">${t('Publish')}</button>` : ''}
          <button class="ghost small" data-edit="${w.id}">${t('Edit')}</button>
          <button class="ghost small" data-open="${w.address}">${t('Open')}</button>
          <button class="danger small" data-del="${w.id}">${t('Delete')}</button>
        </div>`).join('')}</div>` : `<p class="muted">${t('Nothing created yet.')}</p>`}
      <p class="muted small">${t('Studio is an early top-down editor; Developer Studio (SDK/API) is a planned milestone.')}</p>
    </div>`;
    body.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => pickTemplate(b.dataset.tp));
    body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => window.__omni.openAddress(b.dataset.open));
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => drawEditor(b.dataset.edit));
    // Two presses naming the space, because confirm() is blocked in the WebView: the first press arms the
    // button and puts the name of the thing on it, the second deletes it, and anything else cancels.
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const w = mine.find(x => x.id === b.dataset.del);
      twoPress(b, t('Press again to delete') + ' ' + ((w && w.name) || t('this space')), () => {
        if (w && netKey()) unpublishWorld(w.address); // best-effort network cleanup
        deleteWorld(b.dataset.del);
        draw();
      });
    });
    body.querySelectorAll('[data-pub]').forEach(b => b.onclick = async () => {
      const w = mine.find(x => x.id === b.dataset.pub);
      if (!w) return;
      const row = body.querySelector(`[data-addr="${w.address}"]`);
      const st = row && row.querySelector('[data-role="netstate"]');
      const published = st && st.dataset.pub === '1';
      b.disabled = true;
      const d = published ? await unpublishWorld(w.address) : await publishWorld(w);
      b.disabled = false;
      if (d.ok) { draw(); return; }
      if (st) st.textContent = published ? t('NETWORK') : t('LOCAL');
    });
    // Reflect live directory state (NETWORK badge + visit counts) on each row.
    if (netKey() && mine.length) {
      directory().then(list => {
        if (!list) return;
        const nk = netKey();
        for (const w of mine) {
          const row = body.querySelector(`[data-addr="${w.address}"]`);
          if (!row) continue;
          const st = row.querySelector('[data-role="netstate"]');
          const pub = list.find(x => x.address === w.address);
          if (pub) {
            st.className = 'badge net'; st.dataset.pub = '1';
            st.textContent = t('NETWORK') + ' · ' + (pub.visits || 0) + ' ' + t('visits');
            const pb = row.querySelector('[data-pub]');
            if (pb) pb.textContent = t('Unpublish');
          } else { st.className = 'badge local'; st.dataset.pub = ''; st.textContent = t('LOCAL'); }
        }
      });
    }
  };

  const pickTemplate = (tpId) => {
    const tp = TEMPLATES.find(x => x.id === tpId);
    body.innerHTML = `
    <div class="pad">
      <h2>${mark(tp.mark, 'tpl-mk')} ${t(tp.nameKey)}</h2>
      <label>${t('Name your space')}<input id="cw-name" maxlength="40"></label>
      <div class="row">
        <button class="cta" id="cw-create">${t('Create')}</button>
        <button class="ghost" id="cw-back">${t('Back')}</button>
      </div>
    </div>`;
    body.querySelector('#cw-back').onclick = () => { params.edit = null; draw(); };
    body.querySelector('#cw-create').onclick = () => {
      const name = body.querySelector('#cw-name').value.trim();
      if (!name) { body.querySelector('#cw-create').textContent = t('A name is required'); return; }
      const w = createWorld({ name, template: tpId });
      body.innerHTML = `<div class="pad">
        <h2>✅ ${t('Space created')}</h2>
        <p class="mono">${w.address}</p>
        <p class="badge local" id="cw-badge">${netKey() ? t('Publishing to the Network...') : t('LOCAL — saved on this device')}</p>
        <div class="row">
          <button class="cta" id="cw-edit">${t('Build it in Studio')}</button>
          <button class="ghost" id="cw-more">${t('Create another')}</button>
        </div>
      </div>`;
      if (netKey()) {
        publishWorld(w).then(d => {
          const badge = body.querySelector('#cw-badge');
          if (!badge) return;
          if (d.ok) { badge.className = 'badge net'; badge.textContent = t('NETWORK - listed in the shared directory'); }
          else { badge.textContent = t('Saved on this device; network publish will retry on the next edit.'); }
        });
      }
      body.querySelector('#cw-edit').onclick = () => drawEditor(w.id);
      body.querySelector('#cw-more').onclick = () => { params.edit = null; draw(); };
    };
  };

  // ---- Studio (top-down 2D editor -> 3D layout) ----
  const drawEditor = (worldId) => {
    const w = findWorld(worldId);
    if (!w) { params.edit = null; return draw(); }
    let layout = [...(w.layout || [])];
    let tool = 'stage';
    let erase = false;
    let color = '#' + (KIND_COLORS[w.kind] || 0x5b8cff).toString(16).padStart(6, '0');
    api.setBadge(t('STUDIO'));

    body.innerHTML = `
    <div class="pad vs">
      <h2>🛠 ${w.name}</h2>
      <label>${t('Name')}<input id="vs-name" maxlength="40" value="${w.name.replace(/"/g, '&quot;')}"></label>
      <label>${t('Description')}<input id="vs-desc" maxlength="120" value="${(w.desc || '').replace(/"/g, '&quot;')}" placeholder="${t('What is this space about?')}"></label>
      <div class="vs-tools">
        ${OBJECTS.map(o => `<button class="vs-tool" data-tool="${o.id}" title="${t(o.nameKey)}">${mark(o.mark, 'vs-mk')}</button>`).join('')}
        <button class="vs-tool" data-erase="1" title="${t('Erase')}">🧽</button>
        <input type="color" id="vs-color" value="${color}" title="${t('Accent color')}">
      </div>
      <canvas id="vs-canvas" class="vs-canvas" width="480" height="480"></canvas>
      <div class="row">
        <button class="cta small" id="vs-save">${t('Save layout')}</button>
        <button class="ghost small" id="vs-clear">${t('Clear all')}</button>
        <button class="ghost small" id="vs-view">🌍 ${t('View in 3D')}</button>
        <button class="ghost small" id="vs-back">${t('Back')}</button>
      </div>
      <p class="muted small" id="vs-count"></p>
    </div>`;

    const canvas = body.querySelector('#vs-canvas');
    const ctx = canvas.getContext('2d');
    const cell = canvas.width / GRID;
    const toWorld = (g) => (g + 0.5) / GRID * SPAN - SPAN / 2;
    const toGrid = (v) => Math.floor((v + SPAN / 2) / SPAN * GRID);

    function paint() {
      ctx.fillStyle = '#0b1226';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(120,150,220,.18)';
      for (let i = 0; i <= GRID; i++) {
        ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, canvas.height); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(canvas.width, i * cell); ctx.stroke();
      }
      for (const o of layout) {
        const gx = toGrid(o.x), gz = toGrid(o.z);
        ctx.fillStyle = o.color || color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(gx * cell + 3, gz * cell + 3, cell - 6, cell - 6);
        ctx.globalAlpha = 1;
        // A dot, not an emoji: a canvas glyph depends on the device having that emoji font,
        // and a missing one draws a box in the middle of the editor.
        ctx.beginPath();
        ctx.arc(gx * cell + cell / 2, gz * cell + cell / 2, Math.max(2.5, cell * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }
      body.querySelector('#vs-count').textContent =
        layout.length + ' ' + t('objects placed');
    }
    paint();

    body.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => {
      tool = b.dataset.tool; erase = false;
      body.querySelectorAll('.vs-tool').forEach(x => x.classList.remove('cur'));
      b.classList.add('cur');
    });
    body.querySelector('[data-erase]').onclick = (e) => {
      erase = true;
      body.querySelectorAll('.vs-tool').forEach(x => x.classList.remove('cur'));
      e.target.classList.add('cur');
    };
    body.querySelector(`[data-tool="${tool}"]`).classList.add('cur');
    body.querySelector('#vs-color').oninput = (e) => { color = e.target.value; };

    let dragIdx = -1;
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      const gx = Math.floor((e.clientX - r.left) / r.width * GRID);
      const gz = Math.floor((e.clientY - r.top) / r.height * GRID);
      const x = toWorld(gx), z = toWorld(gz);
      const hit = layout.findIndex(o => toGrid(o.x) === gx && toGrid(o.z) === gz);
      if (erase) {
        if (hit >= 0) layout.splice(hit, 1);
      } else if (hit >= 0) {
        dragIdx = hit; // pick up and move
      } else {
        layout.push({ type: tool, x, z, color });
        dragIdx = layout.length - 1;
      }
      paint();
      const move = (ev) => {
        if (dragIdx < 0) return;
        const mx = Math.floor((ev.clientX - r.left) / r.width * GRID);
        const mz = Math.floor((ev.clientY - r.top) / r.height * GRID);
        if (mx < 0 || mz < 0 || mx >= GRID || mz >= GRID) return;
        layout[dragIdx].x = toWorld(mx);
        layout[dragIdx].z = toWorld(mz);
        paint();
      };
      const up = () => {
        dragIdx = -1;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });

    body.querySelector('#vs-save').onclick = () => {
      const name = body.querySelector('#vs-name').value.trim() || w.name;
      const desc = body.querySelector('#vs-desc').value.trim();
      updateWorld(w.id, { layout, name, desc });
      syncAfterEdit(name, desc);
      body.querySelector('#vs-save').textContent = t('Saved');
    };
    body.querySelector('#vs-clear').onclick = () => { layout = []; paint(); };
    body.querySelector('#vs-view').onclick = () => {
      const name = body.querySelector('#vs-name').value.trim() || w.name;
      const desc = body.querySelector('#vs-desc').value.trim();
      updateWorld(w.id, { layout, name, desc });
      window.__omni.wm.openApp('world', { params: { world: w.id } });
    };
    // After an edit, push the updated name/desc to the shared directory
    // (the layout itself renders on each visitor device; the directory
    // listing carries name, kind and description).
    const syncAfterEdit = (name, desc) => {
      if (!netKey()) return;
      const el = body.querySelector('#vs-count');
      publishWorld({ ...w, name, desc }).then(d => {
        if (!el) return;
        el.textContent += d.ok ? ' · ' + t('Synced to the network') : ' · ' + t('Saved on this device');
      });
    };
    body.querySelector('#vs-back').onclick = () => { params.edit = null; api.setBadge(t('QUICK BUILDER')); draw(); };
  };

  draw();
  return (p) => { params = { ...params, ...(p || {}) }; draw(); };
}
