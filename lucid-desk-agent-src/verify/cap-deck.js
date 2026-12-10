'use strict';
// Runner-side capability probe: build a deck from one Arabic line through the
// real executor. The PowerShell check opens the package itself and counts what
// is inside it, so a deck that "succeeded" and wrote nothing cannot pass.
const fs = require('fs');
const path = require('path');
const presentation = require('../src/presentation');

const outDir = process.argv[2] || path.join(__dirname, '..', 'artifacts');
fs.mkdirSync(outDir, { recursive: true });
const target = path.join(outDir, 'cap-deck.pptx');

const LINE = 'اعمل عرض عن خطة المذاكرة: مراجعة الرياضيات كل يوم، حل تمارين الفصل الأول، مراجعة الإنجليزي مرتين في الأسبوع في cap-deck.pptx';

(async () => {
  const parsed = presentation.fromLine(LINE);
  const step = {
    id: 's1',
    kind: 'deck_write',
    path: target,
    brief: LINE,
    title: parsed.title,
    bullets: parsed.bullets,
    count: parsed.count
  };
  const deps = {
    workspace: outDir,
    win: { apps: { open: async () => ({ ok: true, skipped: 'capability check does not open the deck here' }) } }
  };
  const r = await presentation.run(step, deps, {});
  process.stdout.write(JSON.stringify({
    ok: r.ok,
    path: target,
    via: r.via || null,
    slides: r.slides || 0,
    points: r.points || 0,
    bytes: r.bytes || 0,
    title: parsed.title,
    bullets: parsed.bullets,
    reason: r.reason || null,
    summary_ar: r.summary_ar || null
  }) + '\n');
  process.exit(r.ok ? 0 : 1);
})().catch((e) => {
  process.stdout.write(JSON.stringify({ ok: false, reason: 'threw', error: String(e && e.message) }) + '\n');
  process.exit(1);
});
