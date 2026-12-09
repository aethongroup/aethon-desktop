import io

p = 'app.js'
s = io.open(p, encoding='utf-8').read()

# ---------------- 1. the plan, its arithmetic and its screens ----------------
anchor = """  /* ---------- favourites screen ---------- */"""
block = """  /* ---------- khatma: a plan over weeks that survives missed days ---------- */
  var KH_PAGES = 604;
  function isoDay(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function todayISO() { return isoDay(new Date()); }
  function dayNum(iso) { var d = new Date(iso + 'T00:00:00'); return isNaN(d.getTime()) ? 0 : d.getTime(); }
  function dayDiff(a, b) { return Math.round((dayNum(b) - dayNum(a)) / 86400000); }
  function khLoad() {
    try {
      var k = JSON.parse(ls('mk-khatma') || 'null');
      return (k && k.days) ? k : null;
    } catch (e) { return null; }
  }
  function khSave() { ls('mk-khatma', JSON.stringify(state.kh)); }
  function khRead() {
    var t = 0, log = (state.kh && state.kh.log) || {};
    for (var k in log) if (Object.prototype.hasOwnProperty.call(log, k)) t += (+log[k] || 0);
    return Math.min(KH_PAGES, t);
  }
  function khPlan() {
    /* the days are cut into fixed page ranges up front, distributed exactly */
    var days = state.kh.days, base = Math.floor(KH_PAGES / days), extra = KH_PAGES - base * days;
    var out = [], page = 1;
    for (var i = 0; i < days; i++) {
      var n = base + (i < extra ? 1 : 0);
      out.push({ day: i + 1, from: page, to: page + n - 1 });
      page += n;
    }
    return out;
  }
  function khState() {
    var kh = state.kh;
    if (!kh) return null;
    var log = kh.log || {};
    var read = khRead();
    var orig = KH_PAGES / kh.days;
    var cap = Math.ceil(orig * 2.5);
    var paused = !!kh.paused;
    var pausedDays = kh.pauseDays || 0;
    var elapsed = paused
      ? Math.max(0, dayDiff(kh.start, kh.paused) - pausedDays)
      : Math.max(0, dayDiff(kh.start, todayISO()) + 1 - pausedDays);
    elapsed = Math.min(kh.days, elapsed);
    var remaining = KH_PAGES - read;
    var remainingDays = Math.max(1, kh.days - elapsed);
    var need = Math.ceil(remaining / remainingDays);
    var portion = Math.min(need, cap);
    var expected = KH_PAGES * elapsed / kh.days;
    var st = read >= KH_PAGES ? 'finished' : (elapsed <= 0 ? 'new' : (read >= expected ? 'on' : 'behind'));
    var endOffset = kh.days - 1 + pausedDays + (paused ? Math.max(0, dayDiff(kh.paused, todayISO()) + 1) : 0);
    var planEnd = isoDay(new Date(dayNum(kh.start) + endOffset * 86400000));
    var pace = 0, i, d;
    for (i = 0; i < 7; i++) { d = new Date(); d.setDate(d.getDate() - i); pace += (+log[isoDay(d)] || 0); }
    pace = pace / 7;
    var paceEnd = pace > 0 ? isoDay(new Date(Date.now() + Math.ceil(remaining / pace) * 86400000)) : null;
    var todayPortion = Math.min(portion, remaining);
    return {
      read: read, orig: orig, cap: cap, paused: paused, elapsed: elapsed, remaining: remaining,
      remainingDays: remainingDays, need: need, portion: portion, todayPortion: todayPortion,
      expected: expected, state: st, planEnd: planEnd, pace: pace, paceEnd: paceEnd,
      from: read + 1, to: read + todayPortion, todayDone: (+log[todayISO()] || 0),
      doneToday: (+log[todayISO()] || 0) >= todayPortion && todayPortion > 0
    };
  }
  function khPages(a, b) { return num(a) + (b > a ? '-' + num(b) : ''); }
  function khCard() {
    var st = khState();
    if (!st) return '';
    var ar = state.lang === 'ar';
    var label, sub;
    if (st.state === 'finished') {
      label = ar ? 'الختمة' : 'Khatma';
      sub = ar ? 'تمّت · ' + num(st.elapsed) + ' يومًا' : 'finished in ' + num(st.elapsed) + ' days';
    } else if (st.paused) {
      label = ar ? 'الختمة · موقوفة' : 'Khatma · paused';
      sub = ar ? 'من ص ' + khPages(st.from, st.to) : 'from page ' + khPages(st.from, st.to);
    } else {
      label = (ar ? 'الختمة · اليوم ' + num(st.elapsed + 1) : 'Khatma · day ' + num(st.elapsed + 1));
      sub = (ar ? 'ص ' : 'pages ') + khPages(st.from, st.to) + ' · ' + num(st.todayPortion) + (ar ? ' صفحة' : ' pages') +
        (st.doneToday ? (ar ? ' ✓ تم اليوم' : ' ✓ done today') : '');
    }
    return '<button class="q-card" type="button" data-go="#/khatma">' +
      '<span class="qc-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-book"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + label + '</span>' +
      '<span class="hb-sub">' + sub + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }
  function renderKhatma() {
    var ar = state.lang === 'ar';
    var html = '<button class="back" type="button" data-go="#/">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' + t('back') + '</button>' +
      '<div class="list-head"><h2>' + (ar ? 'الختمة' : 'Khatma') + '</h2><span>' +
      (ar ? num(KH_PAGES) + ' صفحة' : num(KH_PAGES) + ' pages') + '</span></div>';

    if (!state.kh) {
      html += '<p class="h-intro" style="padding:6px 0 12px">' +
        (ar ? 'اختر عدد الأيام، وستُقسَّم المصحف إلى أوراد ثابتة لكل يوم. اليوم الذي يفوت لا يكسر الخطة: يُعاد توزيع ما بقي على ما بقي من أيام.'
            : 'Choose the number of days and the mushaf is cut into a fixed portion per day. A missed day does not break the plan: what is left is spread over the days that remain.') + '</p>' +
        '<div class="q-tools" style="gap:10px;align-items:flex-end">' +
        '<label class="fav-ref" style="margin:0">' + (ar ? 'عدد الأيام' : 'Days') +
        '<input id="khDays" class="q-jump" type="number" min="3" max="604" value="30" style="display:block;margin-top:4px"></label>' +
        '<label class="fav-ref" style="margin:0">' + (ar ? 'البداية' : 'Start') +
        '<input id="khStart" class="q-jump" type="date" value="' + todayISO() + '" style="display:block;margin-top:4px;width:150px"></label>' +
        '<button class="btn btn-primary" type="button" id="khBegin">' + (ar ? 'ابدأ الختمة' : 'Start') + '</button>' +
        '</div>';
      $('#main').innerHTML = html;
      document.title = (ar ? 'الختمة' : 'Khatma') + ' — نور';
      return;
    }

    var st = khState();
    var plan = khPlan();
    if (st.state === 'finished') {
      html += '<p class="h-intro" style="padding:8px 0">' +
        (ar ? 'تمّت الختمة في ' + num(st.elapsed) + ' يومًا، بما فيها الأيام التي لم تُقرأ.'
            : 'Finished in ' + num(st.elapsed) + ' days, counting the days that were not read.') + '</p>';
    } else {
      html += '<div class="fav-item"><p class="fav-txt" style="font-family:var(--font-ui);font-size:1rem">' +
        (ar ? 'اليوم ' + num(st.elapsed + 1) + ' · ص ' + khPages(st.from, st.to)
            : 'Day ' + num(st.elapsed + 1) + ' · pages ' + khPages(st.from, st.to)) + '</p>' +
        '<p class="fav-ref" style="margin:0 0 8px">' + num(st.todayPortion) + (ar ? ' صفحة اليوم' : ' pages today') +
        (st.paused ? (ar ? ' · الختمة موقوفة' : ' · paused') : '') + '</p>' +
        '<div class="fav-foot"><span class="fav-ref">' + (ar ? 'أُنجز ' + num(st.read) + ' من ' + num(KH_PAGES) : num(st.read) + ' of ' + num(KH_PAGES) + ' read') + '</span>' +
        '<input id="khPages" class="q-jump" type="number" min="0" max="60" placeholder="' + (ar ? 'صفحات' : 'pages') + '" style="width:86px">' +
        '<button class="mini-btn" type="button" id="khLog">' + (ar ? 'سجّل' : 'Log') + '</button>' +
        '<button class="btn btn-primary" type="button" id="khDone" style="min-height:38px">' + (ar ? 'تم اليوم' : 'Done today') + '</button>' +
        '</div></div>';

      html += '<p class="fav-ref" style="padding:10px 2px 0">' +
        (ar ? 'بخطتك: ' + num(st.planEnd) : 'On plan: ' + num(st.planEnd)) +
        (st.state === 'behind'
          ? (st.paceEnd
              ? (ar ? ' · بوتيرتك: ' + num(st.paceEnd) : ' · At your pace: ' + num(st.paceEnd))
              : (ar ? ' · بوتيرتك: لا قراءة في آخر سبعة أيام' : ' · At your pace: nothing read in the last seven days'))
          : '') + '</p>';

      if (st.need > st.cap) {
        var needDays = Math.ceil(st.remaining / st.cap);
        html += '<p class="fav-ref" style="padding:8px 2px 0;color:var(--ink)">' +
          (ar ? 'لتغطية ما تبقى في ' + num(st.remainingDays) + ' يومًا تحتاج ' + num(st.need) +
                ' صفحة في اليوم، والحد ' + num(st.cap) + '. إمّا أن تمتدّ الختمة ' + num(needDays) +
                ' يومًا من اليوم، أو تقرأ ' + num(st.cap) + ' وتُكمل بعدها.'
              : 'Covering the rest in ' + num(st.remainingDays) + ' days would need ' + num(st.need) +
                ' pages a day; the cap is ' + num(st.cap) + '. Either the khatma runs ' + num(needDays) +
                ' more days from today, or you read ' + num(st.cap) + ' and finish later.') + '</p>';
      }
    }

    html += '<div class="list-head" style="margin-top:16px"><h2>' + (ar ? 'الخطة' : 'The plan') + '</h2><span>' +
      num(state.kh.days) + (ar ? ' يومًا' : ' days') + '</span></div><ul class="fav-list">';
    plan.forEach(function (d) {
      var done = st.read >= d.to;
      html += '<li class="fav-item" style="padding:10px 12px"><div class="fav-foot" style="border:0;padding:0">' +
        '<span class="fav-ref">' + (ar ? 'اليوم ' + num(d.day) : 'Day ' + num(d.day)) + ' · ص ' + khPages(d.from, d.to) + '</span>' +
        '<span class="fav-ref" style="margin:0;color:' + (done ? 'var(--gold)' : 'var(--muted)') + '">' +
        (done ? (ar ? '✓ قُرئ' : '✓ read') : (ar ? num(d.to - d.from + 1) + ' صفحة' : num(d.to - d.from + 1) + ' pages')) + '</span>' +
        '</div></li>';
    });
    html += '</ul>';

    html += '<div class="q-tools" style="margin-top:16px">' +
      (st.paused
        ? '<button class="btn btn-secondary" type="button" id="khResume">' + (ar ? 'استئناف' : 'Resume') + '</button>'
        : '<button class="btn btn-secondary" type="button" id="khPause">' + (ar ? 'إيقاف مؤقت' : 'Pause') + '</button>') +
      '<button class="btn btn-secondary" type="button" id="khRestart">' + (ar ? 'إعادة من البداية' : 'Start over') + '</button>' +
      '<button class="btn btn-text" type="button" id="khDelete">' + (ar ? 'حذف الختمة' : 'Delete') + '</button>' +
      '</div>';
    $('#main').innerHTML = html;
    document.title = (ar ? 'الختمة' : 'Khatma') + ' — نور';
  }

  /* ---------- favourites screen ---------- */"""
assert anchor in s
s = s.replace(anchor, block, 1)

# ---------------- 2. the home card, right after the Quran card ----------------
old = """    if (window.MK_MUSHAFUI) html += window.MK_MUSHAFUI.homeCard();"""
new = """    html += khCard();
    if (window.MK_MUSHAFUI) html += window.MK_MUSHAFUI.homeCard();"""
assert old in s
s = s.replace(old, new, 1)

# ---------------- 3. the route ----------------
old = """    else if (/^#\\/favs/.test(location.hash)) {"""
new = """    else if (/^#\\/khatma/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderKhatma(); }
    else if (/^#\\/favs/.test(location.hash)) {"""
assert old in s
s = s.replace(old, new, 1)

# ---------------- 4. the clicks ----------------
old = """    var sh = e.target.closest('.js-share');"""
new = """    if (e.target.closest('#khBegin')) {
      var dn = parseInt((document.getElementById('khDays') || {}).value, 10) || 30;
      dn = Math.max(3, Math.min(KH_PAGES, dn));
      var st0 = (document.getElementById('khStart') || {}).value || todayISO();
      state.kh = { days: dn, start: st0, log: {}, pauseDays: 0 };
      khSave();
      renderKhatma();
      return;
    }
    if (e.target.closest('#khDone')) {
      var stk = khState();
      if (stk) {
        state.kh.log = state.kh.log || {};
        var tk = todayISO();
        state.kh.log[tk] = (+state.kh.log[tk] || 0) + stk.todayPortion;
        khSave();
        renderKhatma();
      }
      return;
    }
    if (e.target.closest('#khLog')) {
      var stl = khState();
      var box = document.getElementById('khPages');
      var n = parseInt(box && box.value, 10);
      if (stl && n > 0) {
        state.kh.log = state.kh.log || {};
        var tl = todayISO();
        state.kh.log[tl] = Math.min(60, (+state.kh.log[tl] || 0) + n);
        khSave();
        renderKhatma();
      }
      return;
    }
    if (e.target.closest('#khPause')) {
      state.kh.paused = todayISO();
      khSave();
      renderKhatma();
      return;
    }
    if (e.target.closest('#khResume')) {
      if (state.kh.paused) {
        state.kh.pauseDays = (state.kh.pauseDays || 0) + Math.max(0, dayDiff(state.kh.paused, todayISO()) + 1);
        delete state.kh.paused;
        khSave();
        renderKhatma();
      }
      return;
    }
    if (e.target.closest('#khRestart')) {
      state.kh.log = {};
      state.kh.start = todayISO();
      state.kh.pauseDays = 0;
      delete state.kh.paused;
      khSave();
      renderKhatma();
      return;
    }
    if (e.target.closest('#khDelete')) {
      state.kh = null;
      ls('mk-khatma', '');
      renderKhatma();
      return;
    }
    var sh = e.target.closest('.js-share');"""
assert old in s
s = s.replace(old, new, 1)

# ---------------- 5. load it at boot ----------------
old = """  state.favs = favLoad();"""
new = """  state.favs = favLoad();
  state.kh = khLoad();"""
assert old in s
s = s.replace(old, new, 1)

# ---------------- 6. state field ----------------
old = """qtab: 'surah', favs: [] };"""
new = """qtab: 'surah', favs: [], kh: null };"""
assert old in s
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('khatma: plan, card, screen, log, pause, restart, delete')
