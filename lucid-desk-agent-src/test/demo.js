'use strict';
// Runs the three shapes from the references against fakes and prints the card
// the way the shell would render it. This is the loop, not a mock of the loop.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Harness } = require('./helpers');

const book = [{ name: 'سارة أحمد', channel: 'whatsapp' }];

function showPlan(plan) {
  console.log('  الخطة (' + plan.steps.length + ' خطوة):');
  plan.steps.forEach((s, i) => {
    console.log('   ' + (i + 1) + '. ' + s.label_ar + ' - ' + s.detail_ar + (s.gated ? '   [محتاج إذن]' : ''));
  });
}

function showConfirm(evt) {
  console.log('  بطاقة التأكيد:');
  console.log('   ' + evt.title_ar);
  evt.lines_ar.forEach((l) => console.log('    • ' + l));
  if (evt.irreversible) console.log('    ! ' + evt.irreversible_ar);
  console.log('    [' + evt.cancel_label_ar + ']  [' + evt.confirm_label_ar + ']   (الافتراضي: ' + evt.default_answer + '، التركيز على: ' + evt.focus + ')');
  console.log('    إجابات: ' + evt.answers.join(' / '));
}

function showLog(h) {
  console.log('  سجل التنفيذ:');
  for (const s of h.steps()) {
    const mark = s.status === 'done' ? '✔' : s.status === 'failed' ? '✘' : s.status === 'denied' ? '⊘' : '…';
    console.log('   ' + mark + ' ' + s.label_ar + (s.summary_ar ? ' - ' + s.summary_ar : ''));
  }
}

async function scenario(title, instruction, script, opts) {
  console.log('\n=== ' + title + ' ===');
  console.log('  الطلب: "' + instruction + '"');
  const h = new Harness(opts || {});
  const plan = await h.task(instruction);
  if (plan.event === 'result') {
    console.log('  مرفوض: ' + plan.message_ar);
    return;
  }
  showPlan(plan);
  let evt = await h.approve(plan.planId);
  for (const step of script) {
    if (evt.event === 'ask') { console.log('  سؤال: ' + evt.question_ar + ' ' + (evt.detail_ar || '')); evt = await h.answer(evt.askId, step.answer); }
    else if (evt.event === 'permission') { showConfirm(evt); evt = await h.permission(evt.requestId, step.decision); }
    else break;
  }
  while (evt.event !== 'result') evt = await h.waitFor((e) => e.event === 'result', 4000);
  showLog(h);
  console.log('  النتيجة: ' + (evt.ok ? 'تم' : 'متوقفة') + ' - ' + evt.message_ar);
}

(async () => {
  await scenario('مهمة عادية', 'افتح الوورد', []);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-demo-dl-'));
  const old = Date.now() - 60 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < 3; i++) {
    const p = path.join(dir, 'old' + i + '.mp4');
    fs.writeFileSync(p, Buffer.alloc(1024 * 1024));
    fs.utimesSync(p, new Date(old / 1000), new Date(old / 1000));
  }
  await scenario('تنظيف بموافقة', 'امسح الملفات القديمة من التنزيلات', [{ decision: 'once' }], { downloadsFolder: dir });

  await scenario('إرسال لحد بالاسم', 'ابعت لسارة التقرير.pdf', [{ answer: 'سارة' }, { decision: 'deny' }], { contacts: book });

  await scenario('طلب فيه فلوس', 'ادفع الفاتورة', []);
})();
