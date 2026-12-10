'use strict';
// The consequence line above the three answers. It names what, where, how many,
// how much and whether it can be undone, in his own terms.
function humanSize(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return b + ' بايت';
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' كيلوبايت';
  if (b < 1024 * 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' ميجا';
  return (b / (1024 * 1024 * 1024)).toFixed(2) + ' جيجا';
}

const compose = require('./compose');
const sendMod = require('./send');

// Arabic counts: "صف واحد", "صفين", "4 صفوف", "12 صف".
function countAr(n, one, two, few, many) {
  const k = Number(n) || 0;
  if (k === 1) return one;
  if (k === 2) return two;
  if (k >= 3 && k <= 10) return k + ' ' + few;
  return k + ' ' + many;
}

const CHANNEL_AR = { compose: 'هفتح البرنامج والكلام جاهز', telegram: 'بوت لوسيد على تليجرام', whatsapp: 'واتساب', mail: 'الإيميل' };

function consequence(step) {
  const s = step || {};
  if (s.kind === 'delete_files') {
    const d = s.prepared || {};
    return {
      title_ar: 'أمسح ' + (d.count || 0) + ' ملف؟',
      lines_ar: [
        (d.count || 0) + ' ملف هيتم مسحهم من ' + (d.folder || 'المجلد'),
        'الحجم: ' + humanSize(d.size),
        'أقدم من: ' + (d.olderThanDays || 30) + ' يوم'
      ],
      irreversible: true,
      irreversible_ar: 'مسح الملفات مفيش رجوع فيه.',
      confirm_label_ar: 'أيوه، امسح',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'write_file') {
    const overwrite = Boolean(s.prepared && s.prepared.exists);
    return {
      title_ar: overwrite ? 'أكتب فوق ' + baseName(s.path) + '؟' : 'أعمل ' + baseName(s.path) + '؟',
      lines_ar: [overwrite ? 'الملف موجود وهيتكتب فوقه' : 'ملف جديد', 'المكان: ' + (s.path || '')],
      irreversible: overwrite,
      irreversible_ar: overwrite ? 'النسخة القديمة هتضيع.' : '',
      confirm_label_ar: 'أيوه، اكتب',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'sheet_write') {
    const rows = Array.isArray(s.rows) ? s.rows.length : 0;
    const cols = Math.max(
      Array.isArray(s.header) ? s.header.length : 0,
      ...(Array.isArray(s.rows) ? s.rows.map((r) => (Array.isArray(r) ? r.length : 1)) : [0]),
      1
    );
    const overwrite = Boolean(s.prepared && s.prepared.exists);
    const lines = [
      'المكان: ' + (s.path || '؟'),
      'الجدول: ' + countAr(rows, 'صف واحد', 'صفين', 'صفوف', 'صف') + ' و' + countAr(cols, 'عمود واحد', 'عمودين', 'أعمدة', 'عمود')
    ];
    if (s.chart) lines.push('ومعاه رسم بياني');
    return {
      title_ar: overwrite ? 'أكتب فوق ' + baseName(s.path) + '؟' : 'أعمل ' + baseName(s.path) + '؟',
      lines_ar: lines,
      irreversible: overwrite,
      irreversible_ar: overwrite ? 'الشيت القديم هيتكتب فوقه.' : '',
      confirm_label_ar: overwrite ? 'أيوه، اكتب فوقه' : 'أيوه، اعملها',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'deck_write') {
    const overwrite = Boolean(s.prepared && s.prepared.exists);
    const points = Array.isArray(s.bullets) ? s.bullets.length : 0;
    const lines = ['المكان: ' + (s.path || '؟'), 'العنوان: ' + (s.title || '؟')];
    lines.push(points ? 'النقط اللي هتحطها: ' + countAr(points, 'نقطة واحدة', 'نقطتين', 'نقاط', 'نقطة') : 'مفيش نقط قلت لي عليها، فهعمل سلايد العنوان بس');
    return {
      title_ar: overwrite ? 'أكتب فوق ' + baseName(s.path) + '؟' : 'أعمل ' + baseName(s.path) + '؟',
      lines_ar: lines,
      irreversible: overwrite,
      irreversible_ar: overwrite ? 'العرض القديم هيتكتب فوقه.' : '',
      confirm_label_ar: overwrite ? 'أيوه، اكتب فوقه' : 'أيوه، اعملها',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'pdf_notes') {
    const overwrite = Boolean(s.prepared && s.prepared.exists);
    const lines = ['الملف: ' + baseName(s.path)];
    if (s.prepared && s.prepared.out) lines.push('الملاحظات هتتكتب في: ' + s.prepared.out);
    lines.push('هقرا الملف وأطلع منه أهم النقط والأرقام');
    return {
      title_ar: overwrite ? 'أكتب فوق الملاحظات القديمة؟' : 'أعمل ملاحظات من ' + baseName(s.path) + '؟',
      lines_ar: lines,
      irreversible: overwrite,
      irreversible_ar: overwrite ? 'ملف الملاحظات القديم هيتكتب فوقه.' : '',
      confirm_label_ar: overwrite ? 'أيوه، اكتب فوقه' : 'أيوه، اعملها',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'send_message') {
    const d = s.prepared && s.prepared.draft;
    const contact = (d && d.contact) || s.contact || {};
    const channel = (d && d.channel) || s.channel || 'compose';
    const req = compose.buildRequest({
      text: (d && d.text) || '',
      contact,
      attachments: (d && d.attachments) || []
    });
    const words = ['الكلام: ' + JSON.stringify((d && d.text) || '')];
    if (contact.source === 'taught') {
      // A wrong entry has to be visible before he approves, not after.
      words.push('الرقم: ' + (contact.phone || '') + ' (ده اللي علمتني بيه، راجعه)');
      if (contact.saved === false) words.push('مش قدرت أحفظه، فهتحتاج تكتبه تاني المرة الجاية.');
    }
    if (d && d.attachments && d.attachments.length) {
      words.push('مرفق: ' + d.attachments.join(', ') + ' (هترفعه بنفسك، مفيش لينك بيشيل ملف)');
    }
    if (!sendMod.sends(channel)) {
      // Nothing leaves the machine on this path: LUCID opens the app with the
      // words ready and the user presses send. Calling that irreversible would
      // be a lie, and calling it sent would be a worse one.
      return {
        title_ar: 'أجهّز الرسالة لـ' + (contact.name || '؟') + '؟',
        lines_ar: [
          'الطريقة: ' + (req.app ? ('هفتح ' + req.app + ' والكلام جاهز') : (CHANNEL_AR[channel] || channel)),
          ...words,
          'الكلام هيتحط جاهز في البرنامج، وأنت اللي تدوس إرسال بنفسك.'
        ],
        irreversible: false,
        irreversible_ar: '',
        confirm_label_ar: 'أيوه، جهّزها',
        cancel_label_ar: 'إلغاء'
      };
    }
    return {
      title_ar: 'أبعت لـ' + (contact.name || '؟') + '؟',
      lines_ar: ['الطريقة: ' + (CHANNEL_AR[channel] || channel), ...words],
      irreversible: true,
      irreversible_ar: 'بعد ما تتبعت مش هينفع تسحبها.',
      confirm_label_ar: 'أيوه، ابعت',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'run_command') {
    return {
      title_ar: 'أشغّل الأمر ده؟',
      lines_ar: [String(s.command || '')],
      irreversible: false,
      irreversible_ar: '',
      confirm_label_ar: 'أيوه، شغّله',
      cancel_label_ar: 'إلغاء'
    };
  }
  if (s.kind === 'convert') {
    return {
      title_ar: 'أحوّل ' + baseName(s.path) + '؟',
      lines_ar: ['إلى: ' + (s.to || '؟'), 'المكان: ' + (s.path || '')],
      irreversible: false,
      irreversible_ar: '',
      confirm_label_ar: 'أيوه، حوّل',
      cancel_label_ar: 'إلغاء'
    };
  }
  return {
    title_ar: s.label_ar || 'خطوة',
    lines_ar: [s.detail_ar || ''],
    irreversible: false,
    irreversible_ar: '',
    confirm_label_ar: 'أيوه',
    cancel_label_ar: 'إلغاء'
  };
}

function baseName(p) {
  if (!p) return '؟';
  const parts = String(p).split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

module.exports = { consequence, humanSize, baseName, countAr };
