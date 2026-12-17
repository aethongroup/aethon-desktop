/* The in-place code explainer, carried over from the classroom app unchanged: it reads the code
   the way a teacher would and says, in the app's own language, what each part is for, and what a
   runtime error means. It runs in the page: no model call, no key, no network. */
window.EXPLAIN = (function () {
/* Al-Hayat - the in-place code explainer.
   Works offline, no API key, no model call: it reads the code the way a teacher
   would and says, in the classroom's language, what each part is for - and what a
   runtime error means.

   Two languages, both written by hand. English is not a translation of the Arabic:
   it is the same explanations said the way an English-speaking teacher says them,
   because a panel that reads like a translated form is worse than no panel. */

const AR = {
  assign: (n) => 'بيحط في المتغير ' + n + ' القيمة اللي على الشمال',
  print: 'بيطبع النتيجة على الشاشة',
  input: 'بياخد قيمة من المستخدم',
  if: 'بيتأكد من شرط: لو صح ينفذ اللي جوه',
  elif: 'شرط تاني بيتجرب لو اللي قبله ما اتحققش',
  else: 'لو كل الشروط اللي فوق غلط، ينفذ اللي هنا',
  for: (v, it) => 'بيلف على كل عنصر في ' + it + ' ويحطه في ' + v + ' واحد واحد',
  while: 'بيفضل يكرر اللي جوه طول ما الشرط صح',
  def: (n, a) => 'بيعمل دالة اسمها ' + n + (a ? ' بتاخد (' + a + ')' : ' من غير مدخلات'),
  cls: (n) => 'بيعمل كلاس (قالب) اسمه ' + n,
  ret: 'بيرجع النتيجة للجزء اللي نادى الدالة',
  call: (n) => 'بينادي ' + n + ' عشان ينفذ شغلها',
  imp: (m) => 'بيستدعي مكتبة ' + m + ' عشان يستخدم أدواتها',
  comment: 'ده تعليق: ملاحظة للمبرمج والكمبيوتر بيتجاهلها',
  open: 'بيفتح ملف عشان يقرا منه أو يكتب فيه',
  loopEnd: 'نهاية التكرار، ويرجع لأول سطر في اللوب',
  list: (n) => 'بيعمل قايمة اسمها ' + n,
  dict: (n) => 'بيعمل قاموس (مفتاح: قيمة) اسمه ' + n,
  compare: 'بيقارن قيمتين وبيرجع صح أو غلط',
  math: 'عملية حسابية',
  other: 'سطر عادي بيتنفذ بالترتيب',
  closeBrace: 'قوس إغلاق: بيقفل البلوك اللي قبله',
  openBrace: 'قوس فتح: بيبدأ بلوك جديد',
};

const EN = {
  assign: (n) => 'puts the value on the right into ' + n,
  print: 'prints the result on the screen',
  input: 'asks the user for a value',
  if: 'checks a condition: if it is true, the lines inside run',
  elif: 'a second condition, tried when the one above was false',
  else: 'runs when every condition above was false',
  for: (v, it) => 'goes through ' + it + ' one item at a time, putting each one in ' + v,
  while: 'keeps repeating the lines inside as long as the condition stays true',
  def: (n, a) => 'defines a function called ' + n + (a ? ' that takes (' + a + ')' : ' that takes nothing'),
  cls: (n) => 'defines a class (a template) called ' + n,
  ret: 'hands the result back to whoever called the function',
  call: (n) => 'calls ' + n + ' to do its job',
  imp: (m) => 'brings in the ' + m + ' library so its tools can be used',
  comment: 'a comment: a note for the reader, which the computer skips',
  open: 'opens a file to read from or write to',
  loopEnd: 'the end of the loop; it goes back to the loop\'s first line',
  list: (n) => 'makes a list called ' + n,
  dict: (n) => 'makes a dictionary (key: value) called ' + n,
  compare: 'compares two values and gives true or false',
  math: 'a bit of arithmetic',
  other: 'an ordinary line, run in order',
  closeBrace: 'a closing brace: it ends the block above it',
  openBrace: 'an opening brace: it starts a new block',
};

const TAGS = {
  ar: {
    steps: {
      import: 'بيجهز المكتبات اللي هيستخدمها',
      input: 'بياخد بيانات من المستخدم',
      assign: 'بيخزن القيم في متغيرات',
      cond: 'بيتأكد من شروط وبياخد قرار',
      loop: 'بيلف على البيانات',
      def: 'بيعرف دالة أو أكتر',
      print: 'بيطبع النتيجة',
      return: 'بيرجع نتيجة',
      file: 'بيشتغل على ملف',
      error: 'بيحمي الكود من الأخطاء',
    },
    summaryJoin: '، و',
    summaryEnd: '.',
    summaryFlat: 'الكود ده مجموعة سطور بتتنفذ بالترتيب من فوق لتحت.',
    roles: {
      counter: 'عداد اللوب',
      acc: 'بيجمع عليه (مجموع/عداد)',
      plain: 'متغير عادي',
      list: 'قايمة',
      dict: 'قاموس',
      input: 'قيمة من المستخدم',
      number: 'رقم بعد التحويل',
      text: 'نص',
      bool: 'صح/غلط',
      func: 'دالة',
    },
    htmlNames: {
      div: 'صندوق/قسم في الصفحة', p: 'فقرة نص', h1: 'عنوان كبير', h2: 'عنوان', h3: 'عنوان أصغر',
      ul: 'قايمة نقط', ol: 'قايمة أرقام', li: 'عنصر في القايمة', a: 'رابط', img: 'صورة',
      button: 'زرار', input: 'خانة إدخال', form: 'فورم', table: 'جدول', tr: 'صف في الجدول',
      td: 'خلية في الجدول', script: 'كود جافاسكريبت', style: 'تنسيق', body: 'جسم الصفحة', head: 'إعدادات الصفحة',
    },
    htmlOpen: 'بيعمل ',
    htmlClose: 'بيقفل ',
    cssStart: (sel) => 'بيبدأ تنسيق لـ ' + sel,
    cssEnd: 'نهاية التنسيق',
    cssProp: (p, v) => 'بيظبط ' + p + ' على ' + v,
    cssProps: {
      color: 'لون النص', 'background-color': 'لون الخلفية', 'background': 'خلفية', 'font-size': 'حجم الخط',
      'font-family': 'نوع الخط', margin: 'مسافة من بره', padding: 'مسافة من جوه', display: 'طريقة العرض',
      width: 'العرض', height: 'الطول', border: 'إطار', 'border-radius': 'استدارة الحواف',
      'text-align': 'محاذاة النص', 'flex-direction': 'اتجاه الترتيب', gap: 'المسافة بين العناصر',
      'justify-content': 'توزيع العناصر أفقي', 'align-items': 'توزيع العناصر رأسي', position: 'طريقة التثبيت',
      'top': 'المسافة من فوق', 'left': 'المسافة من الشمال', 'z-index': 'الطبقة', 'opacity': 'الشفافية',
    },
    sql: {
      select: 'بيختار بيانات من الجدول',
      from: (t) => 'من الجدول ' + t,
      where: (c) => 'بياخد الصفوف اللي تحقق الشرط: ' + c,
      join: 'بيربط جدول تاني',
      change: 'بيعدل بيانات في الجدول',
      order: 'بيرتب النتيجة',
    },
  },
  en: {
    steps: {
      import: 'sets up the libraries it will use',
      input: 'takes data from the user',
      assign: 'stores values in variables',
      cond: 'checks conditions and makes a decision',
      loop: 'goes round the data',
      def: 'defines one or more functions',
      print: 'prints the result',
      return: 'returns a result',
      file: 'works on a file',
      error: 'guards the code against errors',
    },
    summaryJoin: ', and ',
    summaryEnd: '.',
    summaryFlat: 'This code is a set of lines that run in order, top to bottom.',
    roles: {
      counter: 'loop counter',
      acc: 'adds up (total or counter)',
      plain: 'ordinary variable',
      list: 'list',
      dict: 'dictionary',
      input: 'value from the user',
      number: 'number after conversion',
      text: 'text',
      bool: 'true or false',
      func: 'function',
    },
    htmlNames: {
      div: 'a box or section on the page', p: 'a paragraph of text', h1: 'a big heading', h2: 'a heading',
      h3: 'a smaller heading', ul: 'a bulleted list', ol: 'a numbered list', li: 'one item in the list',
      a: 'a link', img: 'an image', button: 'a button', input: 'a text field', form: 'a form',
      table: 'a table', tr: 'a row in the table', td: 'a cell in the table', script: 'JavaScript code',
      style: 'styling', body: 'the page body', head: 'the page settings',
    },
    htmlOpen: 'opens ',
    htmlClose: 'closes ',
    cssStart: (sel) => 'starts the styling for ' + sel,
    cssEnd: 'the end of this block of styling',
    cssProp: (p, v) => 'sets ' + p + ' to ' + v,
    cssProps: {
      color: 'the text colour', 'background-color': 'the background colour', 'background': 'the background',
      'font-size': 'the font size', 'font-family': 'the font', margin: 'the space outside it',
      padding: 'the space inside it', display: 'how it is laid out', width: 'the width', height: 'the height',
      border: 'the border', 'border-radius': 'how round the corners are', 'text-align': 'how the text lines up',
      'flex-direction': 'the direction of the row', gap: 'the space between items',
      'justify-content': 'how items spread across', 'align-items': 'how items line up down',
      position: 'how it is pinned', 'top': 'the distance from the top', 'left': 'the distance from the left',
      'z-index': 'which layer it sits on', 'opacity': 'how transparent it is',
    },
    sql: {
      select: 'picks columns out of the table',
      from: (t) => 'from the table ' + t,
      where: (c) => 'keeps only the rows that match: ' + c,
      join: 'joins a second table to it',
      change: 'changes data in the table',
      order: 'sorts the result',
    },
  },
};

/* One line -> one sentence in the classroom's language, plus a tag used for the summary. */
function words(ui) {
  const k = String(ui || 'ar').slice(0, 2);
  return { W: k === 'en' ? EN : AR, T: TAGS[k === 'en' ? 'en' : 'ar'] };
}

function indentOf(line) {
  const m = line.match(/^[ \t]*/);
  return m ? m[0].replace(/\t/g, '    ').length : 0;
}

function clean(code) {
  return String(code || '').replace(/\r\n?/g, '\n');
}

function langFamily(lang) {
  const l = String(lang || 'python').toLowerCase();
  if (['python', 'py'].includes(l)) return 'python';
  if (['javascript', 'js', 'typescript', 'ts'].includes(l)) return 'js';
  if (['html'].includes(l)) return 'html';
  if (['css'].includes(l)) return 'css';
  if (['sql'].includes(l)) return 'sql';
  if (['c', 'cpp', 'c++', 'java', 'csharp', 'cs', 'kotlin'].includes(l)) return 'c';
  return 'python';
}

const AR_ONLY = {
  quickFn: 'بيعمل دالة سريعة اسمها ',
  countedLoop: 'لوب بعداد: بيكرر عدد مرات معروف',
  rangeLoop: (v, r) => 'بيلف ' + v + ' من ' + (r || '0') + ' بعدد المرات اللي في range',
  condColon: ': ',
  retValue: ' القيمة: ',
  printArgs: ': ',
  tryDo: 'بيتعامل مع الأخطاء: جرب الكود ده',
  tryCatch: 'بيتعامل مع الأخطاء: لو حصل خطأ يتصرف',
  break: 'بيوقف اللوب خلاص',
  continue: 'بيسيب اللفة دي ويكمل اللي بعدها',
  pass: 'مفيش حاجة (سطر فاضي مقصود)',
  addText: (n) => 'بيضيف نص جديد على ' + n,
  addValue: (n, v) => 'بيزود على ' + n + ' القيمة ' + v,
  setValue: (n, v) => 'بيحط في ' + n + ' قيمة ' + v,
  takeInput: (n) => 'بياخد قيمة من المستخدم ويحطها في ' + n,
  convert: (n, v) => 'بيحول القيمة ويحطها في ' + n + ': ' + v,
  element: (tag) => 'عنصر ' + tag,
};

const EN_ONLY = {
  quickFn: 'defines a short arrow function called ',
  countedLoop: 'a counted loop: it repeats a known number of times',
  rangeLoop: (v, r) => 'goes through the range ' + (r || '0') + ', putting each number in ' + v,
  condColon: ': ',
  retValue: ' - the value is ',
  printArgs: ': ',
  tryDo: 'handles errors: try the code below',
  tryCatch: 'handles errors: if something goes wrong, deal with it',
  break: 'leaves the loop for good',
  continue: 'skips the rest of this round and starts the next one',
  pass: 'does nothing here, on purpose',
  addText: (n) => 'adds more text onto ' + n,
  addValue: (n, v) => 'adds ' + v + ' onto ' + n,
  setValue: (n, v) => 'sets ' + n + ' to ' + v,
  takeInput: (n) => 'takes a value from the user and puts it in ' + n,
  convert: (n, v) => 'converts a value and puts it in ' + n + ': ' + v,
  element: (tag) => 'the ' + tag + ' element',
};

function explainLine(src, lang, ctx = {}, ui = 'ar') {
  const { W, T } = words(ui);
  const X = ui && String(ui).slice(0, 2) === 'en' ? EN_ONLY : AR_ONLY;
  const raw = src.replace(/\s+$/, '');
  const t = raw.trim();
  if (!t) return { say: '', ar: '', tag: 'blank' };
  if (/^(\/\/|#|--|\/\*|\*)/.test(t) && !/^#include|^#define/.test(t)) return { say: W.comment, ar: W.comment, tag: 'comment' };

  const fam = langFamily(lang);
  const out = (say, tag) => ({ say, ar: say, tag });

  /* a line that is only a brace is the end or the start of a block, and saying "an ordinary
     line" about it teaches nothing. */
  if (/^\}\s*[;,)]*$/.test(t)) return out(W.closeBrace, 'block');
  if (/^\{\s*$/.test(t)) return out(W.openBrace, 'block');

  if (fam === 'python' || fam === 'js' || fam === 'c') {
    let m;
    if ((m = t.match(/^(?:from\s+([\w.]+)\s+)?import\s+([\w.,\s*{}]+)/))) return out(W.imp(m[1] || m[2].split(',')[0].trim()), 'import');
    if ((m = t.match(/^(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)/))) return out(W.def(m[1], m[2].trim()), 'def');
    if ((m = t.match(/^(?:export\s+)?(?:default\s+)?class\s+(\w+)/))) return out(W.cls(m[1]), 'class');
    if ((m = t.match(/^(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/))) return out(W.def(m[1], m[2].trim()), 'def');
    if ((m = t.match(/^(?:const|let|var)\s+(\w+)\s*=\s*(?:\([^)]*\)|\w+)\s*=>/))) return out(X.quickFn + m[1], 'def');
    if ((m = t.match(/^for\s*\(?\s*(?:let|var|const)?\s*(\w+)\s+(?:in|of)\s+([^:)]+)/))) return out(W.for(m[1], m[2].trim()), 'loop');
    if ((m = t.match(/^for\s*\(.*\)\s*[:{]?$/))) return out(X.countedLoop, 'loop');
    if ((m = t.match(/^for\s+(\w+)\s+in\s+range\(([^)]*)\)/))) return out(X.rangeLoop(m[1], m[2].trim()), 'loop');
    if ((m = t.match(/^while\s+(.+?):?\{?$/))) return out(W.while + X.condColon + m[1].trim(), 'loop');
    if ((m = t.match(/^if\s+(.+?):?\{?$/))) return out(W.if + ' (' + m[1].trim() + ')', 'cond');
    if ((m = t.match(/^elif\s+(.+?):?$/)) || (m = t.match(/^else\s+if\s*\((.+)\)/))) return out(W.elif + ' (' + m[1].trim() + ')', 'cond');
    if (/^else\s*[:{]?$/.test(t)) return out(W.else, 'cond');
    if (/^return\b/.test(t)) return out(W.ret + (/return\s+(.+)/.test(t) ? X.retValue + t.replace(/^return\s+/, '') : ''), 'return');
    if (/^(print|console\.log|console\.info|cout|System\.out\.println|printf)\b/.test(t)) return out(W.print + ' ' + (t.match(/\(([\s\S]*)\)\s*;?$/) ? X.printArgs + t.match(/\(([\s\S]*)\)\s*;?$/)[1].slice(0, 60) : ''), 'print');
    if (/^input\s*\(|^prompt\s*\(/.test(t)) return out(W.input, 'input');
    if (/^(try|except|catch|finally|raise|throw)\b/.test(t)) return out(/^(try)/.test(t) ? X.tryDo : X.tryCatch, 'error');
    if ((m = t.match(/^with\s+open\s*\(([^)]*)\)/))) return out(W.open + ' ' + m[1], 'file');
    if ((m = t.match(/^(?:break|continue|pass)\b/))) return out(t.startsWith('break') ? X.break : t.startsWith('continue') ? X.continue : X.pass, 'flow');

    /* a declaration is an assignment with a keyword in front of it: `const name = "x"` is the
       same sentence as `name = "x"`, and before this the JS declaration fell through to
       "a plain line" - which is what the students saw for their first line of code. */
    if ((m = t.match(/^(?:const|let|var|final|val)\s+([A-Za-z_$][\w$]*)\s*(\+=|-=|=)\s*(.+)$/)) ||
        (m = t.match(/^([A-Za-z_$][\w$]*)\s*(\+=|-=|=)\s*(.+)$/))) {
      const name = m[1];
      const val = m[3].trim();
      if (m[2] === '+=' && /["'`]/.test(val)) return out(X.addText(name), 'assign');
      if (m[2] === '+=') return out(X.addValue(name, val), 'assign');
      if (/^\[\s*\]?$/.test(val) || /^list\(/.test(val)) return out(W.list(name), 'assign');
      if (/^\{/.test(val)) return out(W.dict(name), 'assign');
      if (/^(input|prompt)\s*\(/.test(val)) return out(X.takeInput(name), 'input');
      if (/^(int|float|str|bool|Number|String|parseInt|parseFloat)\s*\(/.test(val)) return out(X.convert(name, val.slice(0, 50)), 'assign');
      return out(X.setValue(name, val.slice(0, 60)), 'assign');
    }
    if ((m = t.match(/^([\w.]+)\s*\(([\s\S]*)\)\s*(?:=>\s*)?\{?;?$/))) return out(W.call(m[1]), 'call');
    if (/[=!<>]=|===|!==/.test(t)) return out(W.compare, 'cond');
    if (/^[\w.]+\s*[-+*/%]\s*[\w.]+/.test(t)) return out(W.math, 'math');
    return out(W.other, 'other');
  }

  if (fam === 'html') {
    const m = t.match(/^<\s*\/?\s*([a-z0-9-]+)/i);
    if (m) {
      const tag = m[1].toLowerCase();
      const what = T.htmlNames[tag] || X.element(tag);
      return out((t.startsWith('</') ? T.htmlClose : T.htmlOpen) + what + ' <' + tag + '>', 'html');
    }
    return out(W.other, 'html');
  }

  if (fam === 'css') {
    if (/^[.#\w\[:][^{]*\{$/.test(t)) return out(T.cssStart(t.replace('{', '').trim()), 'css');
    if (/^\}/.test(t)) return out(T.cssEnd, 'css');
    const m = t.match(/^([\w-]+)\s*:\s*(.+?);?$/);
    if (m) return out(T.cssProp(T.cssProps[m[1]] || m[1], m[2].trim()), 'css');
    return out(W.other, 'css');
  }

  if (fam === 'sql') {
    if (/^select\b/i.test(t)) return out(T.sql.select, 'sql');
    if (/^from\b/i.test(t)) return out(T.sql.from(t.replace(/^from\s+/i, '')), 'sql');
    if (/^where\b/i.test(t)) return out(T.sql.where(t.replace(/^where\s+/i, '')), 'sql');
    if (/^join\b/i.test(t)) return out(T.sql.join, 'sql');
    if (/^(insert|update|delete)\b/i.test(t)) return out(T.sql.change, 'sql');
    if (/^order\s+by\b/i.test(t)) return out(T.sql.order, 'sql');
    return out(W.other, 'sql');
  }

  return out(W.other, 'other');
}

/* Whole snippet -> per-line sentences + a short overall summary + what the variables hold. */
function explain(code, lang, ui = 'ar') {
  const { T } = words(ui);
  const src = clean(code);
  const lines = src.split('\n');
  const out = [];
  const tags = new Set();
  const vars = [];
  const seenVar = new Set();

  lines.forEach((line, i) => {
    const info = explainLine(line, lang, {}, ui);
    tags.add(info.tag);
    out.push({ n: i + 1, src: line, say: info.say, ar: info.say, tag: info.tag });
    const t = line.trim();

    const forM = t.match(/^(?:for\s+(\w+)\s+in\s+range\(|for\s*\(\s*(?:let|var|const)?\s*(\w+)\s*=|for\s+(\w+)\s+in\s+)/);
    if (forM) {
      const name = forM[1] || forM[2] || forM[3];
      if (name && !seenVar.has(name)) { seenVar.add(name); vars.push({ name, role: T.roles.counter }); }
    }
    const asg = t.match(/^(?:const|let|var|final|val)\s+([A-Za-z_$][\w$]*)\s*(\+=|-=|=)\s*(.+)$/) || t.match(/^([A-Za-z_$][\w$]*)\s*(\+=|-=|=)\s*(.+)$/);
    if (asg && asg[2] === '+=' && seenVar.has(asg[1])) {
      const v = vars.find((x) => x.name === asg[1]);
      if (v) v.role = T.roles.acc;
    }
    if (asg && !seenVar.has(asg[1])) {
      seenVar.add(asg[1]);
      let role = T.roles.plain;
      if (asg[2] === '+=') role = T.roles.acc;
      else if (/^\[/.test(asg[3])) role = T.roles.list;
      else if (/^\{/.test(asg[3])) role = T.roles.dict;
      else if (/^(input|prompt)\s*\(/.test(asg[3])) role = T.roles.input;
      else if (/^(int|float|Number|parseInt|parseFloat)\s*\(/.test(asg[3])) role = T.roles.number;
      else if (/^["'`]/.test(asg[3])) role = T.roles.text;
      else if (/^(True|False|true|false)$/.test(asg[3])) role = T.roles.bool;
      vars.push({ name: asg[1], role });
    }
    const defM = t.match(/^(?:async\s+)?def\s+(\w+)|^(?:async\s+)?function\s+(\w+)/);
    if (defM) {
      const name = defM[1] || defM[2];
      if (!seenVar.has(name)) { seenVar.add(name); vars.push({ name, role: T.roles.func }); }
    }
  });

  const order = ['import', 'input', 'assign', 'cond', 'loop', 'def', 'print', 'return', 'file', 'error'];
  const steps = order.filter((k) => tags.has(k)).map((k) => T.steps[k]);

  const en = String(ui || 'ar').slice(0, 2) === 'en';
  const top = steps.slice(0, 5);
  const joined = en
    ? (top.length > 1 ? top.slice(0, -1).join(', ') + ', and ' + top[top.length - 1] : top.join(''))
    : top.join(T.summaryJoin);
  const summary = steps.length ? (en ? 'This code ' : 'الكود ده ') + joined + T.summaryEnd : T.summaryFlat;

  return { summary, lines: out, vars, tags: Array.from(tags) };
}

/* A runtime error in the user's words: what it means, why it happened, how to fix it. */
const ERRORS = [
  {
    re: /IndentationError|unexpected indent|expected an indented block/i,
    ar: {
      title: 'مسافات البداية (Indentation)',
      meaning: 'بايثون بتعتمد على المسافات في أول السطر عشان تعرف إيه جوه اللوب أو الشرط وإيه بره.',
      why: 'في سطر مسافته غلط: يا إما زودت مسافة، يا إما السطر اللي جوه اللوب/الشرط مش متزحزح لليمين.',
      fix: ['خلي كل سطر جوه اللوب أو الشرط بنفس عدد المسافات (4 مسافات عادة).', 'امسح أي مسافات زيادة في آخر السطور.', 'متخلطش تابات ومسافات في نفس الملف.'],
    },
    en: {
      title: 'Indentation',
      meaning: 'Python reads the spaces at the start of a line to know what is inside the loop or the condition and what is outside it.',
      why: 'One line has the wrong amount of space: either too much, or the line that belongs inside the loop or condition is not pushed in.',
      fix: ['Give every line inside the loop or condition the same spaces (4 is usual).', 'Delete any extra spaces at the end of lines.', 'Do not mix tabs and spaces in one file.'],
    },
  },
  {
    re: /SyntaxError: invalid syntax|SyntaxError: unexpected EOF|unexpected token/i,
    ar: {
      title: 'خطأ في الكتابة (Syntax)',
      meaning: 'بايثون مش فاهم السطر ده أصلاً، فمش قادر يشتغل.',
      why: 'غالباً ناقص أقواس، أو نقطتين (:) بعد if/for/def، أو علامة تنصيص مش مقفولة.',
      fix: ['اتأكد إن كل قوس فاتح ليه قوس قافل.', 'بعد if/for/while/def لازم نقطتين :', 'اتأكد إن علامات التنصيص " " أو \' \' مقفولة.'],
    },
    en: {
      title: 'Syntax error',
      meaning: 'Python cannot read this line at all, so it never gets to run it.',
      why: 'Usually a missing bracket, a missing colon (:) after if/for/def, or a quote that was never closed.',
      fix: ['Check that every opening bracket has a closing one.', 'if/for/while/def need a colon at the end.', 'Check that quotes " " or \' \' are closed.'],
    },
  },
  {
    re: /NameError: name ['"]([^'"]+)['"] is not defined|ReferenceError: ([\w$]+) is not defined/i,
    ar: {
      title: 'اسم مش موجود',
      meaning: 'الكود بيستخدم اسم (متغير أو دالة) لسه ماتعرفش.',
      why: 'يا إما كتبت الاسم غلط، يا إما عرّفته بعد مكان استخدامه، يا إما عرّفته جوه دالة ومش شايفه بره.',
      fix: ['اتأكد من spelling الاسم (حروف كبيرة وصغيرة بتفرق).', 'عرّف المتغير قبل ما تستخدمه.', 'لو جوه دالة، مرر القيمة كـ parameter.'],
    },
    en: {
      title: 'That name does not exist yet',
      meaning: 'The code uses a name - a variable or a function - that has not been defined.',
      why: 'Either the name is spelled differently from where it was defined, or it is defined further down than it is used, or it was defined inside a function and cannot be seen outside it.',
      fix: ['Check the spelling; capital and small letters are different names.', 'Define the variable before you use it.', 'If it is inside a function, pass the value in as a parameter.'],
    },
  },
  {
    re: /TypeError: can only concatenate str|unsupported operand type|TypeError: .*not supported between/i,
    ar: {
      title: 'خلط بين نوعين (Type)',
      meaning: 'بتجمع أو تقارن نوعين مختلفين، زي نص مع رقم.',
      why: 'المدخل من input() بيرجع نص، فلو عايز تحسب بيه لازم تحوله لرقم.',
      fix: ['استخدم int() أو float() على المدخل: int(input("..."))', 'أو حّول الرقم لنص بـ str() قبل الجمع مع نص.'],
    },
    en: {
      title: 'Mixing two types',
      meaning: 'You are adding or comparing two different kinds of thing, such as text and a number.',
      why: 'Whatever comes back from input() is text, so to do arithmetic with it you have to convert it to a number first.',
      fix: ['Convert the input: int(input("...")) or float(input("...")).', 'Or turn the number into text with str() before adding it to text.'],
    },
  },
  {
    re: /ValueError: invalid literal for int|ValueError: could not convert/i,
    ar: {
      title: 'قيمة مش رقمية',
      meaning: 'بيحاول يحول نص لرقم والنص مش رقم.',
      why: 'المستخدم كتب حروف أو ساب الخانة فاضية.',
      fix: ['اتأكد إن المدخل رقم قبل التحويل.', 'استخدم try/except ValueError واطلب من المستخدم يدخل تاني.'],
    },
    en: {
      title: 'That is not a number',
      meaning: 'The code is converting text to a number, and the text is not a number.',
      why: 'The user typed letters, or left the field empty.',
      fix: ['Check the input is a number before converting it.', 'Use try/except ValueError and ask the user again.'],
    },
  },
  {
    re: /IndexError: list index out of range/i,
    ar: {
      title: 'اندكس بره القايمة',
      meaning: 'بتطلب عنصر برقم أكبر من عدد عناصر القايمة.',
      why: 'القايمة فيها 3 عناصر وأنت بتطلب العنصر رقم 5، أو اللفة زادت عن آخر عنصر.',
      fix: ['آخر عنصر رقمه len(list)-1.', 'استخدم range(len(list)) في اللوب.', 'اتأكد إن القايمة مش فاضية.'],
    },
    en: {
      title: 'Asking for an item that is not there',
      meaning: 'You are asking for an item by a position number larger than the list has.',
      why: 'The list has 3 items and you are asking for item 5, or the loop ran past the last item.',
      fix: ['The last item is at len(list) - 1.', 'Use range(len(list)) in the loop.', 'Check the list is not empty.'],
    },
  },
  {
    re: /KeyError: '?([^'\n]+)'?/i,
    ar: {
      title: 'مفتاح مش موجود في القاموس',
      meaning: 'بتقرأ مفتاح القاموس مش موجود.',
      why: 'الاسم/المفتاح مكتوب غلط أو لسه ماتحطش في القاموس.',
      fix: ['استخدم dict.get(key, default) بدل dict[key].', 'اتأكد من اسم المفتاح بالظبط.'],
    },
    en: {
      title: 'That key is not in the dictionary',
      meaning: 'You are reading a key the dictionary does not have.',
      why: 'The key is spelled differently, or it was never put into the dictionary.',
      fix: ['Use dict.get(key, default) instead of dict[key].', 'Check the key name exactly.'],
    },
  },
  {
    re: /ZeroDivisionError/i,
    ar: {
      title: 'قسمة على صفر',
      meaning: 'بتقسم على صفر، والرياضيات مش بتسمح بده.',
      why: 'المقام طلع صفر، غالباً من مدخل المستخدم أو مجموع لسه فاضي.',
      fix: ['اتأكد إن المقام مش صفر قبل القسمة: if b != 0:', 'لو المقام مجموع، اتأكد إن فيه عناصر.'],
    },
    en: {
      title: 'Dividing by zero',
      meaning: 'The code divides by zero, and arithmetic does not allow that.',
      why: 'The bottom of the division came out as zero, usually from user input or from a total that is still empty.',
      fix: ['Check it is not zero before dividing: if b != 0:', 'If it is a total, check there are items in it.'],
    },
  },
  {
    re: /ModuleNotFoundError: No module named '([^']+)'|Cannot find module '([^']+)'/i,
    ar: {
      title: 'مكتبة مش متسطبة',
      meaning: 'الكود محتاج مكتبة مش موجودة على الجهاز.',
      why: 'المكتبة مش متسطبة، أو الاسم مكتوب غلط.',
      fix: ['سطّبها: pip install <اسم المكتبة>', 'اتأكد من الاسم بالظبط.', 'شغّل الكود من نفس الفولدر اللي فيه الملف.'],
    },
    en: {
      title: 'That library is not installed',
      meaning: 'The code needs a library that is not on this machine.',
      why: 'The library was never installed, or its name is written differently.',
      fix: ['Install it: pip install <library>', 'Check the name is exact.', 'Run the code from the same folder as the file.'],
    },
  },
  {
    re: /AttributeError: '([^']+)' object has no attribute '([^']+)'/i,
    ar: {
      title: 'خاصية مش موجودة',
      meaning: 'بتطلب من الكائن حاجة مش عنده.',
      why: 'غالباً الاسم غلط، أو الكائن من نوع تاني غير اللي متوقع.',
      fix: ['اتأكد من اسم الدالة/الخاصية.', 'اطبع type() للكائن عشان تعرف نوعه.'],
    },
    en: {
      title: 'That object does not have this',
      meaning: 'You are asking the object for something it does not have.',
      why: 'Usually the name is wrong, or the object is a different kind than you expect.',
      fix: ['Check the name of the method or attribute.', 'Print type() of the object to see what it really is.'],
    },
  },
  {
    re: /Cannot read properties of undefined|Cannot read properties of null|is not a function/i,
    ar: {
      title: 'قيمة فاضية في جافاسكريبت',
      meaning: 'الكود بيقرأ من عنصر مش موجود (undefined أو null).',
      why: 'العنصر لسه مloadش في الصفحة، أو الـ id غلط، أو الدالة مش موجودة.',
      fix: ['اتأكد إن id العنصر مظبوط.', 'شغّل السكربت بعد ما الصفحة تحمل (defer أو DOMContentLoaded).', 'استخدم optional chaining: obj?.prop'],
    },
    en: {
      title: 'Reading from nothing in JavaScript',
      meaning: 'The code reads from an element that is not there (undefined or null).',
      why: 'The element has not loaded yet, or the id is wrong, or the function does not exist.',
      fix: ['Check the element id is exact.', 'Run the script after the page has loaded (defer or DOMContentLoaded).', 'Use optional chaining: obj?.prop'],
    },
  },
  {
    re: /Maximum call stack size exceeded|RecursionError/i,
    ar: {
      title: 'دالة بتنادي نفسها بلا توقف',
      meaning: 'في تكرار لا نهائي: الدالة بتفضل تنادي نفسها.',
      why: 'ناقص شرط التوقف (base case) في الدالة التكرارية.',
      fix: ['حط شرط توقف أول الدالة.', 'اتأكد إن الشرط بيوصل للـ base case فعلاً.'],
    },
    en: {
      title: 'A function that calls itself forever',
      meaning: 'This is endless recursion: the function keeps calling itself.',
      why: 'The base case is missing, so nothing ever stops it.',
      fix: ['Put the stopping condition at the top of the function.', 'Check the condition can actually be reached.'],
    },
  },
  {
    re: /UnboundLocalError/i,
    ar: {
      title: 'متغير محلي قبل التعريف',
      meaning: 'جوه الدالة بتستخدم متغير قبل ما تعرّفه، وهو معرّف بره.',
      why: 'لما بتعدّل متغير جوه دالة، بايثون بتعتبره محلي جديد.',
      fix: ['مرر المتغير كـ parameter وارجع القيمة.', 'أو استخدم global (الأفضل تتجنبها).'],
    },
    en: {
      title: 'A local name used before it is set',
      meaning: 'Inside the function you use a variable before assigning it, and the one you meant is defined outside.',
      why: 'Assigning to a name inside a function makes Python treat it as a new local variable.',
      fix: ['Pass it in as a parameter and return the new value.', 'Or use global (better avoided).'],
    },
  },
];

function explainError(text, ui = 'ar') {
  const en = String(ui || 'ar').slice(0, 2) === 'en';
  const raw = clean(text).trim();
  if (!raw) {
    return en
      ? { title: 'Nothing pasted yet', meaning: 'Paste the error message that appeared and I will explain it.', why: '', fix: [], line: null }
      : { title: 'مفيش نص', meaning: 'الصق رسالة الخطأ اللي ظهرت عشان أشرحها.', why: '', fix: [], line: null };
  }
  const lineM = raw.match(/line (\d+)/i);
  const fileM = raw.match(/File "([^"]+)"/);
  const hit = ERRORS.find((e) => e.re.test(raw));
  const last = raw.split('\n').filter(Boolean).slice(-1)[0].trim();
  const tail = { line: lineM ? Number(lineM[1]) : null, file: fileM ? fileM[1] : null, raw: last };
  if (!hit) {
    return en
      ? { title: 'An error I do not recognise', meaning: 'This is not one of the common ones I know exactly, but the message itself says where it broke.', why: last, fix: ['Read the last line of the message: it names the kind of error.', 'Look at the line number above it and open that line.', 'Paste the whole error and I will explain it.'], ...tail }
      : { title: 'خطأ غير معروف ليّ', meaning: 'مش من الأخطاء الشائعة اللي أعرفها بالظبط، بس الرسالة نفسها بتقول مكان المشكلة.', why: last, fix: ['اقرأ آخر سطر في الرسالة: هو اللي بيقول نوع الخطأ.', 'بُص على رقم السطر المذكور فوقه وافتحه.', 'ابعتلي نص الخطأ كامل وأنا أشرحه.'], ...tail };
  }
  const body = en ? hit.en : hit.ar;
  return { title: body.title, meaning: body.meaning, why: body.why, fix: body.fix, ...tail };
}

/* Suggested next steps for a mentor looking at a student's code. */
function hints(code, lang, ui = 'ar') {
  const en = String(ui || 'ar').slice(0, 2) === 'en';
  const src = clean(code);
  const out = [];
  if (!src.trim()) return [en ? 'The file is still empty: ask them to start with one line.' : 'الملف فاضي لسه: اسأله يبدأ بأول سطر.'];
  if (/\bprint\s*\(\s*input\(/.test(src)) out.push(en ? 'They could split the steps: read the input first, then print it.' : 'ممكن يفرّق الخطوات: ياخد المدخل الأول، بعدين يطبعه.');
  if ((src.match(/\bfor\b/g) || []).length && !/range\(|\.length|len\(/.test(src)) out.push(en ? 'This loop may have no clear limit: check how many times it should run.' : 'اللوب ممكن يكون بلا حدود واضحة: اتأكد من عدد اللفات.');
  if (/while\s+True/.test(src) && !/break/.test(src)) out.push(en ? 'while True with no break never ends.' : 'while True من غير break = لوب مالوش نهاية.');
  if (/==\s*None|!=\s*None/.test(src)) out.push(en ? 'Comparing to None with == works, but is / is not is the Python way.' : 'مقارنة بـ None بـ == شغالة، بس الأفضل is / is not في بايثون.');
  if (!/def |function |=>/.test(src) && src.split('\n').length > 12) out.push(en ? 'Long code with no functions: split it into small ones.' : 'الكود طويل من غير دوال: فرّقه في دوال صغيرة.');
  if (/\bint\(input/.test(src) && !/try/.test(src)) out.push(en ? 'int(input()) with no try: letters will crash the program.' : 'int(input()) من غير try: لو المستخدم كتب حروف هيكسر البرنامج.');
  if (out.length === 0) out.push(en ? 'Nothing to flag: ask them to explain what each step does.' : 'مفيش ملاحظات شكلية: اسأله يشرح هو بيعمل إيه في كل خطوة.');
  return out;
}

return { explainLine, explain, explainError, hints };
})();
