'use strict';
// Step vocabulary. The Arabic labels are the ones the panel renders; the shell
// must not invent a second set. `risk` feeds policy.classify().

const KINDS = {
  screenshot: { ar: 'قراءة الشاشة', risk: 'read' },
  read_file: { ar: 'قراءة ملف', risk: 'read' },
  list_dir: { ar: 'قراءة مجلد', risk: 'read' },
  open_app: { ar: 'فتح برنامج', risk: 'low' },
  open_path: { ar: 'فتح ملف', risk: 'low' },
  click: { ar: 'ضغط', risk: 'low' },
  type: { ar: 'كتابة', risk: 'low' },
  key: { ar: 'مفتاح', risk: 'low' },
  clipboard_read: { ar: 'قراءة الحافظة', risk: 'read' },
  clipboard_write: { ar: 'كتابة الحافظة', risk: 'low' },
  write_file: { ar: 'تعديل ملف', risk: 'durable' },
  delete_files: { ar: 'مسح ملفات', risk: 'durable' },
  delete_file: { ar: 'حذف ملف', risk: 'durable' },
  run_command: { ar: 'تشغيل أمر', risk: 'durable' },
  convert: { ar: 'تحويل ملف', risk: 'durable' },
  sheet_write: { ar: 'كتابة شيت', risk: 'durable' },
  pdf_notes: { ar: 'ملاحظات من PDF', risk: 'durable' },
  deck_write: { ar: 'عمل عرض', risk: 'durable' },
  send_message: { ar: 'إرسال رسالة', risk: 'outbound' },
  open_url: { ar: 'فتح لينك', risk: 'low' },
  page_read: { ar: 'قراءة الصفحة', risk: 'read' },
  browser_click: { ar: 'ضغط في المتصفح', risk: 'low' },
  browser_type: { ar: 'كتابة في المتصفح', risk: 'low' },
  ask: { ar: 'سؤال', risk: 'read' }
};

let counter = 0;
function makeStep(kind, fields) {
  const meta = KINDS[kind];
  if (!meta) throw new Error('unknown step kind: ' + kind);
  counter += 1;
  return Object.assign(
    { id: 's' + counter, kind, label_ar: meta.ar, risk: meta.risk, status: 'pending' },
    fields || {}
  );
}

function resetIds() { counter = 0; }

module.exports = { KINDS, makeStep, resetIds };
