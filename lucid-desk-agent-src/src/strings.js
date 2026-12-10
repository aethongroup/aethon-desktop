'use strict';
// The card vocabulary. Keys are the phone panel's keys; the shell reads the key,
// never the Arabic. Arabic is written by hand to match the phone card's register
// (فصحى) so the two surfaces say the same words. Where the desktop differs from
// the phone, the desktop says the true thing rather than inheriting the phone's
// sentence, and the differing keys are marked below.
const AR = {
  'card.title': 'التحكم بالكمبيوتر',            // phone: التحكم بالهاتف (device word swapped)
  'card.status.on': 'التحكم بالكمبيوتر مُفعَّل.',
  'card.status.off_idle': 'التحكم بالكمبيوتر مُعطَّل. شغِّله من الأسفل ثم عُد.',
  'card.status.off_reading': 'التحكم بالكمبيوتر مُعطَّل. لا شيء يقرأ الشاشة.',
  'card.status.off_service': 'التحكم بالكمبيوتر مُعطَّل. البرنامج موقوف حتى تشغِّله مرة أخرى.',

  'card.setup.title': 'شغِّله - خطوتان',
  'card.setup.step1': 'ثبِّت LUCID. الملف غير موقَّع، فسيظهر More info ثم Run anyway.',
  'card.setup.step2': 'شغِّل «التحكم بالكمبيوتر» من إعدادات LUCID مرة واحدة.',

  'card.action.app_info': 'افتح مجلد تثبيت LUCID',
  'card.action.a11y_settings': 'افتح إعدادات لوحة المفاتيح',
  'card.action.notifications': 'اسمح بالإشعارات - حتى يعمل الإيقاف من البرامج الأخرى',
  'card.action.start': 'ابدأ المهمة',
  'card.action.running': 'جارٍ التنفيذ',
  'card.action.stop': 'إيقاف',
  'card.action.disable': 'أوقِف التحكم بالكمبيوتر',

  'card.task.title': 'المهمة: {instruction}',
  'card.notice.stop_anywhere_on': 'الإيقاف يعمل من أي مكان: الزر في البار العلوي، أو اختصار لوحة المفاتيح من أي برنامج.',
  'card.notice.stop_anywhere_off': 'الإيقاف من هذه الشاشة فقط، لأن اختصار لوحة المفاتيح غير مسجَّل.',

  'card.answer.deny': 'إلغاء',
  'card.answer.once': 'مرة واحدة',
  'card.answer.always': 'دايماً',

  // Desktop footer: names exactly what is touched. The phone's sentence is not
  // inherited, because the desktop touches more than the phone does.
  'card.foot': 'لا يُقرأ من الجهاز إلا الشاشة والحافظة والملفات التي تُطلب، ولا يُحفظ شيء ولا يُرسل. المهمة تفتح البرامج وتضغط وتكتب وتنقل الملفات وتحوِّلها، ولا ترسل إلى أحد ولا تصرف شيئاً قبل أن ترى الكلام وتوافق، ولا تكتب كلمة مرور. «إيقاف» ينهي المهمة من أي مكان، و«أوقِف التحكم بالكمبيوتر» يوقف البرنامج فلا يُقرأ شيء بعدها حتى تشغّله.',

  // The Arabic OCR pack is a Windows optional feature. The notice says what is about to happen, that
  // Windows will ask, and what happens if the person says no - a prompt with no stated alternative reads
  // as a demand. The declined line is the alternative, said plainly.
  'notice.ocr_installing': 'حزمة OCR العربي مش متسطبة، فهضيفها دلوقتي. ويندوز هيفتح نافذة موافقة، والتسطيب بياخد دقيقة تقريبًا. لو رفضت، هقولك إني مش قادر أقرا الكلام العربي على الشاشة، وتكمل باقي المهمة عادي.',
  'notice.ocr_declined': 'تمام، مش هضيف حزمة OCR العربي. مش هقدر أقرا الكلام العربي على الشاشة، وباقي المهمة شغالة عادي.',
};

const EN = {
  'card.title': 'Computer control',
  'card.status.on': 'Computer control is on.',
  'card.status.off_idle': 'Computer control is off. Turn it on below and come back.',
  'card.status.off_reading': 'Computer control is off. Nothing is reading the screen.',
  'card.status.off_service': 'Computer control is off. The program is stopped until you turn it on again.',

  'card.setup.title': 'Turn it on - two steps',
  'card.setup.step1': 'Install LUCID. The file is unsigned, so Windows shows More info, then Run anyway.',
  'card.setup.step2': 'Turn Computer control on once in LUCID settings.',

  'card.action.app_info': 'Open LUCID install folder',
  'card.action.a11y_settings': 'Open keyboard settings',
  'card.action.notifications': 'Allow notifications - so Stop works from other apps',
  'card.action.start': 'Start the task',
  'card.action.running': 'Running',
  'card.action.stop': 'Stop',
  'card.action.disable': 'Turn computer control off',

  'card.task.title': 'The task: {instruction}',
  'card.notice.stop_anywhere_on': 'Stop works from anywhere: the button in the top bar, or the keyboard shortcut from any app.',
  'card.notice.stop_anywhere_off': 'A running task can only be stopped from this screen, because the keyboard shortcut is not registered.',

  'card.answer.deny': 'Cancel',
  'card.answer.once': 'Allow once',
  'card.answer.always': 'Always',

  'card.foot': 'Nothing is read from this machine except the screen, the clipboard and the files you ask for, and nothing is kept or sent. The task opens programs, clicks, types, moves and converts files; it sends nothing to anyone and spends nothing before you see the words and approve, and it never types a password. Stop ends the task from anywhere, and Turn computer control off stops the program so nothing is read again until you turn it on.',

  'notice.ocr_installing': 'The Arabic OCR pack is not installed, so I am adding it now. Windows will ask for permission, and it takes about a minute. If you decline, I will say I cannot read Arabic text on the screen and carry on with the rest of the task.',
  'notice.ocr_declined': 'Fine, I will not add the Arabic OCR pack. I cannot read Arabic text on the screen, and the rest of the task carries on.'
};

const LANGS = { ar: AR, en: EN };

function t(key, lang) {
  const table = LANGS[lang] || AR;
  if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  if (Object.prototype.hasOwnProperty.call(AR, key)) return AR[key];
  return key;
}

function cardStrings(lang) {
  const table = LANGS[lang] || AR;
  const out = {};
  for (const k of Object.keys(AR)) out[k] = t(k, lang);
  return out;
}

module.exports = { t, cardStrings, AR, EN };
