import { t } from '../i18n.js';
import { mark } from '../icons.js';
import { store } from '../store.js';
import { hasFilesApi, filesAccess, requestFilesAccess, storageRoot, listDir, saveFile } from '../native.js';
import { attachBtn, showChips } from '../attach.js';
import { toast } from '../iconmenu.js';

// Files: a virtual file system stored in localStorage.
// Folders and text notes; import/export through the device file picker.
let cwd = '/';
let mode = 'omni';
let dcwd = ''; // device path, '' = storage root

const E = (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let ask = null, fq = '', sel = null, pendingFile = null, sheet = null;
function list() { return store.get('files', [{ id: 'root', name: '/', folder: true, parent: null }]); }
function save(x) { store.set('files', x); }
function children(files, path) { return files.filter(f => f.parent === path); }

function tabs() {
  return `<div class="row f-tabs"><button class="chip ${mode === 'omni' ? 'cur' : ''}" data-mode="omni">${t('CORTEX files')}</button><button class="chip ${mode === 'device' ? 'cur' : ''}" data-mode="device">${t('Device storage')}</button></div>`;
}
function fmtSize(n) { if (n == null) return ''; if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; return (n / 1048576).toFixed(1) + ' MB'; }

function drawDevice(body, draw) {
  // The device tab no longer depends on an Android all-files permission: the system file picker is
  // the only honest way in, and each picked file is copied into CORTEX files where it can be opened.
  body.innerHTML = `<div class="files">
    <div class="f-bar">${tabs()}</div>
    <div class="pad">
      <h3>${t('Files from this device')}</h3>
      <p class="muted">${t('CORTEX picks files from your phone through the Android file picker. You choose each file, and CORTEX keeps a copy in CORTEX files.')}</p>
      <label class="cta" id="f-pick">${t('Pick files from this device')}<input type="file" id="f-pickin" multiple hidden></label>
      <p class="muted small">${t('Nothing is read until you pick a file.')}</p>
    </div></div>`;
  const inp = body.querySelector('#f-pickin');
  if (!inp) return;
  inp.onchange = () => {
    const picked = [...(inp.files || [])];
    if (!picked.length) return;
    const files = list();
    let left = picked.length, added = 0;
    const notes = [];   // a file that arrives truncated, or not at all, is said out loud
    const finish = () => {
      mode = 'omni'; draw();
      if (added) showChips(body.querySelector('#f-chips'), picked);
      if (notes.length) toast(notes.join(' / '));
    };
    picked.forEach((file) => {
      const isText = /^text\//.test(file.type) || /\.(txt|md|json|csv|html?|js|css|m3u8?|xml|log)$/i.test(file.name);
      if (!isText && file.size > 1048576) { notes.push(t('Not kept: ') + file.name + t(' is larger than 1 MB.')); left--; if (left === 0) finish(); return; }
      const rd = new FileReader();
      rd.onload = () => {
        const rec = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: file.name, folder: false, parent: cwd };
        if (isText) {
          const txt = String(rd.result);
          rec.content = txt.slice(0, 200000);
          if (txt.length > 200000) notes.push(t('Kept the first 200,000 characters only: ') + file.name);
        }
        else { rec.bin = true; rec.mime = file.type || 'application/octet-stream'; rec.data = String(rd.result); rec.size = file.size; }
        files.push(rec);
        try { save(files); added++; } catch { files.pop(); }
        if (--left === 0) finish();
      };
      if (isText) rd.readAsText(file); else rd.readAsDataURL(file);
    });
  };
}

export function renderFiles(body, params = {}) {
  const draw = (p) => {
    if (p && p.file) { const f = list().find(x => x.id === p.file); if (f) { mode = 'omni'; fq = ''; if (f.folder) { const par = f.parent || '/'; cwd = par === '/' ? '/' + f.name : par + '/' + f.name; } else { pendingFile = f.id; cwd = f.parent || '/'; } } }
    if (mode === 'device') return drawDevice(body, draw);
    const files = list();
    const here = children(files, cwd).filter(f => !fq || f.name.toLowerCase().includes(fq.toLowerCase())).sort((a, b) => (b.folder ? 1 : 0) - (a.folder ? 1 : 0) || a.name.localeCompare(b.name));
    const crumbs = cwd === '/' ? ['/'] : ['/', ...cwd.split('/').filter(Boolean)];
    const sheetHTML = () => {
      const f = sheet && files.find(x => x.id === sheet.id); if (!f) return '';
      const confirm = sheet.step === 'confirm';
      return `<div class="f-sheet-wrap" id="f-sheet-wrap"><div class="f-sheet" role="dialog" aria-modal="true" aria-label="${E(f.name)}">
        <p class="f-sheet-name" dir="auto"><bdi dir="auto">${E(f.name)}</bdi></p>
        ${confirm
          ? `<p class="muted small">${t('Sure?')}</p><button class="ghost small danger" id="f-sh-del">${t('Delete')}</button><button class="ghost small" id="f-sh-back">${t('Cancel')}</button>`
          : `<button class="ghost small" id="f-sh-ren">${t('Rename')}</button><button class="ghost small" id="f-sh-rm">${t('Delete')}</button><button class="ghost small" id="f-sh-x">${t('Cancel')}</button>`}
      </div></div>`;
    };
    body.innerHTML = `
    <div class="files">
      ${tabs()}
      <div class="f-bar">
        <span class="f-crumbs">${crumbs.map((c, i) =>
          `<button class="crumb" data-i="${i}">${c === '/' ? mark('home') + ' ' + t('Home') : E(c)}</button>`).join(' <i>›</i> ')}</span>
        <span class="f-actions">
          <button class="ghost small" id="f-new-folder">${mark('folder')} ${t('New folder')}</button>
          <button class="ghost small" id="f-new-note">${mark('file')} ${t('New note')}</button>
          ${attachBtn({ id: 'f-import', label: t('Import'), accept: '', title: t('Import') })}
        </span>
      </div>
      <div class="at-chips" id="f-chips"></div>
      ${ask ? `<div class="row f-ask"><input id="f-ask" maxlength="60" placeholder="${ask.kind === 'folder' ? t('Folder name') : ask.kind === 'note' ? t('Note name') : t('New name')}" value="${E(ask.value || '')}"><button class="cta small" id="f-ask-ok">${t('Save')}</button><button class="ghost small" id="f-ask-x">${t('Cancel')}</button></div>` : ''}
      ${children(files, cwd).length > 4 ? `<input id="f-q" class="note-q" value="${E(fq)}" placeholder="${t('Search files')}">` : ''}
      <div class="f-list">
        ${cwd !== '/' ? `<button class="f-row" id="f-up">↩ ..</button>` : ''}
        ${here.map(f => `<div class="f-line"><button class="f-row" data-id="${f.id}">
          <span class="f-ico">${mark(f.folder ? 'folder' : f.bin ? 'clip' : 'file')}</span><span class="f-meta" dir="auto"><b><bdi dir="auto">${E(f.name)}</bdi></b>
          <span class="muted small">${f.folder ? '' : f.bin ? E(f.mime || '') : E((f.content || '').slice(0, 40))}</span></span>
        </button><button class="ghost small f-more" data-more="${f.id}" title="${t('More actions')}" aria-label="${t('More actions')}"><span aria-hidden="true">⋯</span></button></div>`).join('') || `<p class="muted pad">${t('Empty folder.')}</p>`}
      </div>
      <p class="muted small pad">${t('Stored in this browser on this device. Clearing this site\'s data erases these files; use Download to keep a copy.')}</p>
      ${sheetHTML()}
    </div>`;



    body.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; draw(); });
    body.querySelectorAll('.crumb').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      cwd = i === 0 ? '/' : '/' + crumbs.slice(1, i + 1).join('/');
      draw();
    });
    ask = ask; const up = body.querySelector('#f-up');
    if (up) up.onclick = () => {
      const parts = cwd.split('/').filter(Boolean); parts.pop();
      cwd = parts.length ? '/' + parts.join('/') : '/';
      draw();
    };
    const uniq = (name) => !files.some(x => x.parent === cwd && x.name.toLowerCase() === name.toLowerCase());
    body.querySelector('#f-new-folder').onclick = () => { ask = { kind: 'folder' }; draw(); };
    body.querySelector('#f-new-note').onclick = () => { ask = { kind: 'note' }; draw(); };
    const fa = body.querySelector('#f-ask');
    if (fa) {
      fa.focus();
      const ok = () => {
        let name = fa.value.trim().replace(/[\/]/g, '-'); if (!name) return;
        if (ask.kind === 'folder') { if (!uniq(name)) { fa.style.outline = '2px solid #ff5b7a'; return; } files.push({ id: 'f' + Date.now().toString(36), name, folder: true, parent: cwd }); }
        else if (ask.kind === 'note') { name = name.endsWith('.txt') ? name : name + '.txt'; if (!uniq(name)) { fa.style.outline = '2px solid #ff5b7a'; return; } files.push({ id: 'f' + Date.now().toString(36), name, folder: false, parent: cwd, content: '' }); }
        else {
          const f = files.find(x => x.id === ask.id); if (!f) { ask = null; return draw(); }
          if (name !== f.name && !uniq(name)) { fa.style.outline = '2px solid #ff5b7a'; return; }
          if (f.folder) { const oldP = cwd === '/' ? '/' + f.name : cwd + '/' + f.name, newP = cwd === '/' ? '/' + name : cwd + '/' + name; files.forEach(x => { if (x.parent === oldP) x.parent = newP; else if (x.parent && x.parent.startsWith(oldP + '/')) x.parent = newP + x.parent.slice(oldP.length); }); }
          f.name = name;
        }
        ask = null; save(files); draw();
      };
      fa.onkeydown = (e) => { if (e.key === 'Enter') ok(); else if (e.key === 'Escape') { ask = null; draw(); } };
      body.querySelector('#f-ask-ok').onclick = ok;
      body.querySelector('#f-ask-x').onclick = () => { ask = null; draw(); };
    }
    const fqi = body.querySelector('#f-q');
    if (fqi) fqi.oninput = () => { fq = fqi.value; const pos = fqi.selectionStart; draw(); const n = body.querySelector('#f-q'); n.focus(); n.setSelectionRange(pos, pos); };
    const openSheet = (id) => { sheet = { id, step: 'menu', t: Date.now() }; draw(); };
    body.querySelectorAll('[data-more]').forEach(b => b.onclick = (e) => { e.stopPropagation(); openSheet(b.dataset.more); });
    if (sheet) {
      const f = files.find(x => x.id === sheet.id);
      const close = () => { sheet = null; draw(); };
      if (!f) { sheet = null; } else {
        const wrap = body.querySelector('#f-sheet-wrap');
        // The touch that opened the sheet ends as a click on this backdrop; ignore it, or the sheet closes itself.
        if (wrap) wrap.onclick = (e) => { if (e.target === wrap && Date.now() - (sheet.t || 0) > 400) close(); };
        const ren = body.querySelector('#f-sh-ren');
        if (ren) ren.onclick = () => { sheet = null; ask = { kind: 'rename', id: f.id, value: f.name }; draw(); };
        const rm = body.querySelector('#f-sh-rm');
        if (rm) rm.onclick = () => { sheet = { id: f.id, step: 'confirm' }; draw(); };
        const del = body.querySelector('#f-sh-del');
        if (del) del.onclick = () => {
          const p = cwd === '/' ? '/' + f.name : cwd + '/' + f.name;
          sheet = null; sel = null;
          save(files.filter(x => x.id !== f.id && (!f.folder || (x.parent !== p && !(x.parent || '').startsWith(p + '/'))))); draw();
        };
        body.querySelectorAll('#f-sh-x,#f-sh-back').forEach(b => b.onclick = close);
      }
    }
    body.querySelector('#f-import').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const isText = /^text\//.test(file.type) || /\.(txt|md|json|csv|html?|js|css|m3u8?|xml|log)$/i.test(file.name);
      const rd = new FileReader();
      if (!isText && file.size > 1048576) { toast(t('This file is larger than 1 MB, which is the most that can be stored here.')); return; }
      rd.onload = () => {
        const rec = { id: 'f' + Date.now().toString(36), name: file.name, folder: false, parent: cwd };
        if (isText) {
          const text = String(rd.result);
          rec.content = text.slice(0, 200000);
          if (text.length > 200000) setTimeout(() => toast(t('This file is longer than 200,000 characters. Only the first 200,000 were kept.')), 0);
        } else { rec.bin = true; rec.mime = file.type || 'application/octet-stream'; rec.data = String(rd.result); rec.size = file.size; }
        files.push(rec);
        try { save(files); } catch { files.pop(); toast(t('Not enough storage space to keep this file.')); return; }
        draw(); showChips(body.querySelector('#f-chips'), [file]);
      };
      if (isText) rd.readAsText(file); else rd.readAsDataURL(file);
    };
    body.querySelectorAll('.f-row[data-id]').forEach(b => {
      const id = b.dataset.id;
      let t0 = null, sx = 0, sy = 0, fired = false;
      const stop = () => { if (t0) { clearTimeout(t0); t0 = null; } };
      b.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        fired = false; sx = e.clientX; sy = e.clientY;
        t0 = setTimeout(() => { fired = true; t0 = null; openSheet(id); }, 500);
      });
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointercancel', stop);
      b.addEventListener('pointerleave', stop);
      b.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) stop(); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.onclick = () => {
        if (fired) { fired = false; return; }
        const f = files.find(x => x.id === id);
        if (f.folder) { cwd = cwd === '/' ? '/' + f.name : cwd + '/' + f.name; draw(); }
        else openNote(f, files, draw, body);
      };
    });
    // Opened from a search result: show that file straight away.
    if (pendingFile) { const f = files.find(x => x.id === pendingFile); pendingFile = null; if (f) { openNote(f, files, draw, body); return; } }
  };
  draw(params);
  // re-check permission when the user returns from Android settings
  const recheck = () => { if (mode === 'device' && body.isConnected) draw(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) recheck(); });
  window.addEventListener('focus', recheck);
  return draw;
}

function openNote(f, files, back, body) {
  if (f.bin) {
    const m = f.mime || '';
    const view = /^image\//.test(m) ? `<img class="f-prev" alt="" src="${f.data}">` : /^audio\//.test(m) ? `<audio controls src="${f.data}"></audio>` : /^video\//.test(m) ? `<video controls playsinline class="f-prev" src="${f.data}"></video>` : `<p class="muted pad">${t('No preview for this file type. You can download it.')}</p>`;
    body.innerHTML = `<div class="files"><div class="f-bar"><b>${mark('clip')} <bdi dir="auto">${E(f.name)}</bdi></b><span class="f-actions"><button class="ghost small" id="n-dl">${t('Download')}</button><button class="danger small" id="n-del">${t('Delete')}</button><button class="ghost small" id="n-back">${t('Back')}</button></span></div><div class="pad center">${view}<p class="muted small">${E(m)} · ${Math.round((f.size || 0) / 1024)} KB</p></div></div>`;
    body.querySelector('#n-back').onclick = back;
    // A stored file is a data: URL; the shell takes it as bytes so the download lands in the phone's Downloads.
    body.querySelector('#n-dl').onclick = async () => {
      const r = await fetch(f.data); const blob = await r.blob();
      await saveFile(blob, f.name);
    };
    body.querySelector('#n-del').onclick = () => { save(files.filter(x => x.id !== f.id)); back(); };
    return;
  }
  body.innerHTML = `
  <div class="files">
    <div class="f-bar">
      <b>📄 <bdi dir="auto">${E(f.name)}</bdi></b>
      <span class="f-actions">
        <button class="ghost small" id="n-save">${t('Save')}</button>
        <button class="ghost small" id="n-dl">${t('Download')}</button>
        <button class="danger small" id="n-del">${t('Delete')}</button>
        <button class="ghost small" id="n-back">${t('Back')}</button>
      </span>
    </div>
    <textarea id="n-text" class="n-text" placeholder="${t('Write here')}">${E(f.content || '')}</textarea>
  </div>`;
  body.querySelector('#n-back').onclick = back;
  const ta = body.querySelector('#n-text');
  // A note that was typed into is a note the person believes is kept. Save as it is written, and
  // flush on Back, so leaving the app cannot lose the text.
  let saveTimer = null, dirty = false;
  const flush = () => {
    if (!dirty) return;
    clearTimeout(saveTimer); saveTimer = null; dirty = false;
    f.content = ta.value;
    try { save(files); } catch { toast(t('Not enough storage space to keep this note.')); return; }
    const b = body.querySelector('#n-save');
    if (b) b.textContent = t('Saved');
  };
  ta.oninput = () => {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 400);
  };
  ta.onblur = flush;
  body.querySelector('#n-back').addEventListener('click', flush);
  window.addEventListener('beforeunload', flush);
  body.querySelector('#n-save').onclick = () => { dirty = true; flush(); };
  body.querySelector('#n-dl').onclick = () => {
    const blob = new Blob([body.querySelector('#n-text').value], { type: 'text/plain' });
    saveFile(blob, f.name);
  };
  body.querySelector('#n-del').onclick = () => {
    save(files.filter(x => x.id !== f.id));
    back();
  };
}
