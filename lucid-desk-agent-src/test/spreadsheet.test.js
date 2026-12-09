'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const spreadsheet = require('../src/spreadsheet');
const executors = require('../src/executors');
const policy = require('../src/policy');
const describe = require('../src/describe');
const planner = require('../src/planner');
const { makeStep } = require('../src/steps');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-sheet-')); }

function sheetStep(p, over) {
  return makeStep('sheet_write', Object.assign({
    path: p,
    sheetName: 'المصاريف',
    header: ['الشهر', 'المصاريف'],
    rows: [['يناير', 1200], ['فبراير', 980]],
    chart: { title: 'المصاريف بالشهر', categoryCol: 0, valueCol: 1 },
    rtl: true
  }, over || {}));
}

function deps(over) {
  const o = over || {};
  const calls = { excelProbe: 0, excelWrite: [], open: [] };
  return {
    calls,
    workspace: o.workspace || tmp(),
    win: {
      excel: o.excel === undefined ? undefined : {
        probe: async () => { calls.excelProbe += 1; return o.excel.probe || { ok: true, available: true }; },
        write: async (payload) => { calls.excelWrite.push(payload); return o.excel.write || { ok: true, via: 'excel-com' }; }
      },
      apps: {
        open: async (p) => { calls.open.push(p); return o.open || { ok: true, pid: 1 }; }
      }
    }
  };
}

test('a sheet step only ever names an .xlsx inside a folder that exists', () => {
  const dir = tmp();
  const good = spreadsheet.validate({ path: path.join(dir, 'a.xlsx') }, dir);
  assert.strictEqual(good.ok, true);
  assert.strictEqual(good.exists, false);

  const wrongExt = spreadsheet.validate({ path: path.join(dir, 'a.csv') }, dir);
  assert.strictEqual(wrongExt.ok, false);
  assert.strictEqual(wrongExt.reason, 'bad_extension');
  assert.match(wrongExt.hint_ar, /xlsx/);

  const missingDir = spreadsheet.validate({ path: path.join(dir, 'nope', 'a.xlsx') }, dir);
  assert.strictEqual(missingDir.reason, 'folder_not_found');

  assert.strictEqual(spreadsheet.validate({ path: null }, dir).reason, 'no_path');
  // relative names land in the workspace, the same rule as every other write
  assert.strictEqual(spreadsheet.validate({ path: 'b.xlsx' }, dir).path, path.join(dir, 'b.xlsx'));
});

test('the table is cleaned before either path sees it: sheet name, numbers, headers', () => {
  const t = spreadsheet.table({
    sheetName: 'اسم:طويل/جدا?*[x] واكتر من واحد وتلاتين حرف',
    header: ['البند', 'المبلغ'],
    rows: [['يناير', '1,200'], ['فبراير', '٩٨٠'], ['ملاحظة', 'نص']],
    chart: { title: 'شهر', categoryCol: 0, valueCol: 1 }
  });
  assert.ok(t.sheetName.length <= 31);
  assert.ok(!/[\[\]\*\?\/\\:]/.test(t.sheetName));
  assert.strictEqual(t.rows[0][1], 1200);
  assert.strictEqual(t.rows[1][1], 980);
  assert.strictEqual(t.rows[2][1], 'نص');
  assert.strictEqual(t.width, 2);
  assert.strictEqual(t.chart.valueCol, 1);
  assert.strictEqual(spreadsheet.cleanSheetName(''), 'Sheet1');
});

test('with no Excel, LUCID writes a real .xlsx itself, opens it, and says so', async () => {
  const dir = tmp();
  const p = path.join(dir, 'المصاريف.xlsx');
  const d = deps({ workspace: dir });
  const r = await spreadsheet.run(sheetStep(p), d, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.via, 'generated-file');
  assert.strictEqual(r.com_reason, 'no_excel_bridge');
  assert.strictEqual(r.opened, true);
  assert.strictEqual(d.calls.open[0], p);
  const bytes = fs.readFileSync(p);
  assert.strictEqual(bytes.slice(0, 2).toString(), 'PK');
  assert.match(r.summary_ar, /مفيش Excel/);
  assert.match(r.summary_ar, /صفين/);
  assert.match(r.summary_ar, /رسم بياني/);
  assert.match(r.summary_ar, /فتحته/);
});

test('when it cannot open the file it does not claim it did', async () => {
  const dir = tmp();
  const p = path.join(dir, 'x.xlsx');
  const r = await spreadsheet.run(sheetStep(p), deps({ workspace: dir, open: { ok: false, reason: 'no_handler' } }), {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.opened, false);
  assert.strictEqual(r.open_reason, 'no_handler');
  assert.doesNotMatch(r.summary_ar, /فتحته/);
  assert.match(r.summary_ar, /معرفتش أفتحه/);
});

test('with Excel installed, Excel writes the workbook and the card says Excel', async () => {
  const dir = tmp();
  const p = path.join(dir, 'e.xlsx');
  const d = deps({ workspace: dir, excel: { probe: { ok: true, available: true }, write: { ok: true } } });
  const r = await spreadsheet.run(sheetStep(p), d, {});
  assert.strictEqual(r.via, 'excel-com');
  assert.strictEqual(d.calls.excelWrite.length, 1);
  assert.strictEqual(d.calls.excelWrite[0].path, p);
  assert.deepStrictEqual(d.calls.excelWrite[0].rows, [['يناير', 1200], ['فبراير', 980]]);
  assert.strictEqual(fs.existsSync(p), false, 'the JS writer must not touch the file when Excel did');
  assert.match(r.summary_ar, /Excel نفسه/);
});

test('Excel present but its write failed: fall back to our own file and name the reason', async () => {
  const dir = tmp();
  const p = path.join(dir, 'f.xlsx');
  const d = deps({ workspace: dir, excel: { probe: { ok: true, available: true }, write: { ok: false, reason: 'excel_write_failed' } } });
  const r = await spreadsheet.run(sheetStep(p), d, {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.via, 'generated-file');
  assert.strictEqual(r.com_reason, 'excel_write_failed');
  assert.strictEqual(fs.existsSync(p), true);
  assert.match(r.summary_ar, /ما نفعشت/);
});

test('an empty table is a failure with a sentence, not an empty file', async () => {
  const dir = tmp();
  const p = path.join(dir, 'empty.xlsx');
  const r = await spreadsheet.run(sheetStep(p, { rows: [] }), deps({ workspace: dir }), {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'empty_table');
  assert.strictEqual(fs.existsSync(p), false);
});

test('policy: a new sheet in his workspace is small, writing over one needs a yes', () => {
  const dir = tmp();
  const fresh = sheetStep(path.join(dir, 'new.xlsx'));
  assert.strictEqual(policy.classify(fresh, { workspace: dir }), 'low');

  const existing = path.join(dir, 'old.xlsx');
  fs.writeFileSync(existing, 'x');
  assert.strictEqual(policy.classify(sheetStep(existing), { workspace: dir }), 'durable');

  const outside = sheetStep(path.join(os.tmpdir(), 'lucid-outside-' + Date.now(), 'a.xlsx'));
  assert.strictEqual(policy.classify(outside, { workspace: dir }), 'durable');
  assert.strictEqual(policy.hardDeny(sheetStep(path.join(dir, 'x.xlsx')), { workspace: dir }), null);
  assert.strictEqual(policy.scopeOf(fresh).kind, 'sheet_write');
  assert.strictEqual(policy.scopeOf(fresh).path, fresh.path);
});

test('Arabic counts read like a person wrote them', () => {
  const { countAr } = require('../src/describe');
  assert.strictEqual(countAr(1, 'صف واحد', 'صفين', 'صفوف', 'صف'), 'صف واحد');
  assert.strictEqual(countAr(2, 'صف واحد', 'صفين', 'صفوف', 'صف'), 'صفين');
  assert.strictEqual(countAr(4, 'صف واحد', 'صفين', 'صفوف', 'صف'), '4 صفوف');
  assert.strictEqual(countAr(12, 'صف واحد', 'صفين', 'صفوف', 'صف'), '12 صف');
});

test('the card says the file, the size of the table, the chart, and that a rewrite loses the old one', () => {
  const c = describe.consequence(sheetStep('C:\\x\\المصاريف.xlsx'));
  assert.match(c.title_ar, /أعمل/);
  assert.match(c.lines_ar.join(' '), /صفين/);
  assert.match(c.lines_ar.join(' '), /عمودين/);
  assert.match(c.lines_ar.join(' '), /رسم بياني/);
  assert.strictEqual(c.irreversible, false);

  const over = describe.consequence(sheetStep('C:\\x\\المصاريف.xlsx', { prepared: { exists: true } }));
  assert.match(over.title_ar, /أكتب فوق/);
  assert.strictEqual(over.irreversible, true);
  assert.match(over.irreversible_ar, /القديم/);
});

test('one Arabic line with numbers becomes a sheet step with the rows he said', () => {
  const plan = planner.planFromRules('اعملي شيت بالمصاريف يناير 1200 وفبراير 980 في المصاريف.xlsx', {});
  const step = plan.steps.find((s) => s.kind === 'sheet_write');
  assert.ok(step, 'expected a sheet_write step');
  assert.strictEqual(step.path, 'المصاريف.xlsx');
  assert.deepStrictEqual(step.rows, [['يناير', 1200], ['فبراير', 980]]);
  assert.strictEqual(step.header.length, 2);
  assert.deepStrictEqual(plan.needs, []);

  const withChart = planner.planFromRules('اعمل شيت اكسل للشهور يناير 1200 وفبراير 980 مع رسم بياني', {});
  assert.ok(withChart.steps[0].chart);
  assert.deepStrictEqual(withChart.needs, ['file'], 'no file name means it has to ask');

  assert.deepStrictEqual(planner.parsePairs('يناير 1200، وفبراير 980'), [['يناير', 1200], ['فبراير', 980]]);
});

test('the executor reports which path ran and what landed on disk', async () => {
  const dir = tmp();
  const p = path.join(dir, 'r.xlsx');
  const r = await executors.run(sheetStep(p), deps({ workspace: dir }), {});
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.data.via, 'generated-file');
  assert.strictEqual(r.data.path, p);
  assert.strictEqual(r.data.rows, 2);
  assert.strictEqual(r.data.chart, true);
  assert.ok(fs.existsSync(p));
});
