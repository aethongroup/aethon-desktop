import { makeT, LANGS, ensureLocale } from './i18n.js';
import { VERSION, BUILD } from './version.js';

// Storage can throw inside a third-party frame (the room embeds this app): never let that stop boot.
/* THE STORE THAT CALLED ITSELF. Until 2026-12-23 both of these recursed - get() returned LS.get(k), set()
   called LS.set(k, v) - so every read threw a stack overflow into the catch and every write did nothing. The
   effect was silent and total: the theme, the language and the direction could never persist, and the app
   always booted in its defaults (dark, English, direction 1). Found while shooting the ten-direction round,
   where all twenty pictures came out as the same screen: a preference store that cannot fail loudly is a
   preference store nobody notices is broken. */
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch {} },
};
const QS = new URLSearchParams(location.search);
const QPARAM = (k) => { const v = QS.get(k); return v && v.length < 20 ? v : null; };
const S = {
  view: 'inbox', theme: QPARAM('theme') || LS.get('maktab.theme') || 'dark',
  lang: QPARAM('lang') || LS.get('maktab.lang') || 'en', me: 'u1',
  filter: 'all', channel: 'all', q: '', convs: [], active: null, boot: null,
  an: null, auto: null, ord: null, stock: null, conv: null, threadOpen: false,
  /* the direction is addressable in the URL as well, so a round of shots is a set of addresses rather than a
     set of browser states - a picture that depends on what a browser remembered is not reproducible */
  dir: Number(QPARAM('dir') || LS.get('maktab.dir') || 1),
  idea: Number(LS.get('maktab.idea') || 0),
};
const t = (k) => makeT(S.lang)(k);
const $ = (sel, root = document) => root.querySelector(sel);

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'content-type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

/* ---------- icons ---------- */
const I = {
  inbox: '<path d="M3 12h5l2 3h4l2-3h5"/><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12v9"/><path d="m4 7.5 8 4.5 8-4.5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 11a3 3 0 1 0 0-6"/><path d="M17.5 20a5.5 5.5 0 0 0-2-4.3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.4-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.6 0Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  send: '<path d="m4 12 16-8-6 16-2.5-6.5L4 12Z"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  wa: '<path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3Z"/><path d="M8.8 8.5c0 3 2.6 5.6 5.6 5.6l1-1.6-1.9-1-.9.9a4 4 0 0 1-1.6-1.6l.9-.9-1-1.9-1.6 1Z"/>',
  ms: '<path d="M12 3c5 0 9 3 9 6.7 0 3.6-4 6.6-9 6.6a13 13 0 0 1-2.6-.3L5 18l.6-2.6C3.9 14.3 3 12.4 3 9.7 3 6 7 3 12 3Z"/>',
  ig: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none"/>',
};
const svg = (name, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[name]}</svg>`;

const CH = {
  whatsapp: { name: 'WhatsApp', color: 'var(--wa)', icon: 'wa' },
  messenger: { name: 'Messenger', color: 'var(--ms)', icon: 'ms' },
  instagram: { name: 'Instagram', color: 'var(--ig)', icon: 'ig' },
};

const HUES = ['#F2A33C', '#7C6CF0', '#3FB6A8', '#E06A8B', '#5A9BE8', '#D9A05B', '#8FBF5A', '#C77DD6'];
function hueFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 997; return HUES[h % HUES.length]; }
const uname = (u) => (S.lang === 'ar' && u && u.name_ar) ? u.name_ar : ((u && u.name) || '');
const pname = (ct) => (S.lang === 'ar' && ct && ct.name_ar) ? ct.name_ar : ((ct && ct.name) || '');
/* WHICH NAME A ROW IS SHOWING. An Arabic interface showing a Latin name is right when there is no Arabic name
 * on file and wrong when there is one - and the two look identical on screen, so the row says which it used:
 * data-name="ar" or "en", and the Latin fallback carries a dotted underline and a title saying why. */
const nameSrc = (ct) => (S.lang === 'ar' && ct && ct.name_ar) ? 'ar' : 'en';
const nameMark = (ct) => nameSrc(ct) === 'ar' ? '' : ` class="nm-en" title="${escapeHtml(t('no_ar_name'))}"`;
const EMBED = new URLSearchParams(location.search).get('embed') === '1';
function initials(name) {
  const str = String(name || '?').trim();
  if (/[\u0600-\u06ff]/.test(str)) return str.replace(/^(ال)/, '')[0] || '\u061F';
  return str.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function ago(iso) {
  if (!iso) return '';
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return t('now');
  if (d < 3600) return Math.floor(d / 60) + t('min_short');
  if (d < 86400) return Math.floor(d / 3600) + t('hour_short');
  if (d < 604800) return Math.floor(d / 86400) + t('day_short');
  return new Date(iso).toLocaleDateString(S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' });
}
const hhmm = (iso) => new Date(iso).toLocaleTimeString(S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso) => {
  const d = new Date(iso), now = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, now)) return t('today');
  const y = new Date(now.getTime() - 86400000);
  if (same(d, y)) return t('yesterday');
  return d.toLocaleDateString(S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
const money = (n) => new Intl.NumberFormat(S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-EG', { maximumFractionDigits: 0 }).format(n);
function dur(sec) {
  if (sec == null) return '—';
  if (sec < 60) return sec + t('seconds_short');
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}
const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- shell ---------- */
const NAV = [
  ['inbox', 'inbox', 'inbox'], ['analytics', 'chart', 'analytics'], ['automations', 'bolt', 'automations'],
  ['orders', 'box', 'orders'], ['team', 'users', 'team'], ['settings', 'gear', 'settings'],
];

function rail() {
  return `<aside class="rail">
    <div class="brand"><svg viewBox="0 0 64 64" fill="none"><rect x="6" y="14" width="52" height="36" rx="10" fill="#1A1714"/><path d="M18 24h28M18 32h20M18 40h12" stroke="#F0A03C" stroke-width="4" stroke-linecap="round"/><circle cx="46" cy="42" r="7" fill="#F0A03C"/><circle cx="46" cy="42" r="3" fill="#1A1714"/></svg></div>
    <nav class="nav">${NAV.map(([v, ic, lab]) => `<button class="navbtn ${S.view === v ? 'on' : ''}" data-act="nav" data-view="${v}" title="${t(lab)}" aria-label="${t(lab)}">${svg(ic, 21)}${v === 'inbox' && S.boot && S.boot.counts.unread ? '<span class="dot"></span>' : ''}</button>`).join('')}</nav>
    <div class="spacer"></div>
    <div class="dirsw">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button class="dirb ${S.dir === n ? 'on' : ''}" data-act="dir" data-d="${n}" title="Direction ${n}">${n}</button>`).join('')}</div>
    <button class="navbtn" data-act="theme" title="${t('theme')}">${svg(S.theme === 'dark' ? 'sun' : 'moon', 20)}</button>
    <div class="me" title="${S.boot?.users.find(u => u.id === S.me)?.name || ''}">${S.boot?.users.find(u => u.id === S.me)?.initials || 'AK'}</div>
  </aside>`;
}

function mobNav() {
  return `<nav class="mob-nav">${NAV.slice(0, 5).map(([v, ic, lab]) => `<button class="${S.view === v ? 'on' : ''}" data-act="nav" data-view="${v}">${svg(ic, 20)}<span>${t(lab)}</span></button>`).join('')}</nav>`;
}

/* ---------- inbox ---------- */
function convRow(c) {
  const ch = CH[c.channel] || CH.whatsapp;
  const a = c.assignee;
  return `<div class="row ${S.active === c.id ? 'on' : ''}" data-act="open" data-id="${c.id}" tabindex="0" role="button">
    <div class="av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}
      <span class="ch" style="background:${ch.color}">${svg(ch.icon, 9)}</span>
    </div>
    <div style="min-width:0">
      <div class="top"><span class="name">${escapeHtml(pname(c.contact))}</span><span class="time" dir="ltr">${ago(c.last.at || c.last_at)}</span></div>
      <div class="snippet">${c.last.dir === 'out' ? `<span class="pre">${c.last.author === 'ai' || c.last.author === 'away' ? t('ai_badge') : t('you')}:</span>` : ''}<span>${escapeHtml((c.last.body || '').slice(0, 62))}</span></div>
      <div class="meta">
        ${c.priority === 'urgent' ? `<span class="tag hot">${t('urgent')}</span>` : c.priority === 'high' ? `<span class="tag">${t('high')}</span>` : ''}
        ${c.ai_handled ? `<span class="tag ai">${t('ai_badge')}</span>` : ''}
        ${a ? `<span class="assigneepill" style="background:${a.color}">${a.initials}</span>` : `<span class="tag">${t('unassigned')}</span>`}
        ${c.unread ? `<span class="unread">${c.unread}</span>` : ''}
      </div>
    </div>
  </div>`;
}

function listPane() {
  const counts = S.boot?.counts || {};
  const filters = [['all', counts.all], ['unassigned', counts.unassigned], ['mine', null], ['open', counts.open], ['pending', counts.pending], ['ai', counts.ai]];
  return `<section class="list">
    <div class="list-head">
      <div class="workspace">
        <span class="wsname">${escapeHtml(S.boot?.settings?.workspace?.name || 'MAKTAB')}</span>
        <span class="plan">${t('demo')}</span>
        <span class="live"><i></i>${t('live')}</span>
      </div>
      <div class="search">${svg('search', 16)}<input id="q" placeholder="${t('search')}" value="${escapeHtml(S.q)}" autocomplete="off"><kbd>/</kbd></div>
      <div class="chips">${filters.map(([f, n]) => `<button class="chip ${S.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${t(f)}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>
      <div class="chanbar">${['all', 'whatsapp', 'messenger', 'instagram'].map((ch) => `<button class="chan ${S.channel === ch ? 'on' : ''}" data-act="channel" data-ch="${ch}">${ch === 'all' ? t('all') : `<i style="background:${CH[ch].color}"></i>${CH[ch].name}`}</button>`).join('')}</div>
    </div>
    <div class="rows">${S.convs.length ? S.convs.map(convRow).join('') : `<div class="empty">${t('no_results')}</div>`}</div>
    <div class="composer" style="border-top:1px solid var(--line);padding:10px 12px"><button class="btn ghost sm" style="width:100%;justify-content:center" data-act="simulate">${svg('spark', 14)} ${t('simulate')}</button></div>
  </section>`;
}

function bubble(m) {
  const isOut = m.dir === 'out';
  const bot = m.author === 'ai', away = m.author === 'away';
  const who = bot ? 'MAKTAB AI' : away ? 'MAKTAB' : (S.lang === 'ar' && m.authorNameAr ? m.authorNameAr : (m.authorName || ''));
  return `<div class="msg ${isOut ? 'out' : 'in'} ${bot ? 'bot' : ''} ${away ? 'away' : ''}">
    <div class="bubble">${escapeHtml(m.body)}</div>
    <div class="meta" dir="auto">${bot ? `<span class="badge-ai">${t('ai_badge')}</span>` : away ? `<span class="badge-away">${t('away_badge')}</span>` : ''}<span>${escapeHtml(who)}</span><span class="dotsep"></span><span>${hhmm(m.at)}</span></div>
  </div>`;
}

function threadPane() {
  if (!S.conv) return `<main class="thread"><div class="empty">${t('empty_thread')}</div></main>`;
  const c = S.conv;
  const ch = CH[c.channel] || CH.whatsapp;
  let lastDay = '';
  const msgs = c.messages.map(m => {
    const d = dayLabel(m.at);
    const sep = d !== lastDay ? `<div class="daysep">${d}</div>` : '';
    lastDay = d;
    return sep + bubble(m);
  }).join('');
  const users = S.boot?.users || [];
  return `<main class="thread">
    <header class="thread-head">
      <button class="iconbtn mob-back" data-act="back">${svg('back', 20)}</button>
      <div class="av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
      <div>
        <h1>${escapeHtml(pname(c.contact))}</h1>
        <div class="sub"><span style="color:${ch.color};display:inline-flex;align-items:center;gap:4px">${svg(ch.icon, 12)}${ch.name}</span><span class="dotsep"></span><span dir="ltr">${escapeHtml(c.contact.handle)}</span><span class="dotsep"></span><span>${escapeHtml(c.contact.city || '')}</span></div>
      </div>
      <div class="thread-actions">
        <span class="pill ${c.status}">${t(c.status)}</span>
        <select class="pill" data-act="assign" aria-label="${t('assign')}">
          <option value="">${t('unassigned')}</option>
          ${users.map(u => `<option value="${u.id}" ${c.assignee?.id === u.id ? 'selected' : ''}>${escapeHtml(uname(u))}</option>`).join('')}
        </select>
        <button class="btn sm ${c.status === 'solved' ? 'ghost' : ''}" data-act="solve">${svg('check', 14)} ${c.status === 'solved' ? t('reopen') : t('solve')}</button>
      </div>
    </header>
    <div class="msgs" id="msgs">${msgs}</div>
    <div class="composer">
      <div class="suggest">
        <button class="sug accent" data-act="draft">${svg('spark', 12)} ${t('suggest')}</button>
        <button class="sug" data-act="quick" data-text="تمام، هجهزلك العرض وأبعتهولك خلال ساعة.">${t('q_offer')}</button>
        <button class="sug" data-act="quick" data-text="الطلب في مرحلة التجهيز، وهيوصلك في الميعاد المتفق عليه.">${t('q_order')}</button>
        <button class="sug" data-act="quick" data-text="لو تحب نأجل التوصيل لبعد العيد، قولي التاريخ اللي يناسبك.">${t('q_resched')}</button>
      </div>
      <div class="compose">
        <textarea id="draft" rows="1" placeholder="${t('reply')}…"></textarea>
        <button class="iconbtn" title="${t('suggest')}" data-act="draft">${svg('spark', 18)}</button>
        <button class="btn" data-act="send">${svg('send', 15)} ${t('send')}</button>
      </div>
    </div>
  </main>`;
}

/* KEPT, AND NOT ON THE CURRENT PATH. This pane and the classic inbox view that draws it (inboxView(), below)
   are the screen the office had before the orbit layout: the render path is
   `S.conv && S.threadOpen ? orbitThread() : orbitHome()`, so the shipped inbox is the orbit and nothing draws
   this pane today. It stays because the owner is choosing a direction for the program and a direction that
   brings the classic inbox back revives it - and because nothing here is removed unasked. Measured 2026-12-23:
   the orbit node opens a thread (body class "thread-open") but renders orbitThread, and the nav's inbox entry
   leaves the orbit in place, so a .kv row cannot be photographed on this build. The .kv styles in styles.css
   are therefore dead until this view returns; they are kept for the same reason. Do not spend another hour
   discovering this. */
function contextPane() {
  if (!S.conv) return '<aside class="context"></aside>';
  const c = S.conv;
  const stock = (S.stock || []).slice(0, 4);
  return `<aside class="context">
    <div class="card">
      <div class="who">
        <div class="av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
        <div><div class="n">${escapeHtml(pname(c.contact))}</div><div class="h" dir="ltr">${escapeHtml(c.contact.handle)}</div></div>
      </div>
      <div class="kv"><span class="k">${t('city')}</span><span>${escapeHtml(c.contact.city || '—')}</span></div>
      <div class="kv"><span class="k">${t('since')}</span><span class="num">${escapeHtml(c.contact.since || '—')}</span></div>
      <div class="kv"><span class="k">${t('assigned')}</span><span>${c.assignee ? escapeHtml(c.assignee.name) : t('unassigned')}</span></div>
      <div class="tags">${(c.contact.tags || []).map(tg => `<span class="tag">${escapeHtml(tg)}</span>`).join('')}</div>
      ${c.contact.note ? `<div class="note">${escapeHtml(c.contact.note)}</div>` : ''}
    </div>
    <div class="card">
      <h3>${t('orders_title')} <span class="sp">${c.orders.length}</span></h3>
      ${c.orders.length ? c.orders.map(o => `<div class="order"><span class="num" dir="ltr">${o.number}</span><span class="status ${o.status}">${o.status}</span><span class="tot" dir="ltr">${money(o.total)}</span></div>`).join('') : `<div class="hint">—</div>`}
    </div>
    <div class="card">
      <h3>${t('stock_title')}</h3>
      ${stock.map(p => `<div class="stockrow"><span dir="auto">${escapeHtml(p.name)}</span><span class="bar"><i style="width:${Math.min(100, p.qty * 5)}%"></i></span><span class="q ${p.qty === 0 ? 'zero' : 'ok'}">${p.qty}</span></div>`).join('')}
    </div>
    <div class="card">
      <h3>${t('linked')}</h3>
      <div class="kv"><span class="k">${t('avg_first')}</span><span class="num">${dur(c.first_response_sec)}</span></div>
      <div class="kv"><span class="k">${t('ai_badge')}</span><span>${c.ai_handled ? t('on') : t('off')}</span></div>
      <div class="kv"><span class="k">${t('status')}</span><span>${t(c.status)}</span></div>
    </div>
  </aside>`;
}

function inboxView() { return rail() + listPane() + threadPane() + contextPane() + mobNav(); }

/* ---------- analytics ---------- */
function chartSVG(series) {
  const w = 640, h = 190, pad = 26;
  const max = Math.max(4, ...series.map(d => Math.max(d.inbound, d.outbound)));
  const bw = (w - pad * 2) / series.length;
  const bars = series.map((d, i) => {
    const x = pad + i * bw;
    const hi = (d.inbound / max) * (h - 46), ho = (d.outbound / max) * (h - 46);
    return `<rect x="${x + bw * 0.16}" y="${h - 22 - hi}" width="${bw * 0.28}" height="${Math.max(2, hi)}" rx="4" fill="var(--accent)" opacity=".95"/>
      <rect x="${x + bw * 0.5}" y="${h - 22 - ho}" width="${bw * 0.28}" height="${Math.max(2, ho)}" rx="4" fill="var(--good)" opacity=".8"/>
      <text x="${x + bw * 0.46}" y="${h - 6}" text-anchor="middle" font-size="10" fill="#8b8175" font-family="ui-monospace, monospace">${d.day.slice(8)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="190" preserveAspectRatio="none">${bars}</svg>`;
}

function analyticsView() {
  const a = S.an;
  if (!a) return rail() + '<div class="page"><div class="empty">…</div></div>';
  const kpis = [
    [t('conversations'), a.conversations, `${a.open} ${t('open').toLowerCase()}`],
    [t('replies_sent'), a.outbound, `${a.aiReplies} ${t('ai_badge')}`],
    [t('avg_first'), dur(a.avgFirstResponseSec), t('last7').toLowerCase()],
    [t('resolved'), a.resolutionRate + '%', `${a.solved}/${a.conversations}`],
  ];
  const chTotal = a.byChannel.reduce((s, x) => s + x.count, 0) || 1;
  return rail() + `<div class="page">
    <div class="page-head"><div><h1>${t('analytics')}</h1><p>${t('last7')} · ${t('demo')}</p></div><button class="btn ghost" data-act="simulate">${svg('spark', 15)} ${t('simulate')}</button></div>
    <div class="kpis">${kpis.map(([lab, val, sub]) => `<div class="kpi"><div class="lab">${lab}</div><div class="val">${val}</div><div class="delta">${sub}</div></div>`).join('')}</div>
    <div class="grid2">
      <div class="panel"><h2>${t('inbound')} / ${t('outbound')}<span class="sub">${t('last7')}</span></h2>${chartSVG(a.series)}<div class="legend"><span><i style="background:var(--accent)"></i>${t('inbound')}</span><span><i style="background:var(--good)"></i>${t('outbound')}</span></div></div>
      <div class="panel"><h2>${t('by_channel')}</h2>
        ${a.byChannel.map(c => `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:6px"><span style="display:flex;align-items:center;gap:7px"><i style="width:9px;height:9px;border-radius:3px;background:${CH[c.channel].color};display:inline-block"></i>${CH[c.channel].name}</span><span class="num">${c.count}</span></div><div class="bar" style="width:100%;height:6px"><i style="width:${(c.count / chTotal) * 100}%;background:${CH[c.channel].color}"></i></div></div>`).join('')}
        <div class="sectiontitle">${t('ai_replies')}</div>
        <div style="font-size:26px;font-weight:750;letter-spacing:-.02em" class="num">${Math.round((a.aiReplies / Math.max(1, a.outbound)) * 100)}%<small style="font-size:12px;color:var(--muted);font-weight:500"> ${t('of_messages')}</small></div>
      </div>
    </div>
    <div class="panel"><h2>${t('agent_load')}</h2><table><thead><tr><th>${t('name')}</th><th>${t('convs')}</th><th>${t('replies')}</th><th>${t('avg')}</th></tr></thead><tbody>
      ${a.agents.map(g => `<tr><td><div class="agent"><span class="av" style="background:${g.color}">${g.initials}${g.online ? '<i class="on"></i>' : ''}</span>${escapeHtml(g.name)}</div></td><td class="num">${g.conversations}</td><td class="num">${g.replies}</td><td class="num">${dur(g.avg)}</td></tr>`).join('')}
    </tbody></table></div>
  </div>` + mobNav();
}

/* ---------- automations ---------- */
function automationsView() {
  const a = S.auto;
  if (!a) return rail() + '<div class="page"><div class="empty">…</div></div>';
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return rail() + `<div class="page">
    <div class="page-head"><div><h1>${t('automations')}</h1><p>${t('auto_sub')}</p></div><button class="btn" data-act="save-auto">${t('save')}</button></div>
    <div class="grid2">
      <div class="panel"><h2>${t('ai_switch')}<span class="sub"><button class="switch ${a.ai?.enabled ? 'on' : ''}" data-act="toggle-ai" aria-label="${t('ai_switch')}"></button></span></h2>
        <div class="two">
          <div class="field"><label>${t('tone')}</label><select id="tone"><option ${a.ai?.tone === 'warm' ? 'selected' : ''} value="warm">${t('tone_warm')}</option><option ${a.ai?.tone === 'formal' ? 'selected' : ''} value="formal">${t('tone_formal')}</option><option ${a.ai?.tone === 'short' ? 'selected' : ''} value="short">${t('tone_short')}</option></select></div>
          <div class="field"><label>${t('signoff')}</label><input id="signoff" value="${escapeHtml(a.ai?.signoff || '')}"></div>
        </div>
        <div class="sectiontitle">${t('ai_replies')}</div>
        <div style="display:flex;gap:28px;align-items:flex-end">
          <div><div style="font-size:24px;font-weight:750;letter-spacing:-.02em" class="num">${a.stats?.aiReplies ?? 0}</div><div class="hint" style="margin:2px 0 0">${t('last7').toLowerCase()}</div></div>
          <div><div style="font-size:24px;font-weight:750;letter-spacing:-.02em" class="num">${a.stats?.share ?? 0}%</div><div class="hint" style="margin:2px 0 0">${t('of_messages')}</div></div>
        </div>
        <div class="hint">${t('meta_note')}</div>
      </div>
      <div class="panel"><h2>${t('hours_title')}<span class="sub"><button class="switch ${a.away?.enabled ? 'on' : ''}" data-act="toggle-away"></button></span></h2>
        <div class="hours" style="margin-bottom:12px">${days.map((d, i) => `<div class="day ${a.hours?.days?.includes(i) ? 'on' : ''}" data-act="day" data-i="${i}">${d}</div>`).join('')}</div>
        <div class="two"><div class="field"><label>${t('open_t')}</label><input id="open" value="${a.hours?.open || '10:00'}"></div><div class="field"><label>${t('close_t')}</label><input id="close" value="${a.hours?.close || '22:00'}"></div></div>
        <div class="field"><label>${t('away_text')}</label><textarea id="away">${escapeHtml(a.away?.text || '')}</textarea></div>
      </div>
    </div>
    <div class="panel"><h2>${t('rules_title')}<span class="sub">${a.rules.filter(r => r.enabled).length}/${a.rules.length} ${t('on').toLowerCase()}</span></h2>
      ${a.rules.map(r => `<div class="rule"><div><div class="t">${escapeHtml(r.name)}</div><div class="k">${escapeHtml(r.keywords)}</div><div class="b">${escapeHtml(r.reply)}</div></div><button class="switch ${r.enabled ? 'on' : ''}" data-act="toggle-rule" data-id="${r.id}"></button></div>`).join('')}
    </div>
  </div>` + mobNav();
}

/* ---------- orders ---------- */
function ordersView() {
  const o = S.ord;
  if (!o) return rail() + '<div class="page"><div class="empty">…</div></div>';
  return rail() + `<div class="page">
    <div class="page-head"><div><h1>${t('orders_head')}</h1><p>${t('orders_sub')}</p></div></div>
    <div class="panel" style="margin-bottom:12px"><h2>${t('orders_title')}</h2><table><thead><tr><th>${t('order_no')}</th><th>${t('customer_c')}</th><th>${t('date')}</th><th>${t('status')}</th><th style="text-align:end">${t('total')}</th></tr></thead><tbody>
      ${o.orders.map(x => `<tr><td class="num" dir="ltr">${x.number}</td><td dir="auto">${escapeHtml(x.contact_name)}</td><td class="num" dir="ltr">${x.created_at}</td><td><span class="status ${x.status}">${x.status}</span></td><td class="num" dir="ltr" style="text-align:end">${money(x.total)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel"><h2>${t('stock_head')}</h2><table><thead><tr><th>${t('item')}</th><th>${t('sku')}</th><th>${t('price')}</th><th style="text-align:end">${t('qty')}</th></tr></thead><tbody>
      ${o.stock.map(p => `<tr><td dir="auto">${escapeHtml(p.name)}</td><td class="num" dir="ltr">${p.sku}</td><td class="num">${money(p.price)}</td><td class="num" style="text-align:end;color:${p.qty === 0 ? 'var(--bad)' : 'var(--text)'}">${p.qty}</td></tr>`).join('')}
    </tbody></table></div>
  </div>` + mobNav();
}

/* ---------- team ---------- */
function teamView() {
  const a = S.an;
  if (!a) return rail() + '<div class="page"><div class="empty">…</div></div>';
  return rail() + `<div class="page">
    <div class="page-head"><div><h1>${t('team_head')}</h1><p>${t('team_sub')}</p></div></div>
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      ${a.agents.slice(0, 3).map(g => `<div class="kpi"><div class="agent" style="margin-bottom:10px"><span class="av" style="width:34px;height:34px;border-radius:11px;background:${g.color}">${g.initials}${g.online ? '<i class="on"></i>' : ''}</span><div><div style="font-weight:650">${escapeHtml(g.name)}</div><div style="font-size:11px;color:${g.online ? 'var(--good)' : 'var(--dim)'}">${g.online ? t('online') : t('offline')}</div></div></div><div class="kv"><span class="k">${t('convs')}</span><span class="num">${g.conversations}</span></div><div class="kv"><span class="k">${t('replies')}</span><span class="num">${g.replies}</span></div><div class="kv"><span class="k">${t('avg')}</span><span class="num">${dur(g.avg)}</span></div></div>`).join('')}
    </div>
    <div class="panel"><h2>${t('agent_load')}</h2><table><thead><tr><th>${t('name')}</th><th>${t('convs')}</th><th>${t('replies')}</th><th>${t('avg')}</th></tr></thead><tbody>
      ${a.agents.map(g => `<tr><td><div class="agent"><span class="av" style="background:${g.color}">${g.initials}${g.online ? '<i class="on"></i>' : ''}</span>${escapeHtml(g.name)}</div></td><td class="num">${g.conversations}</td><td class="num">${g.replies}</td><td class="num">${dur(g.avg)}</td></tr>`).join('')}
    </tbody></table></div>
  </div>` + mobNav();
}

/* ---------- settings ---------- */
function settingsView() {
  const s = S.boot?.settings || {};
  return rail() + `<div class="page">
    <div class="page-head"><div><h1>${t('settings_head')}</h1><p>MAKTAB ${VERSION} · build ${BUILD} · ${t('demo')}</p></div><button class="btn" data-act="save-settings">${t('save_settings')}</button></div>
    <div class="grid2">
      <div class="panel"><h2>${t('workspace_name')}</h2>
        <div class="field"><label>${t('workspace_name')}</label><input id="wsname" value="${escapeHtml(s.workspace?.name || '')}"></div>
        <div class="field"><label>${t('language')} · ${LANGS.length}</label><select id="lang">${LANGS.map(l => `<option value="${l.code}" ${S.lang === l.code ? 'selected' : ''}>${l.name}</option>`).join('')}</select><div class="hint">${t('languages_note')}</div></div>
        <div class="field"><label>${t('theme')}</label><div style="display:flex;gap:8px"><button class="chip ${S.theme === 'dark' ? 'on' : ''}" data-act="set-theme" data-th="dark">${t('dark')}</button><button class="chip ${S.theme === 'light' ? 'on' : ''}" data-act="set-theme" data-th="light">${t('light')}</button></div></div>
      </div>
      <div class="panel"><h2>${t('channels')}</h2>
        ${Object.entries(CH).map(([k, v]) => `<div class="rule"><div><div class="t" style="display:flex;align-items:center;gap:8px"><i style="width:9px;height:9px;border-radius:3px;background:${v.color};display:inline-block"></i>${v.name}</div><div class="k">${t('demo_mode')}</div></div><span class="tag">${t('connect')}</span></div>`).join('')}
        <div class="hint">${t('meta_note')}</div>
      </div>
    </div>
    <div class="panel"><h2>${t('members')}</h2><table><thead><tr><th>${t('name')}</th><th>${t('role')}</th><th>${t('status_c')}</th></tr></thead><tbody>
      ${(S.boot?.users || []).map(u => `<tr><td><div class="agent"><span class="av" style="background:${u.color}">${u.initials}</span>${escapeHtml(u.name)}</div></td><td>${u.role}</td><td style="color:${u.online ? 'var(--good)' : 'var(--dim)'}">${u.online ? t('online') : t('offline')}</td></tr>`).join('')}
    </tbody></table></div>
  </div>` + mobNav();
}


/* ---------- ten mobile directions ----------
   The inbox is a screen MAKTAB carries, and the section Al-Hayat will embed as المكتب.
   Every direction renders the same data and every button works; only structure, density
   and surface change. The brand line comes from settings, never a hard-coded name. */
const wsName = () => (S.boot?.settings?.workspace?.name || 'MAKTAB');
const unreadTotal = () => S.boot?.counts?.unread || 0;

function mHeader(title, right = '') {
  return `<header class="m-head">
    <div class="m-title"><span class="m-kicker">${escapeHtml(wsName())}</span><h1>${title}</h1></div>
    <div class="m-head-actions">${right}<button class="m-icon" data-act="theme" aria-label="${t('theme')}">${svg(S.theme === 'dark' ? 'sun' : 'moon', 18)}</button></div>
  </header>`;
}
function mChips() {
  const counts = S.boot?.counts || {};
  const filters = [['all', counts.all], ['unassigned', counts.unassigned], ['mine', null], ['pending', counts.pending], ['solved', counts.solved]];
  return `<div class="m-chips">${filters.map(([f, n]) => `<button class="m-chip ${S.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${t(f)}${n ? `<b>${n}</b>` : ''}</button>`).join('')}</div>`;
}
const chanDot = (c) => `<i class="cd" style="background:${CH[c.channel].color}"></i>`;
/* A NUMBER WITH A UNIT, IN WORDS. This read "2ي" - a Latin digit jammed against a one-letter abbreviation, which
 * in an Arabic row is not a unit at all: the bidi run puts the digit against the letter and it reads as a
 * fragment. It is now the count and the word with a space, and the digits are the script's own when the
 * interface is Arabic. A number nobody can read is worse than no number. */
const arDigits = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const waitFor = (c) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(c.last.at || c.last_at).getTime()) / 60000));
  const num = S.lang === 'ar' ? arDigits : String;
  return mins < 60 ? `${num(mins)} ${t('u_min')}`
    : mins < 1440 ? `${num(Math.round(mins / 60))} ${t('u_hour')}`
    : `${num(Math.round(mins / 1440))} ${t('u_day')}`;
};

function mobDirView() {
  const list = S.convs;
  const d = S.dir;
  const total = S.boot?.counts?.all || list.length;

  if (d === 2) {
    return `<div class="m2">
      ${mHeader(t('inbox'), `<span class="m-count">${unreadTotal()} ${t('unread')}</span>`)}
      <div class="m2-seg">${['all', 'unassigned', 'mine', 'pending'].map(f => `<button class="${S.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${t(f)}</button>`).join('')}</div>
      <div class="m2-list">${list.map(c => `<article class="m2-card" data-act="open" data-id="${c.id}">
        <div class="m2-top"><div class="d-av lg" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}${chanDot(c)}</div>
          <div><div class="d-name">${escapeHtml(pname(c.contact))}</div><div class="m2-meta" dir="auto">${CH[c.channel].name} · ${waitFor(c)}</div></div>
          ${c.unread ? `<span class="d-unread">${c.unread}</span>` : ''}</div>
        <p class="m2-body">${escapeHtml((c.last.body || '').slice(0, 110))}</p>
        <div class="m2-foot"><span class="tag">${c.assignee ? escapeHtml(c.assignee.name) : t('unassigned')}</span>${c.ai_handled ? `<span class="tag ai">${t('ai_badge')}</span>` : ''}<span class="m2-open">${t('reply')}</span></div>
      </article>`).join('')}</div></div>`;
  }

  if (d === 3) {
    return `<div class="m3">
      ${mHeader(t('conversation'))}
      <div class="m3-rail">${list.slice(0, 10).map(c => `<button class="m3-face ${S.active === c.id ? 'on' : ''}" data-act="open" data-id="${c.id}" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}${c.unread ? '<i></i>' : ''}</button>`).join('')}</div>
      ${S.conv ? threadPane().replace('class="thread"', 'class="thread m3-thread"') : `<div class="empty">${t('empty_thread')}</div>`}
    </div>`;
  }

  if (d === 4) {
    const cols = [['open', t('open')], ['pending', t('pending')], ['solved', t('solved')]];
    return `<div class="m4">
      ${mHeader(t('inbox'), `<span class="m-count">${total}</span>`)}
      <div class="m4-board">${cols.map(([st, label]) => {
        const items = list.filter(c => c.status === st);
        return `<section class="m4-col"><h3>${label}<b>${items.length}</b></h3>${items.map(c => `<article class="m4-card" data-act="open" data-id="${c.id}">
          <div class="m4-top"><span class="d-av sm" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</span><span class="d-name">${escapeHtml(c.contact.name.split(' ')[0])}</span>${chanDot(c)}</div>
          <p>${escapeHtml((c.last.body || '').slice(0, 64))}</p>
          <div class="m4-foot"><span>${waitFor(c)}</span>${c.unread ? `<span class="d-unread sm">${c.unread}</span>` : ''}</div>
        </article>`).join('') || `<div class="m4-empty">—</div>`}</section>`;
      }).join('')}</div></div>`;
  }

  if (d === 5) {
    return `<div class="m5">
      ${mHeader(t('inbox'), `<span class="m-count">${total}</span>`)}
      <div class="m5-head"><span>${t('customer')}</span><span>${t('no_channel')}</span><span>${t('status')}</span><span>${t('pending')}</span></div>
      <div class="m5-body">${list.map(c => `<div class="m5-row" data-act="open" data-id="${c.id}">
        <span class="m5-name">${escapeHtml(pname(c.contact))}${c.unread ? `<b>${c.unread}</b>` : ''}</span>
        <span class="m5-ch" dir="auto">${chanDot(c)}<span>${CH[c.channel].name}</span></span>
        <span class="m5-st ${c.status}">${t(c.status)}</span>
        <span class="m5-wait num" dir="ltr">${waitFor(c)}</span>
      </div>`).join('')}</div></div>`;
  }

  if (d === 6) {
    const groups = [];
    for (const c of list) {
      const label = dayLabel(c.last.at || c.last_at);
      const g = groups.find(x => x.label === label);
      if (g) g.items.push(c); else groups.push({ label, items: [c] });
    }
    return `<div class="m6">
      ${mHeader(t('inbox'))}
      ${mChips()}
      <div class="m6-body">${groups.map(g => `<section class="m6-group"><h3>${g.label}</h3>${g.items.map(c => `<div class="m6-item" data-act="open" data-id="${c.id}">
        <span class="m6-time num">${hhmm(c.last.at || c.last_at)}</span>
        <div class="m6-card"><div class="d-top"><span class="d-name">${escapeHtml(pname(c.contact))}</span>${chanDot(c)}${c.unread ? `<span class="d-unread sm">${c.unread}</span>` : ''}</div>
        <div class="d-snip">${escapeHtml((c.last.body || '').slice(0, 80))}</div></div>
      </div>`).join('')}</section>`).join('')}</div></div>`;
  }

  if (d === 7) {
    const c = list[0];
    if (!c) return `<div class="m7">${mHeader(t('inbox'))}</div>`;
    return `<div class="m7">
      ${mHeader(t('inbox'), `<span class="m-count">1 / ${total}</span>`)}
      <div class="m7-deck">
        <article class="m7-card">
          <div class="m7-head"><div class="d-av xl" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}${chanDot(c)}</div>
            <div><div class="d-name">${escapeHtml(pname(c.contact))}</div><div class="m2-meta" dir="auto">${CH[c.channel].name} · ${escapeHtml(c.contact.handle)}</div></div></div>
          <div class="m7-msg">${escapeHtml((c.last.body || '').slice(0, 220))}</div>
          <div class="m7-meta"><span class="tag">${c.assignee ? escapeHtml(c.assignee.name) : t('unassigned')}</span><span class="tag">${waitFor(c)}</span>${c.ai_handled ? `<span class="tag ai">${t('ai_badge')}</span>` : ''}</div>
        </article>
        <div class="m7-actions">
          <button class="m7-no" data-act="skip" aria-label="skip">${svg('back', 18)}</button>
          <button class="m7-yes" data-act="open" data-id="${c.id}">${svg('send', 18)} ${t('reply')}</button>
        </div>
        <div class="m7-dots">${list.slice(0, 6).map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>
      </div></div>`;
  }

  if (d === 8) {
    const counts = S.boot?.counts || {};
    return `<div class="m8">
      ${mHeader(t('inbox'))}
      <div class="m8-kpis">
        <div class="m8-kpi"><b>${counts.open ?? 0}</b><span>${t('open')}</span></div>
        <div class="m8-kpi"><b>${counts.unassigned ?? 0}</b><span>${t('unassigned')}</span></div>
        <div class="m8-kpi"><b>${S.an?.avgFirstResponseSec ? dur(S.an.avgFirstResponseSec) : '3:00'}</b><span>${t('avg_first')}</span></div>
      </div>
      <div class="m8-list">${list.map(c => `<div class="m8-row" data-act="open" data-id="${c.id}" style="--edge:${CH[c.channel].color}">
        <div class="d-av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
        <div class="d-main"><div class="d-top"><span class="d-name">${escapeHtml(pname(c.contact))}</span><span class="d-time" dir="ltr">${waitFor(c)}</span></div>
        <div class="d-snip">${escapeHtml((c.last.body || '').slice(0, 64))}</div></div>
        ${c.unread ? `<span class="d-unread">${c.unread}</span>` : ''}</div>`).join('')}</div></div>`;
  }

  if (d === 9) {
    const folders = [['all', t('all'), S.boot?.counts?.all], ['unassigned', t('unassigned'), S.boot?.counts?.unassigned], ['pending', t('pending'), S.boot?.counts?.pending], ['solved', t('solved'), S.boot?.counts?.solved]];
    return `<div class="m9">
      ${mHeader(t('inbox'))}
      <div class="m9-folders">${folders.map(([f, label, n]) => `<button class="m9-folder ${S.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}"><b>${n ?? 0}</b><span>${label}</span></button>`).join('')}</div>
      <div class="m9-list">${list.map(c => `<div class="m9-row" data-act="open" data-id="${c.id}">
        <div class="d-av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}${chanDot(c)}</div>
        <div class="d-main"><div class="d-top"><span class="d-name">${escapeHtml(pname(c.contact))}</span><span class="d-time" dir="ltr">${waitFor(c)}</span></div>
          <div class="d-snip">${escapeHtml((c.last.body || '').slice(0, 58))}</div>
          <div class="m9-tags">${(c.contact.tags || []).slice(0, 2).map(x => `<span>${escapeHtml(x)}</span>`).join('')}<span>${t(c.status)}</span></div></div>
      </div>`).join('')}</div></div>`;
  }

  if (d === 10) {
    const ranked = [...list].sort((a, b) => new Date(a.last.at || a.last_at) - new Date(b.last.at || b.last_at));
    return `<div class="m10">
      ${mHeader(t('inbox'))}
      <div class="m10-search">${svg('search', 18)}<input placeholder="${t('search')}" value="${escapeHtml(S.q)}" id="q"><span>${total}</span></div>
      <div class="m10-quick">${[['unassigned', t('unassigned')], ['mine', t('mine')], ['ai', t('ai')]].map(([f, l]) => `<button class="${S.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${l}</button>`).join('')}</div>
      <h3 class="m10-h">${t('pending')} · ${t('avg_first')}</h3>
      <div class="m10-list">${ranked.map((c, i) => `<div class="m10-row" data-act="open" data-id="${c.id}">
        <span class="m10-rank num">${String(i + 1).padStart(2, '0')}</span>
        <div class="d-main"><div class="d-top"><span class="d-name">${escapeHtml(pname(c.contact))}</span><span class="d-time" dir="ltr">${waitFor(c)}</span></div>
        <div class="d-snip">${escapeHtml((c.last.body || '').slice(0, 54))}</div></div>
        ${chanDot(c)}
      </div>`).join('')}</div></div>`;
  }

  return `${rail()}${listPane()}${threadPane()}${contextPane()}${mobNav()}`;
}


/* ---------- ten ideas ----------
   Each idea is a different product idea for the same data, not a layout of the same screen.
   Idea 1 thread owns the phone; 2 customer owns it; 3 one card at a time; 4 by employee;
   5 numbers; 6 voice; 7 magazine page; 8 calendar; 9 orbit; 10 tablet rail. */
const first = (n) => String(n || '').split(' ')[0];
const lastIn = (c) => [...(c.messages || [])].reverse().find(m => m.dir === 'in');

function ideaSwitcher() {
  if (new URLSearchParams(location.search).get('clean')) return '';
  return `<div class="ideabar">${[1,2,3,4,5,6,7,8,9,10].map(n => `<button class="${S.idea === n ? 'on' : ''}" data-act="idea" data-i="${n}">${n}</button>`).join('')}</div>`;
}

function idea1() { // the conversation owns the screen, swipe between conversations
  const idx = Math.max(0, S.convs.findIndex(c => c.id === S.active));
  const pages = [S.convs[idx - 1], S.convs[idx], S.convs[idx + 1]].filter(Boolean);
  return `<div class="i1">
    ${ideaSwitcher()}
    <header class="i1-top">
      <button class="i1-back" data-act="idea" data-i="1">${svg('back', 20)}</button>
      <div class="i1-who">${S.conv ? `<b>${escapeHtml(S.conv.contact.name)}</b><span>${CH[S.conv.channel].name} · ${t(S.conv.status)}</span>` : ''}</div>
      <button class="i1-ic" data-act="solve">${svg('check', 18)}</button>
    </header>
    <div class="i1-pages">
      ${pages.map(c => `<section class="i1-page" data-act="open" data-id="${c.id}">
        <div class="i1-day">${c.id === S.active && S.conv ? dayLabel(S.conv.messages[0]?.at || new Date().toISOString()) : ''}</div>
        ${c.id === S.active && S.conv ? S.conv.messages.map(m => `<div class="i1-msg ${m.dir}">${escapeHtml(m.body)}<span>${hhmm(m.at)}${m.author === 'ai' ? ' · AI' : ''}</span></div>`).join('') : `<div class="i1-peek">${escapeHtml(pname(c.contact))}</div>`}
      </section>`).join('')}
    </div>
    <div class="i1-compose">
      <button class="i1-plus">+</button>
      <input placeholder="${t('reply')}…" id="draft">
      <button class="i1-send" data-act="send">${svg('send', 18)}</button>
    </div>
    <div class="i1-dots">${S.convs.slice(Math.max(0, idx - 2), idx + 3).map((_, i) => `<i class="${i === Math.min(2, idx) ? 'on' : ''}"></i>`).join('')}</div>
  </div>`;
}

function idea2() { // the customer owns the screen, the thread is a drawer
  const c = S.conv;
  if (!c) return `<div class="i2">${ideaSwitcher()}<div class="empty">${t('empty_thread')}</div></div>`;
  const spent = c.orders.reduce((a, o) => a + o.total, 0);
  return `<div class="i2">
    ${ideaSwitcher()}
    <header class="i2-head">
      <div class="i2-portrait" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
      <h1>${escapeHtml(pname(c.contact))}</h1>
      <p><span dir="ltr">${escapeHtml(c.contact.handle)}</span> · ${escapeHtml(c.contact.city || '')}</p>
      <div class="i2-tags">${(c.contact.tags || []).map(x => `<span>${escapeHtml(x)}</span>`).join('')}</div>
    </header>
    <div class="i2-figures">
      <div><b>${c.orders.length}</b><span>${t('orders_title')}</span></div>
      <div><b>${money(spent)}</b><span>${t('total')}</span></div>
      <div><b>${dur(c.first_response_sec)}</b><span>${t('avg_first')}</span></div>
    </div>
    <section class="i2-orders">
      <h3>${t('orders_title')}</h3>
      ${c.orders.map(o => `<div class="i2-order"><span class="num" dir="ltr">${o.number}</span><span class="st">${o.status}</span><span class="tot">${money(o.total)}</span></div>`).join('') || `<p class="i2-none">—</p>`}
    </section>
    <section class="i2-history">
      <h3>${t('conversation')}</h3>
      ${c.messages.slice(-3).map(m => `<div class="i2-line ${m.dir}"><span>${escapeHtml(m.body.slice(0, 70))}</span><i>${hhmm(m.at)}</i></div>`).join('')}
    </section>
    <div class="i2-drawer">
      <div class="i2-handle" data-act="drawer"></div>
      <div class="i2-reply"><input id="draft" placeholder="${t('reply')}…"><button data-act="send">${svg('send', 16)}</button></div>
    </div>
  </div>`;
}

function idea3() { // one card, swipe right to reply, left to defer
  const c = S.convs[0];
  const total = S.convs.length;
  if (!c) return `<div class="i3">${ideaSwitcher()}<div class="empty">—</div></div>`;
  return `<div class="i3">
    ${ideaSwitcher()}
    <header class="i3-top"><span>${t('inbox')}</span><b class="num">01<span>/${String(total).padStart(2, '0')}</span></b></header>
    <div class="i3-progress"><i style="width:${100 / Math.max(1, total)}%"></i></div>
    <article class="i3-card">
      <div class="i3-meta"><span class="dot" style="background:${CH[c.channel].color}"></span>${CH[c.channel].name}<span class="sep">·</span>${waitFor(c)}</div>
      <h2>${escapeHtml(pname(c.contact))}</h2>
      <p>${escapeHtml((c.last.body || '').slice(0, 240))}</p>
      <div class="i3-facts"><span>${c.assignee ? escapeHtml(first(c.assignee.name)) : t('unassigned')}</span><span>${c.orders?.length || 0} ${t('orders_title')}</span><span>${t(c.status)}</span></div>
    </article>
    <div class="i3-actions">
      <button class="i3-left" data-act="skip"><span>${t('pending')}</span>${svg('back', 20)}</button>
      <button class="i3-right" data-act="open" data-id="${c.id}"><span>${t('reply')}</span>${svg('send', 20)}</button>
    </div>
    <div class="i3-hint">← ${t('pending')} · ${t('reply')} →</div>
  </div>`;
}

function idea4() { // a column per employee
  const users = (S.boot?.users || []).slice(0, 3);
  return `<div class="i4">
    ${ideaSwitcher()}
    <header class="i4-top"><h1>${t('team_head')}</h1><span>${S.convs.length} ${t('conversations')}</span></header>
    <div class="i4-cols">
      ${users.map(u => {
        const mine = S.convs.filter(c => c.assignee?.id === u.id);
        return `<section class="i4-col" data-user="${u.id}">
          <h3><i style="background:${u.color}">${u.initials}</i>${escapeHtml(first(u.name))}<b>${mine.length}</b></h3>
          <div class="i4-stack">${mine.map(c => `<div class="i4-chip" draggable="true" data-id="${c.id}" data-act="open">
            <span class="n">${escapeHtml(first(pname(c.contact)))}</span>
            <span class="p">${escapeHtml((c.last.body || '').slice(0, 34))}</span>
            ${c.unread ? `<i class="u">${c.unread}</i>` : ''}
          </div>`).join('')}</div>
        </section>`;
      }).join('')}
      <section class="i4-col i4-none"><h3><i style="background:var(--muted)">?</i>${t('unassigned')}<b>${S.convs.filter(c => !c.assignee).length}</b></h3>
        <div class="i4-stack">${S.convs.filter(c => !c.assignee).map(c => `<div class="i4-chip" draggable="true" data-id="${c.id}" data-act="open"><span class="n">${escapeHtml(first(pname(c.contact)))}</span><span class="p">${escapeHtml((c.last.body || '').slice(0, 34))}</span></div>`).join('')}</div>
      </section>
    </div>
  </div>`;
}

function idea5() { // numbers first, conversations as a strip
  const a = S.an || {};
  const series = a.series || [];
  const max = Math.max(4, ...series.map(d => Math.max(d.inbound, d.outbound)));
  return `<div class="i5">
    ${ideaSwitcher()}
    <header class="i5-top"><h1>${t('analytics')}</h1><span>${t('last7')}</span></header>
    <div class="i5-big"><b class="num">${a.conversations ?? 0}</b><span>${t('conversations')}</span><i>${a.open ?? 0} ${t('open')}</i></div>
    <div class="i5-row">
      <div><b class="num">${dur(a.avgFirstResponseSec)}</b><span>${t('avg_first')}</span></div>
      <div><b class="num">${a.resolutionRate ?? 0}%</b><span>${t('resolved')}</span></div>
      <div><b class="num">${a.aiReplies ?? 0}</b><span>${t('ai_replies')}</span></div>
    </div>
    <div class="i5-chart">${series.map(d => `<div class="i5-bar"><i style="height:${(d.inbound / max) * 100}%"></i><u style="height:${(d.outbound / max) * 100}%"></u><span>${d.day.slice(8)}</span></div>`).join('')}</div>
    <div class="i5-strip">${S.convs.slice(0, 8).map(c => `<div class="i5-mini" data-act="open" data-id="${c.id}">
      <div class="av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
      <b>${escapeHtml(first(pname(c.contact)))}</b><span>${waitFor(c)}</span></div>`).join('')}</div>
  </div>`;
}


function idea6() { // voice: listen and answer, transcript under each
  return `<div class="i6">
    ${ideaSwitcher()}
    <header class="i6-top"><h1>${t('inbox')}</h1><span class="i6-live">● ${t('live')}</span></header>
    <div class="i6-list">
      ${S.convs.slice(0, 6).map((c, i) => `<article class="i6-note" data-act="open" data-id="${c.id}">
        <div class="i6-av" style="background:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</div>
        <div class="i6-body">
          <div class="i6-row"><b>${escapeHtml(first(pname(c.contact)))}</b><span>${waitFor(c)}</span></div>
          <div class="i6-wave">${Array.from({ length: 22 }, (_, k) => `<i style="height:${8 + ((k * 7 + i * 3) % 17)}px"></i>`).join('')}<button class="i6-play" aria-label="play">${svg('send', 12)}</button></div>
          <p class="i6-transcript">${escapeHtml((c.last.body || '').slice(0, 64))}</p>
        </div>
      </article>`).join('')}
    </div>
    <div class="i6-mic"><button class="i6-micbtn">${svg('send', 24)}</button><span>${t('reply')}</span></div>
  </div>`;
}

function idea7() { // magazine: a page per conversation
  const c = S.conv || S.convs[0];
  if (!c) return `<div class="i7">${ideaSwitcher()}</div>`;
  const msgs = (c.messages || []).slice(-4);
  const idx = Math.max(0, S.convs.findIndex(x => x.id === (S.conv?.id || c.id)));
  return `<div class="i7">
    ${ideaSwitcher()}
    <div class="i7-page">
      <div class="i7-kicker">${CH[c.channel].name} · ${t(c.status)}</div>
      <h1>${escapeHtml(pname(c.contact))}</h1>
      <div class="i7-rule"></div>
      ${msgs.map(m => `<div class="i7-q ${m.dir}"><p>${escapeHtml(m.body.slice(0, 150))}</p><cite>${m.dir === 'out' ? (m.author === 'ai' ? 'MAKTAB' : escapeHtml(m.authorName || '')) : escapeHtml(first(pname(c.contact)))} · ${hhmm(m.at)}</cite></div>`).join('')}
      <div class="i7-foot"><span>${String(idx + 1).padStart(2, '0')} / ${String(S.convs.length).padStart(2, '0')}</span><button data-act="skip">${t('pending')} →</button></div>
    </div>
  </div>`;
}

function idea8() { // calendar: a day at a time
  const now = new Date();
  const y = now.getFullYear(), mo = now.getMonth();
  const firstDay = new Date(y, mo, 1).getDay();
  const days = new Date(y, mo + 1, 0).getDate();
  const byDay = {};
  for (const c of S.convs) {
    const k = new Date(c.last.at || c.last_at).getDate();
    byDay[k] = (byDay[k] || 0) + 1;
  }
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push('<span class="pad"></span>');
  for (let d = 1; d <= days; d++) cells.push(`<button class="i8-day ${d === now.getDate() ? 'today' : ''} ${byDay[d] ? 'has' : ''}" data-act="day8" data-d="${d}"><b>${d}</b>${byDay[d] ? `<i>${byDay[d]}</i>` : ''}</button>`);
  return `<div class="i8">
    ${ideaSwitcher()}
    <header class="i8-top"><h1>${t('inbox')}</h1><span>${now.toLocaleDateString(S.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' })}</span></header>
    <div class="i8-grid">${cells.join('')}</div>
    <section class="i8-day-list">
      <h3>${t('today')} · ${S.convs.filter(c => new Date(c.last.at || c.last_at).getDate() === now.getDate()).length}</h3>
      ${S.convs.filter(c => new Date(c.last.at || c.last_at).getDate() === now.getDate()).map(c => `<div class="i8-row" data-act="open" data-id="${c.id}">
        <span class="i8-time num" dir="auto">${hhmm(c.last.at || c.last_at)}</span>
        <span class="i8-name">${escapeHtml(pname(c.contact))}</span>
        <i style="background:${CH[c.channel].color}"></i>
      </div>`).join('')}
    </section>
  </div>`;
}

function idea9() { // orbit: portraits around a hub
  const list = S.convs.slice(0, 7);
  const n = list.length;
  return `<div class="i9">
    ${ideaSwitcher()}
    <header class="i9-top"><h1>${t('inbox')}</h1><span>${unreadTotal()} ${t('unread')}</span></header>
    <div class="i9-stage">
      <div class="i9-hub"><b>${S.boot?.counts?.open ?? 0}</b><span>${t('open')}</span></div>
      ${list.map((c, i) => {
        const ang = (-90 + (360 / n) * i) * Math.PI / 180;
        const r = 38;
        const x = 50 + Math.cos(ang) * r, y = 50 + Math.sin(ang) * r * 0.92;
        return `<button class="i9-orb ${c.unread ? 'has' : ''}" data-act="open" data-id="${c.id}" style="left:${x}%;top:${y}%;--c:${hueFor(c.contact.name)}">
          <span>${initials(pname(c.contact))}</span><em>${escapeHtml(first(pname(c.contact)))}</em>${c.unread ? `<i>${c.unread}</i>` : ''}
        </button>`;
      }).join('')}
    </div>
    <div class="i9-foot"><span>${t('pending')} · ${S.convs.filter(c => c.status === 'pending').length}</span><span>${t('solved')} · ${S.convs.filter(c => c.status === 'solved').length}</span></div>
  </div>`;
}

function idea10() { // tablet: icon rail plus a wide work area
  const c = S.conv;
  return `<div class="i10">
    <nav class="i10-rail">
      <div class="i10-logo">M</div>
      <button class="on">${svg('inbox', 22)}</button>
      <button>${svg('chart', 22)}</button>
      <button>${svg('bolt', 22)}</button>
      <button>${svg('users', 22)}</button>
      <div class="i10-spacer"></div>
      <button data-act="theme">${svg(S.theme === 'dark' ? 'sun' : 'moon', 20)}</button>
    </nav>
    <div class="i10-work">
      <section class="i10-list">
        <header><h1>${t('inbox')}</h1><span>${S.convs.length}</span></header>
        ${S.convs.slice(0, 8).map(x => `<div class="i10-row ${x.id === S.active ? 'on' : ''}" data-act="open" data-id="${x.id}">
          <div class="av" style="background:${hueFor(x.contact.name)}">${initials(x.contact.name)}</div>
          <div><b>${escapeHtml(x.contact.name)}</b><span>${escapeHtml((x.last.body || '').slice(0, 40))}</span></div>
          ${x.unread ? `<i>${x.unread}</i>` : ''}
        </div>`).join('')}
      </section>
      <section class="i10-thread">
        ${c ? `<header><b>${escapeHtml(pname(c.contact))}</b><span>${CH[c.channel].name} · ${t(c.status)}</span></header>
        <div class="i10-msgs">${c.messages.slice(-5).map(m => `<div class="i10-msg ${m.dir}">${escapeHtml(m.body.slice(0, 120))}<i>${hhmm(m.at)}</i></div>`).join('')}</div>
        <div class="i10-compose"><input id="draft" placeholder="${t('reply')}…"><button data-act="send">${svg('send', 16)}</button></div>` : `<div class="empty">${t('empty_thread')}</div>`}
      </section>
    </div>
  </div>`;
}

/* ================= MAKTAB look: the orbit ================= */
const ORB_MAX = 8;
const orbWaiting = (c) => !!(c.last && c.last.dir === 'in' && c.status !== 'solved');
const orbWait = (c) => (c.last?.at ? Math.max(0, (Date.now() - new Date(c.last.at).getTime()) / 1000) : 0);
const orbRtl = () => (LANGS.find(l => l.code === S.lang) || LANGS[0]).dir === 'rtl';

function orbitData() {
  const all = [...S.convs];
  const waiting = all.filter(orbWaiting).sort((a, b) => orbWait(b) - orbWait(a));
  const rest = all.filter(c => !orbWaiting(c))
    .sort((a, b) => (b.unread || 0) - (a.unread || 0) || new Date(b.last?.at || 0) - new Date(a.last?.at || 0));
  return { all, waiting, rest };
}
const orbState = (c, q) => (q ? 'wait' : c.status === 'solved' ? 'done' : c.ai_handled ? 'ai' : 'idle');

/* ONE NUMBER PER PERSON. The node used to carry two: the queue position on the portrait and the wait beside
 * the name - both bare, neither labelled, so علي read as "1" and "2" at once and a staff member could not say
 * which was waiting. The ring is already sorted longest-waiting-first and the hub already counts them, so the
 * position said nothing the shape did not; it is gone, and the wait keeps its unit. A conversation that is not
 * waiting shows its unread count instead, labelled for a screen reader and on hover. */
function orbitHome(wide) {
  const { all, waiting, rest } = orbitData();
  const slots = [...waiting, ...rest].slice(0, ORB_MAX);
  const extra = all.length - slots.length;
  const n = Math.max(slots.length, 1);
  const dirn = orbRtl() ? -1 : 1;
  const R = Math.max(104, Math.min(152, Math.round((wide ? 560 : window.innerWidth) * 0.385)));
  const openN = S.boot?.counts?.open ?? all.filter(c => c.status === 'open').length;
  const aiN = S.boot?.counts?.ai ?? all.filter(c => c.ai_handled).length;
  const doneN = S.boot?.counts?.solved ?? all.filter(c => c.status === 'solved').length;

  return `<div class="orb">
    ${EMBED ? `<header class="orb-office">
      <button class="orb-back" data-act="office-back" aria-label="${t('back_to_chat')}">${svg('back', 18)}</button>
      <h1>${t('office')}</h1>
      <span class="orb-office-sub">${t('inbox')}</span>
    </header>` : ''}
    <header class="orb-top">
      <div class="orb-brand">MAKTAB<span>${t('inbox')}</span><i class="orb-live">${t('live')}</i></div>
      <div class="orb-tools">
        <button data-act="theme" aria-label="${t('theme')}">${svg(S.theme === 'dark' ? 'sun' : 'moon', 18)}</button>
        <button class="orb-lang" data-act="nav" data-view="settings" aria-label="${t('language')}">${S.lang.toUpperCase()}</button>
      </div>
    </header>
    <div class="orb-stage">
      <div class="orb-ring" style="--r:${R}px"></div>
      <div class="orb-hub">
        <b>${openN}</b><span>${t('open')}</span>
        ${waiting.length ? `<div class="orb-hub-wait">${waiting.length} ${t('pending')}</div>` : ''}
      </div>
      ${slots.map((c, i) => {
        const q = waiting.indexOf(c) + 1;
        const a = ((-90 + dirn * (360 / n) * i) * Math.PI) / 180;
        const x = Math.cos(a) * R, y = Math.sin(a) * R;
        const st = orbState(c, q);
        return `<button class="orb-node ${st}${c.id === S.active && S.threadOpen ? ' on' : ''}" data-act="open" data-id="${c.id}"
          style="left:calc(50% + ${x.toFixed(1)}px);top:calc(50% + ${y.toFixed(1)}px);--c:${hueFor(c.contact.name)}">
          <span class="orb-av">${initials(pname(c.contact))}</span>
          ${!q && c.unread ? `<b class="orb-un" title="${c.unread} ${t('unread')}" aria-label="${c.unread} ${t('unread')}">${c.unread}</b>` : ''}
          <span class="orb-lbl" data-name="${nameSrc(c.contact)}"><em${nameMark(c.contact)}>${escapeHtml(first(pname(c.contact)))}</em><i>${st === 'wait' ? waitFor(c) : st === 'ai' ? t('ai_badge') : st === 'done' ? t('solved') : CH[c.channel].name}</i></span>
        </button>`;
      }).join('')}
    </div>
    <div class="orb-legend">
      <div><b>${waiting.length}</b><span>${t('pending')}</span></div>
      <div><b>${aiN}</b><span>${t('ai')}</span></div>
      <div><b>${doneN}</b><span>${t('solved')}</span></div>
    </div>
    <button class="orb-all" data-act="sheet">${t('all')} · ${all.length} ${t('conversations')}</button>
    ${wide ? '' : mobNav()}
    ${S.sheet ? orbitSheet() : ''}
  </div>`;
}

function orbitSheet() {
  const { all, waiting } = orbitData();
  return `<div class="orb-sheet-wrap">
    <div class="orb-sheet">
      <div class="orb-handle"></div>
      <div class="orb-sheet-head"><h2>${t('all')} · ${all.length} ${t('conversations')}</h2>
        <button class="orb-x" data-act="sheet" aria-label="${t('filter')}">${svg('down', 16)}</button></div>
      ${all.map(c => {
        const q = waiting.indexOf(c) + 1;
        const st = orbState(c, q);
        return `<button class="orb-row" data-act="open" data-id="${c.id}">
          <span class="orb-av sm" style="--c:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</span>
          <span class="orb-row-main"><b>${escapeHtml(pname(c.contact))}</b><i>${CH[c.channel].name} · ${waitFor(c)}${st === 'ai' ? ` · ${t('ai_badge')}` : ''}</i></span>
          ${q ? `<b class="orb-q flat">${q}</b>` : c.unread ? `<b class="orb-un flat">${c.unread}</b>` : ''}
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

function orbitThread() {
  const c = S.conv;
  if (!c) return orbitHome();
  const users = S.boot?.users || [];
  let lastDay = '';
  const msgs = c.messages.map(m => {
    const d = dayLabel(m.at);
    const sep = d !== lastDay ? `<div class="daysep">${d}</div>` : '';
    lastDay = d;
    return sep + bubble(m);
  }).join('');
  const q = orbWaiting(c);
  return `<section class="orb-thread">
    <header class="orb-thread-top">
      <button class="orb-back" data-act="back" aria-label="${t('inbox')}">${svg('back', 20)}</button>
      <span class="orb-av md" style="--c:${hueFor(c.contact.name)}">${initials(pname(c.contact))}</span>
      <div class="orb-who">
        <h1>${escapeHtml(pname(c.contact))}</h1>
        <div class="orb-sub"><span dir="ltr">${escapeHtml(c.contact.handle)}</span> · ${CH[c.channel].name}${q ? ` · ${waitFor(c)}` : ''}</div>
      </div>
      <button class="orb-pill ${c.status}" data-act="solve">${c.status === 'solved' ? t('reopen') : t('solve')}</button>
    </header>
    <div class="orb-assign">
      <select data-act="assign" aria-label="${t('assign')}">
        <option value="">${t('unassigned')}</option>
        ${users.map(u => `<option value="${u.id}" ${c.assignee?.id === u.id ? 'selected' : ''}>${escapeHtml(uname(u))}</option>`).join('')}
      </select>
      ${c.orders?.length ? `<span class="orb-chip" dir="ltr">${c.orders[0].number}</span>` : ''}
      ${c.ai_handled ? `<span class="orb-chip ai">${t('ai_badge')}</span>` : ''}
    </div>
    <div class="msgs" id="msgs">${msgs}</div>
    <div class="orb-compose">
      <button class="orb-spark" data-act="draft" aria-label="${t('suggest')}">${svg('spark', 18)}</button>
      <textarea id="draft" rows="1" placeholder="${t('reply')}…"></textarea>
      <button class="orb-send" data-act="send" aria-label="${t('send')}">${svg('send', 17)}</button>
    </div>
  </section>`;
}

function orbitRail() {
  return `<nav class="orb-rail">
    <div class="orb-logo">M</div>
    ${NAV.map(([v, ic, lab]) => `<button class="${S.view === v ? 'on' : ''}" data-act="nav" data-view="${v}" title="${t(lab)}" aria-label="${t(lab)}">${svg(ic, 20)}</button>`).join('')}
    <div class="orb-sp"></div>
    <button data-act="theme" aria-label="${t('theme')}">${svg(S.theme === 'dark' ? 'sun' : 'moon', 18)}</button>
    <div class="orb-me">${S.boot?.users.find(u => u.id === S.me)?.initials || 'AK'}</div>
  </nav>`;
}

function orbitView() {
  const wide = window.matchMedia('(min-width:900px)').matches;
  if (wide) {
    const has = !!(S.conv && S.threadOpen);
    return `<div class="orb-wide${has ? ' with-side' : ''}">${orbitRail()}<div class="orb-col">${orbitHome(true)}</div>
      ${has ? `<aside class="orb-side">${orbitThread()}</aside>` : ''}</div>`;
  }
  return S.conv && S.threadOpen ? orbitThread() : orbitHome();
}

/* ---------- the app's colour, taken live ----------
   He set the rule on 2026-12-22: "الون بيتغير مع لون التطبيق" - the chat's colour changes with the app's
   colour. So the chat does not own a palette any more. The room hands it the accent it is on (h, s, l) from
   its own rotation, at the same 1 Hz it restyles itself, and this turns that into the four variables the
   sheet already uses. Nothing here decides a colour; it derives one from the app's.
   The night theme stays its own design - its own grounds, its own glass, its own bubble - but the accent on
   top of it is the night version of whatever colour the app is on, so the two surfaces are one surface with
   the light turned down rather than two schemes that happen to share a hue. */
function applyAccent(a) {
  if (!a || typeof a.h !== 'number') return;
  S._accent = a;
  const dark = S.theme === 'dark';
  const h = ((a.h % 360) + 360) % 360, sat = Math.max(6, Math.min(96, Number(a.s) || 60));
  /* The same hue, moved for the surface it sits on: on the dark ground the accent has to be the brighter of
     the two, on paper the darker one, or the text on it fails contrast in one theme and passes in the other. */
  const base = dark ? Number(a.l) : Math.max(34, Math.min(64, Number(a.l) - 12));
  const hsl = (l) => `hsl(${h.toFixed(1)} ${sat.toFixed(1)}% ${Math.max(6, Math.min(94, l)).toFixed(1)}%)`;
  const r = document.body.style;
  r.setProperty('--accent', hsl(base));
  r.setProperty('--accent-hi', hsl(base + (dark ? 9 : 7)));
  r.setProperty('--accent-lo', hsl(base - (dark ? 18 : 22)));
  /* Ink is whichever of near-black and near-white the accent can carry, measured on the accent itself rather
     than guessed from the theme: a pale gold needs dark ink in both themes. */
  const inkLight = base > 62;
  r.setProperty('--accent-ink', inkLight ? '#171310' : '#FFF9F0');
  r.setProperty('--bubble-out', `linear-gradient(160deg, ${hsl(base + (dark ? 9 : 7))}, ${hsl(base)})`);
}
try {
  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin) return;
    const d = ev.data || {};
    if (d.type === 'ah-accent') applyAccent(d);
  });
} catch (e) {}

/* ---------- render ---------- */
function render() {
  document.body.dataset.theme = S.theme;
  if (S._accent) applyAccent(S._accent);
  document.body.dataset.idea = S.idea || '';
  document.body.dataset.lang = S.lang;
  document.documentElement.lang = S.lang;
  document.documentElement.dir = (LANGS.find(l => l.code === S.lang) || LANGS[0]).dir;
  document.body.classList.toggle('thread-open', S.threadOpen);
  const app = $('#app');
  const designQ = new URLSearchParams(location.search).get('ideas');
  app.classList.toggle('single', S.view !== 'inbox');
  app.classList.toggle('idea', !!designQ);
  app.classList.toggle('orbit', S.view === 'inbox' && !designQ);
  app.classList.toggle('embed', new URLSearchParams(location.search).get('embed') === '1');
  let html = '';
  const mobile = window.matchMedia('(max-width:860px)').matches;
  if (S.view === 'inbox') {
    const design = new URLSearchParams(location.search).get('ideas');
    if (design) { const f = { 1: idea1, 2: idea2, 3: idea3, 4: idea4, 5: idea5, 6: idea6, 7: idea7, 8: idea8, 9: idea9, 10: idea10 }[S.idea]; html = f ? f() : orbitView(); }
    else html = orbitView();
  }
  else if (S.view === 'analytics') html = analyticsView();
  else if (S.view === 'automations') html = automationsView();
  else if (S.view === 'orders') html = ordersView();
  else if (S.view === 'team') html = teamView();
  else html = settingsView();
  app.innerHTML = html;
  const m = $('#msgs'); if (m) m.scrollTop = m.scrollHeight;
}

/* ---------- data ---------- */
async function loadBoot() { S.boot = await api('/bootstrap'); }
async function loadConvs() {
  const q = new URLSearchParams({ filter: S.filter, channel: S.channel, q: S.q, me: S.me });
  S.convs = (await api('/conversations?' + q)).conversations;
}
async function loadConv(id) { S.conv = await api('/conversations/' + id); S.active = id; }
async function loadStock() { if (!S.stock) S.stock = (await api('/orders')).stock; }
async function refresh() { await Promise.all([loadBoot(), loadConvs()]); }

async function openConv(id) {
  await loadConv(id); await loadStock();
  S.threadOpen = true; S.sheet = false;
  if (S.conv.unread) await api(`/conversations/${id}/status`, { method: 'POST', body: { status: S.conv.status } });
  render();
  const d = $('#draft'); if (d) d.focus();
}

function toast(msg) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ---------- actions ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  try {
    if (act === 'nav') { S.view = el.dataset.view; S.threadOpen = false; await ensureView(); render(); }
    /* Inside Al-Hayat the inbox is a section of the room, so leaving it is the room's business: the frame asks
     * the page that embeds it, and the page scrolls back to the chat. A frame that navigated itself would leave
     * a blank section behind. */
    if (act === 'office-back') { try { parent.postMessage({ ah: 'office-back' }, '*'); } catch (e) {} }
    if (act === 'idea') { S.idea = Number(el.dataset.i); LS.set('maktab.idea', S.idea); if (S.idea === 5 && !S.an) S.an = await api('/analytics?days=7'); render(); }
    if (act === 'dir') { S.dir = Number(el.dataset.d); LS.set('maktab.dir', S.dir); render(); }
    if (act === 'day8') { const d = Number(el.dataset.d); S.convs = [...S.convs].sort((a, b) => new Date(a.last.at || a.last_at) - new Date(b.last.at || b.last_at)); render(); }
    if (act === 'skip') { S.convs = S.convs.slice(1).concat(S.convs.slice(0, 1)); render(); }
    if (act === 'theme') { S.theme = S.theme === 'dark' ? 'light' : 'dark'; LS.set('maktab.theme', S.theme); render(); }
    if (act === 'set-theme') { S.theme = el.dataset.th; LS.set('maktab.theme', S.theme); render(); }
    if (act === 'filter') { S.filter = el.dataset.f; await loadConvs(); render(); }
    if (act === 'channel') { S.channel = el.dataset.ch; await loadConvs(); render(); }
    if (act === 'open') { await openConv(el.dataset.id); }
    if (act === 'back') { S.threadOpen = false; render(); }
    if (act === 'sheet') { S.sheet = !S.sheet; render(); }
    if (act === 'send') await sendReply();
    if (act === 'draft') await draftReply();
    if (act === 'quick') { const d = $('#draft'); if (d) { d.value = el.dataset.text; d.focus(); } }
    if (act === 'solve') {
      const next = S.conv.status === 'solved' ? 'open' : 'solved';
      await api(`/conversations/${S.conv.id}/status`, { method: 'POST', body: { status: next } });
      await openConv(S.conv.id); await refresh(); render(); toast(t(next));
    }
    if (act === 'simulate') {
      const pool = [['+20 100 447 2211', 'Reem Saleh', 'whatsapp', 'التوصيل بياخد كام يوم للقاهرة؟'],
        ['+20 111 220 7788', 'Hossam Adel', 'whatsapp', 'عايز أعرف سعر الكرسي المريح'],
        ['nada.hassan', 'Nada Hassan', 'instagram', 'Is the walnut desk still available?'],
        ['+20 122 664 1120', 'Sherif Kamal', 'whatsapp', 'الضمان كام سنة؟'],
        ['amr.zaki', 'Amr Zaki', 'messenger', 'Do you ship to Alexandria?']];
      const [handle, name, channel, body] = pool[Math.floor(Math.random() * pool.length)];
      const r = await api('/inbound', { method: 'POST', body: { handle, name, channel, body } });
      await refresh(); await loadStock(); render();
      toast(`${t('new_message')} ${r.contact.name}`);
    }
    if (act === 'save-auto') {
      await api('/automations', { method: 'POST', body: {
        hours: { ...S.auto.hours, open: $('#open').value, close: $('#close').value },
        away: { ...S.auto.away, text: $('#away').value },
        ai: { ...S.auto.ai, tone: $('#tone').value, signoff: $('#signoff').value },
      }});
      S.auto = await api('/automations'); toast(t('saved')); render();
    }
    if (act === 'toggle-ai') { S.auto.ai.enabled = S.auto.ai.enabled ? 0 : 1; await api('/automations', { method: 'POST', body: { ai: S.auto.ai } }); render(); }
    if (act === 'toggle-away') { S.auto.away.enabled = S.auto.away.enabled ? 0 : 1; await api('/automations', { method: 'POST', body: { away: S.auto.away } }); render(); }
    if (act === 'toggle-rule') { const r = S.auto.rules.find(x => x.id === el.dataset.id); r.enabled = r.enabled ? 0 : 1; await api('/automations', { method: 'POST', body: { rule: r } }); render(); }
    if (act === 'day') { const i = Number(el.dataset.i); const d = S.auto.hours.days; S.auto.hours.days = d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort(); await api('/automations', { method: 'POST', body: { hours: S.auto.hours } }); render(); }
    if (act === 'save-settings') {
      await api('/settings', { method: 'POST', body: { workspace: { ...(S.boot.settings.workspace || {}), name: $('#wsname').value } } });
      S.lang = $('#lang').value; LS.set('maktab.lang', S.lang);
      await ensureLocale(S.lang); await loadBoot(); toast(t('saved')); render();
    }
  } catch (err) { console.error(err); toast(String(err.message || err)); }
});

document.addEventListener('change', async (e) => {
  if (e.target.matches('[data-act="assign"]')) {
    await api(`/conversations/${S.conv.id}/assign`, { method: 'POST', body: { user_id: e.target.value || null } });
    await openConv(S.conv.id); await refresh(); render(); toast(t('assigned'));
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    S.q = e.target.value;
    clearTimeout(render._d);
    render._d = setTimeout(async () => { await loadConvs(); render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(S.q.length, S.q.length); } }, 220);
  }
  if (e.target.id === 'draft') { e.target.style.height = 'auto'; e.target.style.height = Math.min(130, e.target.scrollHeight) + 'px'; }
});

document.addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement.tagName !== 'TEXTAREA' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#q')?.focus(); }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && document.activeElement.id === 'draft') { e.preventDefault(); sendReply(); }
  if (e.key === 'Escape' && S.threadOpen) { S.threadOpen = false; render(); }
});

async function sendReply() {
  const d = $('#draft'); if (!d || !d.value.trim() || !S.conv) return;
  const body = d.value.trim();
  d.value = '';
  await api(`/conversations/${S.conv.id}/messages`, { method: 'POST', body: { body, author: S.me } });
  await openConv(S.conv.id); await refresh(); render();
}

async function draftReply() {
  if (!S.conv) return;
  const d = $('#draft'); if (!d) return;
  d.value = '…';
  const r = await api(`/conversations/${S.conv.id}/suggest`, { method: 'POST', body: {} });
  d.value = r.body; d.focus();
  d.style.height = 'auto'; d.style.height = Math.min(130, d.scrollHeight) + 'px';
}

async function ensureView() {
  if (S.view === 'analytics' || S.view === 'team') S.an = await api('/analytics?days=7');
  if (S.view === 'automations') S.auto = await api('/automations');
  if (S.view === 'orders') S.ord = await api('/orders');
  if (S.view === 'inbox' && !S.convs.length) await loadConvs();
}

/* ---------- realtime ---------- */
let streamWait = 4000;
function connectStream() {
  const es = new EventSource('/api/stream');
  es.addEventListener('message', () => { streamWait = 4000; }, { once: true });
  es.addEventListener('inbound', async (ev) => {
    const d = JSON.parse(ev.data);
    await refresh();
    if (S.active === d.conversation_id) await loadConv(d.conversation_id);
    if (S.view === 'inbox') render();
  });
  es.addEventListener('message', async () => { if (S.view === 'inbox') { await loadConvs(); render(); } });
  es.addEventListener('conversation', async () => { await loadConvs(); if (S.view === 'inbox') render(); });
  /* FOUR SECONDS, FOREVER, WITH NO STATUS CHECK. This loop reconnected on a quota answer (Cloudflare 1027)
     exactly as fast as on a network blip, so a staff tab kept spending the account's daily budget on
     failures for as long as the ceiling lasted. Measured 2026-12-22. Same rule as the room's own stream: a
     429 is remembered for an hour and not retried, anything else backs off. */
  es.onerror = async () => {
    es.close();
    const until = Number(localStorage.getItem('maktab.refusedUntil') || 0);
    if (until > Date.now()) return;
    let limited = false;
    try { const r = await fetch('/api/bootstrap', { cache: 'no-store' }); limited = r.status === 429; } catch (e) {}
    if (limited) { localStorage.setItem('maktab.refusedUntil', String(Date.now() + 3600000)); return; }
    streamWait = Math.min((streamWait || 4000) * 2, 120000);
    setTimeout(connectStream, streamWait);
  };
}

/* ---------- boot ---------- */
function detectLang() {
  const saved = LS.get('maktab.lang');
  if (saved && LANGS.some(l => l.code === saved)) return saved;
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  if (LANGS.some(l => l.code === nav)) return nav;
  const base = nav.split('-')[0];
  if (base === 'zh') return nav.toLowerCase().includes('tw') || nav.toLowerCase().includes('hk') ? 'zh-TW' : 'zh-CN';
  const hit = LANGS.find(l => l.code === base);
  return hit ? hit.code : 'en';
}

(async function boot() {
  S.lang = QPARAM('lang') && LANGS.some(l => l.code === QPARAM('lang')) ? QPARAM('lang') : detectLang();
  await ensureLocale(S.lang);
  await loadBoot();
  await loadConvs();
  if (S.convs[0]) await loadConv(S.convs[0].id);
  await loadStock();
  if (S.idea === 5) S.an = await api('/analytics?days=7');
  render();
  connectStream();
  api('/demo/traffic', { method: 'POST', body: { on: true, everyMs: 90000 } }).catch(() => {});
})();
