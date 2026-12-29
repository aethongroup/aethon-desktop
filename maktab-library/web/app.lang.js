(function () {
  var AR = '٠١٢٣٤٥٦٧٨٩';
  /* الأرقام تتبع الواجهة: عربي-هندي في العربي، لاتيني في الإنجليزي. */
  function ar(x) { return lang === 'en' ? String(x) : String(x).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  /* A code block whose first strong character is Arabic scrolls the other way: its continuation is to
   the LEFT, so a fade on the right hides the beginning of the line rather than its end. Measured
   2026-12-25 on the phone: «// السطر اللي مش نص...» faded at the right, where an Arabic line starts. */
/* Alignment is per line: a statement stays at the left margin where a reader's eye goes for it, and an
   Arabic comment line keeps its own direction and sits right. The fade stays per block, because a pre has
   one scroll box - so it follows the line that actually overflows, which is the widest one. */
function codeBlock(text) {
  var lines = String(text == null ? '' : text).split('\n');
  var widest = 0, widestRtl = false;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i].length > widest) { widest = lines[i].length; widestRtl = rtlFirst(lines[i]); }
  }
  var out = '';
  for (var j = 0; j < lines.length; j++) {
    out += rtlFirst(lines[j])
      ? '<span class="ln" dir="rtl">' + esc(lines[j]) + '</span>'
      : '<span class="ln">' + esc(lines[j]) + '</span>';
  }
  return '<pre class="code"' + (widestRtl ? ' data-dir="rtl"' : '') + '>' + out + '</pre>';
}
function rtlFirst(text) {
  var m = String(text || '').match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]|[A-Za-z]/);
  return !!m && /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(m[0]);
}
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function txt(b) {
    if (b.x) return b.x;
    if (b.items) return b.items.join(' ');
    return '';
  }
  var BOOKS = (window.LIB && window.LIB.books) || [];
  var PLAN = (window.LIB && window.LIB.plan) || [];
  var byId = {}; BOOKS.forEach(function (b) { byId[b.id] = b; });

  var theme = localStorage.getItem('lib-theme') || 'day';
  var q = new URLSearchParams(location.search);
  if (q.get('t')) theme = q.get('t');
  document.documentElement.setAttribute('data-theme', theme);

  var lastBook = localStorage.getItem('lib-last') || (BOOKS[0] && BOOKS[0].id);

  /* ---------- اللغة: العربية هي الأصل، والإنجليزي واجهة فوق كتب عربية ----------
     الاختيار بيتقرأ من التخزين قبل أول رندر، زي الثيم بالظبط، فالصفحة بتفتح على اللي اختاره آخر مرة.
     المحتوى (نصوص الكتب) عربي، فالإنجليزي هنا واجهة بس - والصفحة بتقول كده صريح تحت العنوان. */
  var LANG_KEY = 'lib-lang';
  var lang = (function () {
    try { var v = localStorage.getItem(LANG_KEY); return v === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; }
  })();
  var EN = {
    'المكتبة': 'Library',
    'الفهرس': 'Contents',
    'بحث': 'Search',
    'الإعدادات': 'Settings',
    'ليلي': 'Night',
    'نهاري': 'Day',
    'زجاج': 'Glass',
    'مجلة': 'Magazine',
    'مصباح': 'Lamp',
    'تلقائي': 'Automatic',
    'الافتراضي': 'Default',
    'مظهر البرنامج': 'App look',
    'مظهر الكتاب': 'Book look',
    'كل كتاب بمظهره': 'Each book keeps its own look',
    'أزرق شفاف، للواجهات والكود': 'Translucent blue, for interfaces and code',
    'أسود وأحمر، للأغلفة والتصميم': 'Black and red, for covers and design',
    'ورقي دافي، للقراية والمراجع': 'Warm paper, for reading and reference',
    'بنفس شكل البرنامج، من غير مادة': 'Like the app itself, with no material',
    'زي المكتبة': 'Like the library',
    'كتاب': 'Book',
    'تمارين': 'Exercises',
    'الإجابة': 'Answer',
    'اللي اتعلّمته': 'What you learned',
    'دوّر في الكتب': 'Search the books',
    'اكتب كلمتين على الأقل.': 'Type at least two characters.',
    'مفيش نتائج.': 'No results.',
    'مفيش كتب.': 'No books.',
    'المظهر': 'Look',
    'اقرأ الفصل الأول': 'Read the first chapter',
    'كل الفصول ←': 'All chapters →',
    'فصل': 'chapters',
    'كلمة': 'words',
    'دقيقة': 'min',
    'مواضع': 'places',
    'الخطة في المكتبة دي ': 'This library plans ',
    'التطبيق على الموبايل': 'The app on a phone',
    'التطبيق على الكمبيوتر': 'The app on a computer',
    'نسخة': 'version',
    'التطبيق على الكمبيوتر · نسخة ': 'The app on a computer · version ',
    'نسخة الأندرويد لسه مش جاهزة': 'The Android build is not ready yet',
    'نزّل المكتبة واقرأ من غير نت': 'Download the library and read offline',
    'ويندوز ولينكس في النسخة دي. الملفات من صفحة الإصدار نفسها، والحجم مكتوب على كل زرار.':
      'Windows and Linux in this version. The files come from the release page itself, and each button carries its size.',
    'اختيارك بيتحفظ في الجهاز، وبيفضل معاك لما تفتح المكتبة تاني.':
      'Your choice is saved on this device and stays with you the next time you open the library.'
  };
  function T(s) { return lang === 'en' ? (EN[s] || s) : s; }
  function titleOf(b) { return (lang === 'en' && b && b.en) ? b.en : (b && b.title) || ''; }
  function applyLang() {
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl');
  }
  /* الترجمة بتمشي على عقد النص اللي نصّها بالظبط مفتاح في الجدول - مش بحث واستبدال جوه النص -
     فكتاب فيه كلمة "بحث" في جملة مش بيتمسّ. وبتتخطى pre و code لأن اللي جواهم كود بيتعرض زي ما هو. */
  function translateDom() {
    if (lang !== 'en') return;
    var root = document.getElementById('root');
    if (!root) return;
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while ((n = walk.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var p = node.parentNode;
      if (!p || /^(PRE|CODE|SCRIPT|STYLE)$/.test(p.nodeName)) return;
      var t = node.nodeValue, key = t.trim();
      if (key && EN[key]) node.nodeValue = t.replace(key, EN[key]);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[placeholder],[aria-label],[title]'), function (el) {
      ['placeholder', 'aria-label', 'title'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && EN[v.trim()]) el.setAttribute(a, EN[v.trim()]);
      });
    });
  }
  function setLang(v) {
    lang = v === 'en' ? 'en' : 'ar';
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    applyLang();
    render();
  }
  applyLang();

  /* ---------- المظهر: مادة لكل كتاب، واختيار واحد بيغيّر الكل ----------
     الاختيار بيتقرأ من التخزين قبل أي رندر، فمفيش مسار تشغيل بيرجّعه لأوله: الصفحة بتفتح على اللي
     اختاره آخر مرة. والمادة نفسها جاية مع الكتاب من البيانات (material) بالهوية، فكتاب جديد مش
     بياخد مظهر كتاب تاني. */
  var LOOK_KEY = 'lib-look', PICK_KEY = 'lib-mat';
  // الافتراضي زجاج (6) لكل كتاب: مفيش تخزين يعني 6، مش "auto".
  var look = (function () {
    try { var v = localStorage.getItem(LOOK_KEY) || '6'; return /^(6|7|8|room|auto)$/.test(v) ? v : '6'; }
    catch (e) { return '6'; }
  })();
  // اختيار القارئ لكل كتاب، بالهوية: { "15": "7" }. اللي مش موجود بيتبع الإعدادات.
  var picks = (function () {
    try { var raw = localStorage.getItem(PICK_KEY); var o = raw ? JSON.parse(raw) : {}; return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  })();
  function savePicks() { try { localStorage.setItem(PICK_KEY, JSON.stringify(picks)); } catch (e) {} }
  var MAT_NAME = { '6': 'زجاج', '7': 'مجلة', '8': 'مصباح' };
  // الترتيب: اختيار الكتاب، بعده الإعدادات، ولو الإعدادات "auto" يبقى اللي في ملف الكتاب، ولو مفيش، زجاج.
  function bookMat(id) {
    var p = picks[String(id)];
    if (p === '6' || p === '7' || p === '8' || p === 'room') return p;
    if (look !== 'auto') return look;
    var b = byId[id];
    return (b && b.material) ? String(b.material) : '6';
  }
  function setPick(id, v) {
    if (v) picks[String(id)] = v; else delete picks[String(id)];
    savePicks();
  }
  function matOf(b) {
    if (!b) return '';
    return bookMat(b.id);
  }
  function matAttr(b) { var m = matOf(b); return m ? ' data-m="' + m + '"' : ''; }
  function chip(b) { var m = matOf(b); return MAT_NAME[m] ? '<i class="mt">' + MAT_NAME[m] + '</i>' : ''; }
  function applyHtmlMat(id) {
    var m = id ? bookMat(id) : '';
    if (m) document.documentElement.setAttribute('data-m', m);
    else document.documentElement.removeAttribute('data-m');
  }
  function clearHtmlMat() { document.documentElement.removeAttribute('data-m'); }
  function setLook(v) {
    look = v;
    try { localStorage.setItem(LOOK_KEY, v); } catch (e) {}
    applyHtmlMat(null);
    render();
  }

  function words(b) {
    var n = 0;
    b.chapters.forEach(function (c) {
      c.sections.forEach(function (s) {
        s.blocks.forEach(function (bl) {
          if (bl.t === 'p' || bl.t === 'note' || bl.t === 'list' || bl.t === 'steps') n += txt(bl).split(/\s+/).filter(Boolean).length;
        });
      });
    });
    return n;
  }

  var ICON = {
    shelf: '<svg viewBox="0 0 24 24"><path d="M4.5 4h3v16h-3z"/><path d="M9.5 4h3v16h-3z"/><path d="M14.2 4.9l2.9-.8 4.1 15.4-2.9.8z"/></svg>',
    toc: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    set: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
  };

  function shell(title, action, body, tab) {
    var a = action ? '<button class="a" id="act">' + action + '</button>' : '<span></span>';
    var nav = '<nav>' +
      '<a href="#/" class="' + (tab === 'shelf' ? 'on' : '') + '">' + ICON.shelf + 'المكتبة</a>' +
      '<a href="#/toc/' + lastBook + '" class="' + (tab === 'toc' ? 'on' : '') + '">' + ICON.toc + 'الفهرس</a>' +
      '<a href="#/search" class="' + (tab === 'search' ? 'on' : '') + '">' + ICON.search + 'بحث</a>' +
      '<a href="#/settings" class="' + (tab === 'set' ? 'on' : '') + '">' + ICON.set + 'الإعدادات</a>' +
      '</nav>';
    return '<header><span class="t">' + esc(title) + '</span>' + a + '</header><main>' + body + '</main>' + nav;
  }

  function mount(html, actionHandler) {
    var root = document.getElementById('root');
    root.innerHTML = html;
    translateDom();
    var act = document.getElementById('act');
    if (act && actionHandler) act.addEventListener('click', actionHandler);
  }

  function toggleTheme() {
    theme = theme === 'day' ? 'night' : 'day';
    localStorage.setItem('lib-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    render();
  }

  /* ---------- المكتبة ---------- */
  /* التطبيق على الكمبيوتر: صف واحد بيقول النسخة اللي فيه والملفات اللي تنزلها، وبيقول بصراحة
     اللي مش موجود بدل ما يسيب الزائر يدوّر. لو مفيش بيانات إصدار، الصف مش بيظهر خالص. */
  function mb(bytes) { return (bytes / 1048576).toFixed(0) + ' ميجا'; }
  function dlLink(base, a) {
    return '<a class="btn" style="margin:6px 6px 0 0" href="' + base + '/' + a.name + '" rel="noopener">' +
      esc(a.label) + ' · ' + mb(a.bytes) + '</a>';
  }
  // الموبايل مش بياخد ملف ويندوز: زر .exe على تليفون هو باب مقفول بشكل تاني. التليفون
  // بيقرا الحقيقة بس - نسخة الأندرويد لسه مش جاهزة - والزرار بتاع الكمبيوتر مش بيظهر له خالص.
  function isPhone() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  }
  function downloadCard() {
    var d = window.DL;
    if (!d) return '';
    // رابط التحميل شكله releases/download/<tag>/<file> - مش tag/download. أول ما كتبته غلط كان
    // هيطلع زر بيودّي على 404، وده بالظبط الباب المقفول اللي بنصلحه.
    var base = d.repo + '/releases/download/' + d.tag;
    if (isPhone()) {
      return '<article class="card" style="margin-top:14px">' +
        '<div class="k">التطبيق على الموبايل</div>' +
        '<h1 style="font-size:20px">نسخة الأندرويد لسه مش جاهزة</h1>' +
        '<p>' + esc((d.notes && d.notes.android) || 'لسه مش جاهزة.') + '</p>' +
        '<p class="note-line">النسخة اللي نزلت (' + esc(d.version) + ') للكمبيوتر: ويندوز ولينكس. افتح الصفحة دي من كمبيوتر تنزّلها.</p>' +
        '</article>';
    }
    var links = (d.windows || []).map(function (a) { return dlLink(base, a); }).join('') +
      (d.linux || []).map(function (a) { return dlLink(base, a); }).join('');
    var nots = [];
    if (!d.mac && d.notes && d.notes.mac) nots.push('<p class="note-line">ماك: ' + esc(d.notes.mac) + '</p>');
    return '<article class="card" style="margin-top:14px">' +
      '<div class="k">' + T('التطبيق على الكمبيوتر') + ' · ' + T('نسخة') + ' ' + esc(d.version) + '</div>' +
      '<h1 style="font-size:20px">نزّل المكتبة واقرأ من غير نت</h1>' +
      '<p>ويندوز ولينكس في النسخة دي. الملفات من صفحة الإصدار نفسها، والحجم مكتوب على كل زرار.</p>' +
      '<div class="dl-row">' + links + '</div>' + nots.join('') +
      '</article>';
  }

  function shelf() {
    clearHtmlMat();
    if (!BOOKS.length) { mount(shell('المكتبة', '', '<p class="empty">مفيش كتب.</p>', 'shelf'), toggleTheme); return; }
    var hero = BOOKS[0];
    var others = BOOKS.filter(function (b) { return b.id !== hero.id; });
    var peek = hero.chapters.slice(0, 3).map(function (c) {
      return '<a class="row" href="#/read/' + hero.id + '/' + c.n + '"><span class="n">' + ar(c.n) + '</span>' +
        '<span class="m"><b>' + esc(c.title) + '</b><span>' + ar(c.minutes) + ' ' + T('دقيقة') + '</span></span>' +
        '<span class="c">‹</span></a>';
    }).join('');
    /* الإنجليزي واجهة فوق كتب عربية، والجملة دي أول حاجة على الصفحة عشان تتقرا من غير تمرير،
       وقصيرة عشان تبان كاملة على التليفون. */
    var body = (lang === 'en'
      ? '<p class="note-line" id="lang-note" style="margin:0 0 10px">English interface. The books are in Arabic.</p>'
      : '') +
      '<article class="card hero">' +
      '<div class="k">' + (function (lv) { return lang === 'en' ? '<bdi>' + lv + '</bdi>' : lv; })(hero.level ? esc(hero.level) : T('كتاب')) + ' · ' + ar(hero.chapters.length) + ' ' + T('فصل') + '</div>' +
      '<h1>' + esc(titleOf(hero)) + '</h1>' +
      '<p>' + esc(hero.intro) + '</p>' +
      '<a class="btn" href="#/read/' + hero.id + '/1">اقرأ الفصل الأول</a>' +
      '<div class="rows">' + peek + '</div>' +
      '<p class="note-line" style="margin-top:12px"><a href="#/toc/' + hero.id + '" style="color:var(--accent);font-weight:700">كل الفصول ←</a></p>' +
      '</article>';
    body += downloadCard();
    if (others.length) {
      body += '<div class="rows">' + others.map(function (b) {
        return '<a class="row" href="#/toc/' + b.id + '"><span class="n">' + ar(b.id) + '</span>' +
          '<span class="m"><b>' + esc(titleOf(b)) + '</b><span>' + ar(b.chapters.length) + ' ' + T('فصل') + ' · ' + ar(words(b)) + ' ' + T('كلمة') + '</span></span>' +
          '<span class="c">‹</span></a>';
      }).join('') + '</div>';
    }
    if (PLAN.length) {
      body += '<p class="note-line">' + (BOOKS.length >= PLAN.length
        ? (lang === 'en'
            ? 'This library holds ' + ar(BOOKS.length) + ' books, all of them written and here.'
            : 'المكتبة دي فيها ' + ar(BOOKS.length) + ' كتاب، كلهم مكتوبين وموجودين هنا.')
        : (lang === 'en'
            ? 'This library plans ' + ar(PLAN.length) + ' books. ' + ar(BOOKS.length) + ' are written so far; the rest are not written yet and are not shown here.'
            : 'الخطة في المكتبة دي ' + ar(PLAN.length) + ' كتب. اللي اتكتب منهم لحد الآن ' + ar(BOOKS.length) + '، والباقي لسه ما اتكتبش ومش معروض هنا.')) + '</p>';
    }
    mount(shell('المكتبة', theme === 'day' ? 'ليلي' : 'نهاري', body, 'shelf'), toggleTheme);
  }

  /* ---------- الفهرس ---------- */
  // اختيار مادة الكتاب الواحد: سطر واحد، "زي المكتبة" الأول ومعلّم، وبعده الثلاث مواد.
  // مكانه آخر صفحة الفهرس، مش عايم فوق النص.
  function matPicker(id) {
    var cur = picks[String(id)] || '';
    function opt(v, label, sw) {
      return '<button type="button" class="mp' + (cur === v ? ' on' : '') + '" data-pick="' + v +
        '" role="radio" aria-checked="' + (cur === v ? 'true' : 'false') + '">' + sw + '<b>' + label + '</b></button>';
    }
    return '<div class="matpick" role="radiogroup" aria-label="مظهر الكتاب">' +
      '<div class="mp-lab">مظهر الكتاب</div>' +
      '<div class="mp-row">' +
      opt('', 'زي المكتبة', '<span class="sw sw-auto"><i></i><i></i><i></i></span>') +
      opt('6', 'زجاج', '<span class="sw sw-6"><i></i></span>') +
      opt('7', 'مجلة', '<span class="sw sw-7"><i></i></span>') +
      opt('8', 'مصباح', '<span class="sw sw-8"><i></i></span>') +
      '</div></div>';
  }

  function toc(id) {
    var b = byId[id] || BOOKS[0];
    if (!b) { location.hash = '#/'; return; }
    lastBook = b.id; localStorage.setItem('lib-last', b.id);
    applyHtmlMat(b.id);
    var body = '<div class="ch-h">' + ar(b.chapters.length) + ' فصل · ' + ar(words(b)) + ' كلمة</div>' +
      '<div class="rows" style="margin-top:8px">' + b.chapters.map(function (c) {
        return '<a class="row" href="#/read/' + b.id + '/' + c.n + '"><span class="n">' + ar(c.n) + '</span>' +
          '<span class="m"><b>' + esc(c.title) + '</b><span>' + ar(c.minutes) + ' ' + T('دقيقة') + '</span></span>' +
          '<span class="c">‹</span></a>';
      }).join('') + '</div>' + matPicker(b.id);
    mount(shell(titleOf(b), theme === 'day' ? 'ليلي' : 'نهاري', body, 'toc'), toggleTheme);
    Array.prototype.forEach.call(document.querySelectorAll('.mp'), function (btn) {
      btn.addEventListener('click', function () {
        setPick(b.id, btn.getAttribute('data-pick'));
        applyHtmlMat(b.id);
        render();
      });
    });
  }

  /* ---------- القارئ ---------- */
  function reader(id, n) {
    var b = byId[id] || BOOKS[0];
    if (!b) { location.hash = '#/'; return; }
    var c = b.chapters.filter(function (x) { return String(x.n) === String(n); })[0] || b.chapters[0];
    lastBook = b.id; localStorage.setItem('lib-last', b.id);
    applyHtmlMat(b.id);
    var body = '<div class="ch-h">' + esc(titleOf(b)) + ' · ' + T('الفصل') + ' ' + ar(c.n) + '</div>' +
      '<h1 class="ch-t">' + esc(c.title) + '</h1>' +
      '<div class="goal">' + esc(c.goal) + '</div>';
    c.sections.forEach(function (s) {
      body += '<h2>' + esc(s.h) + '</h2>';
      s.blocks.forEach(function (bl) {
        if (bl.t === 'p') body += '<p class="b">' + esc(txt(bl)) + '</p>';
        else if (bl.t === 'note') body += '<div class="note">' + esc(txt(bl)) + '</div>';
        else if (bl.t === 'steps') body += '<ol class="steps">' + (bl.items || [txt(bl)]).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ol>';
        else if (bl.t === 'list') body += '<ul class="list">' + (bl.items || [txt(bl)]).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
        else if (bl.t === 'code') body += codeBlock(txt(bl));
        else if (bl.t === 'out') body += '<pre class="out">' + esc(txt(bl)) + '</pre>';
      });
    });
    if (c.exercises && c.exercises.length) {
      body += '<h2>تمارين</h2>';
      c.exercises.forEach(function (e, i) {
        body += '<div class="ex"><div class="lab">تمرين ' + ar(i + 1) + '</div>' +
          '<p>' + esc(e.prompt) + '</p>' +
          '<details><summary>الإجابة</summary>' +
          '<p class="ans">' + esc(e.answer) + '</p>' +
          (e.code ? '<pre class="code">' + esc(e.code) + '</pre>' : '') +
          '</details></div>';
      });
    }
    if (c.summary && c.summary.length) {
      body += '<div class="sum"><b>اللي اتعلّمته</b><ul class="list">' +
        c.summary.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>';
    }
    var next = b.chapters.filter(function (x) { return x.n === c.n + 1; })[0];
    if (next) body += '<p style="margin-top:18px"><a class="btn" href="#/read/' + b.id + '/' + next.n + '">الفصل التالي: ' + esc(next.title) + '</a></p>';
    mount(shell('الفصل ' + ar(c.n), theme === 'day' ? 'ليلي' : 'نهاري', body, 'toc'), toggleTheme);
  }

  /* ---------- البحث ---------- */
  var index = [];
  BOOKS.forEach(function (b) {
    b.chapters.forEach(function (c) {
      index.push({ id: b.id, bt: b.title, n: c.n, ct: c.title, text: c.title + ' ' + (c.goal || '') });
      c.sections.forEach(function (s) {
        s.blocks.forEach(function (bl) {
          if (bl.t === 'p' || bl.t === 'note') index.push({ id: b.id, bt: b.title, n: c.n, ct: c.title, text: txt(bl) });
        });
      });
    });
  });

  function search() {
    var body = '<div class="search"><input id="q" placeholder="دوّر في الكتب" autocomplete="off"></div><div id="res"></div>';
    mount(shell('بحث', theme === 'day' ? 'ليلي' : 'نهاري', body, 'search'), toggleTheme);
    var inp = document.getElementById('q');
    var out = document.getElementById('res');
    function run() {
      var v = inp.value.trim();
      if (v.length < 2) { out.innerHTML = '<p class="empty">اكتب كلمتين على الأقل.</p>'; return; }
      var raw = index.filter(function (x) { return x.text.indexOf(v) > -1; });
      var seen = {}, hits = [];
      raw.forEach(function (h) {
        var k = h.id + '/' + h.n;
        if (seen[k]) { seen[k].more++; return; }
        seen[k] = { id: h.id, bt: h.bt, n: h.n, ct: h.ct, text: h.text, more: 0 };
        hits.push(seen[k]);
      });
      hits = hits.slice(0, 40);
      if (!hits.length) { out.innerHTML = '<p class="empty">مفيش نتائج.</p>'; return; }
      out.innerHTML = hits.map(function (h) {
        var i = h.text.indexOf(v);
        var snip = h.text.slice(Math.max(0, i - 40), i + 90);
        return '<a class="res" href="#/read/' + h.id + '/' + h.n + '"><b>' + esc(h.ct) + '</b>' +
          '<span>' + esc(h.bt) + (h.more ? ' · ' + ar(h.more + 1) + ' مواضع' : '') + ' · ' + esc(snip) + '</span></a>';
      }).join('');
    }
    inp.addEventListener('input', run);
    var pre = q.get('q');
    if (pre) { inp.value = pre; }
    run();
  }

  /* ---------- الإعدادات: المظهر ---------- */
  function settings() {
    clearHtmlMat();
    var OPTS = [
      ['auto', 'تلقائي', 'كل كتاب بمظهره', 'الافتراضي'],
      ['6', 'زجاج', 'أزرق شفاف، للواجهات والكود', ''],
      ['7', 'مجلة', 'أسود وأحمر، للأغلفة والتصميم', ''],
      ['8', 'مصباح', 'ورقي دافي، للقراية والمراجع', ''],
      ['room', 'مظهر البرنامج', 'بنفس شكل البرنامج، من غير مادة', '']
    ];
    function sw(k) {
      if (k === 'room') return '<span class="sw sw-room"><i></i><i></i><i></i></span>';
      return '<span class="sw sw-' + k + '"><i></i>' + (k === 'auto' ? '<i></i><i></i>' : '') + '</span>';
    }
    var looks = OPTS.map(function (o) {
      return '<button type="button" class="look' + (o[0] === look ? ' on' : '') + '" data-look="' + o[0] +
        '" role="radio" aria-checked="' + (o[0] === look) + '">' + sw(o[0]) +
        '<span class="lk"><b>' + o[1] + '</b><span>' + o[2] + '</span></span>' +
        (o[3] ? '<em class="tag">' + o[3] + '</em>' : '') +
        '<i class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></i></button>';
    }).join('');
    var sample = [2, 15, 25].map(function (id) { return byId[id]; }).filter(Boolean);
    var pv = sample.map(function (b) {
      var m = matOf(b) || 'room';
      var ch = b.chapters[0] || {};
      return '<div class="pvpage" data-m="' + m + '">' +
        '<div class="pv-tag">' + (MAT_NAME[m] || 'مظهر البرنامج') + '</div>' +
        '<div class="pv-k">' + esc(b.title) + '</div>' +
        '<div class="pv-h">' + esc(ch.title || b.title) + '</div>' +
        '<p class="pv-b">' + esc(ch.goal || b.intro || '') + '</p>' +
        '<div class="pv-code">console.log("hello")</div>' +
        '</div>';
    }).join('');
    var langs = [['ar', 'العربية'], ['en', 'English']].map(function (o) {
      return '<button type="button" class="look' + (o[0] === lang ? ' on' : '') + '" data-lang="' + o[0] +
        '" role="radio" aria-checked="' + (o[0] === lang) + '">' +
        '<span class="lk"><b>' + o[1] + '</b><span>' + (o[0] === 'en' ? 'Interface in English' : 'الواجهة بالعربي') + '</span></span>' +
        '<i class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></i></button>';
    }).join('');
    var body = '<div class="set-lab">Language · اللغة</div>' +
      '<p class="set-sub">' + (lang === 'en'
        ? 'The interface changes language. The books are Arabic and stay Arabic.'
        : 'الواجهة بتتغير، والكتب عربية وبتفضل عربية.') + '</p>' +
      '<div class="looks" role="radiogroup" aria-label="Language">' + langs + '</div>' +
      '<div class="set-lab" style="margin-top:24px">المظهر</div>' +
      '<p class="set-sub">كل كتاب بيفتح زجاج. اللي تختاره هنا يبقى الافتراضي لكل كتاب لسه مغيرش مظهره من الفهرس، ومظهر الكتاب اللي غيّرته بيفضل زي ما هو.</p>' +
      '<div class="looks" role="radiogroup" aria-label="المظهر">' + looks + '</div>' +
      '<div class="set-lab" style="margin-top:24px">معاينة · الكتاب من جوه</div>' +
      '<div class="pvwrap">' + pv + '</div>' +
      '<p class="note-line">اختيارك بيتحفظ في الجهاز، وبيفضل معاك لما تفتح المكتبة تاني.</p>';
    mount(shell('الإعدادات', theme === 'day' ? 'ليلي' : 'نهاري', body, 'set'), toggleTheme);
    Array.prototype.forEach.call(document.querySelectorAll('.look'), function (btn) {
      btn.addEventListener('click', function () {
        if (btn.getAttribute('data-lang')) { setLang(btn.getAttribute('data-lang')); return; }
        setLook(btn.getAttribute('data-look'));
      });
    });
  }

  function render() {
    var h = location.hash.replace(/^#\/?/, '');
    var p = h.split('/').filter(Boolean);
    if (p[0] === 'toc') return toc(p[1]);
    if (p[0] === 'read') return reader(p[1], p[2]);
    if (p[0] === 'search') return search();
    if (p[0] === 'settings') return settings();
    return shelf();
  }
  window.addEventListener('hashchange', function () { window.scrollTo(0, 0); render(); });
  render();
})();

/* ---------- فيد على طرف الكود اللي ليه تكملة ---------- */
(function () {
  function upd(p) {
    var max = p.scrollWidth - p.clientWidth;
    /* In an RTL block scrollLeft runs 0 -> -max, and the content that is still hidden is to the LEFT at
       the start and to the RIGHT once you have scrolled. The classes mean "content continues that way",
       so the two sides swap with the block's direction. */
    if (p.dataset.dir === 'rtl') {
      p.classList.toggle('more-l', max > 2 && p.scrollLeft > -max + 2);
      p.classList.toggle('more-r', max > 2 && p.scrollLeft < -2);
    } else {
      p.classList.toggle('more-r', max > 2 && p.scrollLeft < max - 2);
      p.classList.toggle('more-l', max > 2 && p.scrollLeft > 2);
    }
  }
  function scan() {
    Array.prototype.forEach.call(document.querySelectorAll('pre.code'), function (p) {
      if (p.dataset.edges) { upd(p); return; }
      p.dataset.edges = '1';
      p.addEventListener('scroll', function () { upd(p); }, { passive: true });
      upd(p);
    });
  }
  scan();
  window.addEventListener('hashchange', function () { setTimeout(scan, 0); });
  window.addEventListener('resize', scan);
  var root = document.getElementById('root');
  if (root && window.MutationObserver) new MutationObserver(scan).observe(root, { childList: true, subtree: true });
})();
