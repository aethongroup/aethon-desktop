/* نور — prayer times screen. Uses MK_PRAYER (prayer.js) for the maths. */
(function () {
  var CITIES = [
    { id: 'cairo', ar: 'القاهرة', en: 'Cairo', lat: 30.0444, lng: 31.2357, tz: 'Africa/Cairo', m: 'EGYPT' },
    { id: 'giza', ar: 'الجيزة', en: 'Giza', lat: 30.0131, lng: 31.2089, tz: 'Africa/Cairo', m: 'EGYPT' },
    { id: 'alex', ar: 'الإسكندرية', en: 'Alexandria', lat: 31.2001, lng: 29.9187, tz: 'Africa/Cairo', m: 'EGYPT' },
    { id: 'makkah', ar: 'مكة المكرمة', en: 'Makkah', lat: 21.4225, lng: 39.8262, tz: 'Asia/Riyadh', m: 'MAKKAH' },
    { id: 'madinah', ar: 'المدينة المنورة', en: 'Madinah', lat: 24.4672, lng: 39.6111, tz: 'Asia/Riyadh', m: 'MAKKAH' },
    { id: 'riyadh', ar: 'الرياض', en: 'Riyadh', lat: 24.7136, lng: 46.6753, tz: 'Asia/Riyadh', m: 'MAKKAH' },
    { id: 'jeddah', ar: 'جدة', en: 'Jeddah', lat: 21.4858, lng: 39.1925, tz: 'Asia/Riyadh', m: 'MAKKAH' },
    { id: 'dubai', ar: 'دبي', en: 'Dubai', lat: 25.2048, lng: 55.2708, tz: 'Asia/Dubai', m: 'GULF' },
    { id: 'kuwait', ar: 'الكويت', en: 'Kuwait City', lat: 29.3759, lng: 47.9774, tz: 'Asia/Kuwait', m: 'KUWAIT' },
    { id: 'doha', ar: 'الدوحة', en: 'Doha', lat: 25.2854, lng: 51.531, tz: 'Asia/Qatar', m: 'QATAR' },
    { id: 'amman', ar: 'عمّان', en: 'Amman', lat: 31.9454, lng: 35.9284, tz: 'Asia/Amman', m: 'MWL' },
    { id: 'beirut', ar: 'بيروت', en: 'Beirut', lat: 33.8938, lng: 35.5018, tz: 'Asia/Beirut', m: 'MWL' },
    { id: 'damascus', ar: 'دمشق', en: 'Damascus', lat: 33.5138, lng: 36.2765, tz: 'Asia/Damascus', m: 'MWL' },
    { id: 'baghdad', ar: 'بغداد', en: 'Baghdad', lat: 33.3152, lng: 44.3661, tz: 'Asia/Baghdad', m: 'KARACHI' },
    { id: 'khartoum', ar: 'الخرطوم', en: 'Khartoum', lat: 15.5007, lng: 32.5599, tz: 'Africa/Khartoum', m: 'EGYPT' },
    { id: 'tunis', ar: 'تونس', en: 'Tunis', lat: 36.8065, lng: 10.1815, tz: 'Africa/Tunis', m: 'MWL' },
    { id: 'algiers', ar: 'الجزائر', en: 'Algiers', lat: 36.7538, lng: 3.0588, tz: 'Africa/Algiers', m: 'MWL' },
    { id: 'casablanca', ar: 'الدار البيضاء', en: 'Casablanca', lat: 33.5731, lng: -7.5898, tz: 'Africa/Casablanca', m: 'MWL' },
    { id: 'istanbul', ar: 'إسطنبول', en: 'Istanbul', lat: 41.0082, lng: 28.9784, tz: 'Europe/Istanbul', m: 'MWL' },
    { id: 'london', ar: 'لندن', en: 'London', lat: 51.5074, lng: -0.1278, tz: 'Europe/London', m: 'MWL' },
    { id: 'paris', ar: 'باريس', en: 'Paris', lat: 48.8566, lng: 2.3522, tz: 'Europe/Paris', m: 'MWL' },
    { id: 'berlin', ar: 'برلين', en: 'Berlin', lat: 52.52, lng: 13.405, tz: 'Europe/Berlin', m: 'MWL' },
    { id: 'newyork', ar: 'نيويورك', en: 'New York', lat: 40.7128, lng: -74.006, tz: 'America/New_York', m: 'ISNA' },
    { id: 'toronto', ar: 'تورونتو', en: 'Toronto', lat: 43.6532, lng: -79.3832, tz: 'America/Toronto', m: 'ISNA' },
    { id: 'kualalumpur', ar: 'كوالالمبور', en: 'Kuala Lumpur', lat: 3.139, lng: 101.6869, tz: 'Asia/Kuala_Lumpur', m: 'SINGAPORE' },
    { id: 'jakarta', ar: 'جاكرتا', en: 'Jakarta', lat: -6.2088, lng: 106.8456, tz: 'Asia/Jakarta', m: 'SINGAPORE' },
    { id: 'karachi', ar: 'كراتشي', en: 'Karachi', lat: 24.8607, lng: 67.0011, tz: 'Asia/Karachi', m: 'KARACHI' },
    { id: 'delhi', ar: 'دلهي', en: 'Delhi', lat: 28.6139, lng: 77.209, tz: 'Asia/Kolkata', m: 'KARACHI' }
  ];
  var KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  var NAMES = {
    ar: { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' },
    en: { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
  };
  function isAr() { return (document.documentElement.lang || 'ar') !== 'en'; }
  function t(ar, en) { return isAr() ? ar : en; }
  function num(n) {
    var s = String(n);
    return isAr() ? s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }) : s;
  }
  function cityById(id) { for (var i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return CITIES[i]; return CITIES[0]; }
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem('mk-prayer') || 'null'); } catch (e) { }
    if (!s || !s.city) s = { city: 'cairo', method: cityById('cairo').m, adhan: false };
    s.city = cityById(s.city).id;
    return s;
  }
  function save(s) { try { localStorage.setItem('mk-prayer', JSON.stringify(s)); } catch (e) { } }

  function tzOffsetMin(tz, date) {
    try {
      var p = {}, dtf = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      dtf.formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
      var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
      return Math.round((asUTC - date.getTime()) / 60000);
    } catch (e) { return -date.getTimezoneOffset(); }
  }
  function cityClock(c, now) {
    var p = {}, dtf = new Intl.DateTimeFormat('en-CA', { timeZone: c.tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    dtf.formatToParts(now).forEach(function (x) { p[x.type] = x.value; });
    return { y: +p.year, m: +p.month, d: +p.day, min: ((+p.hour) % 24) * 60 + (+p.minute) };
  }
  function dayTimes(c, method, now, plusDays) {
    var clk = cityClock(c, now);
    var base = new Date(clk.y, clk.m - 1, clk.d + (plusDays || 0));
    var off = tzOffsetMin(c.tz, now) / 60;
    var o = window.MK_PRAYER.compute(base, c.lat, c.lng, off, method, 1);
    return { min: o, day: base, now: clk.min };
  }
  function hhmm(x) {
    x = ((Math.round(x) % 1440) + 1440) % 1440;
    var h = Math.floor(x / 60), m = x % 60;
    return num((h < 10 ? '0' : '') + h) + ':' + num((m < 10 ? '0' : '') + m);
  }
  function nextPrayer(st, now) {
    var day = dayTimes(cityById(st.city), st.method, now, 0);
    var order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    for (var i = 0; i < order.length; i++) {
      var v = day.min[order[i]];
      if (!isNaN(v) && v > day.now) return { key: order[i], at: v, left: v - day.now, times: day.min };
    }
    var tm = dayTimes(cityById(st.city), st.method, now, 1);
    return { key: 'fajr', at: tm.min.fajr, left: 1440 - day.now + tm.min.fajr, times: day.min, tomorrow: true };
  }
  function nextLabel() {
    if (!window.MK_PRAYER) return '';
    var st = load(), n = nextPrayer(st, new Date());
    return NAMES[isAr() ? 'ar' : 'en'][n.key] + ' ' + hhmm(n.at);
  }

  var timer = null;
  function render() {
    if (timer) { clearInterval(timer); timer = null; }
    if (!window.MK_PRAYER) { document.getElementById('main').innerHTML = '<p class="pr-load">…</p>'; return; }
    var st = load(), c = cityById(st.city);
    var now = new Date(), day = dayTimes(c, st.method, now, 0), nx = nextPrayer(st, now);
    var names = NAMES[isAr() ? 'ar' : 'en'];
    var mins = Math.max(0, Math.round(nx.at) - Math.round(day.now) + (nx.tomorrow ? 1440 : 0));
    var leftTxt = mins >= 60 ? num(Math.floor(mins / 60)) + t(' س ', 'h ') + num(mins % 60) + t(' د', 'm') : num(mins) + t(' دقيقة', ' min');
    var html = '<div class="q-head pr-head"><h2>' + t('الصلاة', 'Prayer') + '</h2>' +
      '<p>' + (isAr() ? c.ar : c.en) + ' · ' + hhmm(day.now) + '</p></div>';
    html += '<div class="pr-next"><span class="pr-nx-l">' + t('الصلاة القادمة', 'Next prayer') + '</span>' +
      '<span class="pr-nx-n">' + names[nx.key] + (nx.tomorrow ? ' · ' + t('غدًا', 'tomorrow') : '') + '</span>' +
      '<span class="pr-nx-t">' + hhmm(nx.at) + '</span>' +
      '<span class="pr-nx-c">' + t('بعد ', 'in ') + leftTxt + '</span></div>';
    html += '<ul class="pr-list">';
    KEYS.forEach(function (k) {
      var v = day.min[k];
      var on = !nx.tomorrow && k === nx.key;
      var past = !isNaN(v) && Math.round(v) < Math.round(day.now);
      html += '<li class="pr-row' + (on ? ' is-next' : '') + (past ? ' is-past' : '') + '"><span class="pr-name">' + names[k] + '</span><span class="pr-time">' + (isNaN(v) ? '—' : hhmm(v)) + '</span></li>';
    });
    if (nx.tomorrow) {
      html += '<li class="pr-row is-next is-tomorrow"><span class="pr-name">' + names.fajr + ' · ' + t('غدًا', 'tomorrow') + '</span><span class="pr-time">' + hhmm(nx.at) + '</span></li>';
    }
    html += '</ul>';
    html += '<div class="pr-opts">' +
      '<label class="pr-opt"><span>' + t('المدينة', 'City') + '</span><select id="prCity">' +
      CITIES.map(function (x) { return '<option value="' + x.id + '"' + (x.id === c.id ? ' selected' : '') + '>' + (isAr() ? x.ar : x.en) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="pr-opt"><span>' + t('طريقة الحساب', 'Calculation') + '</span><select id="prMethod">' +
      Object.keys(window.MK_PRAYER.METHODS).map(function (m) {
        return '<option value="' + m + '"' + (m === st.method ? ' selected' : '') + '>' + (isAr() ? window.MK_PRAYER.METHODS[m].ar : window.MK_PRAYER.METHODS[m].en) + '</option>';
      }).join('') + '</select></label></div>';
    html += '<div class="pr-adhan"><div class="pr-ad-txt"><b>' + t('الأذان عند دخول الوقت', 'Adhan at prayer time') + '</b>' +
      '<span>' + t('صوت الأذان يُشغَّل والتطبيق مفتوح.', 'The adhan plays while the app is open.') + '</span></div>' +
      '<button class="btn btn-secondary" type="button" id="prAdhan" aria-pressed="' + (st.adhan ? 'true' : 'false') + '">' + (st.adhan ? t('مُفعّل', 'On') : t('تفعيل', 'Turn on')) + '</button></div>';
    if (st.adhanPrompt) {
      html += '<div class="pr-perm" id="prPerm"><p>' + t('سيُشغّل نور الأذان في وقته ما دام التطبيق مفتوحًا، ويطلب منك الإذن بإظهار تنبيه على الشاشة. هل تسمح؟', 'Nur will play the adhan at prayer time while the app is open, and will ask for permission to show a notification. Allow it?') + '</p>' +
        '<div class="pr-perm-btns"><button class="btn btn-primary" type="button" data-perm="yes">' + t('أسمح', 'Allow') + '</button>' +
        '<button class="btn btn-text" type="button" data-perm="no">' + t('ليس الآن', 'Not now') + '</button></div></div>';
    }
    html += '<p class="pr-note">' + t('المواقيت محسوبة على الجهاز بلا إنترنت. عند إغلاق التطبيق لا يستطيع تشغيل الصوت من نفسه.', 'Times are computed on the device, no connection needed. With the app closed it cannot play sound by itself.') + '</p>';
    document.getElementById('main').innerHTML = html;
    document.title = t('الصلاة — نور', 'Prayer — Nur');
    timer = setInterval(function () { if (document.getElementById('prCity')) render(); else { clearInterval(timer); timer = null; } }, 30000);
    checkAdhan();
  }

  var lastFired = '';
  function checkAdhan() {
    var st = load();
    if (!st.adhan || !window.MK_PRAYER) return;
    var c = cityById(st.city), now = new Date(), day = dayTimes(c, st.method, now, 0);
    var stamp = day.day.toDateString();
    ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach(function (k) {
      var v = day.min[k];
      if (isNaN(v)) return;
      if (day.now >= v && day.now < v + 1 && lastFired !== stamp + k) {
        lastFired = stamp + k;
        try {
          var a = new Audio('audio/adhan.mp3');
          var pr = a.play();
          if (pr && pr.catch) pr.catch(function () {
            var retry = function () { try { a.play().catch(function () { }); } catch (e) { } document.removeEventListener('click', retry); };
            document.addEventListener('click', retry);
          });
        } catch (e) { }
        try { document.dispatchEvent(new CustomEvent('mk-prayer-time', { detail: { key: k, at: v, city: c.id } })); } catch (e) { }
      }
    });
  }
  setInterval(checkAdhan, 20000);

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || !el.id) return;
    if (el.id === 'prCity') { var s = load(); s.city = el.value; s.method = cityById(el.value).m; save(s); render(); }
    if (el.id === 'prMethod') { var s2 = load(); s2.method = el.value; save(s2); render(); }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('#prAdhan');
    if (b) {
      var s = load();
      if (s.adhan) { s.adhan = false; s.adhanPrompt = false; save(s); render(); return; }
      s.adhanPrompt = true; save(s); render(); return;
    }
    var p = e.target.closest('[data-perm]');
    if (p) {
      var s3 = load();
      if (p.getAttribute('data-perm') === 'yes') {
        s3.adhan = true; s3.adhanPrompt = false; save(s3);
        try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (err) { }
      } else { s3.adhan = false; s3.adhanPrompt = false; save(s3); }
      render(); return;
    }
  });

  function homeCard() {
    if (!window.MK_PRAYER) return '';
    return '<button class="hadith-banner pr-card" type="button" data-go="#/prayer">' +
      '<span class="hb-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-x-crescent"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + t('الصلاة', 'Prayer') + '</span>' +
      '<span class="hb-sub">' + t('المواقيت والأذان', 'Times and adhan') + ' · ' + nextLabel() + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }

  window.MK_PRAYERUI = { render: render, homeCard: homeCard, next: function () { return nextPrayer(load(), new Date()); },
    today: function () {
      var st = load(), c = cityById(st.city), now = new Date(), d = dayTimes(c, st.method, now, 0);
      return { cityId: c.id, city: (isAr() ? c.ar : c.en), fajr: d.min.fajr, sunrise: d.min.sunrise,
        dhuhr: d.min.dhuhr, asr: d.min.asr, maghrib: d.min.maghrib, isha: d.min.isha, now: d.now };
    },
    schedule: function (days) {
      var st = load(), out = [], now = new Date();
      for (var i = 0; i < (days || 7); i++) {
        var d = dayTimes(cityById(st.city), st.method, now, i);
        var row = { date: d.day.toISOString().slice(0, 10) };
        KEYS.forEach(function (k) { row[k] = isNaN(d.min[k]) ? null : hhmm(d.min[k]); });
        out.push(row);
      }
      return out;
    }, soundUrl: 'audio/adhan.mp3' };
})();
