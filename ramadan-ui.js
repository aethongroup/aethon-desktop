/* نور — Ramadan section. Visibility is derived from the device's own Hijri calendar on every render. */
(function () {
  function isAr() { return (document.documentElement.lang || 'ar') !== 'en'; }
  function t(ar, en) { return isAr() ? ar : en; }
  function num(n) { var s = String(n); return isAr() ? s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }) : s; }
  var MONTHS = { ar: ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'],
    en: ['Muharram', 'Safar', 'Rabi I', 'Rabi II', 'Jumada I', 'Jumada II', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhul-Qi'dah", 'Dhul-Hijjah'] };

  /* Hijri date from the device's own calendar. Umm al-Qura first, civil Islamic as fallback. */
  function hijri(date) {
    var cals = ['islamic-umalqura', 'islamic'];
    for (var i = 0; i < cals.length; i++) {
      try {
        var p = {}, f = new Intl.DateTimeFormat('en-u-ca-' + cals[i], { day: 'numeric', month: 'numeric', year: 'numeric' });
        f.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
        var m = parseInt(p.month, 10), d = parseInt(p.day, 10), y = parseInt(p.year, 10);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 30) return { m: m, d: d, y: y, cal: cals[i] };
      } catch (e) { }
    }
    return null;
  }
  function daysUntilNextRamadan(now) {
    for (var i = 1; i <= 400; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      var h = hijri(d);
      if (h && h.m === 9 && h.d === 1) return { days: i, date: d };
    }
    return null;
  }
  /* 'ramadan' | 'soon' | 'hidden' */
  function state(now) {
    var h = hijri(now);
    if (!h) return { mode: 'hidden' };
    if (h.m === 9) return { mode: 'ramadan', h: h };
    if (h.m === 8 && h.d >= 15) { var n = daysUntilNextRamadan(now); return { mode: 'soon', h: h, n: n }; }
    return { mode: 'hidden', h: h };
  }
  function clock(d) { return t('', '') + (d.getDate()) + '/' + (d.getMonth() + 1); }

  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem('mk-ramadan') || 'null'); } catch (e) { }
    return o && o.days ? o : { y: null, days: {}, taraweeh: {} };
  }
  function save(o) { try { localStorage.setItem('mk-ramadan', JSON.stringify(o)); } catch (e) { } }

  function hhmm(x) {
    if (isNaN(x)) return '—';
    x = ((Math.round(x) % 1440) + 1440) % 1440;
    var h = Math.floor(x / 60), m = x % 60;
    return num((h < 10 ? '0' : '') + h) + ':' + num((m < 10 ? '0' : '') + m);
  }

  function render() {
    var main = document.getElementById('main');
    var now = new Date(), st = state(now);
    if (st.mode === 'hidden') {
      main.innerHTML = '<p class="pr-load">' + t('قسم رمضان يظهر في رمضان فقط.', 'The Ramadan section appears in Ramadan only.') + '</p>';
      document.title = t('نور', 'Nur');
      return;
    }
    var P = window.MK_PRAYERUI && window.MK_PRAYERUI.today ? window.MK_PRAYERUI.today() : null;
    var hij = st.h, mname = MONTHS[isAr() ? 'ar' : 'en'][hij.m - 1];
    var html = '<div class="q-head rm-head"><h2>' + t('رمضان', 'Ramadan') + '</h2>' +
      '<p>' + num(hij.d) + ' ' + mname + ' ' + num(hij.y) + ' ' + t('هـ', 'AH') + '</p></div>';

    if (st.mode === 'soon') {
      var n = st.n;
      html += '<div class="pr-next rm-next"><span class="pr-nx-l">' + t('باقي على رمضان', 'Ramadan begins in') + '</span>' +
        '<span class="pr-nx-t">' + (n ? num(n.days) : '—') + ' ' + t('يومًا', 'days') + '</span>' +
        '<span class="pr-nx-c">' + (n ? t('أول يوم متوقع: ', 'Expected first day: ') + num(n.date.getDate()) + '/' + num(n.date.getMonth() + 1) : '') + '</span></div>';
      html += '<p class="pr-note">' + t('التاريخ من تقويم أم القرى على جهازك، ويُحدَّد رسميًا برؤية الهلال.', 'The date comes from your device\'s Umm al-Qura calendar; the official start depends on the moon sighting.') + '</p>';
      main.innerHTML = html;
      document.title = t('رمضان — نور', 'Ramadan — Nur');
      return;
    }

    /* in Ramadan */
    var times = P ? P : { fajr: NaN, maghrib: NaN, isha: NaN, now: now.getHours() * 60 + now.getMinutes(), city: '' };
    var nowMin = times.now;
    var ev, left;
    if (nowMin < times.fajr) { ev = { k: t('السحور ينتهي', 'Suhoor ends'), at: times.fajr }; }
    else if (nowMin < times.maghrib) { ev = { k: t('الإفطار', 'Iftar'), at: times.maghrib }; }
    else { ev = { k: t('السحور ينتهي', 'Suhoor ends'), at: times.fajr + 1440 }; }
    left = Math.max(0, Math.round(ev.at) - Math.round(nowMin));
    var lt = left >= 60 ? num(Math.floor(left / 60)) + t(' س ', 'h ') + num(left % 60) + t(' د', 'm') : num(left) + t(' دقيقة', 'min');
    html += '<div class="pr-next rm-next"><span class="pr-nx-l">' + ev.k + '</span>' +
      '<span class="pr-nx-t">' + hhmm(ev.at) + '</span>' +
      '<span class="pr-nx-c">' + t('بعد ', 'in ') + lt + '</span></div>';
    html += '<ul class="pr-list">' +
      '<li class="pr-row"><span class="pr-name">' + t('السحور (الفجر)', 'Suhoor (Fajr)') + '</span><span class="pr-time">' + hhmm(times.fajr) + '</span></li>' +
      '<li class="pr-row is-next"><span class="pr-name">' + t('الإفطار (المغرب)', 'Iftar (Maghrib)') + '</span><span class="pr-time">' + hhmm(times.maghrib) + '</span></li>' +
      '<li class="pr-row"><span class="pr-name">' + t('العشاء', 'Isha') + '</span><span class="pr-time">' + hhmm(times.isha) + '</span></li>' +
      '<li class="pr-row"><span class="pr-name">' + t('التراويح بعد العشاء', 'Taraweeh after Isha') + '</span><span class="pr-time">' + hhmm(times.isha) + '</span></li>' +
      '</ul>';
    if (times.city) html += '<p class="pr-note">' + t('مواقيت ', 'Times for ') + times.city + ' · ' + t('تُغيَّر من قسم الصلاة', 'change city in the Prayer section') + '</p>';

    /* fasting + taraweeh tracker */
    var rec = load();
    if (rec.y !== hij.y) { rec = { y: hij.y, days: {}, taraweeh: {} }; save(rec); }
    var fasted = 0, tar = 0;
    for (var k in rec.days) if (rec.days[k]) fasted++;
    for (var k2 in rec.taraweeh) if (rec.taraweeh[k2]) tar++;
    html += '<div class="rm-track"><div class="rm-tr-head"><b>' + t('صيامي', 'My fasts') + '</b>' +
      '<span>' + num(fasted) + ' / ' + num(30) + ' · ' + t('تراويح ', 'taraweeh ') + num(tar) + '</span></div>' +
      '<div class="rm-grid">';
    for (var d = 1; d <= 30; d++) {
      var on = !!rec.days[d], ton = !!rec.taraweeh[d], future = d > hij.d;
      html += '<button class="rm-day' + (on ? ' is-on' : '') + (future ? ' is-future' : '') + '" type="button" data-rmday="' + d + '"' +
        (future ? ' disabled' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + num(d) + '</button>';
    }
    html += '</div>';
    html += '<p class="pr-note">' + t('اضغط اليوم لتسجيل صيامه. التراويح تُسجَّل بالضغط المطوّل على اليوم.', 'Tap a day to mark it fasted. Long-press a day to log taraweeh.') + '</p></div>';
    main.innerHTML = html;
    document.title = t('رمضان — نور', 'Ramadan — Nur');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rmday]');
    if (!b || b.disabled) return;
    var d = +b.getAttribute('data-rmday'), rec = load();
    rec.days[d] = !rec.days[d];
    save(rec);
    render();
  });
  var pressTimer = null;
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-rmday]');
    if (!b || b.disabled) return;
    pressTimer = setTimeout(function () {
      var d = +b.getAttribute('data-rmday'), rec = load();
      rec.taraweeh[d] = !rec.taraweeh[d];
      save(rec);
      render();
      pressTimer = null;
    }, 550);
  });
  document.addEventListener('pointerup', function () { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } });
  document.addEventListener('pointercancel', function () { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } });

  function homeCard() {
    var st = state(new Date());
    if (st.mode === 'hidden') return '';
    if (st.mode === 'soon') {
      var n = st.n;
      return '<button class="hadith-banner rm-card" type="button" data-go="#/ramadan">' +
        '<span class="hb-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-moon"/></svg></span>' +
        '<span class="hb-txt"><span class="hb-lbl">' + t('رمضان', 'Ramadan') + '</span>' +
        '<span class="hb-sub">' + t('باقي ' + num(n ? n.days : 0) + ' يومًا', 'in ' + num(n ? n.days : 0) + ' days') + '</span></span>' +
        '<span class="hb-go">›</span></button>';
    }
    return '<button class="hadith-banner rm-card" type="button" data-go="#/ramadan">' +
      '<span class="hb-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-moon"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + t('رمضان', 'Ramadan') + '</span>' +
      '<span class="hb-sub">' + t('السحور والإفطار والتراويح', 'Suhoor, iftar, taraweeh') + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }

  window.MK_RAMADANUI = { render: render, homeCard: homeCard, state: function () { return state(new Date()); }, hijri: hijri };
})();
