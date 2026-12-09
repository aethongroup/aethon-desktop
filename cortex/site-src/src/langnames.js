// Each language named in its own language. Intl.DisplayNames gives this for free on a full ICU, but
// its data is uneven: on some builds it answers with the English name for sq, hy, eu and az, so the
// picker came out half native, half English. A curated table outlives that quirk, and it is the only
// way the list reads consistently.
export const ENDONYMS = {
  en: 'English', ar: 'العربية', af: 'Afrikaans', sq: 'Shqip', am: 'አማርኛ', hy: 'Հայերեն',
  az: 'Azərbaycan dili', eu: 'Euskara', be: 'Беларуская', bn: 'বাংলা', bs: 'Bosanski',
  bg: 'Български', ca: 'Català', ceb: 'Cebuano', ny: 'Chichewa', 'zh-CN': '简体中文',
  'zh-TW': '繁體中文', hr: 'Hrvatski', cs: 'Čeština', da: 'Dansk', nl: 'Nederlands', et: 'Eesti',
  tl: 'Filipino', fi: 'Suomi', fr: 'Français', fy: 'Frysk', gl: 'Galego', ka: 'ქართული',
  de: 'Deutsch', el: 'Ελληνικά', gu: 'ગુજરાતી', ht: 'Kreyòl ayisyen', ha: 'Hausa', he: 'עברית',
  hi: 'हिन्दी', hu: 'Magyar', is: 'Íslenska', ig: 'Igbo', id: 'Bahasa Indonesia', ga: 'Gaeilge',
  it: 'Italiano', ja: '日本語', jw: 'Basa Jawa', kn: 'ಕನ್ನಡ', kk: 'Қазақша', km: 'ខ្មែរ',
  rw: 'Ikinyarwanda', ko: '한국어', ku: 'Kurdî', ky: 'Кыргызча', lo: 'ລາວ', la: 'Latina',
  lv: 'Latviešu', lt: 'Lietuvių', mk: 'Македонски', mg: 'Malagasy', ms: 'Bahasa Melayu',
  ml: 'മലയാളം', mt: 'Malti', mi: 'Māori', mr: 'मराठी', mn: 'Монгол', my: 'မြန်မာ', ne: 'नेपाली',
  no: 'Norsk', ps: 'پښتو', fa: 'فارسی', pl: 'Polski', pt: 'Português', pa: 'ਪੰਜਾਬੀ', ro: 'Română',
  ru: 'Русский', gd: 'Gàidhlig', sr: 'Српски', sn: 'ChiShona', sd: 'سنڌي', si: 'සිංහල',
  sk: 'Slovenčina', sl: 'Slovenščina', so: 'Soomaali', es: 'Español', su: 'Basa Sunda',
  sw: 'Kiswahili', sv: 'Svenska', tg: 'Тоҷикӣ', ta: 'தமிழ்', te: 'తెలుగు', th: 'ไทย', tr: 'Türkçe',
  uk: 'Українська', ur: 'اردو', ug: 'ئۇيغۇرچە', uz: 'Oʻzbekcha', vi: 'Tiếng Việt', yi: 'ייִדיש',
  or: 'ଓଡ଼ିଆ', co: 'Corsu', haw: 'ʻŌlelo Hawaiʻi',
};
