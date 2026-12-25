'use strict';
/* LUCID Island - renderer.
   One surface, several states: idle strip, now-playing strip, timer strip,
   hover peek, expanded panel, settings sheet, and a transient notification.
   Everything reads from the same state object the shell gets over the pipe. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

const island = $('#island');
const state = {
  nowPlaying: null, timer: { status: 'idle', remainingMs: 0, durationMs: 0 }, notifications: [], calendar: [],
  settings: {}, view: 'idle', theme: 'dark', geometry: { scale: 1, workArea: { width: 1280, height: 800 } },
  lyrics: [], shelf: [], todos: [], pomodoro: false, volume: 0.5, muted: false, agent: null,
};

const SIZES = {
  idle: { w: 132, h: 32, r: 16 },
  media: { w: 306, h: 34, r: 17 },
  timer: { w: 206, h: 34, r: 17 },
  peek: { w: 392, h: 48, r: 24 },
  panel: { w: 396, h: 470, r: 26 },
  settings: { w: 470, h: 452, r: 24 },
  toast: { w: 348, h: 56, r: 20 },
};

let hoverTimer = null;
let peekArmed = false;
let inPeek = false;
let toastTimer = null;
let currentToast = null;
let focusInIsland = false;
let ticking = null;

/* ---------------- geometry / pointer ---------------- */

const PAD = 14; // shadow margin inside the window

function applySize(view, animate = true) {
  const s = SIZES[view] || SIZES.idle;
  island.style.transition = animate ? '' : 'none';
  island.style.width = s.w + 'px';
  island.style.height = s.h + 'px';
  island.style.borderRadius = s.r + 'px';
  if (!animate) requestAnimationFrame(() => { island.style.transition = ''; });
  window.lucid.resize(s.w + PAD * 2, s.h + PAD * 2);
}

function setView(view) {
  if (state.view === view) return;
  state.view = view;
  island.dataset.view = view;
  applySize(view);
  if (view === 'panel') renderPanel();
  if (view === 'settings') { $('#sheet').classList.add('open'); renderSheet(); requestAnimationFrame(syncSettingsHeight); }
  else $('#sheet').classList.remove('open');
  updatePointerState();
}

function islandRect() { return island.getBoundingClientRect(); }

function pointIn(rect, x, y) {
  const pad = 4;
  return x >= rect.left - pad && x <= rect.right + pad && y >= rect.top - pad && y <= rect.bottom + pad;
}

let lastOver = false;
function updatePointerState() {
  // The window is click-through; we only take the mouse while the pointer is
  // on the island itself, so nothing else on screen loses a click.
  const over = lastOver || inPeek;
  if (over !== window.__over) {
    window.__over = over;
    window.lucid.pointer(over);
  }
}

document.addEventListener('mousemove', (e) => {
  const r = islandRect();
  const over = pointIn(r, e.clientX, e.clientY);
  if (over !== lastOver) {
    lastOver = over;
    if (over) armPeek(); else disarmPeek();
    updatePointerState();
  }
});

document.addEventListener('mouseleave', () => { lastOver = false; disarmPeek(); updatePointerState(); });

function armPeek() {
  if (state.view === 'panel' || state.view === 'settings') return;
  clearTimeout(hoverTimer);
  const delay = Number(state.settings.peekDelayMs ?? 260);
  hoverTimer = setTimeout(() => {
    if (!lastOver) return;
    if (state.settings.expandOnHover) openPanel();
    else if (state.view !== 'peek') { inPeek = true; setView('peek'); }
  }, delay);
}

function disarmPeek() {
  clearTimeout(hoverTimer);
  if (state.view === 'peek') { inPeek = false; setView(baseView()); }
}

function baseView() {
  const t = state.timer;
  if (t && (t.status === 'running' || t.status === 'paused')) return 'timer';
  if (state.nowPlaying && state.nowPlaying.title) return 'media';
  return 'idle';
}

/* ---------------- clock ---------------- */

function tickClock() {
  const d = new Date();
  const h24 = state.settings.clock24 !== false;
  let hh = d.getHours();
  let suffix = '';
  if (!h24) { suffix = hh >= 12 ? ' PM' : ' AM'; hh = hh % 12 || 12; }
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = state.settings.showSeconds ? ':' + String(d.getSeconds()).padStart(2, '0') : '';
  const txt = `${hh}:${mm}${ss}${suffix}`;
  const c = $('.t-clock');
  if (c && c.textContent !== txt) c.textContent = txt;
  if (state.nowPlaying) renderProgress();
  if (state.timer.status === 'running') renderTimer();
  if (state.lyrics.length) renderLyric();
  renderCalendar();
}

function startClock() {
  if (ticking) clearInterval(ticking);
  tickClock();
  ticking = setInterval(tickClock, 1000);
}


/* ---------------- language ---------------- */
/* Arabic is the default chrome, English is the fallback. Player-supplied text
   (titles, artists) is never translated; only what LUCID owns. */
const I18N = {
  ar: {
    settings: 'الإعدادات', close: 'إغلاق', timer: 'المؤقت', start: 'ابدأ', pause: 'إيقاف مؤقت',
    resume: 'استمرار', reset: 'تصفير', focus: 'تركيز', shelf: 'الرف', clearAll: 'مسح الكل',
    dropFiles: 'أسقط الملفات هنا', todo: 'المهام', addTask: 'أضف مهمة', add: 'إضافة',
    notifications: 'الإشعارات', clear: 'مسح', askLucid: 'اسأل لوسيد',
    nothingWaiting: 'لا يوجد جديد', nothingPlaying: 'لا شيء يعمل الآن',
    playSomething: 'شغّل شيئًا وسيظهر هنا', open: 'مفتوحة',
    calendar: 'التقويم', nothingScheduled: 'لا مواعيد', now: 'الآن',
    inMin: 'خلال {n} دقيقة', inHour: 'خلال {n} ساعة', done: 'انتهى', paused: 'متوقف',
    tabGeneral: 'عام', tabDisplay: 'الشاشة', tabAppearance: 'المظهر', tabMusic: 'الموسيقى والكلمات',
    tabTimer: 'المؤقت', tabShelf: 'الرف', tabHud: 'التنبيهات المنبثقة', tabAbout: 'حول',
    theme: 'الثيم', themeSystem: 'حسب ويندوز', themeDark: 'زجاج داكن', themeLight: 'زجاج فاتح',
    agentRunning: 'جارٍ التنفيذ', agentDone: 'تم', agentStopped: 'متوقف', agentWaiting: 'بانتظارك',
    agentStop: 'إيقاف', agentProgress: '{n} من {m}', dismiss: 'إخفاء', mute: 'كتم',
    cannotUndo: 'لا يمكن التراجع عن هذه الخطوة', break: 'استراحة',
  },
  en: {
    settings: 'Settings', close: 'Close', timer: 'Timer', start: 'Start', pause: 'Pause',
    resume: 'Resume', reset: 'Reset', focus: 'Focus', shelf: 'Shelf', clearAll: 'Clear all',
    dropFiles: 'Drop files here', todo: 'To-do', addTask: 'Add a task', add: 'Add',
    notifications: 'Notifications', clear: 'Clear', askLucid: 'Ask LUCID',
    nothingWaiting: 'Nothing waiting', nothingPlaying: 'Nothing playing',
    playSomething: 'Play something and it shows up here', open: 'open',
    calendar: 'Calendar', nothingScheduled: 'Nothing scheduled', now: 'Now',
    inMin: 'In {n} min', inHour: 'In {n} h', done: 'Done', paused: 'Paused',
    tabGeneral: 'General', tabDisplay: 'Display', tabAppearance: 'Appearance', tabMusic: 'Music and lyrics',
    tabTimer: 'Timer', tabShelf: 'Shelf', tabHud: 'HUD and popups', tabAbout: 'About',
    theme: 'Theme', themeSystem: 'Follow Windows', themeDark: 'Dark glass', themeLight: 'Light glass',
    agentRunning: 'Working', agentDone: 'Done', agentStopped: 'Stopped', agentWaiting: 'Needs you',
    agentStop: 'Stop', agentProgress: '{n} of {m}', dismiss: 'Dismiss', mute: 'Mute',
    cannotUndo: 'This step cannot be undone', break: 'Break',
  },
};

/* The island opens in LUCID's fixed default, English, and only a pick in its own settings changes that.
   It used to read navigator.language, which is the Windows display language (his rule, 2026-12-25). */
function lang() {
  const l = state.settings.language;
  return l === 'ar' ? 'ar' : 'en';
}

function tr(key, vars) {
  const dict = I18N[lang()] || I18N.ar;
  let out = dict[key] || I18N.en[key] || key;
  if (vars) for (const k of Object.keys(vars)) out = out.replace('{' + k + '}', String(vars[k]));
  return out;
}

function applyLanguage() {
  const l = lang();
  document.documentElement.setAttribute('lang', l);
  document.documentElement.setAttribute('dir', l === 'ar' ? 'rtl' : 'ltr');
  $$('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  $$('[data-i18n-title]').forEach((n) => { n.title = t(n.dataset.i18nTitle); });
  $$('[data-i18n-ph]').forEach((n) => { n.placeholder = t(n.dataset.i18nPh); });
}

/* ---------------- formatting ---------------- */

function mmss(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clockish(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function bytes(n) {
  if (!n && n !== 0) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}

function isRTL(text) { return /[\u0600-\u06FF]/.test(text || ''); }
/* ---------------- now playing ---------------- */

function renderMedia() {
  const np = state.nowPlaying;
  const hasTrack = !!(np && np.title);
  const strip = $('.strip-media');
  if (strip) {
    $('.t-title', strip).textContent = hasTrack ? np.title : '';
    $('.t-artist', strip).textContent = hasTrack ? (np.artist || '') : '';
    const art = $('.strip-art', strip);
    if (hasTrack && np.artUrl) { art.src = np.artUrl; art.style.display = ''; } else { art.removeAttribute('src'); art.style.display = 'none'; }
    const eq = $('.eq', strip);
    eq.classList.toggle('paused', !(hasTrack && np.playing));
    strip.setAttribute('dir', isRTL(hasTrack ? np.title : '') ? 'rtl' : 'ltr');
  }

  const pa = $('.peek-art');
  if (pa) { if (hasTrack && np.artUrl) { pa.src = np.artUrl; pa.style.visibility = 'visible'; } else { pa.removeAttribute('src'); pa.style.visibility = 'hidden'; } }
  const pt = $('.pk-title'); if (pt) pt.textContent = hasTrack ? np.title : 'LUCID';
  const ps = $('.pk-sub'); if (ps) ps.textContent = hasTrack ? [np.artist, np.album].filter(Boolean).join(' · ') : tr('nothingPlaying');

  const art = $('.np-art');
  if (hasTrack && np.artUrl) { art.src = np.artUrl; art.style.visibility = 'visible'; }
  else { art.removeAttribute('src'); art.style.visibility = 'hidden'; }
  $('.np-title').textContent = hasTrack ? np.title : tr('nothingPlaying');
  $('.np-artist').textContent = hasTrack ? [np.artist, np.album].filter(Boolean).join(' · ') : tr('playSomething');
  $('.np-src').textContent = hasTrack ? (np.source || '') : '';
  $('.np-body').setAttribute('dir', isRTL(hasTrack ? np.title : '') ? 'rtl' : 'ltr');

  $$('[data-media="toggle"]').forEach((b) => {
    b.classList.toggle('is-playing', !!(hasTrack && np.playing));
    const p = $('.ic-play', b); const q = $('.ic-pause', b);
    if (p && q) { p.style.display = np && np.playing ? 'none' : ''; q.style.display = np && np.playing ? '' : 'none'; }
  });
  const mascot = $('#mascot');
  if (mascot) {
    mascot.classList.toggle('happy', !!(np && np.playing));
    mascot.style.display = state.settings.mascot === false ? 'none' : '';
  }
  renderProgress();
  renderLyric();
  if (!['panel','settings','peek','toast'].includes(state.view)) setView(baseView());
}

let posAnchor = 0;
let posAnchorAt = 0;
function renderProgress() {
  const np = state.nowPlaying;
  if (!np || !np.durationMs) {
    $('.np-fill').style.width = '0%';
    $('.np-pos').textContent = '0:00';
    $('.np-dur').textContent = '0:00';
    return;
  }
  const elapsed = np.playing ? (np.positionMs + (Date.now() - (np.updatedAt || Date.now()))) : np.positionMs;
  const pct = Math.max(0, Math.min(100, (elapsed / np.durationMs) * 100));
  $('.np-fill').style.width = pct + '%';
  $('.np-knob').style.left = pct + '%';
  $('.np-pos').textContent = clockish(elapsed);
  $('.np-dur').textContent = clockish(np.durationMs);
}

function renderLyric() {
  const box = $('.np-lyric');
  const np = state.nowPlaying;
  const line = currentLyric(np);
  if (line) { box.textContent = line; box.classList.add('on'); }
  else { box.textContent = ''; box.classList.remove('on'); }
}

function currentLyric(np) {
  if (!np || !state.lyrics.length) return '';
  const t = np.playing ? np.positionMs + (Date.now() - (np.updatedAt || Date.now())) : np.positionMs;
  let cur = '';
  for (const l of state.lyrics) { if (l.at <= t) cur = l.text; else break; }
  return cur;
}

/* ---------------- timer ---------------- */

function renderTimer() {
  const t = state.timer;
  const running = t.status === 'running';
  const left = Math.max(0, t.remainingMs || 0);
  const txt = mmss(left);
  const strip = $('.strip-timer');
  $('.t-count', strip).textContent = txt;
  const ring = $('.ring-fg', strip);
  const total = t.durationMs || 0;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  ring.style.strokeDashoffset = String(97.4 * (1 - frac));
  $('.tm-digits').textContent = txt;
  const phaseTxt = t.phase === 'break' ? tr('break') : t.phase === 'focus' ? tr('focus') : (state.pomodoro ? tr('focus') : tr('timer'));
  const roundTxt = t.phase && t.round ? ' · ' + t.round : '';
  $('.tm-label').textContent = t.status === 'done' ? tr('done') : (t.status === 'paused' ? tr('paused') + roundTxt : phaseTxt + roundTxt);
  const btn = $('[data-timer="toggle"]');
  if (btn) btn.textContent = running ? tr('pause') : (left > 0 && t.status !== 'idle' ? tr('resume') : tr('start'));
  if (!['panel','settings','peek','toast'].includes(state.view)) setView(baseView());
}

/* ---------------- notifications ---------------- */

function renderNotifications() {
  const list = $('.notif-list');
  list.innerHTML = '';
  if (!state.notifications.length) {
    list.appendChild(el('li', 'empty', tr('nothingWaiting')));
    return;
  }
  for (const n of state.notifications.slice(0, 6)) {
    const li = el('li');
    const body = el('div');
    body.style.minWidth = '0';
    body.appendChild(el('div', 'n-src', n.source || 'LUCID'));
    body.appendChild(el('div', 'n-title', n.title || ''));
    if (n.body) body.appendChild(el('div', 'n-body', n.body));
    const x = el('button', 'ghost n-x');
    x.dataset.dismiss = n.id;
    x.title = tr('dismiss');
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    li.appendChild(x);
    li.appendChild(body);
    list.appendChild(li);
  }
  const badge = $('.strip-badge');
  if (badge) badge.style.display = state.notifications.length ? 'flex' : 'none';
}

function showToast(n) {
  currentToast = n;
  $('.toast-src').textContent = n.source || 'LUCID';
  $('.toast-title').textContent = n.title || '';
  $('.toast-text').textContent = n.body || '';
  if (state.view === 'panel' || state.view === 'settings') return;
  setView('toast');
  clearTimeout(toastTimer);
  const ms = Number(state.settings.notifyDurationMs || 5200);
  toastTimer = setTimeout(() => { if (state.view === 'toast') setView(baseView()); }, ms);
}

/* ---------------- calendar ---------------- */

function renderCalendar() {
  const next = (state.calendar || [])[0];
  const when = $('.cal-when');
  const title = $('.cal-title');
  if (!when) return;
  if (!next) { when.textContent = tr('calendar'); title.textContent = tr('nothingScheduled'); return; }
  const start = new Date(next.start);
  const mins = Math.round((start.getTime() - Date.now()) / 60000);
  const time = start.toLocaleTimeString(lang() === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  when.textContent = mins > 0
    ? `${mins < 60 ? tr('inMin', { n: mins }) : tr('inHour', { n: Math.round(mins / 60) })} · ${time}`
    : (mins > -60 ? tr('now') : time);
  title.textContent = next.title || '';
}

/* ---------------- panel ---------------- */

// The agent card is the one part of the panel whose height is not known when
// it opens: its footer and notice are free text. Everything here wraps and the
// panel height follows the measured card, so a long footer grows the card
// instead of being cut off.
function renderAgent() {
  const card = $('.card.agent');
  if (!card) return;
  const a = state.agent;
  if (!a) return;
  card.setAttribute('data-state', a.state || 'running');

  const title = $('.ag-title', card);
  if (title) title.textContent = a.title || '';
  const st = $('.ag-state', card);
  if (st) {
    const k = a.state === 'done' ? 'agentDone' : a.state === 'stopped' ? 'agentStopped' : a.state === 'waiting' ? 'agentWaiting' : 'agentRunning';
    st.textContent = tr(k);
    st.hidden = !a.title;
  }

  const list = $('.ag-steps', card);
  if (list) {
    list.textContent = '';
    const steps = (a.steps || []).filter((x) => x && x.label);
    steps.forEach((x) => {
      const li = el('li', x.done ? 'done' : '');
      li.appendChild(el('span', 'dot'));
      li.appendChild(el('span', 'lbl', x.label));
      list.appendChild(li);
    });
    list.hidden = steps.length === 0;
  }

  const prog = $('.ag-prog', card);
  if (prog) {
    if (a.progress && a.progress.max > 0) {
      prog.hidden = false;
      const pct = Math.max(0, Math.min(100, (a.progress.value / a.progress.max) * 100));
      const bar = $('i', prog);
      if (bar) bar.style.width = pct.toFixed(1) + '%';
      prog.title = a.progress.label || tr('agentProgress', { n: a.progress.value, m: a.progress.max });
    } else { prog.hidden = true; }
  }

  const foot = $('.ag-foot', card);
  if (foot) { foot.textContent = a.footer || ''; foot.hidden = !a.footer; }

  const row = $('.ag-note-row', card);
  const note = $('.ag-note', card);
  const stop = $('.ag-stop', card);
  if (note) { note.textContent = a.notice || ''; note.hidden = !a.notice; }
  if (stop) stop.hidden = !(a.notice && a.canStop && a.state !== 'done' && a.state !== 'stopped');
  if (row) row.hidden = !a.notice;
}

// The confirm card: question, consequences, the irreversible flag (always above
// the buttons), then the answers. default_decision is what Escape or a dismissal
// does; focus names the control that takes focus when the card opens.
function renderConfirm() {
  const card = $('.card.confirm');
  if (!card) return;
  const c = state.agent && state.agent.confirm;
  if (!c) return;

  const title = $('.cf-title', card);
  if (title) title.textContent = c.title || '';

  const list = $('.cf-lines', card);
  if (list) {
    list.textContent = '';
    for (const line of c.lines || []) list.appendChild(el('li', null, line));
    list.hidden = !(c.lines || []).length;
  }

  const flag = $('.cf-flag', card);
  if (flag) {
    const txt = c.irreversibleText || (c.irreversible ? tr('cannotUndo') : '');
    flag.hidden = !(c.irreversible && txt);
    const ft = $('.cf-flag-text', card);
    if (ft) ft.textContent = txt;
  }

  const box = $('.cf-answers', card);
  if (box) {
    box.textContent = '';
    const answers = c.answers || [];
    box.className = 'cf-answers' + (answers.length === 2 ? ' two' : answers.length <= 1 ? ' one' : '');
    answers.forEach((a, i) => {
      // No answer is styled as the recommended one: the contract does not rank
      // them, so the card does not either.
      const b = el('button', 'cf-btn' + (c.decided && c.decided === a.decision ? ' chosen' : ''), a.label);
      b.dataset.decision = a.decision;
      b.disabled = !!c.decided;
      box.appendChild(b);
    });
  }

  // focus is behaviour: the named control takes focus when the card opens.
  // Only once the panel is actually on screen - a card that arrives while the
  // island is collapsed must not spend its focus before anyone can see it.
  if (state.view !== 'panel') { delete card.dataset.focused; return; }
  if (!c.decided && c.focus && card.dataset.focused !== c.requestId) {
    card.dataset.focused = c.requestId;
    const target = $('.cf-btn[data-decision="' + CSS.escape(String(c.focus)) + '"]', card) || $('.cf-btn', card);
    if (target) {
      window.lucid.focus(true);
      setTimeout(() => { try { target.focus({ preventScroll: true }); } catch (_) {} }, 40);
    }
  }
}

function answerConfirm(decision) {
  const c = state.agent && state.agent.confirm;
  if (!c || c.decided) return;
  c.decided = decision;
  window.lucid.agentAction('decide', { requestId: c.requestId, decision });
  renderConfirm();
  window.lucid.focus(false);
}

function renderPanel() {
  // Empty sections stay out of the panel: it is a surface, not a dashboard.
  const show = (sel, on) => { const n = $(sel); if (n) n.style.display = on ? '' : 'none'; };
  show('.card.shelf', state.shelf.length > 0);
  show('.card.todo', state.todos.length > 0);
  show('.card.notes', state.notifications.length > 0);
  show('.card.cal', (state.calendar || []).length > 0);
  const ag = state.agent;
  show('.card.agent', !!(ag && (ag.title || (ag.steps || []).length || ag.footer || ag.notice)));
  renderAgent();
  show('.card.confirm', !!(ag && ag.confirm));
  renderConfirm();
  renderMedia();
  renderTimer();
  renderNotifications();
  renderCalendar();
  renderShelf();
  renderTodos();
  applySize('panel');
  requestAnimationFrame(syncPanelHeight);
}

// The panel grows and shrinks with its content (a notification arrives, the
// shelf fills), so its height is watched rather than computed once.
function syncPanelHeight() {
  if (state.view !== 'panel') return;
  const p = $('.panel');
  const avail = ((state.geometry && state.geometry.workArea ? state.geometry.workArea.height : 900)) - 34;
  // scrollHeight is the card stack's natural height and is not clamped by the
  // panel's own max-height, so a tall card can still grow the window. Once the
  // stack is taller than the work area the panel scrolls instead of clipping.
  const natural = Math.max(p.getBoundingClientRect().height, p.scrollHeight);
  const h = Math.min(avail, Math.max(180, Math.ceil(natural)));
  if (Math.abs(h - SIZES.panel.h) > 1) { SIZES.panel.h = h; applySize('panel'); }
}

// The settings sheet is only as tall as the tab it is showing: a fixed height
// left an empty band under short tabs, which is the same complaint as the panel.
function syncSettingsHeight() {
  if (state.view !== 'settings') return;
  const body = $('.sheet-body');
  const nav = $('.sheet-nav');
  if (!body) return;
  const avail = ((state.geometry && state.geometry.workArea ? state.geometry.workArea.height : 900)) - 34;
  // scrollHeight can never report less than the current window, so the content
  // height is summed from the rows instead; that is what lets the sheet shrink.
  const contentHeight = (box) => {
    if (!box) return 0;
    const cs = getComputedStyle(box);
    const kids = Array.from(box.children);
    const gap = parseFloat(cs.rowGap || cs.gap || '0') || 0;
    const sum = kids.reduce((a, n) => a + n.getBoundingClientRect().height, 0);
    return sum + gap * Math.max(0, kids.length - 1) + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  };
  const need = Math.max(contentHeight(body), contentHeight(nav));
  const h = Math.min(avail, Math.max(240, Math.ceil(need)));
  if (Math.abs(h - SIZES.settings.h) > 1) { SIZES.settings.h = h; applySize('settings'); }
}

function openPanel() {
  inPeek = false;
  setView('panel');
  renderPanel();
}

function collapse() {
  inPeek = false;
  if (focusInIsland) setFocus(false);
  setView(baseView());
}

function setFocus(on) {
  focusInIsland = !!on;
  window.lucid.focus(!!on);
}

/* ---------------- shelf ---------------- */

function renderShelf() {
  const box = $('#shelfDrop');
  if (!box) return;
  box.innerHTML = '';
  if (!state.shelf.length) { box.appendChild(el('span', 'shelf-hint', tr('dropFiles'))); return; }
  for (const f of state.shelf) {
    const chip = el('div', 'file-chip');
    chip.title = f.path || f.name;
    chip.appendChild(el('b', null, f.name));
    chip.appendChild(el('span', null, bytes(f.size)));
    const x = el('button', 'ghost');
    x.style.width = '14px'; x.style.height = '14px';
    x.dataset.shelfRemove = f.path || f.name;
    x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    chip.appendChild(x);
    box.appendChild(chip);
  }
}

/* ---------------- todo ---------------- */

function renderTodos() {
  const list = $('.todo-list');
  if (!list) return;
  list.innerHTML = '';
  const open = state.todos.filter((t) => !t.done).length;
  $('.sec-count').textContent = open ? `${open} ${tr('open')}` : '';
  for (const t of state.todos.slice(0, 5)) {
    const li = el('li', t.done ? 'done' : '');
    const box = el('span', 'box');
    box.dataset.todo = t.id;
    if (t.done) box.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10"><path d="M5 13l4 4L19 7" fill="none" stroke="#16092e" stroke-width="3" stroke-linecap="round"/></svg>';
    li.appendChild(box);
    li.appendChild(el('span', 'txt', t.text));
    list.appendChild(li);
  }
}
/* ---------------- settings sheet ---------------- */

const SCHEMA = {
  general: [
    { k: 'visible', label: 'Show the island', ar: 'إظهار الجزيرة', sub: 'Hide it without quitting', subAr: 'إخفاؤها دون إغلاق', type: 'switch' },
    { k: 'mascot', label: 'Character', ar: 'الشخصية', sub: 'The LUCID orb in the notch', subAr: 'كرة لوسيد في الشق', type: 'switch' },
    { k: 'language', label: 'Language', ar: 'اللغة', sub: 'Text direction follows this', subAr: 'اتجاه النص يتبعها', type: 'select', options: [['ar', 'العربية'], ['en', 'English']] },
    { k: 'showClock', label: 'Clock in the strip', ar: 'الساعة في الشريط', type: 'switch' },
    { k: 'clock24', label: '24-hour clock', ar: 'ساعة ٢٤', type: 'switch' },
    { k: 'showSeconds', label: 'Show seconds', ar: 'إظهار الثواني', type: 'switch' },
    { k: 'lucidUrl', label: 'LUCID opens at', ar: 'لوسيد يفتح على', type: 'text' },
  ],
  display: [
    { k: 'monitor', label: 'Screen', ar: 'الشاشة', sub: 'Which display holds the island', subAr: 'أي شاشة تحمل الجزيرة', type: 'select', options: [['primary', 'الأساسية']] },
    { k: 'offsetY', label: 'Distance from the top', ar: 'المسافة من الأعلى', sub: 'Pixels', subAr: 'بكسل', type: 'range', min: 0, max: 40, step: 1 },
    { k: 'reduceMotion', label: 'Reduce motion', ar: 'تقليل الحركة', type: 'switch' },
  ],
  appearance: [
    { k: 'theme', label: 'Theme', ar: 'الثيم', type: 'select', options: [['dark', 'زجاج داكن'], ['light', 'زجاج فاتح'], ['system', 'حسب ويندوز']] },
    { k: 'accent', label: 'Accent', ar: 'لون التمييز', type: 'select', options: [['purple', 'بنفسجي لوسيد'], ['sky', 'سماوي'], ['mint', 'نعناعي']] },
    { k: 'size', label: 'Size', ar: 'الحجم', type: 'select', options: [['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير']] },
  ],
  music: [
    { k: 'showLyrics', label: 'Lyrics in the island', ar: 'الكلمات في الجزيرة', sub: 'The island widens to the current line', subAr: 'تتسع الجزيرة لعرض السطر الحالي', type: 'switch' },
    { k: 'mediaSource', label: 'Now playing comes from', ar: 'مصدر التشغيل', sub: 'Windows media session (any player)', subAr: 'جلسة الوسائط في ويندوز (أي مشغل)', type: 'note' },
  ],
  timer: [
    { k: 'pomodoro', label: 'Pomodoro presets', ar: 'إعدادات بومودورو', sub: 'Focus 25, break 5', subAr: 'تركيز ٢٥، راحة ٥', type: 'switch' },
    { k: 'soundOnTimerEnd', label: 'Chime when it ends', ar: 'صوت عند الانتهاء', type: 'switch' },
  ],
  shelf: [
    { k: 'shelfEnabled', label: 'Shelf', ar: 'الرف', sub: 'Drag files into the island', subAr: 'اسحب الملفات إلى الجزيرة', type: 'switch' },
    { k: 'shelfMax', label: 'Keep at most', ar: 'أقصى عدد', type: 'range', min: 1, max: 8, step: 1 },
  ],
  hud: [
    { k: 'peekDelayMs', label: 'Hover delay', ar: 'تأخير الفتح', sub: 'Milliseconds before the peek', subAr: 'مللي ثانية قبل الفتح', type: 'range', min: 0, max: 900, step: 20 },
    { k: 'expandOnHover', label: 'Open fully on hover', ar: 'الفتح الكامل عند المرور', type: 'switch' },
    { k: 'notifications', label: 'Show notifications', ar: 'إظهار الإشعارات', type: 'switch' },
    { k: 'notifyDurationMs', label: 'Notification stays for', ar: 'مدة بقاء الإشعار', sub: 'Milliseconds', subAr: 'مللي ثانية', type: 'range', min: 2000, max: 12000, step: 200 },
  ],
  about: [
    { k: '_about', label: 'LUCID Island', ar: 'جزيرة لوسيد', sub: 'A LUCID surface. Version 1.0.0', subAr: 'واجهة من لوسيد. الإصدار ١.٠.٠', type: 'note' },
    { k: '_pipe', label: 'Shell channel', ar: 'قناة الواجهة', sub: 'lucid-island-v1 (named pipe, NDJSON)', subAr: 'lucid-island-v1 (أنبوب مسمى، NDJSON)', type: 'note' },
    { k: '_state', label: 'State mirror', ar: 'نسخة الحالة', sub: '%LOCALAPPDATA%\\Datum\\Lucid\\island-state.json', subAr: '%LOCALAPPDATA%\\Datum\\Lucid\\island-state.json', type: 'note' },
  ],
};

let sheetTab = 'general';

function renderSheet() {
  $$('.nav').forEach((b) => b.classList.toggle('on', b.dataset.tab === sheetTab));
  const body = $('#sheetBody');
  body.innerHTML = '';
  for (const row of SCHEMA[sheetTab] || []) {
    const r = el('div', 'row');
    const left = el('div');
    const ar = lang() === 'ar';
    left.appendChild(el('div', 'row-label', ar && row.ar ? row.ar : row.label));
    const sub = ar && row.subAr ? row.subAr : row.sub;
    if (sub) left.appendChild(el('div', 'row-sub', sub));
    r.appendChild(left);

    const v = row.k === '_about' || row.k === '_pipe' || row.k === '_state' ? null : state.settings[row.k];
    if (row.type === 'switch') {
      const s = el('div', 'switch' + (v === true ? ' on' : ''));
      s.dataset.switch = row.k;
      r.appendChild(s);
    } else if (row.type === 'select') {
      const sel = el('select', 'select');
      for (const [val, label] of row.options) {
        const o = el('option', null, label);
        o.value = val;
        if (String(v) === val) o.selected = true;
        sel.appendChild(o);
      }
      sel.dataset.select = row.k;
      r.appendChild(sel);
    } else if (row.type === 'range') {
      const wrap = el('div');
      wrap.style.display = 'flex'; wrap.style.alignItems = 'center'; wrap.style.gap = '8px';
      const inp = el('input', 'range');
      inp.type = 'range'; inp.min = row.min; inp.max = row.max; inp.step = row.step;
      inp.value = Number(v ?? row.min);
      inp.dataset.range = row.k;
      const out = el('span', 'row-sub', String(inp.value));
      inp.addEventListener('input', () => { out.textContent = inp.value; });
      wrap.appendChild(inp); wrap.appendChild(out);
      r.appendChild(wrap);
    } else if (row.type === 'text') {
      const inp = el('input', 'select');
      inp.type = 'text'; inp.value = v || '';
      inp.style.width = '170px';
      inp.dataset.text = row.k;
      inp.addEventListener('change', () => window.lucid.setSetting(row.k, inp.value));
      r.appendChild(inp);
    }
    body.appendChild(r);
  }
  if (sheetTab === 'display') fillMonitors();
  if (sheetTab === 'music') {
    const note = el('div', 'row-sub', 'Lyrics appear when a player publishes them through the shell channel.');
    body.appendChild(note);
  }
}

async function fillMonitors() {
  const sel = $('[data-select="monitor"]');
  if (!sel) return;
  try {
    const list = await window.lucid.setSetting('_noop', undefined);
    void list;
  } catch (_) {}
}

/* ---------------- interactions ---------------- */

function bind() {
  document.addEventListener('click', async (e) => {
    const mediaBtn = e.target.closest('[data-media]');
    if (mediaBtn) {
      const action = mediaBtn.dataset.media;
      await window.lucid.media(action);
      return;
    }
    const timerBtn = e.target.closest('[data-timer]');
    if (timerBtn) {
      const what = timerBtn.dataset.timer;
      const sec = Number(timerBtn.dataset.sec || 0);
      if (what === 'toggle') {
        const t = state.timer;
        const action = t.status === 'running' ? 'pause' : (t.status === 'paused' ? 'resume' : 'start');
        await window.lucid.timer(action, t.status === 'idle' ? 300 : 0);
      } else if (what === 'reset') await window.lucid.timer('reset');
      else await window.lucid.timer(what, sec);
      return;
    }
    const preset = e.target.closest('[data-preset]');
    if (preset) {
      const v = preset.dataset.preset;
      if (v === 'pomo') { state.pomodoro = true; await window.lucid.timer('pomodoro'); }
      else await window.lucid.timer('start', Number(v) * 60);
      return;
    }
    const dismiss = e.target.closest('[data-dismiss]');
    if (dismiss) { await window.lucid.dismiss(dismiss.dataset.dismiss); return; }
    const shelfX = e.target.closest('[data-shelf-remove]');
    if (shelfX) { state.shelf = state.shelf.filter((f) => (f.path || f.name) !== shelfX.dataset.shelfRemove); renderShelf(); return; }
    const todoBox = e.target.closest('[data-todo]');
    if (todoBox) {
      const t = state.todos.find((x) => x.id === todoBox.dataset.todo);
      if (t) { t.done = !t.done; saveTodos(); renderTodos(); }
      return;
    }
    const navTab = e.target.closest('[data-tab]');
    if (navTab) setTimeout(syncSettingsHeight, 60);
    if (nav) { sheetTab = nav.dataset.tab; renderSheet(); return; }
    const sw = e.target.closest('[data-switch]');
    if (sw) {
      const key = sw.dataset.switch;
      const next = !state.settings[key];
      sw.classList.toggle('on', next);
      state.settings[key] = next;
      await window.lucid.setSetting(key, next);
      applySettings();
      return;
    }

    const answer = e.target.closest('.cf-btn[data-decision]');
    if (answer) { answerConfirm(answer.dataset.decision); return; }
    const agentStop = e.target.closest('[data-act="agent-stop"]');
    if (agentStop) { if (state.agent) window.lucid.agentAction('stop', state.agent.id); return; }
    const act = e.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'expand') openPanel();
      else if (a === 'collapse') collapse();
      else if (a === 'settings') setView('settings');
      else if (a === 'open-timer') { openPanel(); }
      else if (a === 'ask') submitAsk();
      else if (a === 'toast-dismiss') {
        if (currentToast) await window.lucid.dismiss(currentToast.id);
        clearTimeout(toastTimer);
        setView(baseView());
      } else if (a === 'shelf-clear') { state.shelf = []; renderShelf(); }
      else if (a === 'clear-notifications') { for (const n of state.notifications.slice()) await window.lucid.dismiss(n.id); }
      else if (a === 'todo-add') addTodo();
      else if (a === 'mute') { state.muted = !state.muted; await window.lucid.media('volume', { toggleMute: true }); renderVolume(); }
      return;
    }

    // Clicking the bare island opens it.
    const onIsland = e.target.closest('#island');
    if (onIsland && ['idle', 'media', 'timer', 'peek', 'toast'].includes(state.view)) openPanel();
  });

  const bar = $('.np-bar');
  if (bar) {
    bar.addEventListener('click', (e) => {
      const np = state.nowPlaying;
      if (!np || !np.durationMs) return;
      const r = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      window.lucid.media('seek', { positionMs: Math.round(pct * np.durationMs) });
    });
  }

  const vol = $('.vol-track');
  if (vol) {
    const setFrom = (e) => {
      const r = vol.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      state.volume = pct;
      renderVolume();
      window.lucid.media('volume', { level: pct });
    };
    vol.addEventListener('pointerdown', (e) => { setFrom(e); vol.setPointerCapture(e.pointerId); });
    vol.addEventListener('pointermove', (e) => { if (e.buttons) setFrom(e); });
  }

  const ask = $('#askInput');
  if (ask) {
    ask.addEventListener('focus', () => setFocus(true));
    ask.addEventListener('blur', () => setFocus(false));
    ask.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitAsk();
      if (e.key === 'Escape') { ask.blur(); collapse(); }
    });
  }

  const todoInput = $('#todoInput');
  if (todoInput) {
    todoInput.addEventListener('focus', () => setFocus(true));
    todoInput.addEventListener('blur', () => setFocus(false));
    todoInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // An open confirm owns Escape: it answers with the card's default decision
    // instead of closing the panel out from under the question.
    const c = state.agent && state.agent.confirm;
    if (c && !c.decided && state.view === 'panel') {
      e.preventDefault();
      answerConfirm(c.defaultDecision || (c.answers[c.answers.length - 1] || {}).decision || 'dismiss');
      return;
    }
    if (state.view === 'settings') collapse(); else if (state.view === 'panel') collapse();
  });

  // shelf drop
  const drop = $('#shelfDrop');
  if (drop) {
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => {
      const files = Array.from(e.dataTransfer.files || []);
      const max = Number(state.settings.shelfMax || 6);
      for (const f of files) {
        if (state.shelf.length >= max) break;
        const info = window.lucid.fileInfo(f);
        state.shelf.push(info);
      }
      renderShelf();
      if (state.view !== 'panel') openPanel();
    });
    document.addEventListener('dragover', (e) => { e.preventDefault(); });
    document.addEventListener('drop', (e) => { e.preventDefault(); });
  }
}

function renderVolume() {
  const pct = Math.round((state.muted ? 0 : state.volume) * 100);
  const f = $('.vol-fill');
  if (f) f.style.width = pct + '%';
  const t = $('.vol-pct');
  if (t) t.textContent = String(pct);
  const mute = $('[data-act="mute"]');
  if (mute) mute.classList.toggle('off', !!state.muted || state.volume === 0);
}

function submitAsk() {
  const inp = $('#askInput');
  const q = (inp.value || '').trim();
  window.lucid.openLucid(q);
  inp.value = '';
  setFocus(false);
}

function addTodo() {
  const inp = $('#todoInput');
  const text = (inp.value || '').trim();
  if (!text) return;
  state.todos.unshift({ id: 't' + Date.now(), text, done: false });
  inp.value = '';
  saveTodos();
  renderTodos();
}

function saveTodos() {
  try { localStorage.setItem('lucid.todos', JSON.stringify(state.todos)); } catch (_) {}
}

function loadTodos() {
  try { state.todos = JSON.parse(localStorage.getItem('lucid.todos') || '[]'); } catch (_) { state.todos = []; }
}

function applySettings() {
  const s = state.settings;
  document.documentElement.style.setProperty('--top', `${Number(s.offsetY ?? 6)}px`);
  if (s.accent === 'sky') {
    document.documentElement.style.setProperty('--accent', '#69b7ff');
    document.documentElement.style.setProperty('--accent-2', '#2b6bff');
  } else if (s.accent === 'mint') {
    document.documentElement.style.setProperty('--accent', '#5fe0bd');
    document.documentElement.style.setProperty('--accent-2', '#1f9e8a');
  } else {
    document.documentElement.style.setProperty('--accent', '#a878ff');
    document.documentElement.style.setProperty('--accent-2', '#7a4dff');
  }
  if (s.size === 's') { Object.keys(SIZES).forEach((k) => { SIZES[k].w = Math.round(SIZES[k].w * 0.88); SIZES[k].h = Math.round(SIZES[k].h * 0.88); }); }
  applyLanguage();
  if (s.reduceMotion) document.documentElement.style.setProperty('--slow', '1ms');
  else document.documentElement.style.removeProperty('--slow');
  applySize(state.view);
  renderMedia();
}

/* ---------------- wire ---------------- */

window.lucid.onGeometry((g) => { if (g && g.workArea) { state.geometry = g; if (state.view === 'panel') syncPanelHeight(); } });

window.lucid.onVolume(({ level, muted }) => {
  if (typeof level === 'number') state.volume = Math.max(0, Math.min(1, level));
  if (typeof muted === 'boolean') state.muted = muted;
  renderVolume();
});

window.lucid.onTheme(({ dark }) => {
  state.theme = dark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
});

window.lucid.onSettings((s) => {
  state.settings = s || {};
  applySettings();
});

window.lucid.onState((s) => {
  if (!s) return;
  if ('agent' in s) state.agent = s.agent || null;
  const prevCount = state.notifications.length;
  state.nowPlaying = s.nowPlaying;
  state.timer = s.timer || state.timer;
  state.notifications = s.notifications || [];
  state.calendar = s.calendar || [];
  if (state.view === 'panel') renderPanel();
  else {
    renderMedia();
    renderTimer();
    if (state.view === 'idle' || state.view === 'media' || state.view === 'timer') setView(baseView());
  }
  renderNotifications();
  if (state.notifications.length > prevCount) showToast(state.notifications[0]);
});

window.lucid.onView(({ mode }) => {
  if (mode === 'panel') openPanel();
  else if (mode === 'settings') setView('settings');
  else if (mode === 'peek') { inPeek = true; setView('peek'); }
  else if (mode === 'toast' && state.notifications[0]) showToast(state.notifications[0]);
  else if (mode === 'idle') collapse();
});
window.lucid.onCollapse(() => collapse());
window.lucid.onOpenSettings(() => setView('settings'));
window.lucid.onOpenChat(({ query }) => { openPanel(); const a = $('#askInput'); if (a && query) a.value = query; });

document.addEventListener('DOMContentLoaded', () => {
  loadTodos();
  try { new ResizeObserver(() => syncPanelHeight()).observe($('.panel')); } catch (_) {}
  bind();
  renderVolume();
  startClock();
  applySize('idle', false);
  document.documentElement.setAttribute('data-theme', 'dark');
});
