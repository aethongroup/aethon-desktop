'use strict';
// Spreadsheets, two honest paths. If Excel exists, Excel builds the workbook.
// If it does not, LUCID writes a real .xlsx itself and opens it in whatever
// spreadsheet app is installed. Whichever path ran is what the card says, and a
// write only ever lands in the file he named.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const xlsx = require('./xlsx');
const { countAr } = require('./describe');

const EXT = '.xlsx';
const BAD_SHEET_CHARS = /[\[\]\*\?\/\\:]/g;

function resolvePath(p, workspace) {
  if (!p) return p;
  const isAbs = path.isAbsolute(p) || /^[a-z]:[\\/]/i.test(p);
  if (isAbs) return p;
  return path.join(workspace || process.cwd(), p);
}

// The file he named, and nothing else: a spreadsheet step may not invent a
// second path or write somewhere the card did not show.
function validate(step, workspace) {
  const s = step || {};
  const p = resolvePath(s.path, workspace);
  if (!p) return { ok: false, reason: 'no_path', hint_ar: 'محتاج أعرف اسم الملف اللي أكتب فيه.' };
  if (path.extname(p).toLowerCase() !== EXT) {
    return { ok: false, reason: 'bad_extension', hint_ar: 'الملف لازم يكون بصيغة xlsx: ' + path.basename(p), path: p };
  }
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) return { ok: false, reason: 'folder_not_found', hint_ar: 'المجلد مش موجود: ' + dir, path: p };
  return { ok: true, path: p, exists: fs.existsSync(p) };
}

function cleanSheetName(name) {
  let n = String(name || '').replace(BAD_SHEET_CHARS, ' ').trim();
  if (!n) n = 'Sheet1';
  if (n.length > 31) n = n.slice(0, 31);
  return n;
}

// Numbers as people type them: Arabic-Indic digits, a comma as a thousands
// separator or as a decimal mark. '1,200' is twelve hundred, not 1.2.
function asNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.trim();
  if (!s) return null;
  s = s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[\u066C\s\u00A0]/g, '');
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(/[,\u066B]/g, '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// What actually goes into the sheet, cleaned up before either path sees it.
function table(step) {
  const s = step || {};
  const rows = (Array.isArray(s.rows) ? s.rows : []).map((r) => {
    const cells = Array.isArray(r) ? r : [r];
    return cells.map((c) => {
      const n = asNumber(c);
      return n === null ? (c === null || c === undefined ? '' : String(c)) : n;
    });
  });
  const header = Array.isArray(s.header) ? s.header.map((h) => String(h)) : null;
  const width = Math.max(header ? header.length : 0, ...rows.map((r) => r.length), 1);
  const chart = s.chart && rows.length
    ? {
      title: String(s.chart.title || ''),
      categoryCol: Number.isInteger(s.chart.categoryCol) ? s.chart.categoryCol : 0,
      valueCol: Number.isInteger(s.chart.valueCol) ? s.chart.valueCol : 1
    }
    : null;
  return {
    sheetName: cleanSheetName(s.sheetName),
    header: header && header.length ? header : null,
    rows,
    width,
    chart,
    rtl: s.rtl !== false
  };
}

async function run(step, deps, ctx) {
  const d = deps || {};
  const c = ctx || {};
  const v = validate(step, d.workspace);
  if (!v.ok) return v;
  const t = table(step);
  if (!t.rows.length) return { ok: false, reason: 'empty_table', hint_ar: 'مفيش بيانات أكتبها في الشيت.', path: v.path };

  let comReason = null;
  const excel = d.win && d.win.excel;
  if (excel && typeof excel.probe === 'function') {
    const probe = await excel.probe({ signal: c.signal });
    if (probe.ok && probe.available) {
      const wrote = await excel.write(Object.assign({ path: v.path }, t), { signal: c.signal });
      if (wrote.ok) {
        const opened = await openIt(v.path, d, c);
        return {
          ok: true,
          via: 'excel-com',
          path: v.path,
          sheet: t.sheetName,
          rows: t.rows.length,
          chart: Boolean(t.chart),
          opened: opened.ok,
          open_reason: opened.reason || null,
          overwritten: v.exists,
          summary_ar: 'كتبت ' + path.basename(v.path) + ' في Excel نفسه (' + countAr(t.rows.length, 'صف واحد', 'صفين', 'صفوف', 'صف') +
            (t.chart ? '، ومعاه رسم بياني' : '') + ')' + (opened.ok ? ' وفتحته.' : '. معرفتش أفتحه، بس الملف اتحفظ.')
        };
      }
      // Excel is there but the write failed: say why and write it ourselves.
      comReason = wrote.reason || 'excel_write_failed';
    } else {
      comReason = probe.reason || 'no_excel';
    }
  } else {
    comReason = 'no_excel_bridge';
  }

  const buf = xlsx.build(t);
  try {
    await fsp.writeFile(v.path, buf);
  } catch (e) {
    return { ok: false, reason: 'write_failed', hint_ar: 'مش عارف أكتب الملف: ' + path.basename(v.path), path: v.path, detail: String(e && e.message) };
  }
  const opened = await openIt(v.path, d, c);
  return {
    ok: true,
    via: 'generated-file',
    com_reason: comReason,
    path: v.path,
    sheet: t.sheetName,
    rows: t.rows.length,
    bytes: buf.length,
    chart: Boolean(t.chart),
    opened: opened.ok,
    open_reason: opened.reason || null,
    overwritten: v.exists,
    summary_ar: fallbackLead(comReason) +
      path.basename(v.path) + ' بنفسي (' + countAr(t.rows.length, 'صف واحد', 'صفين', 'صفوف', 'صف') +
      (t.chart ? '، ومعاه رسم بياني' : '') + ')' +
      (opened.ok ? ' وفتحته.' : '. معرفتش أفتحه، بس الملف اتحفظ.')
  };
}

const NO_EXCEL = ['no_excel', 'no_excel_bridge'];

// The sentence has to match the reason: no Excel, Excel that refused, or a
// check that never ran are three different things to say out loud.
function fallbackLead(reason) {
  if (NO_EXCEL.indexOf(reason) !== -1) return 'مفيش Excel على الجهاز، فكتبت ';
  if (String(reason || '').indexOf('excel_write') === 0) return 'Excel موجود بس الكتابة فيه ما نفعشت، فكتبت ';
  return 'معرفتش أستخدم Excel (' + (reason || '؟') + ')، فكتبت ';
}

async function openIt(p, deps, ctx) {
  const apps = deps.win && deps.win.apps;
  if (!apps || typeof apps.open !== 'function') return { ok: false, reason: 'no_apps_bridge' };
  try {
    const r = await apps.open(p, { signal: ctx.signal });
    return r && r.ok ? { ok: true } : { ok: false, reason: (r && r.reason) || 'open_failed' };
  } catch (e) {
    return { ok: false, reason: 'open_failed' };
  }
}

module.exports = { run, validate, table, cleanSheetName, asNumber, resolvePath, fallbackLead, EXT };
