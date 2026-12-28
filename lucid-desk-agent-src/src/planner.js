'use strict';
// Arabic instruction -> plan. Deterministic rules cover the shapes the user
// actually asks for; anything else goes to LUCID's model through `llm`, and the
// result is sanitised before it can run. A plan is never executed unapproved.
const path = require('path');
const { makeStep } = require('./steps');
const policy = require('./policy');
const send = require('./send');

// Strip diacritics and tatweel, collapse spaces. Letters are NOT folded, so the
// name we show back and resolve is the name he actually typed.
function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const APP_ALIASES = [
  { match: /وورد|word|مايكروسوفت وورد/i, app: 'winword' },
  { match: /اكسل|excel/i, app: 'excel' },
  { match: /بوربوينت|powerpoint/i, app: 'powerpnt' },
  { match: /كروم|كرم|chrome/i, app: 'chrome' },
  { match: /نوتباد|notepad|المفكره/i, app: 'notepad' },
  { match: /الاله الحاسبه|calculator|كالكوليتر/i, app: 'calc' },
  { match: /الملفات|explorer|اكسبلورر/i, app: 'explorer' },
  { match: /واتس|whatsapp/i, app: 'whatsapp' },
  { match: /تليجرام|telegram/i, app: 'telegram' },
  { match: /الاعدادات|settings/i, app: 'ms-settings:' }
];

const SHEET_WORDS = /شيت|شيتة|اكسل|إكسل|اكسيل|excel|spreadsheet|جدول/i;
const CHART_WORDS = /رسم|بياني|شارت|chart/i;
const PDF_NOTES_WORDS = /ملاحظات|نوتس|لخص|تلخيص|اختصر|notes|summar/i;
const DECK_WORDS = /عرض|بريزنتيشن|سلايد|باوربوينت|presentation|powerpoint|pptx|deck/i;
const DECK_STRONG = /بريزنتيشن|سلايد|باوربوينت|presentation|powerpoint|\.pptx/i;

// "يناير 1200 وفبراير 980" -> [['يناير',1200],['فبراير',980]]. One word per row
// on purpose: a longer label would swallow half the sentence.
function parsePairs(text) {
  const out = [];
  const re = /(\S+)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)/g;
  let m;
  while ((m = re.exec(String(text || ''))) !== null) {
    const label = String(m[1] || '').replace(/^[و\u060C،]+/, '').trim();
    const n = Number(String(m[2]).replace(',', '.'));
    if (!label || !Number.isFinite(n)) continue;
    if (/^\d+$/.test(label)) continue;
    out.push([label, n]);
  }
  return out;
}

function findApp(text) {
  const hit = APP_ALIASES.find((a) => a.match.test(text));
  return hit ? hit.app : null;
}

// Pull a plausible file name out of the sentence.
function findFileName(text) {
  const quoted = String(text).match(/["\u00ab\u201c]([^"\u00bb\u201d]{1,120})["\u00bb\u201d]/);
  if (quoted) return quoted[1].trim();
  const m = String(text).match(/([\p{L}\p{N}_\-()]+\.(?:docx?|pdf|xlsx?|pptx?|txt|csv|png|jpe?g|mp4|zip|md))/iu);
  return m ? m[1].trim() : null;
}

function stripPoliteness(text) {
  return text
    .replace(/^(يا\s*)?(لوسيد|lucid)\s*[,،]?\s*/i, '')
    .replace(/^(من فضلك|لو سمحت|بليز|please)\s*/i, '')
    .replace(/^(عايز|عاوز|محتاج|ممكن|ينفع)\s+/i, '')
    .trim();
}

const BOUNDARY = /^(الملف|ملف|فايل|الفاتوره|الفاتورة|الصوره|الصورة|رساله|رسالة|ده|دي|قول|وقول|انه|ان|علي|على|مع)$/;

// "سارة الملف" -> {name:'سارة', file:null}, "سارة" -> {name:'سارة'},
// "الملف لسارة" -> {name:'سارة'}, "سارة رسالة بتقول كذا" -> {name, body}
function splitRecipient(rest) {
  const tokens = String(rest || '').trim().split(/\s+/).filter(Boolean);
  const nameParts = [];
  const bodyParts = [];
  let file = null;
  let inBody = false;
  let firstWasBoundary = false;
  for (const t of tokens) {
    const isFile = /\.\w{2,5}$/.test(t);
    if (!inBody && BOUNDARY.test(t)) {
      if (!nameParts.length && !file) firstWasBoundary = true;
      inBody = true; continue;
    }
    if (!inBody && isFile) { file = t; continue; }
    if (inBody) { bodyParts.push(t); continue; }
    nameParts.push(t.replace(/^ل(?=[\u0600-\u06FF])/, ''));
  }
  if (!nameParts.length && bodyParts.length && (file || firstWasBoundary)) {
    return { name: bodyParts.join(' '), body: '', file };
  }
  return { name: nameParts.join(' '), body: bodyParts.join(' '), file };
}

function planFromRules(instruction, ctx) {
  const raw = String(instruction || '').trim();
  const text = norm(stripPoliteness(raw));
  const steps = [];
  const needs = [];

  if (!text) return { steps: [], needs: ['instruction'], refused: null };

  // money / secrets asked for in words -> refuse before planning anything
  if (policy.SPEND_PATTERNS.some((p) => p.test(text))) {
    return {
      steps: [],
      needs: [],
      refused: { code: 'spend_blocked', message_ar: 'مش بدفع ولا بشتري حاجة. ده مش مسموح نهائي.' }
    };
  }
  if (/باسورد|كلمه السر|كلمه المرور|password/i.test(text)) {
    return {
      steps: [],
      needs: [],
      refused: { code: 'secret_blocked', message_ar: 'مش بكتب باسورد في أي خانة. اكتبه انت.' }
    };
  }

  // send to a person by name
  const sendHead = text.match(/^(?:ابعت|أبعت|إبعت|ارسل|أرسل|ودي|بلغ)\s+(.+)$/u);
  if (sendHead) {
    const parsed = splitRecipient(sendHead[1]);
    const fileName = findFileName(text) || (parsed.file || null);
    steps.push(makeStep('ask', {
      question_ar: 'أبعت لمين بالظبط؟',
      detail_ar: 'الاسم: ' + (parsed.name || '؟') + (fileName ? ' - الملف: ' + fileName : ''),
      purpose: 'resolve_contact',
      name: parsed.name || null
    }));
    const channel = ctx && ctx.defaultChannel ? ctx.defaultChannel : 'compose';
    // The card says what will actually happen. On a channel that does not deliver, LUCID writes the
    // words and leaves them for him to send, so the step must not be labelled as a send: an assistant
    // that says "sent" when it prefilled is the same plausible-wrong thing as a control pressed
    // somewhere else.
    const delivers = send.sends(channel);
    const who = parsed.name || '؟';
    steps.push(makeStep('send_message', {
      contact: { name: who },
      file: fileName,
      body: parsed.body || '',
      channel,
      label_ar: delivers ? 'إرسال رسالة' : 'تجهيز رسالة',
      detail_ar: delivers
        ? 'إرسال إلى ' + who + (fileName ? ' مع ' + fileName : '')
        : 'هكتب الرسالة لـ' + who + (fileName ? ' مع ' + fileName : '') + ' وأسيبها لك تبعت'
    }));
    if (!fileName) needs.push('file');
    if (!parsed.name) needs.push('recipient');
    return { steps, needs, refused: null };
  }

  // open a link in the browser: a URL-ish token plus a verb that means "go there"
  const urlHit = String(raw).match(/((?:https?:\/\/|www\.)[^\s،]+|[a-z0-9-]+\.(?:com|net|org|io|dev|app|eg|co|edu|gov)(?:\/[^\s،]*)?)/i);
  if (urlHit && /افتح|روح|ادخل|خش|شوف|open|زور|visit/i.test(text)) {
    const target = urlHit[1];
    steps.push(makeStep('open_url', { url: target, detail_ar: 'فتح ' + target }));
    return { steps, needs: [], refused: null };
  }

  // a table he dictated in one line: "شيت بالمصاريف يناير 1200 وفبراير 980"
  if (SHEET_WORDS.test(text)) {
    const pairs = parsePairs(raw);
    if (pairs.length) {
      const fileName = findFileName(text);
      const chart = CHART_WORDS.test(text)
        ? { title: 'الجدول', categoryCol: 0, valueCol: 1 }
        : null;
      const step = makeStep('sheet_write', {
        path: fileName && ctx && ctx.workspace ? path.join(ctx.workspace, fileName) : fileName,
        sheetName: 'الجدول',
        header: ['البند', 'القيمة'],
        rows: pairs,
        chart,
        rtl: true,
        detail_ar: 'شيت فيه ' + pairs.length + ' صفوف' + (chart ? ' ورسم بياني' : '')
      });
      steps.push(step);
      if (!fileName) needs.push('file');
      return { steps, needs, refused: null };
    }
  }

  // a deck out of one line: "اعمل عرض عن خطة الشهر: نقطة، نقطة في 4 سلايدات"
  if (DECK_WORDS.test(text) && (findFileName(text) || DECK_STRONG.test(text))) {
    const fileName = findFileName(text);
    const parsed = require('./presentation').fromLine(raw);
    steps.push(makeStep('deck_write', {
      path: fileName && ctx && ctx.workspace ? path.join(ctx.workspace, fileName) : fileName,
      brief: raw,
      title: parsed.title,
      bullets: parsed.bullets,
      count: parsed.count,
      detail_ar: 'عرض بعنوان ' + parsed.title + (parsed.bullets.length ? ' فيه ' + parsed.bullets.length + ' نقطة' : '')
    }));
    if (!fileName) needs.push('file');
    return { steps, needs, refused: null };
  }

  // notes out of a PDF: "هات ملاحظات من الفاتورة.pdf"
  if (PDF_NOTES_WORDS.test(text) && /\bpdf\b/i.test(text)) {
    const fileName = findFileName(text);
    steps.push(makeStep('pdf_notes', {
      path: fileName,
      detail_ar: 'ملاحظات من ' + (fileName || 'الملف')
    }));
    if (!fileName) needs.push('file');
    return { steps, needs, refused: null };
  }

  // convert a file
  if (/حول|حوّل|اعمل\s*(لي\s*)?pdf|خليه\s*pdf/i.test(text)) {
    const fileName = findFileName(text);
    const to = /pdf/i.test(text) ? 'pdf' : null;
    steps.push(makeStep('convert', {
      path: fileName,
      to,
      detail_ar: (fileName || 'الملف') + ' → ' + (to || '؟')
    }));
    if (!fileName) needs.push('file');
    if (!to) needs.push('target_format');
    return { steps, needs, refused: null };
  }

  // clean up old files
  if (/امسح|نضف|نظف|فضي|فضّي/.test(text)) {
    const days = (text.match(/(\d+)\s*يوم/) || [])[1];
    const n = days ? Number(days) : 30;
    steps.push(makeStep('delete_files', {
      folder: null,
      olderThanDays: n,
      detail_ar: 'مسح الملفات الأقدم من ' + n + ' يوم من مجلد التنزيلات'
    }));
    return { steps, needs, refused: null };
  }

  // clipboard
  if (/انسخ|كوبي|حط في الحافظه|خد من الحافظه|الصق|بست/i.test(text)) {
    if (/الصق|بست/i.test(text)) {
      steps.push(makeStep('clipboard_read', { detail_ar: 'قراءة اللي في الحافظة' }));
      steps.push(makeStep('type', { from: 'clipboard', detail_ar: 'لصق في الخانة اللي قدامنا' }));
    } else {
      steps.push(makeStep('clipboard_read', { detail_ar: 'قراءة اللي في الحافظة' }));
      steps.push(makeStep('clipboard_write', { from: 'selection', detail_ar: 'نسخ المحدد' }));
    }
    return { steps, needs, refused: null };
  }

  // open an app
  const app = findApp(text);
  const fileName = findFileName(text);
  /* THE SAME ORDER IN ENGLISH. The verb test was Arabic-only, so "open chrome" reached this file, found the
     app in APP_ALIASES, and was then dropped because no Arabic verb was present - the page routed it and the
     agent answered nothing. Measured 2026-12-26, when the reader was taught to forward open orders. */
  if (app && /افتح|شغل|شغّل|هات|روح|\bopen\b|\blaunch\b/i.test(text)) {
    steps.push(makeStep('open_app', { app, detail_ar: 'فتح ' + app }));
    if (fileName) steps.push(makeStep('open_path', { path: fileName, detail_ar: 'فتح ' + fileName }));
    return { steps, needs, refused: null };
  }

  // open a path / folder
  const openMatch = text.match(/^(?:افتح|روح ل|هات)\s+(.+)$/);
  if (openMatch) {
    const target = openMatch[1].trim();
    if (/[\\/]|^[a-z]:/i.test(target) || /\.\w{2,5}$/.test(target)) {
      steps.push(makeStep('open_path', { path: target, detail_ar: 'فتح ' + target }));
    } else {
      steps.push(makeStep('open_app', { app: target, detail_ar: 'فتح ' + target }));
    }
    return { steps, needs, refused: null };
  }

  // read a file / folder
  if (/اقرا|اقرالي|شوف|وريني|افتحلي/i.test(text) && fileName) {
    steps.push(makeStep('read_file', { path: fileName, detail_ar: 'قراءة ' + fileName }));
    return { steps, needs, refused: null };
  }

  // look at the screen
  if (/الشاشه|الشاشة|شوف قدامك|ايه اللي مكتوب/i.test(text)) {
    steps.push(makeStep('screenshot', { detail_ar: 'قراءة الشاشة' }));
    return { steps, needs, refused: null };
  }

  return { steps: [], needs: ['model_plan'], refused: null };
}

// Steps the model proposes must survive the same policy. Anything that would
// spend money or type a secret is dropped and the plan is refused outright.
function sanitizePlan(steps, ctx) {
  const clean = [];
  for (const s of steps || []) {
    if (!s || !s.kind) continue;
    const step = makeStep(s.kind, Object.assign({}, s, { id: undefined }));
    const deny = policy.hardDeny(step, ctx);
    if (deny) return { steps: [], refused: { code: deny.code, message_ar: deny.message_ar } };
    clean.push(step);
  }
  return { steps: clean, refused: null };
}

// The composer forwards open-order candidates without deciding what the target names.
// This narrow route accepts a single exact alias and never falls through to the model.
function planOpenApp(instruction) {
  const text = stripPoliteness(norm(instruction));
  const match = text.match(/^(?:open|launch|افتح|فتح|شغل)\s+(.+)$/i);
  const target = match && match[1]
    .replace(/^(?:(?:the|a|an|برنامج|تطبيق)\s+)+/i, '')
    .replace(/[,،]?\s+(?:please|من فضلك|لو سمحت)$/i, '')
    .replace(/[.!،]+$/, '').trim()
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const alias = target && APP_ALIASES.find(({ match }) => new RegExp('^(?:' + match.source + ')$', match.flags).test(target));
  if (!alias) return {
    source: 'rules', instruction, steps: [], needs: [],
    refused: { code: 'unsupported_open_target', message_ar: 'مش عارف أفتح البرنامج ده بالاسم ده.' }
  };
  return { source: 'rules', instruction, steps: [makeStep('open_app', {
    app: alias.app, detail_ar: 'فتح ' + alias.app
  })], needs: [], refused: null };
}

async function plan(instruction, ctx) {
  const c = ctx || {};
  if (c.scope === 'open_app') return planOpenApp(instruction);
  const ruled = planFromRules(instruction, c);
  if (ruled.refused || ruled.steps.length) {
    return Object.assign({ source: 'rules', instruction }, ruled);
  }
  if (!c.llm) {
    return {
      source: 'none',
      instruction,
      steps: [],
      needs: ['model_plan'],
      refused: {
        code: 'cannot_plan',
        message_ar: 'مش عارف أحول الطلب ده لخطوات من غير الموديل. اكتبه بطريقة تانية أو حدد الملف.'
      }
    };
  }
  const proposed = await c.llm(instruction);
  const sane = sanitizePlan(proposed && proposed.steps, c);
  return Object.assign({ source: 'model', instruction }, sane);
}

module.exports = { plan, planFromRules, sanitizePlan, findApp, findFileName, splitRecipient, norm, stripPoliteness, parsePairs, SHEET_WORDS, CHART_WORDS, PDF_NOTES_WORDS, DECK_WORDS, DECK_STRONG };
