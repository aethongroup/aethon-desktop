'use strict';
const S = { lang: 'en', side: null, feed: null, error: null, installed: {}, busy: {},
  platform: (window.hub && window.hub.platform) || 'desktop' };

const T = {
  en: {
    dir: 'ltr',
    q: 'What are you on?',
    computer: 'Computer', mobile: 'Mobile',
    programs: n => n + (n === 1 ? ' program' : ' programs'),
    foot: 'every program at its newest live build',
    back: 'Catalogue',
    reading: 'reading the feed', ready: 'feed read', failed: 'cannot read the feed',
    live: 'Live', draft: 'Draft', none: 'Not published yet',
    noBuild: 'no build published', noBuildHere: 'no build for this device', webOnly: 'web build only', installed: 'installed', liveVer: 'live',
    run: 'Run', update: 'Update to', install: 'Install', web: 'web',
    unknownVer: 'version unreadable', stale: 'was installed, no longer on this machine',
    computerProgram: 'a computer program',
    computerProgramOnPhone: 'a computer program - it cannot run on this phone',
    computerProgramWeb: 'a computer program',
    openWeb: 'open the live web build',
    phoneBuildHere: 'phone build - open this page on the phone to install it',
    saved: 'saved', downloading: 'downloading', done: 'done',
    unplaced: n => n + ' build' + (n === 1 ? '' : 's') + ' could not be placed',
    registry: 'registry', bundled: 'bundled copy', remote: 'from the repo',
    noneFor: 'nothing published for this side yet',
    lang: 'العربية'
  },
  ar: {
    dir: 'rtl',
    q: 'تفتح منين؟',
    computer: 'كمبيوتر', mobile: 'موبايل',
    programs: n => n + ' برنامج',
    foot: 'كل برنامج بآخر نسخة لايف',
    back: 'البرامج',
    reading: 'بيقرا الفيد', ready: 'الفيد اتقرا', failed: 'مش قادر يقرا الفيد',
    live: 'لايف', draft: 'مسودة', none: 'لسه متنشرش',
    noBuild: 'مفيش نسخة متنشرة', noBuildHere: 'مفيش نسخة للجهاز ده', webOnly: 'نسخة ويب بس', installed: 'المتسطب', liveVer: 'اللايف',
    run: 'شغّل', update: 'حدّث لـ', install: 'سطّب', web: 'ويب',
    unknownVer: 'النسخة مش مقروءة', stale: 'كان متسطب، مش موجود على الجهاز',
    computerProgram: 'برنامج كمبيوتر',
    computerProgramOnPhone: 'برنامج كمبيوتر - ميقدرش يشتغل على الموبايل',
    computerProgramWeb: 'برنامج كمبيوتر',
    openWeb: 'افتح نسخة الويب',
    phoneBuildHere: 'نسخة الموبايل - افتح الصفحة دي على الموبايل عشان تسطبها',
    saved: 'اتحفظ', downloading: 'بينزل', done: 'خلص',
    unplaced: n => n + ' نسخة مش عارف أحطها في برنامج',
    registry: 'السجل', bundled: 'نسخة جوه البرنامج', remote: 'من الريبو',
    noneFor: 'مفيش حاجة متنشرة للناحية دي',
    lang: 'English'
  }
};
const t = () => T[S.lang];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const monogram = name => name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase();
const fmtDate = iso => { if (!iso) return ''; const d = new Date(iso); return d.toISOString().slice(0, 10); };
const fmtTime = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

function applyLang() {
  document.documentElement.lang = S.lang;
  document.documentElement.dir = t().dir;
  const L = t();
  document.getElementById('entry-q').textContent = L.q;
  document.getElementById('pick-computer-label').textContent = L.computer;
  document.getElementById('pick-mobile-label').textContent = L.mobile;
  document.getElementById('entry-foot').textContent = L.foot;
  document.getElementById('back-label').textContent = L.back;
  document.getElementById('lang').textContent = L.lang;
  if (S.side) document.getElementById('side-label').textContent = S.side === 'computer' ? L.computer : L.mobile;
  paintCounts();
  if (S.feed) renderCatalogue();
}

function paintCounts() {
  const L = t();
  if (!S.feed) {
    document.getElementById('count-computer').textContent = '';
    document.getElementById('count-mobile').textContent = '';
    return;
  }
  const comp = S.feed.products.filter(p => p.desktop).length;
  const mob = S.feed.products.filter(p => p.mobile).length;
  document.getElementById('count-computer').textContent = L.programs(comp);
  document.getElementById('count-mobile').textContent = L.programs(mob);
}

async function loadFeed(force) {
  const L = t();
  setFeedState('', L.reading);
  const res = await window.hub.loadFeed(!!force);
  if (!res.ok) {
    S.error = res.error;
    setFeedState('bad', L.failed);
    return;
  }
  S.feed = res.data;
  S.error = null;
  const bad = (res.data.errors || []).length;
  setFeedState(bad ? 'warn' : 'ok', (bad ? L.failed : L.ready) + ' · ' + fmtTime(res.data.fetchedAt));
  paintCounts();
  if (S.side) renderCatalogue();
}

function setFeedState(kind, text) {
  const dot = document.getElementById('feed-dot');
  dot.className = 'dot' + (kind ? ' ' + kind : '');
  document.getElementById('feed-text').textContent = text;
}

function statusOf(p) {
  if (!p.newest) return { key: 'none', cls: 'none' };
  return p.site ? { key: 'live', cls: 'live' } : { key: 'draft', cls: 'draft' };
}

function versionLine(p, side) {
  const L = t();
  const b = side === 'computer' ? p.desktop : p.mobile;
  const st = S.installed[p.id] || {};
  if (!b) {
    const other = side === 'computer' ? p.mobile : p.desktop;
    const sideName = side === 'computer' ? L.mobile : L.computer;
    /* What this card has, and only that. "no build published - Mobile 1.1.5" said both at once, and a card that
       says it has nothing while offering a web button says the same contradiction a second way. */
    if (other) return `<span class="warnline">${esc(L.noBuildHere)}</span> · ${esc(sideName)} <b class="num">${esc(other.version)}</b>`;
    if (hasWeb(p)) return `<span class="small">${esc(L.webOnly)}</span>`;
    return `<span class="warnline">${esc(L.noBuild)}</span>`;
  }
  const live = `<b class="num">${esc(b.version)}</b> · <span class="num">${esc(fmtDate(b.published_at))}</span>`;
  if (side === 'computer' && st.installed) {
    const iv = st.version ? `<b class="num">${esc(st.version)}</b>` : esc(L.unknownVer);
    const gap = st.version && st.version !== b.version ? ` <span class="gap">· ${esc(L.liveVer)} <span class="num">${esc(b.version)}</span></span>` : '';
    return `${esc(L.installed)} ${iv}${gap}`;
  }
  if (side === 'computer' && st.stale) return `${esc(L.liveVer)} ${live} <span class="gap">· ${esc(L.stale)}</span>`;
  return `${esc(L.liveVer)} ${live}`;
}

function actionsFor(p, side) {
  const L = t();
  const b = side === 'computer' ? p.desktop : p.mobile;
  const st = S.installed[p.id] || {};
  const busy = S.busy[p.id];
  const out = [];
  /* A web button is drawn only when there is a web build behind it. A row that offers a button which goes
     nowhere looks like something failed to load, which is a worse reading than a row that simply has no web
     build. */
  const hasWeb = (p) => typeof p.web === 'string' && /^https?:\/\//i.test(p.web.trim());
  const onPhone = S.platform === 'android';
  const onWeb = S.platform === 'web';
  const phoneUA = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (side === 'computer' && onWeb) {
    // In a browser a desktop build cannot run, and a download would not open: offer the live web
    // build instead, and say what it is.
    const b2 = p.desktop;
    const note = b2 ? `${esc(L.computerProgram)} · <b class="num">${esc(b2.version)}</b>` : esc(L.computerProgram);
    return `<span class="small">${note}</span>` + (hasWeb(p)
      ? ` <button class="btn" data-act="web" data-id="${p.id}" data-url="${esc(p.web)}">${esc(L.openWeb)}</button>` : '');
  }
  if (side === 'mobile' && onWeb) {
    const mb = p.mobile;
    if (!mb) return `<span class="small">${esc(L.noBuild)}</span>`;
    if (!phoneUA) {
      return `<span class="small">${esc(L.phoneBuildHere)} · <b class="num">${esc(mb.version)}</b></span>` + (hasWeb(p)
      ? ` <button class="btn sub" data-act="web" data-id="${p.id}" data-url="${esc(p.web)}">${esc(L.web)}</button>` : '');
    }
    return `<button class="btn" data-act="install" data-id="${p.id}" data-plat="android">${esc(L.install)} ${esc(mb.version)}</button>` +
      (hasWeb(p)
      ? ` <button class="btn sub" data-act="web" data-id="${p.id}" data-url="${esc(p.web)}">${esc(L.web)}</button>` : '');
  }
  if (side === 'computer' && onPhone) {
    /* On a phone this sentence is true and useful. On a computer the same card said it too, which told a person
       on a laptop that a computer program could not run on the phone they were not using. */
    return `<span class="small">${esc(L.computerProgramOnPhone)}</span>` + (hasWeb(p)
      ? ` <button class="btn sub" data-act="web" data-id="${p.id}" data-url="${esc(p.web)}">${esc(L.web)}</button>` : '');
  }
  if (side === 'computer') {
    if (st.installed && b) {
      const newer = st.version && st.version !== b.version;
      out.push(newer
        ? `<button class="btn" data-act="install" data-id="${p.id}" data-plat="${b.platform}">${esc(L.update)} ${esc(b.version)}</button>`
        : `<button class="btn" data-act="run" data-id="${p.id}">${esc(L.run)}</button>`);
      if (newer) out.push(`<button class="btn sub" data-act="run" data-id="${p.id}">${esc(L.run)}</button>`);
    } else if (b) {
      out.push(`<button class="btn" data-act="install" data-id="${p.id}" data-plat="${b.platform}">${esc(L.install)} ${esc(b.version)}</button>`);
    }
  } else {
    if (b) out.push(`<button class="btn" data-act="install" data-id="${p.id}" data-plat="android">${esc(L.install)} ${esc(b.version)}</button>`);
    if (!b) out.push(`<span class="small">${esc(L.noBuild)}</span>`);
  }
  if (p.web) out.push(`<button class="btn sub" data-act="web" data-id="${p.id}" data-url="${esc(p.web)}">${esc(L.web)}</button>`);
  if (busy) out.push(`<span class="small">${esc(busy)}</span>`);
  return out.join('');
}

function card(p, side) {
  const L = t();
  const s = statusOf(p);
  const icon = p.icon ? `<img class="icon" src="${esc(p.icon)}" alt="" />` : '';
  return `<article class="card" data-id="${p.id}">
    <div class="card-head">${icon}<span class="name">${esc(p.name)}</span><span class="chip ${s.cls}">${esc(L[s.key])}</span></div>
    <div class="ver">${versionLine(p, side)}</div>
    <div class="actions">${actionsFor(p, side)}</div>
  </article>`;
}

function renderCatalogue() {
  const L = t();
  const side = S.side;
  const products = S.feed.products.slice();
  const grid = document.getElementById('grid');
  grid.innerHTML = products.map(p => card(p, side)).join('') || `<p class="small">${esc(L.noneFor)}</p>`;
  // If a mark cannot be read, the card keeps its name and drops the picture. It never
  // substitutes initials, because a made-up badge next to a real name reads as sloppy.
  for (const img of grid.querySelectorAll('img.icon')) {
    img.addEventListener('error', () => img.remove(), { once: true });
  }
  /* No aggregate count of builds that could not be placed: it was an internal number in front of a person, and
     the card itself now says when a program has no build for this platform, in its own words. A count in the
     footer tells him something is wrong without telling him what, which is the worst of both. */
  document.getElementById('foot-left').textContent =
    `${L.registry}: ${S.feed.registryFrom === 'remote' ? L.remote : L.bundled} · ${L.ready} ${fmtTime(S.feed.fetchedAt)}`;
  const hub = S.feed.hub || {};
  const canUpdate = hub.newest && hub.version && hub.newest !== hub.version;
  document.getElementById('foot-right').innerHTML =
    `DATUM <span class="num">${esc(hub.version || '')}</span>` +
    (canUpdate ? ` <button class="btn sub" data-act="hub-update" data-id="hub" data-plat="linux" style="margin-inline-start:10px;padding:6px 11px">${esc(L.update)} <span class="num">${esc(hub.newest)}</span></button>` : '');
}

async function probeAll() {
  if (!S.feed) return;
  const entries = await Promise.all(S.feed.products.map(async p => [p.id, await window.hub.state(p.id)]));
  S.installed = Object.fromEntries(entries);
}

function enter(side) {
  S.side = side;
  // Computer is the landscape catalogue, Mobile is the portrait one - two layouts, and on a phone
  // the choice turns the device so the layout is the one he picked.
  document.body.dataset.side = side;
  if (window.hub && window.hub.setSide) window.hub.setSide(side);
  document.getElementById('side-label').textContent = side === 'computer' ? t().computer : t().mobile;
  document.getElementById('entry').classList.add('hidden');
  document.getElementById('catalogue').classList.remove('hidden');
  if (S.feed) { renderCatalogue(); probeAll().then(renderCatalogue); }
}

function backToEntry() {
  S.side = null;
  delete document.body.dataset.side;
  if (window.hub && window.hub.setSide) window.hub.setSide('entry');
  document.getElementById('catalogue').classList.add('hidden');
  document.getElementById('entry').classList.remove('hidden');
}

document.getElementById('pick-computer').addEventListener('click', () => enter('computer'));
document.getElementById('pick-mobile').addEventListener('click', () => enter('mobile'));
document.getElementById('back').addEventListener('click', backToEntry);
document.getElementById('lang').addEventListener('click', () => { S.lang = S.lang === 'en' ? 'ar' : 'en'; applyLang(); });

document.getElementById('grid').addEventListener('click', async ev => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const { act, id, plat, url } = btn.dataset;
  const p = S.feed.products.find(x => x.id === id);
  if (!p) return;
  if (act === 'web') { await window.hub.openWeb(id, url); return; }
  if (act === 'run') { const r = await window.hub.run(id); if (!r.ok) S.busy[id] = r.error; renderCatalogue(); return; }
  if (act === 'install') {
    S.busy[id] = t().downloading;
    renderCatalogue();
    const r = await window.hub.install(id, plat);
    S.busy[id] = r.ok ? (r.note || (r.installed ? t().done : t().saved)) : r.error;
    await probeAll();
    renderCatalogue();
  }
});

window.hub.onProgress(p => {
  if (!p || !p.productId) return;
  const pct = p.total ? Math.round((p.got / p.total) * 100) + '%' : '';
  S.busy[p.productId] = `${t().downloading} ${p.version || ''} ${pct}`.trim();
  renderCatalogue();
});

document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.side) backToEntry(); });

applyLang();
loadFeed(true);
// The catalogue is never a snapshot: it re-reads the feed while it is open, so a build
// published a minute ago is already on screen without pressing anything.
setInterval(() => { if (S.side) loadFeed(false); }, 60 * 1000);
