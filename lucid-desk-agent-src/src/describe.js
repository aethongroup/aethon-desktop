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
  if (s.kind === 'send_message') {
    const d = s.prepared && s.prepared.draft;
    return {
      title_ar: 'أبعت لـ' + ((d && d.contact && d.contact.name) || (s.contact && s.contact.name) || '؟') + '؟',
      lines_ar: [
        'الطريقة: ' + (CHANNEL_AR[(d && d.channel) || s.channel] || (d && d.channel) || 'compose'),
        'الكلام: ' + JSON.stringify((d && d.text) || ''),
        ...(d && d.attachments && d.attachments.length ? ['مرفق: ' + d.attachments.join(', ')] : [])
      ],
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

module.exports = { consequence, humanSize, baseName };
