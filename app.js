/* نور — قصص الأنبياء من القرآن */
(function () {
  /* splash mark: the asset that matches the page field, so the icon's own field disappears into the splash */
  try { var _t = document.documentElement.dataset.theme || localStorage.getItem('mk-theme'); var _m = document.querySelector('.splash-mark'); if (_m && _t === 'dark') _m.src = 'icons/icon-192-dark.png'; } catch (e) {}
  'use strict';

  /* the build this page is actually running. The meta tag is what every packaging check
     reads; until now nothing exposed it to the page, so a probe asking for BUILD got "none"
     in every build, online or packaged. One definition, at startup, from that one source. */
  var BUILD = (document.querySelector('meta[name="build"]') || {}).content || 'none';
  window.BUILD = BUILD;

  var state = { data: null, lang: 'ar', story: null, queue: [], idx: -1, playing: false, audioRemote: false, qtrans: false, qtab: 'surah', favs: [], kh: null };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var T = {
    ar: {
      brand: 'نور', stories: 'القصص', count: function (n) { return n + ' قصص'; },
      ayahs: 'آية', minute: 'د', sec: 'ث',
      continueLbl: 'كمّل من حيث وقفت', listen: 'استمع', playAll: 'استمع للقصة',
      tafsir: 'التفسير', tafsirLbl: 'التفسير الميسر', trans: 'English', transLbl: 'Saheeh International',
      sources: 'المصادر', back: 'رجوع', play: 'تشغيل', pause: 'إيقاف',
      prev: 'السابقة', next: 'التالية', ayahOf: function (i, n) { return 'الآية ' + i + ' من ' + n; },
      ofStory: 'من قصة', showTafsir: 'التفسير ظاهر', hideTafsir: 'إخفاء التفسير',
      langBtn: 'EN', themeBtn: 'المظهر', reciter: 'التلاوة', text: 'النص القرآني',
      transl: 'الترجمة الإنجليزية', footNote: 'كل آية بنصها ومرجعها وتفسيرها. لا إعلانات، ولا تسجيل.',
      reciterLbl: 'القارئ', chooseReciter: 'اختر القارئ', searchPh: 'ابحث بالاسم',
      reciterNote: 'التلاوة تُحمَّل مرة واحدة وتبقى على جهازك.', close: 'إغلاق',
      updReady: 'نسخة جديدة من التطبيق جاهزة.', updBtn: 'تحديث', settings: 'الإعدادات',
      prevAyah: 'الآية السابقة', nextAyah: 'الآية التالية', position: 'موضع التشغيل'
    },
    en: {
      brand: 'Nur', stories: 'Stories', count: function (n) { return n + ' stories'; },
      ayahs: 'verses', minute: 'm', sec: 's',
      continueLbl: 'Continue where you stopped', listen: 'Listen', playAll: 'Listen to the story',
      tafsir: 'Tafsir', tafsirLbl: 'Al-Muyassar (Arabic)', trans: 'English', transLbl: 'Saheeh International',
      sources: 'Sources', back: 'Back', play: 'Play', pause: 'Pause',
      prev: 'Previous', next: 'Next', ayahOf: function (i, n) { return 'Verse ' + i + ' of ' + n; },
      ofStory: 'from', showTafsir: 'Tafsir shown', hideTafsir: 'Hide tafsir',
      langBtn: 'ع', themeBtn: 'Theme', reciter: 'Recitation', text: 'Quranic text',
      transl: 'English translation', footNote: 'Every verse with its text, reference and tafsir. No ads, no sign-up.',
      reciterLbl: 'Reciter', chooseReciter: 'Choose a reciter', searchPh: 'Search by name',
      reciterNote: 'A recitation downloads once and stays on your device.', close: 'Close',
      updReady: 'A new version of the app is ready.', updBtn: 'Update', settings: 'Settings',
      prevAyah: 'Previous verse', nextAyah: 'Next verse', position: 'Playback position'
    }
  };
  function t(k) { return T[state.lang][k]; }
  function L(v) { return v && typeof v === 'object' ? (v[state.lang] || v.ar) : v; }

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function num(n) {
    var s = String(n);
    if (state.lang !== 'ar') return s;
    return s.replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
  }
  function mmss(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return num(m) + ':' + (s < 10 ? num('0') + num(s) : num(s));
  }
  function pad3(n) { return ('00' + n).slice(-3); }

  /* ---------- reader text size ---------- */
  var FS = ['s', 'm', 'l'];
  var FS_NAME = {
    ar: { s: 'صغير', m: 'عادي', l: 'كبير' },
    en: { s: 'small', m: 'normal', l: 'large' }
  };
  function fsNow() {
    var v = ls('mk-fs');
    return FS.indexOf(v) >= 0 ? v : 'm';
  }
  function fsLabel() {
    var cur = FS_NAME[state.lang] || FS_NAME.ar;
    return state.lang === 'ar' ? 'الحجم: ' + cur[fsNow()] : 'Text: ' + cur[fsNow()];
  }
  function applyFs(v) {
    try { document.documentElement.dataset.fs = v; } catch (e) {}
  }
  function cycleFs() {
    var next = FS[(FS.indexOf(fsNow()) + 1) % FS.length];
    ls('mk-fs', next);
    applyFs(next);
    var b = $('#fsBtn');
    if (b) b.textContent = fsLabel();
  }

  /* ---------- favourites (kept on the device, with the verse text) ---------- */
  function favLoad() {
    try {
      var raw = JSON.parse(ls('mk-favs') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }
  function favSave() {
    ls('mk-favs', JSON.stringify(state.favs));
  }
  function favHas(k, a) {
    return state.favs.some(function (f) { return f.k === k && f.a === a; });
  }
  function favToggle(k, a, txt, ref) {
    var i = -1;
    state.favs.forEach(function (f, n) { if (f.k === k && f.a === a) i = n; });
    if (i >= 0) state.favs.splice(i, 1);
    else state.favs.unshift({ k: k, a: a, ar: txt, ref: ref });
    favSave();
    $$('.js-fav').forEach(function (b) {
      if (+b.getAttribute('data-fk') === k && +b.getAttribute('data-fa') === a) {
        var on = favHas(k, a);
        b.setAttribute('aria-pressed', String(on));
        if (b.classList.contains('q-fav')) b.textContent = on ? '\u2605' : '\u2606';
      }
    });
    if (/^#\/favs/.test(location.hash)) renderFavs();
  }
  function favCount(n) {
    var ar = state.lang === 'ar';
    if (ar) {
      if (n === 1) return 'آية واحدة';
      if (n === 2) return 'آيتان';
      if (n <= 10) return num(n) + ' آيات';
      return num(n) + ' آية';
    }
    return num(n) + (n === 1 ? ' saved verse' : ' saved verses');
  }
  function favStar(k, a, ref, cls) {
    var on = favHas(k, a);
    return '<button class="' + cls + ' js-fav" type="button" data-fk="' + k + '" data-fa="' + a +
      '" data-fref="' + String(ref || '').replace(/"/g, '') + '" aria-pressed="' + on +
      '" aria-label="' + (state.lang === 'ar' ? 'المفضلة' : 'Favourite') + '">' +
      (cls === 'q-fav' ? (on ? '\u2605' : '\u2606') : '\u2605') + '</button>';
  }

  /* ---------- put it on the home screen ---------- */
  function isStandalone() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    } catch (e) { return false; }
  }
  function iosSafari() {
    var ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua);
  }
  function installCard(ar) {
    if (isStandalone()) return '';
    var bip = window.__nurBip, sub;
    if (bip) sub = ar ? 'اضغط لتثبيت نور على شاشتك' : 'Tap to put Nur on your home screen';
    else if (iosSafari()) sub = ar ? 'من سفاري: زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»' : 'In Safari: Share, then Add to Home Screen';
    else sub = ar ? 'من قائمة المتصفح: «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»' : 'In the browser menu: Install app, or Add to Home screen';
    return '<button class="set-card js-install" type="button">' +
      '<span class="hb-txt"><span class="hb-lbl">' + (ar ? 'أضف نور إلى شاشتك' : 'Put Nur on your home screen') + '</span>' +
      '<span class="hb-sub">' + sub + '</span></span>' +
      '<span class="hb-go">›</span></button>';
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__nurBip = e;
    if (/^#\/set/.test(location.hash)) renderSettings();
  });
  window.addEventListener('appinstalled', function () {
    window.__nurBip = null;
    if (/^#\/set/.test(location.hash)) renderSettings();
  });

  /* ---------- share a link to a story, a surah, a verse ---------- */
  function flash(msg, ms) {
    var d = document.getElementById('nurFlash');
    if (!d) { d = document.createElement('div'); d.id = 'nurFlash'; d.className = 'nur-flash'; d.setAttribute('role', 'status'); document.body.appendChild(d); }
    d.textContent = msg;
    d.classList.add('is-on');
    clearTimeout(flash._t);
    flash._t = setTimeout(function () { d.classList.remove('is-on'); }, ms || 1900);
  }
  function legacyCopy(txt, done) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    if (done) done();
  }
  function copyText(txt, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { legacyCopy(txt, done); });
      return;
    }
    legacyCopy(txt, done);
  }
  function shareLink(path, title) {
    var url = location.origin + location.pathname + path;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    copyText(url, function () { flash(state.lang === 'ar' ? 'تم نسخ الرابط' : 'Link copied'); });
  }

  /* ---------- a verse as an image ---------- */
  function verseImage(k, a, txt, ref) {
    var W = 1080, H = 1350, pad = 104;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f3ead7'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#0e3b2e'; ctx.lineWidth = 6;
    ctx.strokeRect(52, 52, W - 104, H - 104);
    ctx.direction = 'rtl'; ctx.textAlign = 'center';
    ctx.fillStyle = '#0e3b2e';
    /* the verse is never cut: shrink the type until the whole verse fits the card */
    var maxW = W - pad * 2;
    var size = 88, lines = [], lh = 150;
    for (; size >= 40; size -= 6) {
      ctx.font = size + 'px "Amiri Quran", "Amiri", serif';
      lines = [];
      var cur = '';
      String(txt).split(/\s+/).forEach(function (w) {
        if (!w) return;
        var t = cur ? cur + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; }
        else cur = t;
      });
      if (cur) lines.push(cur);
      lh = Math.round(size * 1.7);
      if (lines.length * lh <= 980) break;
    }
    var top = H / 2 - (lines.length - 1) * lh / 2;
    lines.forEach(function (l, i) { ctx.fillText(l, W / 2, top + i * lh); });
    ctx.font = '38px "Amiri", serif';
    ctx.fillStyle = '#8a6f2e';
    ctx.fillText((ref ? ref + ' · ' : '') + num(k) + ':' + num(a), W / 2, H - 196);
    ctx.font = '52px "Amiri", serif';
    ctx.fillStyle = '#0e3b2e';
    ctx.fillText('نور', W / 2, H - 104);
    return cv;
  }
  function shareVerse(k, a, txt, ref) {
    var go = function () {
      var cv = verseImage(k, a, txt, ref);
      if (window.__nurSharePreview) return cv;
      cv.toBlob(function (blob) {
        if (!blob) return;
        var name = 'nur-' + k + '-' + a + '.png';
        try {
          var f = new File([blob], name, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            navigator.share({ files: [f], title: 'نور' }).catch(function () {});
            return;
          }
        } catch (e) {}
        var url = URL.createObjectURL(blob);
        var a2 = document.createElement('a');
        a2.href = url; a2.download = name;
        document.body.appendChild(a2); a2.click();
        setTimeout(function () { URL.revokeObjectURL(url); a2.remove(); }, 4000);
      }, 'image/png');
      return cv;
    };
    var fonts = (document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('66px "Amiri Quran"'), document.fonts.load('38px "Amiri"')]).catch(function () { })
      : Promise.resolve();
    var done = false;
    var out = null;
    fonts.then(function () { done = true; out = go(); });
    if (window.__nurSharePreview) {
      /* synchronous path for inspection: the fonts are already in the document */
      return go();
    }
    return out;
  }
  window.NUR_SHARE = shareVerse;

  /* ---------- storage ---------- */
  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
  }

  applyFs(fsNow());
  state.favs = favLoad();
  state.kh = khLoad();

  /* ---------- reciters ---------- */
  var RECITERS = window.MK_RECITERS || [{ dir: 'Alafasy_64kbps', ar: 'مشاري العفاسي', en: 'Mishary Alafasy' }];
  var DEFAULT_REC = 'Alafasy_64kbps';
  function reciterDir() {
    var d = ls('mk-reciter');
    if (!d) return DEFAULT_REC;
    for (var i = 0; i < RECITERS.length; i++) if (RECITERS[i].dir === d) return d;
    return DEFAULT_REC;
  }
  function reciterName() {
    var d = reciterDir();
    for (var i = 0; i < RECITERS.length; i++) if (RECITERS[i].dir === d) return state.lang === 'ar' ? RECITERS[i].ar : RECITERS[i].en;
    return d;
  }
  /* A reciter's folder on EveryAyah is not always the whole mushaf: Mustafa Ismail's carries 71
     surahs and 404s 3-45. Measured on everyayah.com on 09 Dec. The app says so instead of
     offering a download that cannot finish or a verse that cannot play. */
  function reciterObj() {
    var d = reciterDir();
    for (var i = 0; i < RECITERS.length; i++) if (RECITERS[i].dir === d) return RECITERS[i];
    return null;
  }
  function recMiss(k) {
    var r = reciterObj();
    return !!(r && r.miss && r.miss.indexOf(k) > -1);
  }
  function srcFor(k, a) {
    var f = pad3(k) + pad3(a) + '.mp3';
    var d = reciterDir();
    if (state.audioRemote) return 'https://everyayah.com/data/' + d + '/' + f;
    return 'https://everyayah.com/data/' + d + '/' + f;
  }
  function fillReciters(q) {
    q = (q || '').trim().toLowerCase();
    var cur = reciterDir();
    var list = RECITERS.filter(function (r) {
      return !q || r.ar.indexOf(q) > -1 || r.en.toLowerCase().indexOf(q) > -1 || r.dir.toLowerCase().indexOf(q) > -1 ||
        !!(r.alt && r.alt.some(function (x) { return x.indexOf(q) > -1; }));
    });
    var tick = '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-check"/></svg>';
    var html = list.map(function (r) {
      var nm = state.lang === 'ar' ? r.ar : r.en;
      var have = r.miss ? (114 - r.miss.length) : 0;
      var sub = r.miss ? '<span class="rec-sub">· ' + num(have) + (state.lang === 'ar' ? ' سورة' : ' surahs') + '</span>' : '';
      return '<button class="rec-item' + (r.dir === cur ? ' is-on' : '') + '" type="button" data-dir="' + r.dir + '"><span>' + nm + sub + '</span>' + (r.dir === cur ? tick : '') + '</button>';
    }).join('');
    var box = document.getElementById('recList');
    if (box) box.innerHTML = html || '<p class="rec-note">—</p>';
  }
  /* The offline promise, in the words it was measured in. A surah that was never opened has no text
     and no audio on the device, and a person should read that here rather than discover it on a plane. */
  function offlinePromise(ar) {
    return ar
      ? 'الصوت يعمل بلا إنترنت للسورة التي نزّلتها، والآية التي شغّلتها مرة تُحفظ أيضًا. أما السورة التي لم تفتحها فليس نصّها ولا صوتها على الجهاز حتى تعود إلى الشبكة.'
      : 'Audio plays offline for a surah you have downloaded, and a verse you have played once is kept. A surah you have never opened has neither its text nor its audio on the device until you are online again.';
  }
  /* attribution for the audio: a credit and a link, and nothing about a licence either way */
  /* The credit sits in the player, where a listener actually is, and stays in settings as well. */
  function setPlayerCredit() {
    var el = document.getElementById('pCredit');
    if (el) el.innerHTML = creditHTML();
  }
  function creditHTML() {
    return (state.lang === 'ar' ? 'التلاوات: ' : 'Recitations: ') +
      '<a href="https://everyayah.com/" target="_blank" rel="noopener">EveryAyah.com</a>';
  }
  function openReciters() {
    var dlg = document.getElementById('recDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'recDlg';
      dlg.className = 'sheet';
      dlg.innerHTML = '<div class="sheet-head"><strong>' + t('chooseReciter') + '</strong>' +
        '<button class="icon-btn" type="button" id="recClose" aria-label="' + t('close') + '">✕</button></div>' +
        '<input id="recSearch" class="rec-search" type="search" placeholder="' + t('searchPh') + '" aria-label="' + t('searchPh') + '">' +
        '<div class="rec-list" id="recList"></div>' +
        '<p class="rec-note">' + t('reciterNote') + '</p>' +
        '<p class="rec-note rec-credit">' + creditHTML() + '</p>';
      document.body.appendChild(dlg);
      document.getElementById('recClose').addEventListener('click', function () { dlg.close(); });
      document.getElementById('recSearch').addEventListener('input', function (ev) { fillReciters(ev.target.value); });
    }
    fillReciters('');
    dlg.showModal();
  }

  /* ---------- cover art ---------- */
  var HUES = [172, 205, 28, 262, 148, 340, 42, 190, 96];
  /* preview only: render the stories tile as design option 1 or option 10 */
  function coverVariant(v, id, h) {
    var gid = 'gv-' + v + '-' + id;
    if (v === '1') {
      return '<svg class="cover" viewBox="0 0 100 100" role="img" aria-hidden="true">' +
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="hsl(' + h + ' 34% 24%)"/><stop offset="1" stop-color="hsl(' + (h + 26) + ' 30% 14%)"/></linearGradient></defs>' +
        '<rect width="100" height="100" fill="url(#' + gid + ')"/>' +
        '<g fill="none" stroke="var(--gold)" stroke-width="1.15" opacity=".95">' +
        '<circle cx="50" cy="32" r="10.5"/><circle cx="63.4" cy="41.6" r="10.5"/><circle cx="58.3" cy="57.4" r="10.5"/>' +
        '<circle cx="41.7" cy="57.4" r="10.5"/><circle cx="36.6" cy="41.6" r="10.5"/></g>' +
        '<rect x="4.5" y="4.5" width="91" height="91" fill="none" stroke="var(--gold)" stroke-opacity=".45"/></svg>';
    }
    var noFrame = (v === '10b');
    return '<svg class="cover" viewBox="0 0 100 100" role="img" aria-hidden="true">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fdf8ec"/><stop offset="1" stop-color="#c9b689"/></linearGradient></defs>' +
      '<rect width="100" height="100" fill="url(#' + gid + ')"/>' +
      '<g fill="none" stroke="var(--gold)" stroke-opacity=".75" stroke-width="1.35">' +
      '<circle cx="50" cy="32" r="11"/><circle cx="63.5" cy="42" r="11"/><circle cx="58.4" cy="58" r="11"/>' +
      '<circle cx="41.6" cy="58" r="11"/><circle cx="36.5" cy="42" r="11"/></g>' +
      (noFrame ? '' : '<rect x="6" y="6" width="88" height="88" fill="none" stroke="var(--accent)" stroke-opacity=".35"/>') +
      '</svg>';
  }

  var STORY_ICON = {'adam':1,'ukhdud':1,'kahf':1,'ilyas':1,'ashab-jannah':1,'sabt':1,'ibrahim-sacrifice':1,'nimrud':1,'ibrahim':1,'yusuf':1,'sulayman':1,'ayyub':1,'salih':1,'ismail':1,'two-gardens':1,'muhammad':1,'nuh':1,'shuayb':1,'saba':1,'musa-return':1,'luqman':1,'yaqub':1,'isa':1,'imran':1,'hud':1,'dhul-qarnayn':1,'ahl-qarya':1,'zakariya':1,'idris':1,'qarun':1,'musa-khidr':1,'alyasa':1,'yunus':1,'dawud':1,'harut-marut':1,'ajl':1,'ibrahim-guests':1,'fil':1,'musa-egypt':1,'lut':1,'ibrahim-birds':1,'talut':1,'baqara':1,'ishaq':1,'harun':1,'yahya':1,'dhul-kifl':1,'mumin-al-firawn':1,'musa-saharah':1,'khandaq':1,'aykah':1,'dawud-sulayman-harth':1,'badr':1,'ibrahim-stars':1,'maidah':1,'hawariyyun':1,'qaryah-marr':1};
  function cover(id, i, cls) {
    if (STORY_ICON[id]) return '<svg class="cover' + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 100" role="img" aria-hidden="true">' +
      '<rect width="100" height="100" fill="#12352c"/>' +
      '<use href="#i-st-' + id + '" x="11" y="11" width="78" height="78"/></svg>';
    var h = HUES[i % HUES.length];
    var _v = (window.MK_ICON_TEST || {})[i];
    if (_v) return coverVariant(_v, id, h);
    var gid = 'g-' + id;
    return '<svg class="cover' + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 100" role="img" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="hsl(' + h + ' 34% 24%)"/><stop offset="1" stop-color="hsl(' + (h + 26) + ' 30% 14%)"/></linearGradient>' +
      '</defs>' +
      '<rect width="100" height="100" fill="url(#' + gid + ')"/>' +
      '<g fill="none" stroke="hsl(' + (h + 40) + ' 62% 78%)" stroke-opacity=".3" stroke-width="1.6">' +
      '<circle cx="50" cy="29" r="15"/><circle cx="65" cy="40" r="15"/><circle cx="59" cy="58" r="15"/>' +
      '<circle cx="41" cy="58" r="15"/><circle cx="35" cy="40" r="15"/>' +
      '</g>' +
      '<rect x="7" y="7" width="86" height="86" fill="none" stroke="hsl(' + (h + 40) + ' 55% 60%)" stroke-opacity=".8"/>' +
      '<circle cx="50" cy="50" r="4.2" fill="hsl(' + (h + 40) + ' 68% 70%)"/>' +
      '</svg>';
  }

  /* ---------- home ---------- */
  /* ---------- quran ---------- */
  function ensureQuran(cb) {
    if (window.MK_QURAN) { cb(); return; }
    var el = document.createElement('script');
    el.src = 'data/quran.js?v=4';
    el.onload = function () { cb(); };
    el.onerror = function () { $('#main').innerHTML = '<p class="foot">' + (state.lang === 'ar' ? 'تعذّر تحميل المصحف.' : 'Could not load the mushaf.') + '</p>'; };
    document.head.appendChild(el);
  }

  function ensureSurah(n, a) {
    ensureQuran(function () {
      window.MK_Q = window.MK_Q || {};
      if (window.MK_Q[n]) { renderSurah(n, a); return; }
      var el = document.createElement('script');
      el.src = 'data/q/q-' + pad3(n) + '.js?v=4';
      el.onload = function () { renderSurah(n, a); };
      el.onerror = function () { $('#main').innerHTML = '<p class="foot">' + (state.lang === 'ar' ? 'تعذّر تحميل السورة.' : 'Could not load this surah.') + '</p>'; };
      document.head.appendChild(el);
    });
  }

  function qlast() { try { return JSON.parse(ls('mk-q-last') || 'null'); } catch (e) { return null; } }
  function setQlast(n, a) { ls('mk-q-last', JSON.stringify({ n: n, a: a || 1 })); }

  function qnorm(t) {
    return (t || '')
      .replace(/\u0670/g, '\u0627')
      .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\u0621\u0653-\u0655\u06E5\u06E6]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0627/g, '')
      .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
      .replace(/\u0648(?=\u0647)/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  function qname(n) {
    var list = (window.MK_QURAN && window.MK_QURAN.surahs) || [];
    for (var i = 0; i < list.length; i++) if (list[i].n === n) return state.lang === 'ar' ? list[i].ar : list[i].en;
    /* never a bare number: a person knows surahs by name, and a missing name is a gap */
    return '—';
  }

  /* the search rows name their surah, so the 13 KB surah table must be there before the
     first result renders. A failed load leaves the gap above, never a number. */
  var SURAHS_WAIT = null;
  function withSurahNames(cb) {
    if (window.MK_QURAN) { cb(); return; }
    if (SURAHS_WAIT) { SURAHS_WAIT.push(cb); return; }
    SURAHS_WAIT = [cb];
    var el = document.createElement('script');
    el.src = 'data/quran.js?v=4';
    function done() {
      var q = SURAHS_WAIT || [];
      SURAHS_WAIT = null;
      for (var i = 0; i < q.length; i++) q[i]();
    }
    el.onload = done;
    el.onerror = done;
    document.head.appendChild(el);
  }

  function renderQuranIndex() {
    var d = window.MK_QURAN;
    var last = qlast();
    var tab = state.qtab || 'surah';
    var html = '<div class="q-head"><h2>' + (state.lang === 'ar' ? 'القرآن الكريم' : 'The Quran') + '</h2>' +
      '<p>' + num(d.surahs.length) + (state.lang === 'ar' ? ' سورة · ' : ' surahs · ') + num(d.total) + (state.lang === 'ar' ? ' آية' : ' verses') + '</p></div>';

    if (last) {
      html += '<button class="continue" type="button" data-go="#/q/' + last.n + '/' + last.a + '">' +
        '<svg class="ic ic-lg" aria-hidden="true" style="color:var(--accent)"><use href="#i-book"/></svg>' +
        '<span class="c-txt"><span class="c-lbl">' + (state.lang === 'ar' ? 'متابعة القراءة' : 'Continue reading') + '</span>' +
        '<span class="c-title">' + qname(last.n) + '</span>' +
        '<span class="c-sub">' + (state.lang === 'ar' ? 'آية ' : 'verse ') + num(last.a) + '</span></span></button>';
    }

    html += '<input id="qSearch" class="q-search" type="search" placeholder="' +
      (state.lang === 'ar' ? 'ابحث في القرآن' : 'Search the Quran') + '" aria-label="' +
      (state.lang === 'ar' ? 'ابحث في القرآن' : 'Search the Quran') + '">' +
      '<div id="qRes" class="q-res"></div>' +
      '<div class="q-tabs"><button class="h-chip' + (tab === 'surah' ? ' is-on' : '') + '" type="button" data-qtab="surah">' +
      (state.lang === 'ar' ? 'السور' : 'Surahs') + '</button>' +
      '<button class="h-chip' + (tab === 'juz' ? ' is-on' : '') + '" type="button" data-qtab="juz">' +
      (state.lang === 'ar' ? 'الأجزاء' : 'Juz') + '</button></div>';

    if (tab === 'surah') {
      html += '<div class="q-list">';
      d.surahs.forEach(function (x) {
        html += '<button class="q-row" type="button" data-go="#/q/' + x.n + '">' +
          '<span class="q-row-n">' + x.n + '</span>' +
          '<span class="q-row-t"><span class="q-row-name">' + (state.lang === 'ar' ? x.ar : x.en) + '</span>' +
          '<span class="q-row-sub">' + num(x.ayahs) + (state.lang === 'ar' ? ' آية · ' : ' verses · ') +
          (x.type === 'makki' ? (state.lang === 'ar' ? 'مكية' : 'Meccan') : (state.lang === 'ar' ? 'مدنية' : 'Medinan')) +
          '</span></span></button>';
      });
      html += '</div>';
    } else {
      html += '<div class="q-list">';
      d.juzs.forEach(function (j) {
        html += '<button class="q-row" type="button" data-go="#/q/' + j.s + '/' + j.a + '">' +
          '<span class="q-row-n">' + j.n + '</span>' +
          '<span class="q-row-t"><span class="q-row-name">' + (state.lang === 'ar' ? 'الجزء ' : 'Juz ') + j.n + '</span>' +
          '<span class="q-row-sub">' + qname(j.s) + ' · ' + (state.lang === 'ar' ? 'آية ' : 'verse ') + j.a + '</span></span></button>';
      });
      html += '</div>';
    }
    html += '<p class="foot">' + (state.lang === 'ar'
      ? 'النص العثماني من مشروع تنزيل عبر واجهة alquran.cloud، والترجمة Saheeh International.' : 'Uthmani text: Tanzil via alquran.cloud. Translation: Saheeh International.') + '</p>';
    $('#main').innerHTML = html;
    document.title = (state.lang === 'ar' ? 'القرآن الكريم — نور' : 'The Quran — Nur');
  }

  function renderSurah(n, startA) {
    var d = window.MK_Q[n];
    if (!d) return;
    state.audioRemote = true;
    var syn = {
      id: 'q-' + n, title: d.name, kicker: { ar: 'سورة', en: 'Surah' },
      surahs: [{ n: n, ar: d.name.ar, en: d.name.en }],
      scenes: [{ label: d.name, ayahs: d.ayahs.map(function (v) { return { k: n, a: v.a, ar: v.ar, en: v.en }; }) }]
    };
    state.story = syn;
    state.queue = queueOf(syn);
    state.idx = 0;
    var a0 = startA || 1;
    if (window.MK_HIFZ) window.MK_HIFZ.setLang(state.lang);
    var html = '<div class="q-head"><button class="mini-btn" type="button" data-go="#/q">' +
      '<svg class="ic ic-xs ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' +
      (state.lang === 'ar' ? 'السور' : 'Surahs') + '</button>' +
      '<h2>' + (state.lang === 'ar' ? d.name.ar : d.name.en) + '</h2>' +
      '<p>' + num(d.ayahs.length) + (state.lang === 'ar' ? ' آية · ' : ' verses · ') +
      (d.type === 'makki' ? (state.lang === 'ar' ? 'مكية' : 'Meccan') : (state.lang === 'ar' ? 'مدنية' : 'Medinan')) + '</p>' +
      '<div class="q-tools"><button class="mini-btn" type="button" id="fsBtn">' + fsLabel() + '</button>' +
      '<button class="mini-btn" type="button" id="qTrans">' +
      (state.lang === 'ar' ? (state.qtrans ? 'إخفاء الترجمة' : 'الترجمة') : (state.qtrans ? 'Hide translation' : 'Translation')) + '</button>' +
      '<button class="mini-btn rec-btn" type="button" id="recBtn"><svg class="ic ic-xs" aria-hidden="true"><use href="#i-wave"/></svg><span class="rec-name">' + reciterName() + '</span></button>' +
      (window.MK_HIFZ ? '<button class="mini-btn" type="button" id="qHifz">' + (state.hifz ? (state.lang === 'ar' ? 'إخفاء الحفظ' : 'Hide memorising') : (state.lang === 'ar' ? 'حفظ' : 'Memorise')) + '</button>' : '') +
      '<input id="qJump" class="q-jump" type="number" min="1" max="' + d.ayahs.length + '" placeholder="' + (state.lang === 'ar' ? 'آية' : 'verse') + '">' +
      '<button class="btn btn-secondary" type="button" id="qJumpGo">' + (state.lang === 'ar' ? 'اذهب' : 'Go') + '</button></div></div>';
    if (window.NUR_OFF) html += '<div class="off-card">' + window.NUR_OFF.surahRow(n) + '</div>';
    if (d.basmala) html += '<p class="q-basmala">' + ((window.MK_QURAN && window.MK_QURAN.basmala) || '') + '</p>';
    html += '<ul class="q-ayat">';
    d.ayahs.forEach(function (v, i) {
      html += '<li class="q-ayah" id="a' + i + '" data-qi="' + i + '">' +
        '<span class="q-num">' + v.a + '</span>' +
        favStar(n, v.a, d.name.ar, 'q-fav') +
        '<button class="q-fav js-share" type="button" data-fk="' + n + '" data-fa="' + v.a +
        '" data-fref="' + String(d.name.ar).replace(/"/g, '') + '" aria-label="' +
        (state.lang === 'ar' ? 'صورة الآية' : 'Verse image') + '">' +
        '<svg class="ic ic-xs" aria-hidden="true"><use href="#i-share"/></svg></button>' +
        '<span class="q-txt">' + v.ar + (state.qtrans ? '<span class="q-en">' + v.en + '</span>' : '') + '</span>' +
        (window.MK_HIFZ ? window.MK_HIFZ.rowHTML(n, v.a) : '') + '</li>';
    });
    html += '</ul><div class="share-row"><button class="btn btn-secondary js-sharelink" type="button" data-path="#/q/' + n + '" data-title="' + ((state.lang === 'ar' ? d.name.ar : d.name.en) + ' — ' + L(state.data.meta.name)).replace(/"/g, '') + '">' +
      '<svg class="ic ic-xs" aria-hidden="true"><use href="#i-share"/></svg> ' + (state.lang === 'ar' ? 'مشاركة السورة' : 'Share this surah') + '</button></div><div class="q-nav">' +
      (n > 1 ? '<button class="btn btn-secondary" type="button" data-go="#/q/' + (n - 1) + '">' + (state.lang === 'ar' ? 'السورة السابقة' : 'Previous surah') + '</button>' : '<span></span>') +
      (n < 114 ? '<button class="btn btn-secondary" type="button" data-go="#/q/' + (n + 1) + '">' + (state.lang === 'ar' ? 'السورة التالية' : 'Next surah') + '</button>' : '<span></span>') +
      '</div>';
    $('#main').innerHTML = html;
    document.body.classList.toggle('hifz-on', !!state.hifz);
    if (window.MK_HIFZ) { window.MK_HIFZ.setLang(state.lang); window.MK_HIFZ.bind($('#main')); }
    if (window.NUR_OFF) window.NUR_OFF.bind($('#main'));
    document.title = (state.lang === 'ar' ? d.name.ar + ' — نور' : d.name.en + ' — Nur');
    $('#player').hidden = false; document.body.classList.add('has-player');
    setQlast(n, a0);
    var aSel = d.ayahs[a0 - 1] || d.ayahs[0];
    if (aSel) {
      $('#pTitle').textContent = d.name.ar + ' · ' + (state.lang === 'ar' ? 'آية ' : 'verse ') + num(aSel.a);
      $('#pSub').textContent = num(aSel.a) + (state.lang === 'ar' ? ' من ' : ' of ') + num(d.ayahs.length);
      setPlayerCredit();
    }
    var target = document.getElementById('a' + (a0 - 1));
    if (target) target.scrollIntoView({ block: 'center' });
    select(a0 - 1, false);
  }

  /* ---------- search across the Quran and the library, on one box ---------- */
  var QSEARCH_LOADING = false;
  function withQuranIndex(cb) {
    if (window.MK_QSEARCH) { cb(); return; }
    if (QSEARCH_LOADING) return;
    QSEARCH_LOADING = true;
    var el = document.createElement('script');
    el.src = 'data/qsearch.js?v=7';
    el.onload = function () { QSEARCH_LOADING = false; cb(); };
    el.onerror = function () { QSEARCH_LOADING = false; cb(); };
    document.head.appendChild(el);
  }
  function storyForVerse(k, a) {
    var hit = null;
    (state.data.stories || []).forEach(function (s) {
      if (hit || !window.MK_META) return;
      window.MK_META.ranges(s).forEach(function (r) {
        if (!hit && r.k === k && a >= r.min && a <= r.max) hit = s;
      });
    });
    return hit;
  }
  function searchStories(nq) {
    var out = [];
    (state.data.stories || []).forEach(function (s) {
      var hay = [(s.title || {}).ar, (s.title || {}).en, (s.kicker || {}).ar, (s.kicker || {}).en].join(' ');
      if (qnorm(hay).indexOf(nq) > -1) out.push(s);
    });
    return out;
  }
  function runUnified(q) {
    var box = document.getElementById('hRes');
    if (!box) return;
    var nq = qnorm(q);
    if (nq.length < 2) { box.innerHTML = ''; return; }
    withQuranIndex(function () { withSurahNames(function () {
      var rows = window.MK_QSEARCH || [], hits = [], i;
      for (i = 0; i < rows.length && hits.length < 20; i++) {
        var r = rows[i], p1 = r.indexOf(':'), p2 = r.indexOf(':', p1 + 1);
        /* each row is k:a:norm<TAB>display: the normalised form is what we match,
           the display form is what we show, and they were written in one pass */
        var rest = r.slice(p2 + 1), tb = rest.indexOf('\t');
        var nrm = tb > -1 ? rest.slice(0, tb) : rest;
        var dsp = tb > -1 ? rest.slice(tb + 1) : rest;
        if (nrm.indexOf(nq) > -1) hits.push([+r.slice(0, p1), +r.slice(p1 + 1, p2), dsp]);
      }
      var stories = searchStories(nq);
      var ar = state.lang === 'ar';
      var html = '';
      if (stories.length) {
        html += '<div class="s-group">' + (ar ? 'القصص' : 'Stories') + '</div>' +
          stories.slice(0, 8).map(function (s) {
            return '<button class="q-res-item" type="button" data-go="#/s/' + s.id + '">' +
              '<span class="q-res-ref">' + (ar ? 'قصة' : 'Story') + '</span>' +
              '<span class="q-res-txt">' + L(s.title) + '</span></button>';
          }).join('');
      }
      if (hits.length) {
        html += '<div class="s-group">' + (ar ? 'الآيات' : 'Verses') + '</div>' +
          hits.map(function (h) {
            var st = storyForVerse(h[0], h[1]);
            return '<button class="q-res-item" type="button" data-go="#/q/' + h[0] + '/' + h[1] + '">' +
              '<span class="q-res-ref">' + qname(h[0]) + ' · ' + num(h[1]) + '</span>' +
              '<span class="q-res-txt">' + h[2].slice(0, 110) + '</span>' +
              (st ? '<span class="q-res-story">' + (ar ? 'قصة: ' : 'Story: ') + L(st.title) + '</span>' : '') +
              '</button>';
          }).join('');
      }
      if (!html) html = '<p class="foot">' + (ar ? 'لا نتائج.' : 'No results.') + '</p>';
      box.innerHTML = html;
    }); });
  }

  /* English search. The English text is the Saheeh International translation already
     shown on each card; it names prophets the English way (Joseph, Moses), so a reader
     who types Yusuf or Musa is routed to the same verses through a name table. The table
     only pairs a transliterated name with the name the translation itself prints. */
  var NAME_PAIRS = { yusuf: 'joseph', musa: 'moses', isa: 'jesus', ibrahim: 'abraham', ismail: 'ishmael',
    ishaq: 'isaac', yaqub: 'jacob', nuh: 'noah', dawud: 'david', sulayman: 'solomon', yunus: 'jonah',
    ayyub: 'job', harun: 'aaron', zakariya: 'zechariah', yahya: 'john', maryam: 'mary', idris: 'idrees' };
  function enNorm(s) { return ' ' + String(s).toLowerCase().replace(/['\u2019`-]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
  function enVariants(nq) {
    var out = [nq], k, v;
    for (k in NAME_PAIRS) {
      v = NAME_PAIRS[k];
      if (nq.indexOf(k) > -1) out.push(nq.replace(k, v));
      if (nq.indexOf(v) > -1) out.push(nq.replace(v, k));
    }
    return out;
  }
  function runSearch(q) {
    var box = document.getElementById('qRes');
    if (!box) return;
    var latin = /[a-z]/i.test(q);
    var nq = latin ? enNorm(q).trim() : qnorm(q);
    if (nq.length < 2) { box.innerHTML = ''; return; }
    function paint(out, surahs) {
      var none = '<p class="foot">' + (state.lang === 'ar' ? 'لا نتائج.' : 'No results.') + '</p>';
      var html = surahs.map(function (s) {
        return '<button class="q-res-item" type="button" data-go="#/q/' + s.n + '">' +
          '<span class="q-res-ref">' + (state.lang === 'ar' ? s.ar : s.en) + '</span>' +
          '<span class="q-res-txt">' + (state.lang === 'ar' ? s.ayahs + ' آية' : s.ayahs + ' verses') + '</span></button>';
      }).join('') + out.map(function (r) {
        return '<button class="q-res-item" type="button" data-go="#/q/' + r[0] + '/' + r[1] + '">' +
          '<span class="q-res-ref">' + qname(r[0]) + ' · ' + num(r[1]) + '</span>' +
          '<span class="q-res-txt">' + r[2].slice(0, 140) + '</span></button>';
      }).join('');
      box.innerHTML = html || none;
    }
    function go() {
      var out = [], i;
      if (latin) {
        var vs = enVariants(nq), surahs = [], list = (window.MK_QURAN && window.MK_QURAN.surahs) || [];
        for (i = 0; i < list.length && surahs.length < 5; i++) {
          var sn = enNorm(list[i].en);
          if (vs.some(function (v) { return sn.indexOf(' ' + v) > -1; })) surahs.push(list[i]);
        }
        for (i = 0; i < window.MK_QSEARCH_EN.length && out.length < 40; i++) {
          var row = window.MK_QSEARCH_EN[i];
          var p1 = row.indexOf(':'), p2 = row.indexOf(':', p1 + 1), txt = row.slice(p2 + 1), tn = enNorm(txt);
          if (vs.some(function (v) { return tn.indexOf(' ' + v) > -1; })) out.push([+row.slice(0, p1), +row.slice(p1 + 1, p2), txt]);
        }
        paint(out, surahs);
        return;
      }
      for (i = 0; i < window.MK_QSEARCH.length && out.length < 40; i++) {
        var row2 = window.MK_QSEARCH[i];
        var a1 = row2.indexOf(':'), a2 = row2.indexOf(':', a1 + 1);
        var rrest = row2.slice(a2 + 1), rtb = rrest.indexOf('\t');
        var rnrm = rtb > -1 ? rrest.slice(0, rtb) : rrest;
        var rdsp = rtb > -1 ? rrest.slice(rtb + 1) : rrest;
        if (rnrm.indexOf(nq) > -1) out.push([+row2.slice(0, a1), +row2.slice(a1 + 1, a2), rdsp]);
      }
      paint(out, []);
    }
    var key = latin ? 'MK_QSEARCH_EN' : 'MK_QSEARCH';
    if (window[key]) { withSurahNames(go); return; }
    var el = document.createElement('script');
    el.src = latin ? 'data/qsearch-en.js?v=1' : 'data/qsearch.js?v=7';
    el.onload = function () { withSurahNames(go); };
    document.head.appendChild(el);
  }

  /* ---------- hadith ---------- */
  function ensureHadith() {
    if (window.MK_HADITH) { renderHadith(); return; }
    var el = document.createElement('script');
    el.src = 'data/hadith.js?v=3';
    el.onload = function () { renderHadith(); };
    el.onerror = function () {
      $('#main').innerHTML = '<p class="foot">' + (state.lang === 'ar' ? 'تعذّر تحميل الأحاديث.' : 'Could not load the hadith.') + '</p>';
    };
    document.head.appendChild(el);
  }

  function renderHadith() {
    var d = window.MK_HADITH;
    var items = d.items.filter(function (x) { return x.en; });
    var pick = state.hcol || 'all';
    var shown = pick === 'all' ? items : items.filter(function (x) { return x.col === pick; });
    var names = {};
    d.collections.forEach(function (c) { names[c.id] = L(c); });

    var chips = ['all'].concat(d.collections.map(function (c) { return c.id; })).map(function (id) {
      var SHORT = {bukhari:'البخاري',muslim:'مسلم',tirmidhi:'الترمذي',nasai:'النسائي',abudawud:'أبو داود',ibnmajah:'ابن ماجه'};
      var lbl = id === 'all' ? (state.lang === 'ar' ? 'الكل' : 'All')
        : (state.lang === 'ar' ? (SHORT[id] || names[id]) : names[id]);
      return '<button class="h-chip' + (id === pick ? ' is-on' : '') + '" type="button" data-hcol="' + id + '">' + lbl + '</button>';
    }).join('');

    var html = '<div class="list-head"><h2>' + (state.lang === 'ar' ? 'الحديث الشريف' : 'Hadith') + '</h2>' +
      '<span>' + num(shown.length) + (state.lang === 'ar' ? ' \u0645\u062e\u062a\u0627\u0631\u0629' : ' selected') + '</span></div>' +
      '<p class="h-intro">' + (state.lang === 'ar'
        ? 'أحاديث من الصحيحين والسنن، كل حديث بنصه ومرجعه ورقمه وحكمه كما ورد في المصدر.'
        : 'Hadith from the two Sahih collections and the Sunan, each with its text, reference, number and grading as given by the source.') + '</p>' +
      '<div class="h-chips">' + chips + '</div>' +
      '<p style="margin:0 0 10px"><a class="btn btn-primary" style="min-height:38px;padding:0 14px;font-size:13.5px" href="#/hadith/all">' + (state.lang === 'ar' ? 'كل الأحاديث · ٣٦٬٣٩٠' : 'All hadith · 36,390') + '</a></p><div class="h-list">';

    shown.forEach(function (x) {
      html += '<article class="h-card">' +
        '<div class="h-meta"><span class="h-col">' + (names[x.col] || x.col) + '</span>' +
        '<span class="h-num">' + (state.lang === 'ar' ? 'رقم ' : 'no. ') + x.num + '</span></div>' +
        '<p class="h-ar">' + x.ar + '</p>' +
        '<p class="h-grade">' + (state.lang === 'ar' ? 'الحكم: ' : 'Grading: ') + x.grade[state.lang] + '</p>' +
        ((state.lang === 'ar')
          ? (x.bookAr ? '<p class="h-book">الكتاب: ' + x.bookAr + '</p>' : '')
          : (x.book ? '<p class="h-book">Book: ' + x.book + '</p>' : '')) +
        (x.en ? (state.lang === 'ar'
          ? '<details class="h-trans"><summary>' + 'الترجمة' + '</summary><p class="h-en" dir="ltr">' + x.en + '</p></details>'
          : '<p class="h-en" dir="ltr">' + x.en + '</p>') : '') +
        '</article>';
    });
    html += '</div><p class="foot">' + (state.lang === 'ar'
      ? 'المصدر: موسوعة الحديث المفتوحة (hadith-api). لا ننشر حديثاً بلا حكم صحيح.' : 'Source: the open hadith-api dataset. Nothing ships without an authentic grading.') + '</p>';
    $('#main').innerHTML = html;
    document.title = (state.lang === 'ar' ? 'الحديث الشريف — نور' : 'Hadith — Nur');
  }

  function renderHome() {
    var d = state.data, stories = d.stories;
    var cat = state.hcat || 'all';
    var list = cat === 'all' ? stories : stories.filter(function (s) { return s.cat === cat; });
    var last = null;
    try { last = JSON.parse(ls('mk-last') || 'null'); } catch (e) { }
    var lastStory = last && stories.filter(function (s) { return s.id === last.id; })[0];

    var html = '<section class="hero">' +
      '<p class="hero-kicker">' + (state.lang === 'ar' ? 'قصص الأنبياء' : 'Prophets of the Quran') + '</p>' +
      '<h1>' + L(d.meta.tagline) + '</h1>' +
      '<p>' + (state.lang === 'ar'
        ? 'كل قصة مبنية على آيات القرآن بنصها ومرجعها، ومعها تفسيرها، وتلاوة لكل آية. عربية وإنجليزية، بدون إعلانات وبدون تسجيل.'
        : 'Every story is built on Quranic verses with their text and reference, with their tafsir and a recitation of each verse. Arabic and English, no ads, no sign-up.') + '</p>' +
      '<div class="hero-stats">' +
      (function () {
        var nStory = stories.filter(function (s) { return s.kind !== 'scene'; }).length;
        /* every story carries its own scenes in the index, so the number is the whole count,
           not the handful of index entries that are scenes on their own (that read as "7 scenes") */
        var nScene = stories.reduce(function (n, s) { return n + (s.scenes ? s.scenes.length : 0); }, 0);
        var word = function (n, one, two, few, many) {
          if (state.lang !== 'ar') return n === 1 ? one.en : few.en;
          if (n === 1) return one.ar; if (n === 2) return two.ar;
          return (n >= 3 && n <= 10) ? few.ar : many.ar;
        };
        return '<span class="chip"><b>' + num(nStory) + '</b> ' +
          word(nStory, { ar: 'قصة', en: 'story' }, { ar: 'قصتان', en: 'stories' }, { ar: 'قصص', en: 'stories' }, { ar: 'قصة', en: 'stories' }) + '</span>' +
          (nScene ? '<span class="chip"><b>' + num(nScene) + '</b> ' +
            word(nScene, { ar: 'مشهد', en: 'scene' }, { ar: 'مشهدان', en: 'scenes' }, { ar: 'مشاهد', en: 'scenes' }, { ar: 'مشهدًا', en: 'scenes' }) + '</span>' : '');
      })() +
      '<span class="chip"><b>' + num(d.meta.totalAyah) + '</b> ' + t('ayahs') + '</span>' +
      '<span class="chip"><b>' + num(Math.round(stories.reduce(function (a, s) { return a + s.seconds; }, 0) / 60)) + '</b> ' + (state.lang === 'ar' ? 'دقيقة صوت' : 'min of audio') + '</span>' +
      '</div></section>';

    html += '<div class="h-search"><input id="hSearch" class="q-search" type="search" ' +
      'placeholder="' + (state.lang === 'ar' ? 'ابحث في القرآن والقصص' : 'Search the Quran and the stories') + '" ' +
      'aria-label="' + (state.lang === 'ar' ? 'بحث' : 'Search') + '">' +
      '<div id="hRes" class="q-res"></div></div>';
    html += '<button class="q-card" type="button" data-go="#/q">' +
      '<span class="qc-ic"><svg class="ic ic-md ic-x-paper" aria-hidden="true"><use href="#i-x-quran"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + (state.lang === 'ar' ? 'القرآن الكريم' : 'The Quran') + '</span>' +
      '<span class="hb-sub">' + (state.lang === 'ar' ? '١١٤ سورة، بحث، فهرس، وصوت لكل آية' : '114 surahs, search, index, audio for every verse') + '</span></span>' +
      '<span class="hb-go">›</span></button>';

    html += khCard();
    if (window.MK_MUSHAFUI) html += window.MK_MUSHAFUI.homeCard();
    if (window.MK_PRAYERUI) html += window.MK_PRAYERUI.homeCard();
    if (window.MK_ADHKARUI) html += window.MK_ADHKARUI.homeCard();
    if (window.MK_HIFZ) { window.MK_HIFZ.setLang(state.lang); html += window.MK_HIFZ.homeCard(); }
    if (window.MK_RAMADANUI) html += window.MK_RAMADANUI.homeCard();
    html += '<button class="q-card" type="button" data-go="#/favs">' +
      '<span class="qc-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-star"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + (state.lang === 'ar' ? 'المفضلة' : 'Favourites') + '</span>' +
      '<span class="hb-sub">' + (state.favs.length
        ? favCount(state.favs.length) + (state.lang === 'ar' ? ' في المفضلة' : '')
        : (state.lang === 'ar' ? 'اضغط النجمة عند أي آية لتحفظها هنا' : 'Tap the star on any verse to keep it here')) + '</span></span>' +
      '<span class="hb-go">›</span></button>';
    html += '<button class="hadith-banner" type="button" data-go="#/hadith">' +
      '<span class="hb-ic"><svg class="ic ic-md" aria-hidden="true"><use href="#i-x-volume"/></svg></span>' +
      '<span class="hb-txt"><span class="hb-lbl">' + (state.lang === 'ar' ? 'الحديث الشريف' : 'Hadith') + '</span>' +
      '<span class="hb-sub">' + (state.lang === 'ar' ? 'من الصحيحين والسنن، بحكم كل حديث' : 'From the Sahih collections and the Sunan, with each grading') + '</span></span>' +
      '<span class="hb-go">›</span></button>';

    /* the saved position carries its own surah and ayah. Reading them from the story was wrong:
       data/index.js holds scenes without ayahs, so this threw on every returning user who had
       stopped mid-story and the home screen never painted. A save from before this carries no
       k, and then the card is simply not offered. */
    if (lastStory && last.i > 0 && last.k) {
      html += '<button class="continue" type="button" data-go="#/s/' + lastStory.id + '/' + last.i + '">' +
        '<svg class="ic ic-lg" aria-hidden="true" style="color:var(--accent)"><use href="#i-play"/></svg>' +
        '<span class="c-txt"><span class="c-lbl">' + t('continueLbl') + '</span>' +
        '<span class="c-title">' + L(lastStory.title) + '</span>' +
        '<span class="c-sub">' + surahLabel(lastStory, last.k) + ' · ' + num(last.a || 1) + '</span></span></button>';
    }

    var cats = [
      { id: 'all', ar: 'الكل', en: 'All' },
      { id: 'prophets', ar: 'الأنبياء', en: 'Prophets' },
      { id: 'stories', ar: 'قصص القرآن', en: 'Quranic stories' }
    ];
    html += '<div class="h-chips cat-chips">' + cats.map(function (c) {
      return '<button class="h-chip' + (c.id === cat ? ' is-on' : '') + '" type="button" data-hcat="' + c.id + '">' + c[state.lang] + '</button>';
    }).join('') + '</div>';
    var _sc = list.filter(function (s) { return s.kind === 'scene'; }).length;
    var _st = list.length - _sc;
    var _ct = state.lang === 'ar'
      ? num(_st) + ' قصة' + (_sc ? ' و' + num(_sc) + ' مشاهد' : '')
      : num(_st) + ' stories' + (_sc ? ' and ' + num(_sc) + ' scenes' : '');
    html += '<div class="list-head"><h2>' + t('stories') + '</h2><span>' + _ct + '</span></div>' +
      '<ul class="stories">';
    list.forEach(function (s, i) {
      html += '<li><button class="story-card" type="button" data-go="#/s/' + s.id + '">' +
        cover(s.id, storyIndex(s.id)) +
        '<span class="sc-txt"><span class="sc-kicker">' + L(s.kicker) + '</span>' +
        '<span class="sc-title">' + L(s.title) + '</span>' +
        '<span class="sc-meta' + (MK_META.ranges(s).length > 1 ? ' is-many' : '') + (MK_META.ranges(s).length > 3 ? ' is-xmany' : '') + '">' +
        (s.kind === 'scene' ? '<span class="sc-kind">' + (state.lang === 'ar' ? 'مشهد' : 'scene') + '</span> ' : '') +
        MK_META.ranges(s).map(function (r) {
          var nm = (state.lang === 'ar' ? r.ar : r.en) || ('#' + r.k);
          if (MK_META.ranges(s).length > 1) nm = nm.replace(/^سُورَةُ\s*/, '');
          if (MK_META.ranges(s).length > 3) nm = nm.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
          return nm + ' ' + MK_META.rangeHtml(r, state.lang);
        }).join(' · ') + '</span></span>' +
        '<span class="play-mini" aria-hidden="true"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-play"/></svg></span>' +
        '</button></li>';
    });
    html += '</ul><p class="foot">' + t('footNote') + '</p>';
    $('#main').innerHTML = html;
    document.title = L(state.data.meta.name) + ' — ' + L(state.data.meta.tagline);
  }

  function surahLabel(story, n) {
    var s = story.surahs.filter(function (x) { return x.n === n; })[0];
    if (!s) return '';
    return state.lang === 'ar' ? s.ar : s.en;
  }

  /* ---------- khatma: a plan over weeks that survives missed days ---------- */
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
    var days = state.kh.days + (state.kh.extra || 0), base = Math.floor(KH_PAGES / days), extra = KH_PAGES - base * days;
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
    var totalDays = kh.days + (kh.extra || 0);
    var elapsed = paused
      ? Math.max(0, dayDiff(kh.start, kh.paused) - pausedDays)
      : Math.max(0, dayDiff(kh.start, todayISO()) + 1 - pausedDays);
    elapsed = Math.min(totalDays, elapsed);
    var remaining = KH_PAGES - read;
    var remainingDays = Math.max(1, totalDays - elapsed);
    var need = Math.ceil(remaining / remainingDays);
    var portion = Math.min(need, cap);
    var expected = KH_PAGES * elapsed / totalDays;
    var st = read >= KH_PAGES ? 'finished' : (elapsed <= 0 ? 'new' : (read >= expected ? 'on' : 'behind'));
    var endOffset = totalDays - 1 + pausedDays + (paused ? Math.max(0, dayDiff(kh.paused, todayISO()) + 1) : 0);
    var planEnd = isoDay(new Date(dayNum(kh.start) + endOffset * 86400000));
    var pace = 0, i, d;
    for (i = 0; i < 7; i++) { d = new Date(); d.setDate(d.getDate() - i); pace += (+log[isoDay(d)] || 0); }
    pace = pace / 7;
    var paceEnd = pace > 0 ? isoDay(new Date(Date.now() + Math.ceil(remaining / pace) * 86400000)) : null;
    /* today's portion follows the plan's own day, so the card, the khatma screen and
       the plan list can never disagree: read up to the end of today's range and the day
       is done, instead of the portion shrinking under you every time you log a page */
    var planDays = khPlan();
    var planDay = planDays[Math.min(Math.max(1, elapsed), planDays.length) - 1] || { from: 1, to: KH_PAGES };
    var from = read + 1, to = Math.min(planDay.to, from + portion - 1);
    if (read >= planDay.to) { from = planDay.from; to = planDay.to; }
    var todayPortion = Math.max(1, to - from + 1);
    return {
      read: read, orig: orig, cap: cap, paused: paused, elapsed: elapsed, remaining: remaining,
      remainingDays: remainingDays, need: need, portion: portion, todayPortion: todayPortion,
      expected: expected, state: st, planEnd: planEnd, pace: pace, paceEnd: paceEnd,
      from: from, to: to, todayDone: (+log[todayISO()] || 0),
      totalDays: totalDays, extra: kh.extra || 0, cappedAck: !!kh.cappedAck,
      doneToday: read >= planDay.to, dayNo: Math.max(1, elapsed), planFrom: planDay.from, planTo: planDay.to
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
      sub = ar ? 'أُنجز ' + num(st.read) + ' من ' + num(KH_PAGES) : num(st.read) + ' of ' + num(KH_PAGES) + ' read';
    } else {
      label = (ar ? 'الختمة · اليوم ' + num(Math.max(1, st.elapsed)) : 'Khatma · day ' + num(Math.max(1, st.elapsed)));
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
        '<label class="fav-ref" style="margin:0">' + (ar ? 'البداية' : 'Start date') +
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
      if (st.paused) {
        html += '<div class="fav-item"><p class="fav-txt" style="font-family:var(--font-ui);font-size:1rem">' +
          (ar ? 'الختمة موقوفة' : 'Khatma paused') + '</p>' +
          '<p class="fav-ref" style="margin:0 0 8px">' +
          (ar ? 'أُنجز ' + num(st.read) + ' من ' + num(KH_PAGES) : num(st.read) + ' of ' + num(KH_PAGES) + ' read') + '</p>' +
          '</div>' +
          '<p class="fav-ref" style="padding:10px 2px 0">' +
          (ar ? 'الساعة متوقفة، وموعد الختمة الآن ' + num(st.planEnd)
              : 'The clock is stopped; the plan now ends ' + num(st.planEnd)) + '</p>';
      } else {
      html += '<div class="fav-item"><p class="fav-txt" style="font-family:var(--font-ui);font-size:1rem">' +
        (ar ? 'اليوم ' + num(Math.max(1, st.elapsed)) + ' · ص ' + khPages(st.from, st.to)
            : 'Day ' + num(Math.max(1, st.elapsed)) + ' · pages ' + khPages(st.from, st.to)) + '</p>' +
        '<p class="fav-ref" style="margin:0 0 8px">' + num(st.todayPortion) + (ar ? ' صفحة اليوم' : ' pages today') + '</p>' +
        '<div class="fav-foot"><span class="fav-ref">' + (ar ? 'أُنجز ' + num(st.read) + ' من ' + num(KH_PAGES) : num(st.read) + ' of ' + num(KH_PAGES) + ' read') + '</span>' +
        '<input id="khPages" class="q-jump" type="number" min="0" max="60" placeholder="' + (ar ? 'صفحات' : 'pages') + '" style="width:86px">' +
        '<button class="mini-btn" type="button" id="khLog">' + (ar ? 'سجّل' : 'Log') + '</button>' +
        '<button class="btn btn-primary" type="button" id="khDone" style="min-height:38px">' + (ar ? 'تم اليوم' : 'Done today') + '</button>' +
        '</div></div>';

      html += '<p class="fav-ref" style="padding:10px 2px 0">' +
        (ar ? 'بخطتك: ' + num(st.planEnd) : 'On plan: ' + num(st.planEnd)) +
        (st.state === 'behind' && st.elapsed >= 2
          ? (st.paceEnd
              ? (ar ? ' · بوتيرتك: ' + num(st.paceEnd) : ' · At your pace: ' + num(st.paceEnd))
              : (ar ? ' · بوتيرتك: لا قراءة في آخر سبعة أيام' : ' · At your pace: nothing read in the last seven days'))
          : '') + '</p>';

      if (st.need > st.cap && st.cappedAck) {
        html += '<p class="fav-ref" style="padding:8px 2px 0">' +
          (ar ? 'تقرأ الحد ' + num(st.cap) + ' صفحة في اليوم حتى تُتمّ.'
              : 'Reading the cap of ' + num(st.cap) + ' pages a day until it is finished.') + '</p>';
      }
      if (st.need > st.cap && !st.cappedAck) {
        var needDays = Math.ceil(st.remaining / st.cap);
        html += '<p class="fav-ref" style="padding:8px 2px 0;color:var(--ink)">' +
          (ar ? 'لتغطية ما تبقى في ' + num(st.remainingDays) + ' يومًا تحتاج ' + num(st.need) +
                ' صفحة في اليوم، والحد ' + num(st.cap) + '. إمّا أن تمتدّ الختمة ' + num(needDays) +
                ' يومًا من اليوم، أو تقرأ ' + num(st.cap) + ' وتُكمل بعدها.'
              : 'Covering the rest in ' + num(st.remainingDays) + ' days would need ' + num(st.need) +
                ' pages a day; the cap is ' + num(st.cap) + '. Either the khatma runs ' + num(needDays) +
                ' more days from today, or you read ' + num(st.cap) + ' and finish later.') + '</p>' +
          '<div class="q-tools" style="margin-top:8px">' +
          '<button class="btn btn-primary" type="button" id="khExtend">' +
          (ar ? 'امدد ' + num(needDays) + ' يومًا' : 'Extend by ' + num(needDays) + ' days') + '</button>' +
          '<button class="btn btn-secondary" type="button" id="khKeep">' +
          (ar ? 'اقرأ ' + num(st.cap) + ' واستمر' : 'Read ' + num(st.cap) + ' and continue') + '</button>' +
          '</div>';
      }
      }
    }

    html += '<div class="list-head" style="margin-top:16px"><h2>' + (ar ? 'الخطة' : 'The plan') + '</h2><span>' +
      num(st.totalDays) + (ar ? ' يومًا' : ' days') + '</span></div><ul class="fav-list">';
    plan.forEach(function (d) {
      var done = st.read >= d.to;
      html += '<li class="fav-item" style="padding:10px 12px"><div class="fav-foot" style="border:0;padding:0">' +
        '<span class="fav-ref">' + (ar ? 'اليوم ' + num(d.day) + ' · ص ' : 'Day ' + num(d.day) + ' · pages ') + khPages(d.from, d.to) + '</span>' +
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

  /* ---------- favourites screen ---------- */
  function renderFavs() {
    var ar = state.lang === 'ar';
    var html = '<button class="back" type="button" data-go="#/">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' + t('back') + '</button>' +
      '<div class="list-head"><h2>' + (ar ? 'المفضلة' : 'Favourites') + '</h2><span>' +
      (state.favs.length ? favCount(state.favs.length) : (ar ? 'فارغة' : 'empty')) + '</span></div>';
    if (!state.favs.length) {
      html += '<p class="foot" style="padding:26px 0;text-align:center">' +
        (ar ? 'لا شيء بعد. اضغط النجمة عند أي آية لتحفظها هنا.' : 'Nothing yet. Tap the star on any verse to keep it here.') + '</p>';
    } else {
      html += '<ul class="fav-list">';
      state.favs.forEach(function (f) {
        html += '<li class="fav-item"><p class="fav-txt">' + f.ar + '</p>' +
          '<div class="fav-foot"><span class="fav-ref">' + (f.ref || '') + ' · ' + num(f.k) + ':' + num(f.a) + '</span>' +
          '<button class="mini-btn" type="button" data-go="#/q/' + f.k + '/' + f.a + '">' +
          (ar ? 'اقرأ' : 'Read') + '</button>' +
          favStar(f.k, f.a, f.ref, 'mini-btn') + '</div></li>';
      });
      html += '</ul>';
    }
    $('#main').innerHTML = html;
    document.title = (ar ? 'المفضلة' : 'Favourites') + ' — نور';
  }

  /* ---------- story ---------- */
  function queueOf(story) {
    var q = [];
    /* the index entries carry scenes with a label and nothing else - no ayahs - so walking a
       story from data/index.js threw here and took the whole home screen down with it. */
    (story && story.scenes ? story.scenes : []).forEach(function (sc, si) {
      (sc && sc.ayahs ? sc.ayahs : []).forEach(function (a) { q.push(Object.assign({}, a, { scene: si })); });
    });
    return q;
  }

  function renderStory(story, startAt) {
    var q = queueOf(story);
    var html = '<button class="back" type="button" data-go="#/">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' +
      t('back') + '</button>' +
      '<header class="story-head">' + cover(story.id, storyIndex(story.id)) +
      '<h1>' + L(story.title) + '</h1><p class="kicker">' + L(story.kicker) + '</p>' +
      (story.first ? '<p class="first-note">' + L(story.first) + '</p>' : '') +
      '<p class="intro">' + L(story.intro) + '</p>' +
      '<div class="refs">' + MK_META.ranges(story).map(function (r) {
        var nm = (state.lang === 'ar' ? r.ar : r.en) || ('#' + r.k);
        return '<span class="ref-chip">' + nm + ' · ' + MK_META.rangeHtml(r, state.lang) + ' · ' + num(r.count) + ' ' + t('ayahs') + '</span>';
      }).join('') + '</div>' +
      '<div class="story-actions"><button class="play-all" type="button" id="playAll">' +
      '<svg class="ic ic-sm" aria-hidden="true"><use href="#i-play"/></svg>' +
      t('playAll') + ' · ' + mmss(story.seconds) + '</button>' +
      '<button class="mini-btn rec-btn" type="button" id="recBtn"><svg class="ic ic-xs" aria-hidden="true"><use href="#i-wave"/></svg><span class="rec-name">' +
      reciterName() + '</span></button>' +
      '<button class="mini-btn" type="button" id="fsBtn">' + fsLabel() + '</button></div>' +
      (window.NUR_OFF ? '<div class="off-card">' + story.surahs.map(function (s) {
        return window.NUR_OFF.surahRow(s.n, state.lang === 'ar' ? s.ar : s.en);
      }).join('') + '</div>' : '') + '</header>';

    var gi = 0;
    var showTr = state.lang === 'en' ? 'true' : 'false';
    var showTaf = state.lang === 'en' ? 'false' : 'true';
    story.scenes.forEach(function (sc, si) {
      html += '<section class="scene"><div class="scene-head"><span class="scene-num">' + num(si + 1) + '</span><h2>' + L(sc.label) + '</h2></div>' +
        '<p class="scene-note">' + L(sc.note) + '</p>';
      sc.ayahs.forEach(function (a) {
        var i = gi++;
        html += '<article class="ayah" id="a' + i + '" data-i="' + i + '">' +
          '<p class="ayah-text">' + a.ar + '</p>' +
          '<div class="ayah-foot">' +
          '<span class="ayah-ref">' + surahLabel(story, a.k) + ' · ' + num(a.k) + ':' + num(a.a) + '</span>' +
          '<button class="mini-btn js-play" type="button" data-i="' + i + '" aria-label="' + t('listen') + '">' +
          '<svg class="ic ic-xs" aria-hidden="true"><use href="#i-play"/></svg>' + mmss(a.d) + '</button>' +
          favStar(a.k, a.a, surahLabel(story, a.k), 'mini-btn') +
          '<button class="mini-btn js-share" type="button" data-fk="' + a.k + '" data-fa="' + a.a +
          '" data-fref="' + String(surahLabel(story, a.k)).replace(/"/g, '') + '">' +
          (state.lang === 'ar' ? 'صورة' : 'Image') + '</button>' +
          '<button class="mini-btn js-taf" type="button" data-i="' + i + '" aria-expanded="' + showTaf + '">' + t('tafsir') + '</button>' +
          '<button class="mini-btn js-tr" type="button" data-i="' + i + '" aria-expanded="' + showTr + '">' + t('trans') + '</button>' +
          '</div>' +
          '<div class="panel tafsir"' + (showTaf === 'true' ? '' : ' hidden') + '><p class="panel-lbl">' + t('tafsirLbl') + '</p><p>' + a.t + '</p></div>' +
          '<div class="panel trans"' + (showTr === 'true' ? '' : ' hidden') + '><p class="panel-lbl">' + t('transLbl') + '</p><p>' + a.en + '</p></div>' +
          '</article>';
      });
      html += '</section>';
    });

    var m = state.data.meta;
    html += '<section class="sources"><h2>' + t('sources') + '</h2><ul>' +
      '<li><b>' + t('text') + ':</b> ' + L(m.mushaf) + ' — ' + story.surahs.map(function (s) { return (state.lang === 'ar' ? s.ar : s.en) + ' (' + num(s.n) + ')'; }).join('، ') + '</li>' +
      '<li><b>' + t('tafsirLbl') + ':</b> ' + L(m.tafsir) + '</li>' +
      '<li><b>' + t('transl') + ':</b> ' + L(m.translation) + '</li>' +
      '<li><b>' + t('reciter') + ':</b> ' + L(m.reciter) + '</li>' +
      '</ul></section>' +
      '<div class="share-row"><button class="btn btn-secondary js-sharelink" type="button" data-path="#/s/' + story.id + '" data-title="' + (L(story.title) + ' — ' + L(state.data.meta.name)).replace(/"/g, '') + '">' +
      '<svg class="ic ic-xs" aria-hidden="true"><use href="#i-share"/></svg> ' + (state.lang === 'ar' ? 'مشاركة القصة' : 'Share this story') + '</button></div>';

    $('#main').innerHTML = html;
    if (window.NUR_OFF) window.NUR_OFF.bind($('#main'));
    document.title = L(story.title) + ' — ' + L(state.data.meta.name);

    state.story = story;
    state.queue = q;
    $('#player').hidden = false; document.body.classList.add('has-player');
    var start = (typeof startAt === 'number' && startAt >= 0 && startAt < q.length) ? startAt : 0;
    select(start, false);
    if (typeof startAt === 'number' && startAt > 0) {
      var el = $('#a' + start);
      if (el) setTimeout(function () { el.scrollIntoView({ block: 'center' }); }, 60);
    }
  }

  /* ---------- audio ---------- */
  var audio = document.getElementById('audio');

  /* one line under the verse title for a playback problem; empty means no problem */
  function playerMsg(txt) {
    var pl = document.getElementById('player');
    if (!pl) return;
    var el = document.getElementById('pMsg');
    if (!el) {
      el = document.createElement('p');
      el.id = 'pMsg'; el.className = 'p-msg';
      var sub = document.getElementById('pSub');
      if (sub && sub.parentNode) sub.parentNode.insertBefore(el, sub.nextSibling); else pl.appendChild(el);
    }
    el.textContent = txt || '';
    el.hidden = !txt;
  }

  function select(i, autoplay) {
    if (!state.queue.length) return;
    playerMsg('');
    i = Math.max(0, Math.min(i, state.queue.length - 1));
    state.idx = i;
    var a = state.queue[i];
    if (recMiss(a.k)) {
      setPlaying(false);
      playerMsg(state.lang === 'ar'
        ? 'السورة ' + num(a.k) + ' غير مسجّلة بصوت ' + reciterName() + '. اختر قارئًا آخر من قائمة القراء.'
        : 'Surah ' + num(a.k) + ' is not recorded by ' + reciterName() + '. Choose another reciter.');
      return;
    }
    audio.src = srcFor(a.k, a.a);
    var isQ = /^q-/.test(state.story.id || '');
    $('#pTitle').textContent = isQ ? (L(state.story.title) + ' · ' + (state.lang === 'ar' ? 'آية ' : 'verse ') + num(a.a)) : (L(state.story.title) + ' · ' + surahLabel(state.story, a.k));
    $('#pSub').textContent = isQ ? (num(a.a) + (state.lang === 'ar' ? ' من ' : ' of ') + num(state.queue.length)) : (num(i + 1) + ' / ' + num(state.queue.length) + ' · ' + surahLabel(state.story, a.k) + ' ' + num(a.k) + ':' + num(a.a));
    setPlayerCredit();
    $$('.is-playing').forEach(function (e) { e.classList.remove('is-playing'); });
    var card = $('#a' + i);
    if (card) {
      card.classList.add('is-playing');
      var cr = card.getBoundingClientRect();
      if (cr.top < 64 || cr.bottom > window.innerHeight - 140) {
        try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e2) { card.scrollIntoView(); }
      }
    }
    setBar(0);
    if (autoplay) { play(); } else { setPlaying(false); }
    var _cur = state.queue && state.queue[i];
    ls('mk-last', JSON.stringify({ id: state.story.id, i: i, k: _cur ? _cur.k : 0, a: _cur ? _cur.a : 0 }));
  }
  function lastAyahOf(story, k) {
    var max = 0;
    story.scenes.forEach(function (sc) { sc.ayahs.forEach(function (a) { if (a.k === k && a.a > max) max = a.a; }); });
    return max;
  }
  function play() {
    if (window.MK_HIFZ) window.MK_HIFZ.stop();
    var b = $('#playBtn');
    if (b && audio.paused) b.classList.add('is-loading');
    var p = audio.play();
    if (p && p.catch) p.catch(function () { setPlaying(false); if (b) b.classList.remove('is-loading'); });
  }
  function setPlaying(on) {
    state.playing = on;
    var pl = $('#player');
    pl.classList.toggle('is-playing', on);
    $('#playBtn').setAttribute('aria-label', on ? t('pause') : t('play'));
  }
  function setBar(pct) {
    $('#barFill').style.width = Math.max(0, Math.min(100, pct)) + '%';
    $('#bar').setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  audio.addEventListener('playing', function () { errRetry = null; playerMsg(''); var b = $('#playBtn'); if (b) b.classList.remove('is-loading'); });
  audio.addEventListener('play', function () { setPlaying(true); });
  audio.addEventListener('pause', function () { setPlaying(false); });
  audio.addEventListener('timeupdate', function () {
    if (!audio.duration) return;
    setBar((audio.currentTime / audio.duration) * 100);
  });
  audio.addEventListener('ended', function () {
    if (state.idx < state.queue.length - 1) select(state.idx + 1, true);
    else setPlaying(false);
  });
  /* A lost connection, or a service worker swapping under the page, leaves the element dead:
     it stays in the error state for that source until it is reloaded. Retry the same verse once,
     silently, and only then leave it to the person. */
  var errRetry = null;
  audio.addEventListener('error', function () {
    setPlaying(false); var b = $('#playBtn'); if (b) b.classList.remove('is-loading');
    var src = audio.currentSrc || audio.src;
    if (src && errRetry !== src) {
      errRetry = src;
      var was = state.playing;
      audio.load();
      if (was) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
      return;
    }
    /* silent failure is the worst state on a phone: say what happened and what to do.
       The line stays under the verse title until playback works or another verse is chosen. */
    if (src) playerMsg(state.lang === 'ar'
      ? '\u062a\u0639\u0630\u0651\u0631 \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u062a\u0644\u0627\u0648\u0629. \u062a\u062d\u0642\u0651\u0642 \u0645\u0646 \u0627\u0644\u0627\u062a\u0635\u0627\u0644\u060c \u0623\u0648 \u0646\u0632\u0651\u0644 \u0627\u0644\u0633\u0648\u0631\u0629 \u0644\u0644\u0627\u0633\u062a\u0645\u0627\u0639 \u0628\u0644\u0627 \u0625\u0646\u062a\u0631\u0646\u062a.'
      : 'Could not play the recitation. Check your connection, or download this surah for offline listening.');
  });

  /* ---------- events ---------- */
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'qSearch') runSearch(e.target.value);
    if (e.target && e.target.id === 'hSearch') runUnified(e.target.value);
  });

  document.addEventListener('click', function (e) {
    var go = e.target.closest('[data-go]');
    if (go) { location.hash = go.getAttribute('data-go'); return; }

    var pl = e.target.closest('.js-play');
    if (pl) {
      var i = +pl.getAttribute('data-i');
      if (i === state.idx && state.playing) { audio.pause(); }
      else if (i === state.idx) { play(); }
      else select(i, true);
      return;
    }
    if (e.target.closest('#playAll')) { select(0, true); return; }
    if (e.target.closest('#playBtn')) {
      if (state.playing) audio.pause();
      else if (!audio.currentSrc) select(Math.max(0, state.idx), true);
      else play();
      return;
    }
    if (e.target.closest('#nextBtn')) { select(state.idx + 1, true); return; }
    if (e.target.closest('#prevBtn')) { select(state.idx - 1, true); return; }

    var tf = e.target.closest('.js-taf');
    if (tf) {
      var card = tf.closest('.ayah');
      var panel = $('.panel.tafsir', card);
      var open = panel.hasAttribute('hidden');
      if (open) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      tf.setAttribute('aria-expanded', String(open));
      return;
    }
    var tr = e.target.closest('.js-tr');
    if (tr) {
      var card2 = tr.closest('.ayah');
      var p2 = $('.panel.trans', card2);
      var open2 = p2.hasAttribute('hidden');
      if (open2) p2.removeAttribute('hidden'); else p2.setAttribute('hidden', '');
      tr.setAttribute('aria-expanded', String(open2));
      return;
    }
    var qt = e.target.closest('[data-qtab]');
    if (qt) { state.qtab = qt.getAttribute('data-qtab'); renderQuranIndex(); return; }
    if (e.target.closest('#khBegin')) {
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
    if (e.target.closest('#khExtend')) {
      var ste = khState();
      if (ste) {
        state.kh.extra = (state.kh.extra || 0) + Math.ceil(ste.remaining / ste.cap);
        delete state.kh.cappedAck;
        khSave();
        renderKhatma();
      }
      return;
    }
    if (e.target.closest('#khKeep')) {
      state.kh.cappedAck = true;
      khSave();
      renderKhatma();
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
      delete state.kh.extra;
      delete state.kh.cappedAck;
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
    var ins = e.target.closest('.js-install');
    if (ins) {
      e.preventDefault(); e.stopPropagation();
      var bip = window.__nurBip;
      if (bip) { bip.prompt(); if (bip.userChoice) bip.userChoice.then(function () { window.__nurBip = null; }); }
      else flash(state.lang === 'ar' ? 'اتبع خطوات المتصفح أعلاه' : 'Follow the browser steps above');
      return;
    }
    var sl = e.target.closest('.js-sharelink');
    if (sl) {
      e.preventDefault(); e.stopPropagation();
      shareLink(sl.getAttribute('data-path'), sl.getAttribute('data-title') || document.title);
      return;
    }
    var sh = e.target.closest('.js-share');
    if (sh) {
      e.preventDefault();
      e.stopPropagation();
      var sk = +sh.getAttribute('data-fk'), sa = +sh.getAttribute('data-fa');
      var shost = sh.closest('.q-ayah') || sh.closest('.ayah');
      var stel = shost ? (shost.querySelector('.q-txt') || shost.querySelector('.ayah-text')) : null;
      var stxt = stel ? (stel.firstChild && stel.firstChild.nodeType === 3 ? stel.firstChild.textContent : stel.textContent) : '';
      if (stxt) shareVerse(sk, sa, stxt, sh.getAttribute('data-fref') || '');
      return;
    }
    var fv = e.target.closest('.js-fav');
    if (fv) {
      e.preventDefault();
      e.stopPropagation();
      var fk = +fv.getAttribute('data-fk'), fa = +fv.getAttribute('data-fa');
      var host = fv.closest('.q-ayah') || fv.closest('.ayah') || fv.closest('.fav-item');
      var tel = host ? (host.querySelector('.q-txt') || host.querySelector('.ayah-text') || host.querySelector('.fav-txt')) : null;
      var ftxt = tel ? (tel.firstChild && tel.firstChild.nodeType === 3 ? tel.firstChild.textContent : tel.textContent) : '';
      if (!favHas(fk, fa) && !ftxt) return;
      favToggle(fk, fa, ftxt, fv.getAttribute('data-fref') || '');
      return;
    }
    var ay = e.target.closest('.q-ayah');
    if (ay) {
      var i = +ay.getAttribute('data-qi');
      select(i, true);
      var cur = qlast();
      if (cur && state.story && /^q-/.test(state.story.id)) setQlast(+state.story.id.slice(2), state.queue[i].a);
      return;
    }
    if (e.target.closest('#qTrans')) { state.qtrans = !state.qtrans; renderSurah(+state.story.id.slice(2), state.queue[state.idx] ? state.queue[state.idx].a : 1); return; }
    if (e.target.closest('#qHifz')) {
      state.hifz = !state.hifz;
      document.body.classList.toggle('hifz-on', !!state.hifz);
      var _hb = document.getElementById('qHifz');
      if (_hb) _hb.textContent = state.hifz ? (state.lang === 'ar' ? 'إخفاء الحفظ' : 'Hide memorising') : (state.lang === 'ar' ? 'حفظ' : 'Memorise');
      return;
    }
    if (e.target.closest('#qJumpGo')) {
      var jv = parseInt((document.getElementById('qJump') || {}).value, 10);
      if (jv && state.story && /^q-/.test(state.story.id)) renderSurah(+state.story.id.slice(2), jv);
      return;
    }
    var hk = e.target.closest('[data-hcat]');
    if (hk) { state.hcat = hk.getAttribute('data-hcat'); renderHome(); return; }
    var hc = e.target.closest('[data-hcol]');
    if (hc) { state.hcol = hc.getAttribute('data-hcol'); renderHadith(); return; }
    if (e.target.closest('#recBtn')) { openReciters(); return; }
    var ri = e.target.closest('.rec-item');
    if (ri) {
      ls('mk-reciter', ri.getAttribute('data-dir'));
      var dl = document.getElementById('recDlg'); if (dl) dl.close();
      var nm = document.querySelector('.rec-name'); if (nm) nm.textContent = reciterName();
      if (state.story && state.queue.length) select(state.idx, state.playing);
      /* saved audio belongs to a reciter, so the download card must re-check after a switch */
      if (window.NUR_OFF) window.NUR_OFF.refresh();
      return;
    }
    if (e.target.closest('#langBtn')) { setLang(state.lang === 'ar' ? 'en' : 'ar'); return; }
    if (e.target.closest('#themeBtn')) { cycleTheme(); return; }
    if (e.target.closest('#setBtn')) { location.hash = '#/set'; return; }
    var pk = e.target.closest('[data-pick]');
    if (pk) {
      var kind = pk.getAttribute('data-pick'), val = pk.getAttribute('data-val');
      if (kind === 'theme') setThemePick(val);
      else if (kind === 'fs') setFsPick(val);
      else if (kind === 'scheme') setSchemePick(val);
      else if (kind === 'rot') setRotPick();
      else if (kind === 'shape') setShapePick(val);
      return;
    }
    if (e.target.closest('#fsBtn')) { cycleFs(); return; }
  });

  // seek on bar
  (function () {
    var bar = $('#bar'), dragging = false;
    function seekTo(clientX) {
      var r = bar.getBoundingClientRect();
      var pct = (clientX - r.left) / r.width;
      if (document.documentElement.dir === 'rtl') pct = 1 - pct;
      pct = Math.max(0, Math.min(1, pct));
      if (audio.duration) { audio.currentTime = pct * audio.duration; setBar(pct * 100); }
    }
    bar.addEventListener('pointerdown', function (e) { dragging = true; bar.setPointerCapture(e.pointerId); seekTo(e.clientX); });
    bar.addEventListener('pointermove', function (e) { if (dragging) seekTo(e.clientX); });
    bar.addEventListener('pointerup', function () { dragging = false; });
  })();

  /* the player's own labels are Arabic in index.html; a screen reader in English must not read them */
  function playerLang() {
    var ar = state.lang !== 'en';
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.setAttribute('aria-label', txt); };
    set('prevBtn', ar ? '\u0627\u0644\u0622\u064a\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u0629' : 'Previous verse');
    set('nextBtn', ar ? '\u0627\u0644\u0622\u064a\u0629 \u0627\u0644\u062a\u0627\u0644\u064a\u0629' : 'Next verse');
    set('bar', ar ? '\u0645\u0648\u0636\u0639 \u0627\u0644\u062a\u0634\u063a\u064a\u0644' : 'Playback position');
  }

  /* the update banner and the icon buttons live in index.html with Arabic text, so an English
     reader heard Arabic from a screen reader. Every one of them is set from T on each language
     change and at boot. */
  function chromeLang() {
    var t = T[state.lang] || T.ar;
    function setText(id, v) { var e = document.getElementById(id); if (e) e.textContent = v; }
    function setAria(id, v) { var e = document.getElementById(id); if (e) e.setAttribute('aria-label', v); }
    setText('updTxt', t.updReady); setText('updBtn', t.updBtn);
    setAria('updX', t.close); setAria('setBtn', t.settings); setAria('themeBtn', t.themeBtn);
    setAria('playBtn', t.play); setAria('prevBtn', t.prevAyah); setAria('nextBtn', t.nextAyah);
    setAria('bar', t.position);
  }

  function setLang(l) {
    state.lang = l;
    if (window.MK_HIFZ) window.MK_HIFZ.setLang(l);
    ls('mk-lang', l);
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
    $('#langBtn').textContent = T[l].langBtn;
    chromeLang();
    playerLang();
    var rd = document.getElementById('recDlg'); if (rd) rd.remove(); /* rebuilt in the new language on next open */
    /* re-render the screen we are on, in the new language. route() resolves the
       story through ensureStory: the index entry carries no scenes, so handing it
       straight to renderStory threw and the page stayed in the old language. */
    route();
  }

  /* keep the mark and the splash on the theme's own asset */
  (function watchTheme() {
    function apply() {
      var dark = document.documentElement.dataset.theme === 'dark';
      var m = document.querySelector('.brand .mark');
      if (m) m.src = dark ? 'icons/favicon-dark.svg' : 'icons/favicon.svg';
      var sp = document.querySelector('.splash-mark');
      if (sp) sp.src = dark ? 'icons/icon-192-dark.png' : 'icons/icon-192.png';
    }
    apply();
    document.addEventListener('DOMContentLoaded', apply);
    try { new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) {}
    try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); } catch (e) {}
  })();

  function cycleTheme() {
    var order = ['auto', 'light', 'dark'];
    var cur = ls('mk-theme') || 'auto';
    var next = order[(order.indexOf(cur) + 1) % order.length];
    ls('mk-theme', next);
    var dark = next === 'dark' || (next === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }

  /* ---------- settings + look picker ---------- */
  function setThemePick(v) {
    ls('mk-theme', v);
    var dark = v === 'dark' || (v === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    renderSettings();
  }
  function setFsPick(v) { ls('mk-fs', v); applyFs(v); renderSettings(); }
  var LOOK = window.NUR_LOOK || { def: '10', schemes: ['10'] }, LOOK_DEF = LOOK.def;
  /* ---- colour rotation (light theme only). Default on; one switch in the picker; picking a colour pauses it. ----
     ROT_MS: how often the next colour is chosen. FADE_MS: how long the variables take to cross-fade (the @property rules in app.css). */
  var ROT_MS = 14000, FADE_MS = 7000, rotFade = null;
  function reduceMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function schemeFromUrl() { try { return !!new URLSearchParams(location.search).get('scheme'); } catch (e) { return false; } }
  function rotOn() { return (ls('nur-rotate') || '1') === '1' && !schemeFromUrl(); }
  function baseScheme() { var s = ls('nur-scheme'); return LOOK.schemes.indexOf(s) >= 0 ? s : LOOK_DEF; }
  function rotTick() {
    var d = document.documentElement;
    if (d.dataset.theme !== 'light' || reduceMotion() || !rotOn()) {
      /* dark is a fixed look, and a paused rotation stays on the picked colour */
      if (d.dataset.scheme !== baseScheme() && !schemeFromUrl() && (d.dataset.theme !== 'light' || reduceMotion())) { d.classList.remove('nur-rot'); d.dataset.scheme = baseScheme(); }
      return;
    }
    if (document.hidden) return;
    var i = LOOK.schemes.indexOf(String(d.dataset.scheme));
    d.classList.add('nur-rot');
    d.dataset.scheme = LOOK.schemes[(i + 1) % LOOK.schemes.length];
    clearTimeout(rotFade);
    rotFade = setTimeout(function () { d.classList.remove('nur-rot'); }, FADE_MS + 300);
    paintLook();
  }
  setInterval(rotTick, ROT_MS);
  function setRotPick() {
    var d = document.documentElement;
    if (rotOn()) { ls('nur-rotate', '0'); ls('nur-scheme', String(d.dataset.scheme)); }
    else { ls('nur-rotate', '1'); setTimeout(rotTick, 600); }
    paintLook();
  }
  function setSchemePick(n) { ls('nur-scheme', String(n)); ls('nur-rotate', '0'); document.documentElement.classList.remove('nur-rot'); document.documentElement.dataset.scheme = String(n); paintLook(); }
  function setShapePick(n) { ls('nur-shape', String(n)); document.documentElement.dataset.shape = String(n); paintLook(); }

  function paintLook() {
    var sc = String(document.documentElement.dataset.scheme || ls('nur-scheme') || LOOK_DEF);
    var sh = String(document.documentElement.dataset.shape || ls('nur-shape') || '4');
    var ar = state.lang === 'ar';
    var mark = function (sel, val) {
      var bs = document.querySelectorAll(sel), i;
      for (i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(bs[i].getAttribute('data-val') === val));
    };
    mark('#lookScheme .num', sc);
    mark('#lookShape .num', sh);
    var rb = document.getElementById('lookRot'); if (rb) rb.setAttribute('aria-pressed', String(rotOn()));
    var now = document.getElementById('lookNow');
    if (now) now.textContent = ar ? num(sc) + ' · ' + num(sh) : sc + ' · ' + sh;
  }

  /* Prophet-reference debt, written into data/refdebt.js by check_prophet_refs.js on every
     deploy: the number a reader sees here is the number the gate measured, never a typed one. */
  function refDebtLine(ar) {
    var d = (window.NUR_REFDEBT || {}).debt;
    if (typeof d !== 'number') return '';
    var txt = d === 0
      ? (ar ? 'مراجع الأنبياء: لا شيء متأخر' : 'Prophet references: none outstanding')
      : (ar ? 'مراجع الأنبياء: ' + num(d) + ' آية لم تُدرج بعد'
            : 'Prophet references: ' + d + (d === 1 ? ' verse' : ' verses') + ' still to be added');
    return '<p class="foot" id="refLine" style="padding:8px 2px 0;opacity:.7">' + txt + '</p>';
  }

  function renderSettings() {
    var ar = state.lang === 'ar';
    var th = ls('mk-theme') || 'auto';
    var sc = String(document.documentElement.dataset.scheme || ls('nur-scheme') || LOOK_DEF);
    var sh = String(document.documentElement.dataset.shape || ls('nur-shape') || '4');
    var FS_N = FS_NAME[ar ? 'ar' : 'en'];
    var seg = function (kind, label, cur, items) {
      var out = '<div class="set-row"><span class="set-lbl">' + label + '</span>', i;
      for (i = 0; i < items.length; i++) {
        out += '<button class="mini-btn" type="button" data-pick="' + kind + '" data-val="' + items[i][0] +
          '" aria-pressed="' + String(cur === items[i][0]) + '">' + items[i][1] + '</button>';
      }
      return out + '</div>';
    };
    var html = '<button class="back" type="button" data-go="#/">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' + t('back') + '</button>' +
      '<div class="list-head"><h2>' + (ar ? 'الإعدادات' : 'Settings') + '</h2></div>' +
      seg('theme', (ar ? 'المظهر' : 'Appearance'), th,
        [['auto', ar ? 'تلقائي' : 'Auto'], ['light', ar ? 'نهاري' : 'Light'], ['dark', ar ? 'ليلي' : 'Dark']]) +
      seg('fs', (ar ? 'حجم النص' : 'Text size'), fsNow(),
        [['s', FS_N.s], ['m', FS_N.m], ['l', FS_N.l]]) +
      '<button class="set-card" type="button" data-go="#/look">' +
      '<span class="hb-txt"><span class="hb-lbl">' + (ar ? 'اللون والشكل' : 'Colour and shape') + '</span>' +
      '<span class="hb-sub">' + (ar ? 'اللون ' + num(sc) + ' · الشكل ' + num(sh)
                                    : 'Colour ' + sc + ' · shape ' + sh) + '</span></span>' +
      '<span class="hb-go">›</span></button>' +
      (window.NUR_OFF ? '<div class="set-row off-sum" id="offSum"><span class="set-lbl">' + (ar ? 'الصوت المحفوظ' : 'Saved audio') +
        '</span><span class="off-sum-val" id="offSumVal">' + (ar ? '…' : '…') + '</span>' +
        '<button class="mini-btn" type="button" id="offClear" hidden>' + (ar ? 'حذف الكل' : 'Remove all') + '</button></div>' : '') +
      installCard(ar) +
      '<p class="foot" style="padding:12px 2px 0">' + (ar
        ? 'اللغة من زر «EN» في الأعلى. ما تختاره هنا يُحفظ على هذا الجهاز في الحال.'
        : 'The language lives on the EN button at the top. What you pick here is saved on this device at once.') + '</p>' +
      '<p class="foot" style="padding:8px 2px 0">' + offlinePromise(ar) + '</p>' +
      '<p class="foot" style="padding:8px 2px 0">' + creditHTML() + ' · ' + reciterName() + '</p>' +
      '<p class="foot" id="buildLine" style="padding:8px 2px 0;opacity:.7">' +
      (ar ? 'النسخة ' : 'Version ') + BUILD + '</p>' +
      refDebtLine(ar);
    $('#main').innerHTML = html;
    if (window.NUR_OFF) {
      var val = document.getElementById('offSumVal'), clr = document.getElementById('offClear');
      window.NUR_OFF.summary().then(function (s) {
        if (!val) return;
        if (!s.files) { val.textContent = ar ? 'لا شيء بعد' : 'Nothing yet'; if (clr) clr.hidden = true; return; }
        val.textContent = num(s.files) + (ar ? ' آية · ' : ' verses · ') + window.NUR_OFF.mb(s.bytes);
        if (clr) clr.hidden = false;
      });
      if (clr) clr.addEventListener('click', function () {
        clr.disabled = true;
        window.NUR_OFF.clearAll().then(function () {
          clr.hidden = true; clr.disabled = false;
          if (val) val.textContent = ar ? 'لا شيء بعد' : 'Nothing yet';
          flash(ar ? 'حُذف الصوت المحفوظ' : 'Saved audio removed');
        });
      });
    }
    document.title = (ar ? 'الإعدادات' : 'Settings') + ' — نور';
  }

  function renderLook() {
    var ar = state.lang === 'ar', i;
    var html = '<button class="back" type="button" data-go="#/set">' +
      '<svg class="ic ic-sm ic-flip" aria-hidden="true"><use href="#i-prev"/></svg>' + t('back') + '</button>' +
      '<div class="list-head"><h2>' + (ar ? 'اللون والشكل' : 'Colour and shape') + '</h2><span id="lookNow"></span></div>' +
      '<p class="foot" style="padding:4px 2px 0">' + (ar
        ? 'اضغط رقمًا فيتغيّر التطبيق كله في الحال، ويبقى اختيارك على هذا الجهاز.'
        : 'Tap a number and the whole app changes at once; your choice stays on this device.') + '</p>' +
      '<div class="set-row" style="margin-top:14px"><span class="set-lbl">' + (ar ? 'اللون' : 'Colour') +
      '</span></div><div class="look-nums" id="lookScheme">';
    for (var si = 0; si < LOOK.schemes.length; si++) { i = +LOOK.schemes[si]; html += '<button class="num" type="button" data-pick="scheme" data-val="' + i + '">' + num(i) + '</button>'; }
    html += '<button class="num rot" type="button" id="lookRot" data-pick="rot" data-val="toggle" aria-pressed="false">' + (ar ? 'تدوير' : 'Rotate') + '</button>';
    html += '</div><div class="set-row" style="margin-top:16px"><span class="set-lbl">' + (ar ? 'الشكل' : 'Shape') +
      '</span></div><div class="look-nums" id="lookShape">';
    for (i = 1; i <= 10; i++) html += '<button class="num" type="button" data-pick="shape" data-val="' + i + '">' + num(i) + '</button>';
    html += '</div>';
    $('#main').innerHTML = html;
    paintLook();
    document.title = (ar ? 'اللون والشكل' : 'Colour and shape') + ' — نور';
  }

  /* ---------- router ---------- */
  function currentRoute() {
    var h = location.hash.replace(/^#\/?/, '');
    if (!h) return { story: null };
    var parts = h.split('/');
    if (parts[0] === 'q') return { q: parts[1] ? +parts[1] : null, qa: parts[2] ? +parts[2] : 0, story: null };
    if (parts[0] === 'hadith') return { hadith: true, hadithAll: parts[1] === 'all', story: null };
    if (parts[0] !== 's' || !parts[1]) return { story: null };
    var st = state.data.stories.filter(function (s) { return s.id === parts[1]; })[0];
    return { story: st || null, i: parts[2] ? +parts[2] : 0 };
  }

  function storyIndex(id) {
    for (var i = 0; i < state.data.stories.length; i++) if (state.data.stories[i].id === id) return i;
    return 0;
  }

  function ensureStory(id, cb) {
    window.MK_STORY = window.MK_STORY || {};
    if (window.MK_STORY[id]) { cb(window.MK_STORY[id]); return; }
    var el = document.createElement('script');
    el.src = 'data/s-' + id + '.js?v=3';
    el.onload = function () { cb(window.MK_STORY[id] || null); };
    el.onerror = function () { cb(null); };
    document.head.appendChild(el);
  }

  function route() {
    var r = currentRoute();
    if (r.story) {
      var want = r.i;
      ensureStory(r.story.id, function (full) {
        if (full) renderStory(full, want);
        else {
          $('#main').innerHTML = '<p style="padding:40px 0;text-align:center;color:var(--muted)">' +
            (state.lang === 'ar' ? 'تعذّر تحميل هذه القصة.' : 'Could not load this story.') + '</p>';
        }
      });
    } else if (r.q !== undefined && r.q !== null) { state.story = null; ensureSurah(r.q, r.qa); }
    else if (r.q === null && /^#\/q/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); ensureQuran(renderQuranIndex); }
    else if (r.hadith && r.hadithAll) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player');
      if (window.NUR_HADITH_ALL) { window.NUR_HADITH_ALL.load(); return; }
      /* first paint of the progress state happens here, before the screen script arrives */
      $('#main').innerHTML = '<div class="list-head"><h2>كل الأحاديث</h2><span>٣٦٬٣٩٠</span></div>' +
        '<div class="h-intro" style="padding:10px 0 6px">جارٍ تحميل الأحاديث…</div>' +
        '<div style="height:6px;border-radius:99px;background:var(--line-2);overflow:hidden;margin:6px 0 8px">' +
        '<div style="height:100%;width:6%;background:var(--accent)"></div></div>' +
        '<div class="foot" style="font-size:12.5px">العدد الكامل ٣٦٬٣٩٠ حديثًا من سبعة كتب.</div>';
      var _hs = document.createElement('script'); _hs.src = 'hadith-all.js?v=6';
      _hs.onload = function () { if (window.NUR_HADITH_ALL) window.NUR_HADITH_ALL.load(); };
      _hs.onerror = function () { $('#main').innerHTML = '<p class="h-intro" style="padding:30px 0">تعذّر تحميل الأحاديث.</p>'; };
      document.head.appendChild(_hs); }
    else if (r.hadith) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); ensureHadith(); }
    else if (/^#\/ramadan/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); if (window.MK_RAMADANUI) window.MK_RAMADANUI.render(); }
    else if (/^#\/khatma/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderKhatma(); }
    else if (/^#\/favs/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderFavs(); }
    else if (/^#\/adhkar/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); if (window.MK_ADHKARUI) window.MK_ADHKARUI.render(); }
    else if (/^#\/mushaf/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); if (window.MK_MUSHAFUI) window.MK_MUSHAFUI.render(); }
    else if (/^#\/prayer/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); if (window.MK_PRAYERUI) window.MK_PRAYERUI.render(); }
    else if (/^#\/hifz/.test(location.hash)) {
      state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player');
      if (window.MK_HIFZ) {
        window.MK_HIFZ.setLang(state.lang);
        ensureQuran(function () {
          $('#main').innerHTML = window.MK_HIFZ.reviewHTML();
          window.MK_HIFZ.bind($('#main'));
        });
      }
    }
    else if (/^#\/set/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderSettings(); }
    else if (/^#\/look/.test(location.hash)) { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderLook(); }
    else { state.story = null; $('#player').hidden = true; document.body.classList.remove('has-player'); renderHome(); }
    window.scrollTo(0, 0);
  }

  /* ---------- boot ---------- */
  state.lang = (document.documentElement.lang === 'en') ? 'en' : 'ar';
  $('#langBtn').textContent = T[state.lang].langBtn;
  chromeLang();
  playerLang();

  function dismissSplash() {
    var el = document.getElementById('splash');
    if (!el) return;
    /* the mark fades to zero first, then the app appears: the two are never both visible */
    setTimeout(function () {
      var mk = el.querySelector('.splash-mark');
      if (mk) mk.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    }, 780);
  }

  if (!window.MK_INDEX) {
    dismissSplash();
    $('#main').innerHTML = '<p style="padding:40px 0;text-align:center;color:var(--muted)">' +
      (state.lang === 'ar' ? 'تعذّر تحميل المحتوى. جرّب تحديث الصفحة.' : 'Could not load the content. Try reloading.') + '</p>';
  } else {
    state.data = window.MK_INDEX;
    state.stories = window.MK_INDEX.stories;
    window.addEventListener('hashchange', route);
    route();
    dismissSplash();
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        function offer(worker) {
          if (!worker || !navigator.serviceWorker.controller) return;
          var bar = document.getElementById('upd');
          if (!bar) return;
          bar.hidden = false;
          var btn = document.getElementById('updBtn');
          btn.onclick = function () {
            worker.postMessage({ type: 'skip' });
            setTimeout(function () { location.reload(); }, 250);
          };
          document.getElementById('updX').onclick = function () { bar.hidden = true; };
        }
        reg.addEventListener('updatefound', function () { offer(reg.installing); });
        if (reg.waiting) offer(reg.waiting);
        setInterval(function () { reg.update().catch(function () { }); }, 60 * 60 * 1000);
      }).catch(function () { });
    });
  }
})();

/* The bottom player is fixed, so every scrolling surface has to clear its real height.
   Measured, never assumed: a constant goes stale the moment the player gains a line. */
(function () {
  var root = document.documentElement;
  function measure() {
    var p = document.getElementById('player');
    if (!p || p.hidden) { root.style.removeProperty('--player-h'); return; }
    var h = Math.ceil(p.getBoundingClientRect().height);
    if (h > 0 && root.style.getPropertyValue('--player-h') !== h + 'px') {
      root.style.setProperty('--player-h', h + 'px');
    }
  }
  window.NUR_MEASURE_PLAYER = measure;
  var ro = window.ResizeObserver ? new ResizeObserver(measure) : null;
  function attach() {
    var p = document.getElementById('player');
    if (p && ro && !p.__nurRo) { p.__nurRo = 1; ro.observe(p); }
    measure();
  }
  window.addEventListener('resize', measure);
  window.addEventListener('orientationchange', measure);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
  if (window.MutationObserver) new MutationObserver(attach).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setTimeout(measure, 400);
})();
