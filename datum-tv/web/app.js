/* DATUM TV - one app, four surfaces (web, Android, desktop, television).
   Catalogue, player and sources are shared; the shells only supply the window. */
(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtTime = (s) => { if (!isFinite(s)) return '0:00'; s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };

/* ------------------------------------------------------------------ language */
const STRINGS = {
  en: {cat_news: "News",cat_entertainment: "Entertainment",cat_sports: "Sports",cat_movies: "Movies",cat_series: "Series",cat_kids: "Kids",cat_documentary: "Documentary",cat_music: "Music",cat_religious: "Religious",cat_general: "General",cat_outdoor: "Outdoor", home: 'Home', live: 'Live TV', films: 'Films', series: 'Series', radio: 'Radio', sport: 'Sport', kids: 'Kids', search: 'Search', settings: 'Settings', continue: 'Continue watching', onNow: 'On now', favourites: 'Favourites', all: 'All', play: 'Play', resume: 'Resume', now: 'Now', next: 'Next', sleep: 'Sleep', source: 'Source', verified: 'Verified', liveBadge: 'LIVE', searchPlaceholder: 'Search channels, films, series, stations', noResults: 'Nothing matches that. Try a channel name, a country, or a film.', language: 'Language', theme: 'Theme', dark: 'Dark', light: 'Light', tvMode: 'Television layout', tvModeHint: 'Bigger cards, remote-first navigation', kidsMode: 'Kids mode', kidsHint: 'Only children and family channels', about: 'About the sources', aboutBody: 'DATUM TV plays free, openly published streams: broadcaster channels from the iptv-org directory that stream from their own domain, free broadcast channels from i.mjh.nz, public-domain films and classic television from the Internet Archive, and radio from the open radio-browser directory. No paid subscription is used and no stream is restolen from a pay service. Each item names its source.', off: 'Off', minutes: 'minutes', sleepSet: 'Sleep timer set', episode: 'Episode', episodes: 'episodes', searchTitle: 'Search', country: 'Country', category: 'Category', station: 'Station', loading: 'Loading the catalogue…', failed: 'This stream did not start. The source may be offline right now.', retry: 'Try another source', close: 'Close', addFav: 'Add to favourites', removeFav: 'Remove from favourites', arabic: 'Arabic', allCountries: 'All countries', nowPlaying: 'Now playing' },
  ar: {cat_news: "أخبار",cat_entertainment: "ترفيه",cat_sports: "رياضة",cat_movies: "أفلام",cat_series: "مسلسلات",cat_kids: "أطفال",cat_documentary: "وثائقي",cat_music: "موسيقى",cat_religious: "ديني",cat_general: "عام",cat_outdoor: "خارجي", home: 'الرئيسية', live: 'بث مباشر', films: 'أفلام', series: 'مسلسلات', radio: 'راديو', sport: 'رياضة', kids: 'أطفال', search: 'بحث', settings: 'الإعدادات', continue: 'كمّل اللي بدأته', onNow: 'دلوقتي', favourites: 'المفضلة', all: 'الكل', play: 'تشغيل', resume: 'كمّل', now: 'الآن', next: 'التالي', sleep: 'مؤقت النوم', source: 'المصدر', verified: 'متأكد', liveBadge: 'مباشر', searchPlaceholder: 'دوّر على قناة أو فيلم أو مسلسل أو محطة', noResults: 'مفيش حاجة بالاسم ده. جرّب اسم قناة أو بلد أو فيلم.', language: 'اللغة', theme: 'الوضع', dark: 'ليلي', light: 'نهاري', tvMode: 'وضع التلفزيون', tvModeHint: 'كروت أكبر وتنقل بالريموت', kidsMode: 'وضع الأطفال', kidsHint: 'قنوات الأطفال والعيلة بس', about: 'عن المصادر', aboutBody: 'داتوم TV بيشغّل بث مجاني ومفتوح: قنوات من دليل iptv-org اللي بتبث من الدومين بتاعها، وقنوات مجانية من i.mjh.nz، وأفلام ومسلسلات من الأرشيف العام على Internet Archive، وراديو من دليل radio-browser. مفيش اشتراك مدفوع ومفيش بث مسروق من خدمة مدفوعة. كل عنصر مكتوب مصدره.', off: 'مقفول', minutes: 'دقيقة', sleepSet: 'اتظبط مؤقت النوم', episode: 'حلقة', episodes: 'حلقات', searchTitle: 'بحث', country: 'البلد', category: 'النوع', station: 'محطة', loading: 'بيحمّل القائمة…', failed: 'البث ده ماشتغلش. المصدر ممكن يكون واقف دلوقتي.', retry: 'جرّب مصدر تاني', close: 'إغلاق', addFav: 'ضيف للمفضلة', removeFav: 'شيل من المفضلة', arabic: 'عربي', allCountries: 'كل البلاد', nowPlaying: 'بيتشغّل دلوقتي' },
  fa: {cat_news: "خبر",cat_entertainment: "سرگرمی",cat_sports: "ورزش",cat_movies: "فیلم",cat_series: "سریال",cat_kids: "کودکان",cat_documentary: "مستند",cat_music: "موسیقی",cat_religious: "مذهبی",cat_general: "عمومی",cat_outdoor: "فضای باز",home: "خانه",live: "پخش زنده",films: "فیلم‌ها",series: "سریال‌ها",radio: "رادیو",sport: "ورزش",kids: "کودکان",search: "جست‌وجو",settings: "تنظیمات",continue: "ادامه‌ی تماشا",onNow: "همین حالا",favourites: "موردعلاقه‌ها",all: "همه",play: "پخش",resume: "ادامه",now: "اکنون",next: "بعدی",sleep: "تایمر خواب",source: "منبع",verified: "تأییدشده",liveBadge: "زنده",searchPlaceholder: "جست‌وجوی کانال، فیلم، سریال یا ایستگاه",noResults: "چیزی با این نام پیدا نشد. نام کانال، کشور یا فیلم را امتحان کنید.",language: "زبان",theme: "پوسته",dark: "تیره",light: "روشن",tvMode: "چیدمان تلویزیون",tvModeHint: "کارت‌های بزرگ‌تر، پیمایش با کنترل",kidsMode: "حالت کودکان",kidsHint: "فقط کانال‌های کودکان و خانواده",about: "درباره‌ی منابع",aboutBody: "داتوم تی‌وی پخش‌های رایگان و آزاد را نمایش می‌دهد: کانال‌هایی از فهرست iptv-org که از دامنه‌ی خودشان پخش می‌کنند، کانال‌های رایگان i.mjh.nz، فیلم‌ها و سریال‌های مالکیت عمومی از Internet Archive، و رادیو از فهرست باز radio-browser. هیچ اشتراک پولی و هیچ پخش دزدیده‌شده‌ای استفاده نمی‌شود. منبع هر مورد نمایش داده می‌شود.",off: "خاموش",minutes: "دقیقه",sleepSet: "تایمر خواب تنظیم شد",episode: "قسمت",episodes: "قسمت",searchTitle: "جست‌وجو",country: "کشور",category: "دسته",station: "ایستگاه",loading: "فهرست در حال بارگذاری است…",failed: "این پخش شروع نشد. ممکن است منبع الان از کار افتاده باشد.",retry: "منبع دیگری را امتحان کنید",close: "بستن",addFav: "افزودن به موردعلاقه‌ها",removeFav: "حذف از موردعلاقه‌ها",arabic: "عربی",allCountries: "همه‌ی کشورها",nowPlaying: "در حال پخش"},
  ur: {cat_news: "خبریں",cat_entertainment: "تفریح",cat_sports: "کھیل",cat_movies: "فلمیں",cat_series: "سیریز",cat_kids: "بچے",cat_documentary: "دستاویزی",cat_music: "موسیقی",cat_religious: "مذہبی",cat_general: "عمومی",cat_outdoor: "بیرونی",home: "ہوم",live: "لائیو ٹی وی",films: "فلمیں",series: "سیریز",radio: "ریڈیو",sport: "کھیل",kids: "بچے",search: "تلاش",settings: "ترتیبات",continue: "دیکھنا جاری رکھیں",onNow: "ابھی",favourites: "پسندیدہ",all: "سب",play: "چلائیں",resume: "جاری رکھیں",now: "اب",next: "اگلا",sleep: "سلیپ ٹائمر",source: "ماخذ",verified: "تصدیق شدہ",liveBadge: "براہِ راست",searchPlaceholder: "چینل، فلم، سیریز یا اسٹیشن تلاش کریں",noResults: "اس نام سے کچھ نہیں ملا۔ چینل، ملک یا فلم کا نام آزمائیں۔",language: "زبان",theme: "تھیم",dark: "گہرا",light: "روشن",tvMode: "ٹیلی ویژن ترتیب",tvModeHint: "بڑے کارڈز، ریموٹ سے نیویگیشن",kidsMode: "بچوں کا موڈ",kidsHint: "صرف بچوں اور خاندان کے چینل",about: "ماخذ کے بارے میں",aboutBody: "ڈیٹم ٹی وی مفت اور کھلے ذرائع سے نشر کرتا ہے: iptv-org کی فہرست سے وہ چینل جو اپنے ڈومین سے نشر کرتے ہیں، i.mjh.nz کے مفت چینل، Internet Archive سے عوامی ملکیت کی فلمیں اور سیریز، اور radio-browser کی کھلی فہرست سے ریڈیو۔ کوئی بامعاوضہ سبسکرپشن اور کوئی چوری شدہ نشریات استعمال نہیں ہوتی۔ ہر آئٹم اپنا ماخذ دکھاتا ہے۔",off: "بند",minutes: "منٹ",sleepSet: "سلیپ ٹائمر لگ گیا",episode: "قسط",episodes: "اقساط",searchTitle: "تلاش",country: "ملک",category: "قسم",station: "اسٹیشن",loading: "فہرست لوڈ ہو رہی ہے…",failed: "یہ نشریات شروع نہیں ہوئی۔ ہو سکتا ہے ماخذ ابھی بند ہو۔",retry: "دوسرا ماخذ آزمائیں",close: "بند کریں",addFav: "پسندیدہ میں شامل کریں",removeFav: "پسندیدہ سے ہٹائیں",arabic: "عربی",allCountries: "تمام ممالک",nowPlaying: "اب چل رہا ہے"},
  ckb: {cat_news: "هەواڵ",cat_entertainment: "کاتژمێر",cat_sports: "وەرزش",cat_movies: "فیلم",cat_series: "زنجیرە",cat_kids: "منداڵان",cat_documentary: "بەڵگەنامەیی",cat_music: "مۆسیقا",cat_religious: "ئایینی",cat_general: "گشتی",cat_outdoor: "دەرەوە",home: "سەرەکی",live: "ڕاستەوخۆ",films: "فیلمەکان",series: "زنجیرەکان",radio: "ڕادیۆ",sport: "وەرزش",kids: "منداڵان",search: "گەڕان",settings: "ڕێکخستن",continue: "بەردەوامبوون لە بینین",onNow: "ئێستا",favourites: "دڵخوازەکان",all: "هەموو",play: "لێدان",resume: "بەردەوامبوون",now: "ئێستا",next: "دواتر",sleep: "کاتی خەوتن",source: "سەرچاوە",verified: "پشتڕاستکراوە",liveBadge: "ڕاستەوخۆ",searchPlaceholder: "گەڕان بۆ کەناڵ، فیلم، زنجیرە یان وێستگە",noResults: "هیچ شتێک بەم ناوە نەدۆزرایەوە. ناوی کەناڵ، وڵات یان فیلم تاقی بکەرەوە.",language: "زمان",theme: "ڕووکار",dark: "تاریک",light: "ڕووناک",tvMode: "ڕێکخستنی تەلەفیزیۆن",tvModeHint: "کارتی گەورەتر، جووڵە بە کۆنترۆل",kidsMode: "دۆخی منداڵان",kidsHint: "تەنها کەناڵەکانی منداڵان و خێزان",about: "دەربارەی سەرچاوەکان",aboutBody: "داتوم تی ڤی پەخشی بێبەرامبەر و کراوە پێشکەش دەکات: کەناڵەکانی iptv-org کە لە دۆمەینی خۆیانەوە پەخش دەکەن، کەناڵە بێبەرامبەرەکانی i.mjh.nz، فیلم و زنجیرەی گشتی لە Internet Archive، و ڕادیۆ لە فهرهەنگی کراوەی radio-browser. هیچ بەشدارییەکی پارەدان و هیچ پەخشێکی دزراو بەکارنەهێنراوە. هەر بڕگەیەک سەرچاوەی خۆی نیشان دەدات.",off: "داخراو",minutes: "خولەک",sleepSet: "کاتی خەوتن دانرا",episode: "ئەڵقە",episodes: "ئەڵقە",searchTitle: "گەڕان",country: "وڵات",category: "جۆر",station: "وێستگە",loading: "لیستەکە بار دەکرێت…",failed: "ئەم پەخشە دەستی پێ نەکرد. لەوانەیە سەرچاوە ئێستا لەکارکەوتبێت.",retry: "سەرچاوەیەکی تر تاقی بکەرەوە",close: "داخستن",addFav: "زیادکردن بۆ دڵخوازەکان",removeFav: "لابردن لە دڵخوازەکان",arabic: "عەرەبی",allCountries: "هەموو وڵاتان",nowPlaying: "ئێستا لێدەدرێت"},
  ps: {cat_news: "خبرونه",cat_entertainment: "تفریح",cat_sports: "سپورت",cat_movies: "فلمونه",cat_series: "لړۍ",cat_kids: "ماشومان",cat_documentary: "مستند",cat_music: "موسیقي",cat_religious: "مذهبي",cat_general: "عمومي",cat_outdoor: "بهرنی",home: "کور",live: "ژوندی ټی‌وی",films: "فلمونه",series: "لړۍ",radio: "راډیو",sport: "سپورت",kids: "ماشومان",search: "لټون",settings: "تنظیمات",continue: "لیدل ادامه کړه",onNow: "اوس",favourites: "خوښې",all: "ټول",play: "چلول",resume: "دوام",now: "اوس",next: "بل",sleep: "د خوب وخت",source: "سرچینه",verified: "تایید شوی",liveBadge: "ژوندی",searchPlaceholder: "چینل، فلم، لړۍ یا سټیشن ولټوه",noResults: "په دې نوم هېڅ ونه موندل شو. د چینل، هېواد یا فلم نوم وآزمویه.",language: "ژبه",theme: "بڼه",dark: "تیاره",light: "روښانه",tvMode: "د ټلویزیون ترتیب",tvModeHint: "لوی کارتونه، د ریموټ کنټرول",kidsMode: "د ماشومانو حالت",kidsHint: "یوازې د ماشومانو او کورنۍ چینلونه",about: "د سرچینو په اړه",aboutBody: "داتوم ټي وي وړیا او پرانیستې خپرونې وړاندې کوي: د iptv-org له لیست څخه هغه چینلونه چې له خپل ډومین څخه خپروي، د i.mjh.nz وړیا چینلونه، د Internet Archive څخه عامه ملکیت فلمونه او لړۍ، او د radio-browser له پرانیستې لیست څخه راډیو. هېڅ تادیه شوې ګډون او هېڅ غلا شوې خپرونه نه کارول کیږي. هر توکی خپله سرچینه ښیي.",off: "بند",minutes: "دقیقې",sleepSet: "د خوب وخت وټاکل شو",episode: "برخه",episodes: "برخې",searchTitle: "لټون",country: "هېواد",category: "ډول",station: "سټیشن",loading: "لیست بارېږي…",failed: "دا خپرونه پیل نه شوه. کېدای شي سرچینه اوس بنده وي.",retry: "بله سرچینه وآزمویه",close: "بندول",addFav: "خوښو ته زیات کړه",removeFav: "له خوښو لرې کړه",arabic: "عربي",allCountries: "ټول هېوادونه",nowPlaying: "اوس غږېږي"}};
const LANGS = [['en', 'English'], ['ar', 'العربية'], ['fa', 'فارسی'], ['ur', 'اردو'], ['ckb', 'کوردی'], ['ps', 'پښتو']];

/* ------------------------------------------------------------------ state */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('datumtv.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('datumtv.' + k, JSON.stringify(v)); } catch {} },
};
const state = {
  /* The opening language is DATUM TV's fixed default, English; the device is never read (his rule,
     2026-12-25). A language picked in Settings is what LS carries. */
  lang: LS.get('lang', 'en'),
  theme: LS.get('theme', 'dark'),
  tv: LS.get('tv', /[?&]tv=1/.test(location.search)
    || (window.DatumNative && window.DatumNative.isTelevision && window.DatumNative.isTelevision())
    || window.matchMedia('(min-width: 1700px)').matches),
  kids: LS.get('kids', false),
  favs: LS.get('favs', []),
  resume: LS.get('resume', {}),
  tab: 'home',
  cat: null,
  country: '',
  q: '',
  current: null,
};
const NATIVE = window.DatumNative || null;
const mediaUrl = (u) => (NATIVE && NATIVE.proxyUrl ? NATIVE.proxyUrl(u) : u);
const catKey = (name) => 'cat_' + String(name || 'general').toLowerCase().replace(/[^a-z]/g, '');
const catLabel = (name) => { const k = catKey(name); return STRINGS[state.lang] && STRINGS[state.lang][k] ? t(k) : name; };
const t = (k) => (STRINGS[state.lang] && STRINGS[state.lang][k]) || STRINGS.en[k] || k;
const RTL = new Set(['ar', 'fa', 'ur', 'ckb', 'ps']);
const dir = () => (RTL.has(state.lang) ? 'rtl' : 'ltr');

/* ------------------------------------------------------------------ catalogue */
let CAT = null;
async function loadCatalogue() {
  const r = await fetch('./data/catalogue.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('catalogue ' + r.status);
  return r.json();
}
const allLive = () => (CAT ? CAT.live : []);
const allRadio = () => (CAT ? CAT.radio : []);
const allFilms = () => (CAT ? CAT.films : []);
const allSeries = () => (CAT ? CAT.series : []);

const SPORT = /sport|football|futbol|soccer|nba|nfl|nhl|golf|cricket|racing|trackside|liga|calcio|deport|esporte|sportv|eurosport|olympic/i;
const KIDS = /kid|child|junior|cartoon|nick|disney|boomerang|toon|baby|family|anime/i;

function liveMatches(c, f) {
  if (f.kids && !(KIDS.test(c.name) || (c.categories || []).some((x) => /kids|family|animation/.test(x)))) return false;
  if (f.sport && !(SPORT.test(c.name) || (c.categories || []).includes('sports'))) return false;
  if (f.arabic && !(c.languages || []).includes('ara')) return false;
  if (f.country && c.country !== f.country) return false;
  if (f.category && !(c.categories || []).includes(f.category)) return false;
  if (f.q) { const q = f.q.toLowerCase(); if (!(c.name.toLowerCase().includes(q) || (c.countryName || '').toLowerCase().includes(q))) return false; }
  return true;
}

/* ------------------------------------------------------------------ epg */
function nowNext(ch) {
  const p = ch.epg && ch.epg.programs;
  if (!p || !p.length) return null;
  const now = Date.now() / 1000;
  for (let i = 0; i < p.length; i++) {
    const [start, title] = p[i];
    const end = p[i + 1] ? p[i + 1][0] : start + 1800;
    if (now >= start && now < end) return { title, start, end, next: p[i + 1] ? p[i + 1][1] : '' };
  }
  return null;
}

/* ------------------------------------------------------------------ cards */
function posterFor(item) {
  if (item.poster) return item.poster;
  if (item.logo) return item.logo;
  return null;
}
function fitTileText(node) {
  // the label on the artwork is drawn in the tile, so it has to fit the tile:
  // shrink the type until the text no longer spills out of its box
  let size = 22;
  node.style.fontSize = size + 'px';
  let guard = 0;
  while (guard++ < 24 && (node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1) && size > 10) {
    size -= 1;
    node.style.fontSize = size + 'px';
  }
}
function card(item, opts = {}) {
  const b = el('button', 'card');
  b.dataset.id = item.id;
  b.setAttribute('data-kind', item.kind);
  const thumb = el('div', 'thumb');
  const img = posterFor(item);
  if (img) {
    const i = el('img'); i.loading = 'lazy'; i.src = img; i.alt = '';
    i.onerror = () => {
      i.remove();
      const fb = el('div', 'fallback', esc(item.name));
      thumb.appendChild(fb);
      requestAnimationFrame(() => fitTileText(fb));
    };
    thumb.appendChild(i);
  } else {
    const fb = el('div', 'fallback', esc(item.name));
    thumb.appendChild(fb);
    requestAnimationFrame(() => fitTileText(fb));
  }
  if (item.kind === 'live') thumb.appendChild(el('span', 'badge live', t('liveBadge')));
  if (opts.badge) thumb.appendChild(el('span', 'badge', esc(opts.badge)));
  b.appendChild(thumb);
  const body = el('div', 'body');
  body.appendChild(el('div', 't', esc(item.name)));
  const nn = item.kind === 'live' ? nowNext(item) : null;
  let sub = '';
  if (nn) sub = '● ' + nn.title;
  else if (item.kind === 'live') sub = [item.countryName, item.category ? catLabel(item.category) : ''].filter(Boolean).join(' · ');
  else if (item.kind === 'film') sub = [item.year, item.runtime].filter(Boolean).join(' · ');
  else if (item.kind === 'series') sub = `${item.episodes.length} ${t('episodes')}`;
  else if (item.kind === 'radio') sub = [item.countryName, (item.tags || [])[0]].filter(Boolean).join(' · ');
  if (sub) body.appendChild(el('div', 's', esc(sub)));
  b.appendChild(body);
  b.addEventListener('click', () => openItem(item));
  return b;
}
function rail(title, items, opts = {}) {
  if (!items.length) return null;
  const r = el('section', 'rail');
  r.appendChild(el('h2', null, esc(title)));
  const row = el('div', 'row');
  items.forEach((it) => row.appendChild(card(it, opts)));
  r.appendChild(row);
  return r;
}

/* ------------------------------------------------------------------ views */
function view() { return $('#view'); }
function setTab(tab) {
  state.tab = tab; state.cat = null; state.q = '';
  render();
}
function renderTabs() {
  const tabs = [['home', t('home')], ['live', t('live')], ['films', t('films')], ['series', t('series')], ['sport', t('sport')], ['radio', t('radio')]];
  if (state.kids) tabs.splice(2, 3, ['kids', t('kids')]);
  const box = $('#tabs'); box.innerHTML = '';
  tabs.forEach(([id, label]) => {
    const b = el('button', 'tab', esc(label));
    b.dataset.tab = id;
    b.setAttribute('aria-current', state.tab === id ? 'true' : 'false');
    b.addEventListener('click', () => setTab(id));
    box.appendChild(b);
  });
}
function render() {
  document.documentElement.dir = dir();
  document.documentElement.lang = state.lang;
  const bs = $('#btn-search'), bg = $('#btn-settings');
  if (bs) bs.textContent = t('search');
  if (bg) bg.textContent = t('settings');
  renderTabs();
  const v = view(); v.innerHTML = '';
  if (!CAT) { v.appendChild(el('div', 'empty', esc(t('loading')))); return; }
  if (state.q) return renderSearch(v);
  ({ home: renderHome, live: renderLive, films: renderFilms, series: renderSeries, sport: renderSport, radio: renderRadio, kids: renderKids }[state.tab] || renderHome)(v);
  requestAnimationFrame(() => { const first = v.querySelector('.card, .btn, .chip, .tab'); });
}

function resumeItems() {
  const out = [];
  for (const [id, r] of Object.entries(state.resume)) {
    const item = findItem(id);
    if (item && r.pos > 5) out.push({ ...item, _resume: r });
  }
  return out.sort((a, b) => b._resume.at - a._resume.at).slice(0, 12);
}
function findItem(id) {
  return allLive().find((x) => x.id === id) || allRadio().find((x) => x.id === id) || allFilms().find((x) => x.id === id)
    || allSeries().find((x) => x.id === id) || allSeries().flatMap((s) => s.episodes).find((x) => x.id === id);
}

function sample(arr, n) { const step = Math.max(1, Math.floor(arr.length / n)); const out = []; for (let i = 0; i < arr.length && out.length < n; i += step) out.push(arr[i]); return out; }
function renderHome(v) {
  const cont = resumeItems();
  const favs = state.favs.map(findItem).filter(Boolean);
  const livePool = allLive().filter((c) => !state.kids || liveMatches(c, { kids: true }));
  const liveNow = sample(livePool, 24);
  const ar = allLive().filter((c) => (c.languages || []).includes('ara')).slice(0, 20);
  const films = allFilms().slice(0, 20);
  const series = allSeries().slice(0, 20);
  const hero = liveNow[0];
  if (hero) {
    const h = el('section', 'hero');
    const img = posterFor(hero);
    if (img) { const i = el('img'); i.src = img; i.alt = ''; i.onerror = () => i.remove(); h.appendChild(i); }
    const col = el('div');
    col.appendChild(el('div', 'meta-line', esc(t('onNow').toUpperCase())));
    col.appendChild(el('h1', 'h1', esc(hero.name)));
    const nn = nowNext(hero);
    col.appendChild(el('p', null, esc(nn ? nn.title : [hero.countryName, hero.category ? catLabel(hero.category) : ''].filter(Boolean).join(' · '))));
    const play = el('button', 'btn', esc(t('play')));
    play.addEventListener('click', () => openItem(hero));
    col.appendChild(play);
    h.appendChild(col);
    v.appendChild(h);
  }
  const rails = [
    [t('continue'), cont], [t('favourites'), favs], [t('live'), liveNow],
    [state.lang === 'ar' ? 'عربي' : t('arabic'), ar], [t('films'), films], [t('series'), series],
  ];
  for (const [title, items] of rails) { const r = rail(title, items); if (r) v.appendChild(r); }
  if (!v.children.length) v.appendChild(el('div', 'empty', esc(t('noResults'))));
}

function filtersBar(onChange, opts = {}) {
  const f = el('div', 'filters');
  const mk = (label, active, fn) => { const b = el('button', 'chip', esc(label)); b.setAttribute('aria-pressed', active ? 'true' : 'false'); b.addEventListener('click', fn); f.appendChild(b); };
  if (opts.categories) {
    mk(t('all'), !state.cat, () => { state.cat = null; onChange(); });
    opts.categories.forEach((c) => mk(catLabel(c), state.cat === c, () => { state.cat = c; onChange(); }));
  }
  if (opts.countries) {
    mk(t('allCountries'), !state.country, () => { state.country = ''; onChange(); });
    opts.countries.forEach(([code, name]) => mk(name, state.country === code, () => { state.country = code; onChange(); }));
  }
  return f;
}
function renderLive(v) {
  const cats = [...new Set(allLive().flatMap((c) => c.categories || []))].sort();
  const counts = {};
  allLive().forEach((c) => { if (c.country) counts[c.country] = (counts[c.country] || 0) + 1; });
  const countries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 14)
    .map(([code]) => [code, (allLive().find((c) => c.country === code) || {}).countryName || code]);
  v.appendChild(filtersBar(() => render(), { categories: cats, countries }));
  const list = allLive().filter((c) => liveMatches(c, { q: state.q, category: state.cat, country: state.country, kids: state.kids }));
  v.appendChild(el('div', 'meta-line', `${list.length} channels`));
  const g = el('div', 'grid');
  list.forEach((c) => g.appendChild(card(c)));
  v.appendChild(g);
  if (!list.length) v.appendChild(el('div', 'empty', esc(t('noResults'))));
}
function renderSport(v) {
  const list = allLive().filter((c) => SPORT.test(c.name) || (c.categories || []).includes('sports'));
  const live = list.filter((c) => nowNext(c));
  const r1 = rail(t('onNow'), live); if (r1) v.appendChild(r1);
  const r2 = rail(t('sport'), list); if (r2) v.appendChild(r2);
  if (!list.length) v.appendChild(el('div', 'empty', esc(t('noResults'))));
}
function renderFilms(v) {
  const g = el('div', 'grid');
  allFilms().filter((f) => !state.q || f.name.toLowerCase().includes(state.q.toLowerCase())).forEach((f) => g.appendChild(card(f)));
  v.appendChild(g);
}
function renderSeries(v) {
  const g = el('div', 'grid');
  allSeries().forEach((s) => g.appendChild(card(s)));
  v.appendChild(g);
}
function renderRadio(v) {
  const g = el('div', 'grid');
  allRadio().forEach((s) => g.appendChild(card(s)));
  v.appendChild(g);
}
function renderKids(v) {
  const list = allLive().filter((c) => liveMatches(c, { kids: true }));
  const g = el('div', 'grid');
  list.forEach((c) => g.appendChild(card(c)));
  v.appendChild(g);
  if (!list.length) v.appendChild(el('div', 'empty', esc(t('noResults'))));
}
function renderSearch(v) {
  const bar = el('div', 'searchbar');
  const input = el('input'); input.type = 'search'; input.value = state.q; input.placeholder = t('searchPlaceholder');
  input.addEventListener('input', () => { state.q = input.value; const sc = view().scrollTop; render(); const i2 = $('.searchbar input'); if (i2) { i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); } view().scrollTop = sc; });
  bar.appendChild(input);
  v.appendChild(bar);
  const q = state.q.trim().toLowerCase();
  if (!q) { const r = rail(t('favourites'), state.favs.map(findItem).filter(Boolean)); if (r) v.appendChild(r); return; }
  const match = (x) => (x.name || '').toLowerCase().includes(q) || (x.countryName || '').toLowerCase().includes(q);
  const live = allLive().filter(match).slice(0, 60);
  const films = allFilms().filter(match).slice(0, 40);
  const series = allSeries().filter(match).slice(0, 30);
  const radio = allRadio().filter(match).slice(0, 40);
  [rail(t('live'), live), rail(t('films'), films), rail(t('series'), series), rail(t('radio'), radio)].forEach((r) => r && v.appendChild(r));
  if (!live.length && !films.length && !series.length && !radio.length) v.appendChild(el('div', 'empty', esc(t('noResults'))));
}

/* ------------------------------------------------------------------ item open */
function openItem(item) {
  if (item.kind === 'series') return openSeries(item);
  play(item);
}
function openSeries(s) {
  const v = view(); v.innerHTML = '';
  const head = el('section', 'hero');
  const img = posterFor(s); if (img) { const i = el('img'); i.src = img; i.alt = ''; head.appendChild(i); }
  const col = el('div');
  col.appendChild(el('h1', 'h1', esc(s.name)));
  col.appendChild(el('p', null, `${s.episodes.length} ${t('episodes')}`));
  head.appendChild(col);
  v.appendChild(head);
  const g = el('div', 'grid');
  s.episodes.forEach((e, i) => g.appendChild(card({ ...e, kind: 'episode', name: `${i + 1}. ${e.name}` })));
  v.appendChild(g);
}

/* ------------------------------------------------------------------ player */
const player = { hls: null, item: null, sleepAt: 0, sleepTimer: null, lastSave: 0 };
function pstatus(msg) { $('#p-status').textContent = msg || ''; }

function play(item) {
  const p = $('#player');
  const video = $('#video');
  p.hidden = false;
  p.classList.remove('idle');
  player.item = item;
  $('#p-title').textContent = item.name;
  const nn = item.kind === 'live' ? nowNext(item) : null;
  $('#p-sub').textContent = nn ? nn.title : [item.year, item.category ? catLabel(item.category) : '', item.countryName].filter(Boolean).join(' · ');
  $('#p-live').hidden = item.kind !== 'live';
  $('#p-seek').disabled = item.kind === 'live';
  $('#p-fav').textContent = state.favs.includes(item.id) ? '★' : '☆';
  $('#p-next').hidden = !item._next;
  pstatus('');
  if (player.hls) { player.hls.destroy(); player.hls = null; }
  video.pause(); video.removeAttribute('src'); video.load();

  const src = mediaUrl(item.url);
  const isHls = /\.m3u8(\?|$)/i.test(item.url) || item.url.includes('.m3u8');
  const nativeHls = video.canPlayType('application/vnd.apple.mpegurl');
  const startAt = state.resume[item.id] ? state.resume[item.id].pos : 0;

  const onReady = () => {
    if (startAt > 5 && item.kind !== 'live') { try { video.currentTime = startAt; } catch {} }
    video.play().catch(() => pstatus('Press play'));
  };

  if (isHls && !nativeHls && window.Hls && window.Hls.isSupported()) {
    const hls = new window.Hls({ enableWorker: true, lowLatencyMode: false, backBufferLength: 90, maxBufferLength: 30 });
    player.hls = hls;
    hls.loadSource(src);
    hls.attachMedia(video);
    hls.on(window.Hls.Events.MANIFEST_PARSED, onReady);
    hls.on(window.Hls.Events.ERROR, (_e, data) => {
      if (data.fatal) {
        pstatus(t('failed'));
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) setTimeout(() => hls.startLoad(), 1500);
        else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      }
    });
  } else {
    video.src = src;
    video.addEventListener('loadedmetadata', onReady, { once: true });
    video.addEventListener('error', () => pstatus(t('failed')), { once: true });
  }
  if (item.subs) attachSubs(item);
  hideChromeSoon();
}
async function attachSubs(item) {
  const video = $('#video');
  [...video.querySelectorAll('track')].forEach((x) => x.remove());
  try {
    const r = await fetch(item.subs.startsWith('http') ? item.subs : `https://archive.org/download/${item.id}/${encodeURIComponent(item.subs)}`);
    let text = await r.text();
    if (!/^WEBVTT/.test(text)) {
      text = 'WEBVTT\n\n' + text.replace(/\r/g, '').replace(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/g, '$1:$2:$3.$4');
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }));
    const tr = el('track'); tr.kind = 'subtitles'; tr.label = 'English'; tr.srclang = 'en'; tr.src = url; tr.default = true;
    video.appendChild(tr);
  } catch {}
}
function closePlayer() {
  const p = $('#player'); const video = $('#video');
  if (player.hls) { player.hls.destroy(); player.hls = null; }
  video.pause(); video.removeAttribute('src'); video.load();
  p.hidden = true; player.item = null;
  clearTimeout(player.sleepTimer); player.sleepAt = 0;
  render();
}
function toggleFav() {
  const it = player.item; if (!it) return;
  const i = state.favs.indexOf(it.id);
  if (i >= 0) state.favs.splice(i, 1); else state.favs.push(it.id);
  LS.set('favs', state.favs);
  $('#p-fav').textContent = state.favs.includes(it.id) ? '★' : '☆';
}
function saveProgress() {
  const it = player.item, video = $('#video');
  if (!it || it.kind === 'live' || it.kind === 'radio') return;
  if (!video.duration || !isFinite(video.duration)) return;
  const now = Date.now();
  if (now - player.lastSave < 5000) return;
  player.lastSave = now;
  if (video.currentTime > video.duration - 20) { delete state.resume[it.id]; }
  else state.resume[it.id] = { pos: video.currentTime, dur: video.duration, at: now };
  LS.set('resume', state.resume);
}
function hideChromeSoon() {
  const p = $('#player');
  clearTimeout(p._t);
  p._t = setTimeout(() => { if (!p.hidden) p.classList.add('idle'); }, 3200);
}
function setSleep(minutes) {
  clearTimeout(player.sleepTimer);
  if (!minutes) { player.sleepAt = 0; pstatus(''); return; }
  player.sleepAt = Date.now() + minutes * 60000;
  player.sleepTimer = setTimeout(() => { closePlayer(); }, minutes * 60000);
  pstatus(`${t('sleepSet')} · ${minutes} ${t('minutes')}`);
}
function showSource() {
  const it = player.item; if (!it) return;
  const s = $('#p-sheet'); s.hidden = false;
  s.innerHTML = `<b>${esc(it.name)}</b><br>${esc(it.provenance || '')}<br>${it.rights ? esc(it.rights) + '<br>' : ''}<br>
    <span class="meta-line">${esc(it.url)}</span><br><br>
    ${it.page ? `<a class="ghost small" href="${esc(it.page)}" target="_blank" rel="noopener">Internet Archive page</a>` : ''}
    ${it.website ? ` <a class="ghost small" href="${esc(it.website)}" target="_blank" rel="noopener">Broadcaster site</a>` : ''}`;
  setTimeout(() => { s.hidden = true; }, 9000);
}

/* ------------------------------------------------------------------ settings */
function openSettings() {
  const m = $('#modal'); m.hidden = false;
  const card = el('div', 'sheet-card');
  card.appendChild(el('h3', null, esc(t('settings'))));
  const row = (label, hint, control) => { const f = el('div', 'field'); const l = el('div'); l.appendChild(el('div', null, esc(label))); if (hint) l.appendChild(el('div', 'meta-line', esc(hint))); f.appendChild(l); f.appendChild(control); return f; };
  const seg = (options, current, onPick) => {
    const s = el('div', 'seg');
    options.forEach(([val, label]) => { const b = el('button', null, esc(label)); b.setAttribute('aria-pressed', String(val === current)); b.addEventListener('click', () => { onPick(val); openSettings(); }); s.appendChild(b); });
    return s;
  };
  card.appendChild(row(t('language'), '', seg(LANGS, state.lang, (v) => { state.lang = v; LS.set('lang', v); render(); })));
  card.appendChild(row(t('theme'), '', seg([['dark', t('dark')], ['light', t('light')]], state.theme, (v) => { state.theme = v; LS.set('theme', v); document.documentElement.dataset.theme = v; })));
  card.appendChild(row(t('tvMode'), t('tvModeHint'), seg([['0', t('off')], ['1', 'On']], state.tv ? '1' : '0', (v) => { state.tv = v === '1'; LS.set('tv', state.tv); applyTvMode(); })));
  card.appendChild(row(t('kidsMode'), t('kidsHint'), seg([['0', t('off')], ['1', 'On']], state.kids ? '1' : '0', (v) => { state.kids = v === '1'; LS.set('kids', state.kids); render(); })));
  const about = el('div'); about.appendChild(el('h3', null, esc(t('about')))); about.appendChild(el('p', 'meta-line', esc(t('aboutBody'))));
  about.appendChild(el('p', 'meta-line', `Catalogue built ${CAT ? new Date(CAT.builtAt).toLocaleString() : ''} · ${CAT ? CAT.counts.live : 0} channels · ${CAT ? CAT.counts.radio : 0} stations · ${CAT ? CAT.counts.films : 0} films · ${CAT ? CAT.counts.series : 0} series`));
  card.appendChild(about);
  const close = el('button', 'btn', esc(t('close')));
  close.addEventListener('click', () => { m.hidden = true; });
  card.appendChild(close);
  m.innerHTML = ''; m.appendChild(card);
  m.addEventListener('click', (e) => { if (e.target === m) m.hidden = true; });
}

/* ------------------------------------------------------------------ television / remote */
function applyTvMode() {
  document.body.classList.toggle('tv', !!state.tv);
}
function focusables() {
  return [...document.querySelectorAll('.card,.tab,.btn,.chip,.pill,.ghost,.seg button,.brand,input')].filter((n) => n.offsetParent !== null && !n.disabled);
}
function moveFocus(dx, dy) {
  const list = focusables();
  if (!list.length) return;
  const cur = document.activeElement && list.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { list[0].focus(); list[0].scrollIntoView({ block: 'nearest', inline: 'center' }); return; }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const n of list) {
    if (n === cur) continue;
    const b = n.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const vx = bx - ax, vy = by - ay;
    if (dx && Math.sign(vx) !== Math.sign(dx)) continue;
    if (dy && Math.sign(vy) !== Math.sign(dy)) continue;
    if (dx && Math.abs(vy) > Math.abs(vx) * 1.6) continue;
    if (dy && Math.abs(vx) > Math.abs(vy) * 2.2) continue;
    const primary = dx ? Math.abs(vx) : Math.abs(vy);
    const secondary = dx ? Math.abs(vy) : Math.abs(vx);
    const score = primary + secondary * 2.4;
    if (score < bestScore) { bestScore = score; best = n; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }
}
document.addEventListener('keydown', (e) => {
  const p = $('#player');
  const inPlayer = p && !p.hidden;
  const tag = (e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea';
  if (inPlayer) {
    p.classList.remove('idle');
    hideChromeSoon();
    if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack') { e.preventDefault(); closePlayer(); return; }
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'MediaPlayPause') { e.preventDefault(); const v = $('#video'); v.paused ? v.play() : v.pause(); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); $('#video').currentTime -= 10; return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); $('#video').currentTime += 10; return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); $('#video').volume = Math.min(1, $('#video').volume + 0.1); pstatus(`Volume ${Math.round($('#video').volume * 100)}%`); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); $('#video').volume = Math.max(0, $('#video').volume - 0.1); pstatus(`Volume ${Math.round($('#video').volume * 100)}%`); return; }
    return;
  }
  if (e.key === 'Escape' || e.key === 'Backspace') { if ($('#modal').hidden === false) { $('#modal').hidden = true; e.preventDefault(); return; } if (state.tab !== 'home' || state.q) { e.preventDefault(); state.q = ''; setTab('home'); } return; }
  if (typing) { if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(0, 1); } return; }
  const map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (map[e.key]) { e.preventDefault(); moveFocus(...map[e.key]); return; }
  if (e.key === 'Enter') { const a = document.activeElement; if (a && a.tagName !== 'INPUT') { e.preventDefault(); a.click(); } }
});

/* ------------------------------------------------------------------ wiring */
function wire() {
  $('#btn-search').addEventListener('click', () => { state.q = ' '; state.q = ''; state.tab = 'search'; render(); const i = $('.searchbar input'); if (i) i.focus(); });
  $('#btn-settings').addEventListener('click', openSettings);
  document.querySelector('.brand').addEventListener('click', () => setTab('home'));
  $('#p-close').addEventListener('click', closePlayer);
  $('#p-play').addEventListener('click', () => { const v = $('#video'); v.paused ? v.play() : v.pause(); });
  $('#p-back10').addEventListener('click', () => { $('#video').currentTime -= 10; });
  $('#p-fwd10').addEventListener('click', () => { $('#video').currentTime += 10; });
  $('#p-fav').addEventListener('click', toggleFav);
  $('#p-info').addEventListener('click', showSource);
  $('#p-pip').addEventListener('click', async () => { const v = $('#video'); try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await v.requestPictureInPicture(); } catch {} });
  $('#p-sleep').addEventListener('click', () => { const opts = [0, 15, 30, 45, 60]; const cur = player.sleepAt ? Math.round((player.sleepAt - Date.now()) / 60000) : 0; const nextMin = opts[(opts.indexOf(cur) + 1) % opts.length]; setSleep(nextMin); $('#p-sleep').textContent = nextMin ? `${t('sleep')} ${nextMin}m` : t('sleep'); });
  $('#p-seek').addEventListener('input', (e) => { const v = $('#video'); if (v.duration) v.currentTime = (Number(e.target.value) / 1000) * v.duration; });
  const v = $('#video');
  v.addEventListener('timeupdate', () => {
    const seek = $('#p-seek');
    if (v.duration && isFinite(v.duration)) { seek.value = String((v.currentTime / v.duration) * 1000); $('#p-time').textContent = `${fmtTime(v.currentTime)} / ${fmtTime(v.duration)}`; }
    else $('#p-time').textContent = fmtTime(v.currentTime);
    saveProgress();
  });
  v.addEventListener('play', () => { $('#p-play').textContent = '❚❚'; });
  v.addEventListener('pause', () => { $('#p-play').textContent = '▶'; });
  v.addEventListener('ended', () => { saveProgress(); });
  v.addEventListener('error', () => { if (player.item) pstatus(t('failed')); });
  $('#player').addEventListener('mousemove', () => { const p = $('#player'); p.classList.remove('idle'); hideChromeSoon(); });
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; });
}

function goFullscreenOnce() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
  document.removeEventListener('pointerdown', goFullscreenOnce);
  document.removeEventListener('keydown', goFullscreenOnce);
}
document.addEventListener('pointerdown', goFullscreenOnce, { once: true });
document.addEventListener('keydown', goFullscreenOnce, { once: true });

async function boot() {
  document.documentElement.dataset.theme = state.theme;
  applyTvMode();
  wire();
  try {
    CAT = await loadCatalogue();
  } catch (e) {
    $('#splash').classList.add('gone');
    $('#app').hidden = false;
    view().appendChild(el('div', 'empty', esc(t('failed') + ' ' + e.message)));
    return;
  }
  $('#app').hidden = false;
  render();
  setTimeout(() => $('#splash').classList.add('gone'), 500);
  const first = view().querySelector('.card, .btn');
  if (state.tv && first) first.focus();
  if (/[?&]autoplay=1/.test(location.search)) {
    const id = new URLSearchParams(location.search).get('id');
    const it = id && findItem(id);
    if (it) play(it);
  }
  window.__datumtv = { state, play, render, catalogue: () => CAT, setTab, moveFocus, strings: STRINGS, t };
}
document.addEventListener('DOMContentLoaded', boot);
})();
