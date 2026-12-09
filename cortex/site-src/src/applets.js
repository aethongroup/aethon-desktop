import { mark } from './icons.js';
import { t, currentLang } from './i18n.js';
import { notesWithIds } from './notes-store.js';
import { store } from './store.js';

// Store applets: small built-in apps installed from the store catalog.
// They run fully on-device; "installing" adds them to Home. No payments.

function renderCalc(body) {
  const draw = () => {
    const hist = store.get('calcHist', []);
    body.innerHTML = `
    <div class="pad calc">
      <div class="calc-hist" id="calc-hist">${hist.length ? hist.slice(0, 3).map(h => `<button class="calc-h" data-h="${h.r}"><span>${h.e}</span> = <b>${h.r}</b></button>`).join('') : ''}</div>
      <div class="calc-display" id="calc-out" dir="ltr">0</div>
      <div class="calc-pre muted small" id="calc-pre" dir="ltr">&nbsp;</div>
      <div class="calc-grid">
        ${['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '⌫', '%']
          .map(k => `<button class="calc-key${'÷×−+'.includes(k) ? ' op' : ''}" data-k="${k}">${k}</button>`).join('')}
        <button class="calc-key eq" data-k="=">=</button>
      </div>
      <div class="row calc-tools"><button class="ghost small" id="calc-copy">${t('Copy result')}</button><button class="ghost small" id="calc-clear-h">${t('Clear history')}</button></div>
    </div>`;
    const out = body.querySelector('#calc-out'), pre = body.querySelector('#calc-pre');
    let expr = '', last = '';
    const norm = (x) => x.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/(\d+\.?\d*)%/g, '($1/100)');
    // safe arithmetic parser: numbers, + - * /, parentheses. No eval.
    const calc = (s) => {
      const toks = s.match(/(\d+\.?\d*)|[+\-*/()]/g);
      if (!toks) throw 0;
      let pos = 0;
      const peek = () => toks[pos];
      const num = () => {
        let v = atom();
        while (peek() === '*' || peek() === '/') { const op = toks[pos++]; const b = atom(); v = op === '*' ? v * b : v / b; }
        return v;
      };
      const atom = () => {
        if (peek() === '(') { pos++; const v = sum(); if (peek() === ')') pos++; return v; }
        if (peek() === '-') { pos++; return -atom(); }
        const tk = toks[pos++];
        if (tk === undefined || isNaN(+tk)) throw 0;
        return +tk;
      };
      const sum = () => {
        let v = num();
        while (peek() === '+' || peek() === '-') { const op = toks[pos++]; const b = num(); v = op === '+' ? v + b : v - b; }
        return v;
      };
      const r = sum();
      if (pos !== toks.length || !isFinite(r)) throw 0;
      return Math.round(r * 1e10) / 1e10;
    };
    const show = () => {
      out.textContent = expr || '0';
      let pv = '\u00a0';
      if (expr && /[+\-*/×÷−%]/.test(expr.slice(1))) { try { pv = '= ' + calc(norm(expr)); } catch {} }
      pre.textContent = pv;
    };
    const press = (k) => {
      if (k === 'C') expr = '';
      else if (k === '⌫') expr = expr.slice(0, -1);
      else if (k === '±') { expr = expr.startsWith('−') ? expr.slice(1) : (expr ? '−' + expr : expr); }
      else if (k === '=') {
        if (!expr) return;
        try {
          const r = String(calc(norm(expr)));
          const h = store.get('calcHist', []); h.unshift({ e: expr, r }); store.set('calcHist', h.slice(0, 20));
          last = r; expr = r; draw2(); return;
        } catch { expr = ''; out.textContent = t('Error'); pre.textContent = '\u00a0'; return; }
      } else expr += k;
      show();
    };
    const draw2 = () => {
      const h = store.get('calcHist', []);
      body.querySelector('#calc-hist').innerHTML = h.slice(0, 3).map(x => `<button class="calc-h" data-h="${x.r}"><span>${x.e}</span> = <b>${x.r}</b></button>`).join('');
      wireHist(); show();
    };
    const wireHist = () => body.querySelectorAll('.calc-h').forEach(b => b.onclick = () => { expr = b.dataset.h; show(); });
    body.querySelectorAll('.calc-key').forEach(b => b.onclick = () => press(b.dataset.k));
    wireHist();
    body.querySelector('#calc-copy').onclick = () => { try { navigator.clipboard.writeText(expr || last || '0'); } catch {} };
    body.querySelector('#calc-clear-h').onclick = () => { store.set('calcHist', []); draw2(); };
    // hardware keyboard
    const keyh = (e) => {
      if (!body.isConnected) return document.removeEventListener('keydown', keyh);
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const m = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫', Escape: 'C' }; const k = m[e.key] || e.key;
      if (/^[0-9+().%]$/.test(k) || ['×', '÷', '−', '=', '⌫', 'C'].includes(k)) { e.preventDefault(); press(k); }
    };
    document.addEventListener('keydown', keyh);
    show();
  };
  draw();
  return draw;
}

const escH = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function renderNotes(body, params = {}) {
  let q = params.q || '', edit = -1, hl = params.noteId || null;
  const draw = (p) => {
    if (p && p.q != null) q = p.q;
    if (p && p.noteId) hl = p.noteId;
    const all = notesWithIds().map(n => ({ ...n, text: String(n.text).replace(/&lt;/g, '<').replace(/&amp;/g, '&') }));
    const idx = all.map((n, i) => i).filter(i => !q || all[i].text.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (all[b].pin ? 1 : 0) - (all[a].pin ? 1 : 0));
    body.innerHTML = `
    <div class="pad notes">
      <div class="row"><input id="note-new" maxlength="500" placeholder="${t('Write a note...')}"><button class="cta small" id="note-add">${t('Add')}</button></div>
      ${q ? `<div class="row"><span class="muted small">${t('Filtered to your search')}</span><button class="ghost small" id="note-clr">${t('Show all')}</button></div>` : ''}
      ${all.length > 3 ? `<input id="note-q" class="note-q" value="${escH(q)}" placeholder="${t('Search notes')}">` : ''}
      <div class="note-list">
        ${idx.map(i => { const n = all[i]; return edit === i
          ? `<div class="note-item"><textarea id="note-ed" maxlength="500" rows="3">${escH(n.text)}</textarea><div class="row"><button class="cta small" data-save="${i}">${t('Save')}</button><button class="ghost small" data-cancel="1">${t('Cancel')}</button></div></div>`
          : `<div class="note-item${n.pin ? ' pinned' : ''}${hl && n.id === hl ? ' hl' : ''}"><p>${n.pin ? mark('pin') + ' ' : ''}${escH(n.text)}</p><span class="np-time">${new Date(n.time).toLocaleDateString(currentLang())}</span>
            <div class="row"><button class="ghost small" data-pin="${i}">${n.pin ? t('Unpin') : t('Pin')}</button><button class="ghost small" data-edit="${i}">${t('Edit')}</button><button class="ghost small" data-copy="${i}">${t('Copy')}</button><button class="ghost small" data-del="${i}">${t('Delete')}</button></div></div>`; }).join('')
          || `<p class="muted">${q ? t('No matching notes.') : t('No notes yet.')}</p>`}
      </div>
      <p class="muted small">${t('Notes are saved on this device only.')}</p>
    </div>`;
    const save = (list) => { store.set('notes', list.slice(0, 200)); draw(); };
    const add = () => {
      const v = body.querySelector('#note-new').value.trim(); if (!v) return;
      save([{ text: v, time: Date.now() }, ...all]);
    };
    const hlEl = body.querySelector('.note-item.hl'); if (hlEl && hlEl.scrollIntoView) hlEl.scrollIntoView({ block: 'center' });
    const nc = body.querySelector('#note-clr'); if (nc) nc.onclick = () => { q = ''; draw(); };
    body.querySelector('#note-add').onclick = add;
    body.querySelector('#note-new').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    const qi = body.querySelector('#note-q');
    if (qi) qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; draw(); const n = body.querySelector('#note-q'); n.focus(); n.setSelectionRange(pos, pos); };
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const l = all.slice(); l.splice(+b.dataset.del, 1); save(l); });
    body.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => { const l = all.slice(); l[+b.dataset.pin] = { ...l[+b.dataset.pin], pin: !l[+b.dataset.pin].pin }; save(l); });
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { edit = +b.dataset.edit; draw(); const e = body.querySelector('#note-ed'); if (e) e.focus(); });
    body.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => { try { navigator.clipboard.writeText(all[+b.dataset.copy].text); b.textContent = t('Copied'); } catch {} });
    body.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { const v = body.querySelector('#note-ed').value.trim(); const l = all.slice(); if (v) l[+b.dataset.save] = { ...l[+b.dataset.save], text: v }; edit = -1; save(l); });
    body.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => { edit = -1; draw(); });
  };
  draw();
  return draw;
}

const CLOCK_CITIES = [
  { nameKey: 'Cairo', tz: 'Africa/Cairo' },
  { nameKey: 'London', tz: 'Europe/London' },
  { nameKey: 'New York', tz: 'America/New_York' },
  { nameKey: 'Dubai', tz: 'Asia/Dubai' },
  { nameKey: 'Tokyo', tz: 'Asia/Tokyo' },
  { nameKey: 'Riyadh', tz: 'Asia/Riyadh' },
  { nameKey: 'Istanbul', tz: 'Europe/Istanbul' },
  { nameKey: 'Paris', tz: 'Europe/Paris' },
  { nameKey: 'Berlin', tz: 'Europe/Berlin' },
  { nameKey: 'Moscow', tz: 'Europe/Moscow' },
  { nameKey: 'Mumbai', tz: 'Asia/Kolkata' },
  { nameKey: 'Singapore', tz: 'Asia/Singapore' },
  { nameKey: 'Beijing', tz: 'Asia/Shanghai' },
  { nameKey: 'Sydney', tz: 'Australia/Sydney' },
  { nameKey: 'Los Angeles', tz: 'America/Los_Angeles' },
  { nameKey: 'Sao Paulo', tz: 'America/Sao_Paulo' },
  { nameKey: 'Lagos', tz: 'Africa/Lagos' },
  { nameKey: 'Johannesburg', tz: 'Africa/Johannesburg' },
];

function renderClock(body) {
  let timer = 0, adding = false;
  const draw = () => {
    const sel = store.get('clockCities', [0, 1, 2, 3, 4]).filter(i => CLOCK_CITIES[i]);
    const h24 = store.get('clock24', false);
    body.innerHTML = `
    <div class="pad">
      <div class="row"><button class="ghost small" id="ck-fmt">${h24 ? t('24-hour') : t('12-hour')}</button><button class="cta small" id="ck-add">${adding ? t('Done') : t('Add city')}</button></div>
      <div class="clock-list">
        ${sel.map(i => { const c = CLOCK_CITIES[i]; return `<div class="clock-row"><div><b>${t(c.nameKey)}</b><div class="muted small ck-sub" data-s="${i}"></div></div><span class="clock-time" data-i="${i}" dir="ltr">--:--</span>${adding ? `<button class="ghost small" data-rm="${i}">✕</button>` : ''}</div>`; }).join('') || `<p class="muted">${t('No cities. Tap Add city.')}</p>`}
      </div>
      ${adding ? `<div class="ck-pick">${CLOCK_CITIES.map((c, i) => sel.includes(i) ? '' : `<button class="ghost small" data-add="${i}">+ ${t(c.nameKey)}</button>`).join('')}</div>` : ''}
    </div>`;
    const tick = () => {
      const now = new Date();
      const myOff = -now.getTimezoneOffset();
      body.querySelectorAll('.clock-time').forEach(el => {
        const c = CLOCK_CITIES[+el.dataset.i];
        try {
          const loc = currentLang();
          el.textContent = now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: !h24, timeZone: c.tz });
          const sub = body.querySelector(`.ck-sub[data-s="${el.dataset.i}"]`);
          const parts = new Intl.DateTimeFormat('en-US', { timeZone: c.tz, timeZoneName: 'longOffset' }).formatToParts(now).find(p => p.type === 'timeZoneName').value;
          const m = parts.match(/([+-])(\d+)(?::(\d+))?/); const off = m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + (+m[3] || 0)) : 0;
          const d = Math.round((off - myOff) / 60 * 10) / 10;
          const day = now.toLocaleDateString(loc, { weekday: 'short', timeZone: c.tz });
          sub.textContent = `${day} · ${d === 0 ? t('Same as you') : (d > 0 ? '+' : '') + d + 'h'}`;
        } catch { el.textContent = '--:--'; }
      });
    };
    tick();
    clearInterval(timer);
    timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); tick(); }, 10000);
    body.querySelector('#ck-fmt').onclick = () => { store.set('clock24', !h24); draw(); };
    body.querySelector('#ck-add').onclick = () => { adding = !adding; draw(); };
    body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { store.set('clockCities', sel.filter(i => i !== +b.dataset.rm)); draw(); });
    body.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { store.set('clockCities', [...sel, +b.dataset.add]); draw(); });
  };
  draw();
  return draw;
}


// ---------- Timer: stopwatch + countdown ----------
function renderTimer(body) {
  let mode = 'sw', sw = { run: false, base: 0, start: 0, laps: [] }, cd = { run: false, end: 0, left: 300000 }, raf = 0;
  const fmt = (ms, cs) => { const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60), r = s - m * 60; return String(Math.floor(m / 60) > 0 ? Math.floor(m / 60) + ':' : '') + String(m % 60).padStart(2, '0') + ':' + (cs ? r.toFixed(2).padStart(5, '0') : String(Math.floor(r)).padStart(2, '0')); };
  const draw = () => {
    body.innerHTML = `<div class="pad tm">
      <div class="row"><button class="${mode === 'sw' ? 'cta' : 'ghost'} small" data-m="sw">${t('Stopwatch')}</button><button class="${mode === 'cd' ? 'cta' : 'ghost'} small" data-m="cd">${t('Countdown')}</button></div>
      <div class="tm-big" id="tm-big" dir="ltr">0:00</div>
      ${mode === 'cd' ? `<div class="row tm-presets">${[1, 5, 10, 25].map(m => `<button class="ghost small" data-p="${m}">${m} ${t('min')}</button>`).join('')}</div>` : ''}
      <div class="row"><button class="cta" id="tm-go">${t('Start')}</button><button class="ghost" id="tm-rs">${mode === 'sw' ? t('Lap') : t('Reset')}</button>${mode === 'sw' ? `<button class="ghost" id="tm-clr">${t('Reset')}</button>` : ''}</div>
      <div class="tm-laps" dir="ltr">${mode === 'sw' ? sw.laps.map((l, i) => `<div class="tm-lap"><span>#${sw.laps.length - i}</span><b>${fmt(l, true)}</b></div>`).join('') : ''}</div>
    </div>`;
    const big = body.querySelector('#tm-big'), go = body.querySelector('#tm-go');
    const cur = () => mode === 'sw' ? sw.base + (sw.run ? performance.now() - sw.start : 0) : (cd.run ? cd.end - performance.now() : cd.left);
    const tick = () => {
      if (!body.isConnected) return;
      const v = cur();
      if (mode === 'cd' && cd.run && v <= 0) { cd.run = false; cd.left = 0; try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch {} big.textContent = t('Time is up'); go.textContent = t('Start'); return; }
      big.textContent = fmt(v, mode === 'sw'); raf = (sw.run || cd.run) ? requestAnimationFrame(tick) : 0;
    };
    const lab = () => { go.textContent = (mode === 'sw' ? sw.run : cd.run) ? t('Pause') : t('Start'); };
    lab(); big.textContent = fmt(cur(), mode === 'sw'); if (sw.run || cd.run) tick();
    body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { cancelAnimationFrame(raf); mode = b.dataset.m; draw(); });
    body.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { cd = { run: false, end: 0, left: +b.dataset.p * 60000 }; draw(); });
    go.onclick = () => {
      if (mode === 'sw') { if (sw.run) { sw.base += performance.now() - sw.start; sw.run = false; } else { sw.start = performance.now(); sw.run = true; } }
      else { if (cd.run) { cd.left = cd.end - performance.now(); cd.run = false; } else if (cd.left > 0) { cd.end = performance.now() + cd.left; cd.run = true; } }
      cancelAnimationFrame(raf); lab(); tick();
    };
    body.querySelector('#tm-rs').onclick = () => {
      if (mode === 'sw') { if (sw.run) { sw.laps.unshift(cur() - sw.laps.reduce((a, b) => a + b, 0)); draw(); } }
      else { cd = { run: false, end: 0, left: 300000 }; draw(); }
    };
    const c = body.querySelector('#tm-clr'); if (c) c.onclick = () => { sw = { run: false, base: 0, start: 0, laps: [] }; draw(); };
  };
  draw();
  return draw;
}

// ---------- Unit converter ----------
const UNITS = {
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254, yd: 0.9144 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125 },
  volume: { L: 1, mL: 0.001, gal: 3.785411784, cup: 0.2365882365 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, kn: 0.514444 },
  data: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
};
function renderConvert(body) {
  let cat = 'length', from = 'm', to = 'km', val = '1';
  const conv = () => {
    if (cat === 'temp') { const v = parseFloat(val); if (isNaN(v)) return ''; const c = from === 'C' ? v : from === 'F' ? (v - 32) * 5 / 9 : v - 273.15; const r = to === 'C' ? c : to === 'F' ? c * 9 / 5 + 32 : c + 273.15; return String(Math.round(r * 1e6) / 1e6); }
    const v = parseFloat(val); if (isNaN(v)) return ''; const U = UNITS[cat]; return String(Math.round(v * U[from] / U[to] * 1e8) / 1e8);
  };
  const names = () => cat === 'temp' ? ['C', 'F', 'K'] : Object.keys(UNITS[cat]);
  const draw = () => {
    const ns = names();
    body.innerHTML = `<div class="pad cv">
      <div class="cv-cats">${[['length', t('Length')], ['mass', t('Mass')], ['volume', t('Volume')], ['speed', t('Speed')], ['data', t('Data')], ['temp', t('Temperature')]].map(([k, l]) => `<button class="${cat === k ? 'cta' : 'ghost'} small" data-c="${k}">${l}</button>`).join('')}</div>
      <div class="cv-row"><input id="cv-v" type="number" inputmode="decimal" value="${val}" dir="ltr"><select id="cv-f">${ns.map(n => `<option${n === from ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><button class="ghost small" id="cv-sw">⇅ ${t('Swap')}</button></div>
      <div class="cv-row"><output id="cv-o" class="cv-out" dir="ltr">${conv()}</output><select id="cv-t">${ns.map(n => `<option${n === to ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>`;
    const upd = () => { body.querySelector('#cv-o').textContent = conv(); };
    body.querySelector('#cv-v').oninput = (e) => { val = e.target.value; upd(); };
    body.querySelector('#cv-f').onchange = (e) => { from = e.target.value; upd(); };
    body.querySelector('#cv-t').onchange = (e) => { to = e.target.value; upd(); };
    body.querySelector('#cv-sw').onclick = () => { [from, to] = [to, from]; draw(); };
    body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; const n = names(); from = n[0]; to = n[1]; draw(); });
  };
  draw();
  return draw;
}

// ---------- Tasks ----------
function renderTodo(body, params = {}) {
  let filter = 'all', q = params.q || '';
  const draw = (p) => {
    if (p && p.q != null) q = p.q;
    const all = store.get('todos', []);
    const list = all.map((x, i) => ({ ...x, i })).filter(x => filter === 'all' || (filter === 'done' ? x.done : !x.done))
      .filter(x => !q || String(x.text).toLowerCase().includes(q.toLowerCase()));
    const left = all.filter(x => !x.done).length;
    body.innerHTML = `<div class="pad todo">
      <div class="row"><input id="td-new" maxlength="120" placeholder="${t('Add a task...')}"><button class="cta small" id="td-add">${t('Add')}</button></div>
      <div class="row td-f">${[['all', t('All')], ['open', t('Open')], ['done', t('Done')]].map(([k, l]) => `<button class="${filter === k ? 'cta' : 'ghost'} small" data-f="${k}">${l}</button>`).join('')}<span class="muted small td-left">${left} ${t('open')}</span></div>
      ${q ? `<div class="row"><span class="muted small">${t('Filtered to your search')}</span><button class="ghost small" id="td-qclr">${t('Show all')}</button></div>` : ''}
      <div class="note-list">${list.map(x => `<div class="note-item td-item${x.done ? ' done' : ''}"><label><input type="checkbox" data-t="${x.i}"${x.done ? ' checked' : ''}> <span>${escH(x.text)}</span></label><button class="ghost small" data-d="${x.i}">✕</button></div>`).join('') || `<p class="muted">${t('Nothing here.')}</p>`}</div>
      ${all.some(x => x.done) ? `<button class="ghost small" id="td-clr">${t('Clear done')}</button>` : ''}
      <p class="muted small">${t('Tasks are saved on this device only.')}</p></div>`;
    const add = () => { const v = body.querySelector('#td-new').value.trim(); if (!v) return; store.set('todos', [{ text: v, done: false, time: Date.now() }, ...all].slice(0, 300)); draw(); };
    const qc = body.querySelector('#td-qclr'); if (qc) qc.onclick = () => { q = ''; draw(); };
    body.querySelector('#td-add').onclick = add;
    body.querySelector('#td-new').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    body.querySelectorAll('[data-t]').forEach(b => b.onchange = () => { const l = all.slice(); l[+b.dataset.t] = { ...l[+b.dataset.t], done: b.checked }; store.set('todos', l); draw(); });
    body.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const l = all.slice(); l.splice(+b.dataset.d, 1); store.set('todos', l); draw(); });
    const c = body.querySelector('#td-clr'); if (c) c.onclick = () => { store.set('todos', all.filter(x => !x.done)); draw(); };
  };
  draw();
  return draw;
}

export const APPLETS = {
  calc: { icon: 'calc', nameKey: 'Calculator',  descKey: 'A safe on-device calculator.', render: renderCalc },
  notes: { icon: 'notes', nameKey: 'Notes',       descKey: 'Quick notes saved on this device.', render: renderNotes },
  timer: { icon: 'timer', nameKey: 'Timer', descKey: 'Stopwatch with laps and a countdown timer.', render: renderTimer },
  convert: { icon: 'convert', nameKey: 'Converter', descKey: 'Convert length, mass, volume, speed, data and temperature.', render: renderConvert },
  todo: { icon: 'todo', nameKey: 'Tasks', descKey: 'A simple to-do list saved on this device.', render: renderTodo },
  clock: { icon: 'clock', nameKey: 'World Clock', descKey: 'Time in five cities, live.', render: renderClock },
};
