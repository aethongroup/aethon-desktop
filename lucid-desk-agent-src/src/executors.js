'use strict';
// One function per step kind. Every one returns either a sentence in Arabic
// saying what it actually did, or a sentence saying which step failed and why.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const strings = require('./strings');
const { spawn } = require('child_process');
const files = require('./files');
const send = require('./send');
const browser = require('./browser');
const spreadsheet = require('./spreadsheet');
const pdfMod = require('./pdf');
const presentation = require('./presentation');

function ok(summary_ar, data) { return { ok: true, summary_ar, data: data || null }; }
function fail(summary_ar, reason, detail) { return { ok: false, summary_ar, reason: reason || 'failed', detail: detail || null }; }

// The identity of the element the tree gave us. The press happens a moment later, so ps/uia.ps1
// checks these against whatever sits at that index then and refuses when it is not this control.
// Only the fields the tree actually carried are sent: an undefined rectangle is not an identity.
// Whether the identity this press carries includes the rectangle. A tree that did not carry one still gets the
// press, checked by name, index, automation id and control type - but the guard is weaker on that press than on
// one with a rectangle, so the result says so in its own words rather than leaving the limit in the shape of the
// object, where nobody reading a verdict later could see it.
function identityNote(el) {
  const hasRect = ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(Number(el[k])));
  return hasRect ? { identity: 'rect', identity_note: '' }
    : { identity: 'no_rect', identity_note: 'identity checked without a rectangle, the tree carried none' };
}

function elementSelector(el, index) {
  const s = { name: el.name, index };
  for (const k of ['automationId', 'controlType', 'x', 'y', 'width', 'height']) {
    if (el[k] !== undefined && el[k] !== null) s[k] = el[k];
  }
  return s;
}

async function run(step, deps, ctx) {
  const c = ctx || {};
  const signal = c.signal;
  const progress = c.progress || (() => {});

  switch (step.kind) {
    case 'screenshot': {
      const cap = await deps.win.screen.capture({ signal });
      if (!cap.ok) return fail('مش عارف أشوف الشاشة دلوقتي.', cap.reason, cap.detail);
      let understood = { ok: false, reason: 'no_vision' };
      if (deps.vision) understood = await deps.win.screen.understand(cap.path, step.goal || '', deps.vision);
      let ocr = null;
      if (!understood.ok) ocr = await deps.win.screen.ocr(cap.path, 'ar');
      const text = understood.ok ? understood.text_ar : (ocr && ocr.ok ? (ocr.lines || []).map((l) => l.text).join(' ') : '');
      // A machine without the Arabic OCR capability reads no text at all. Saying
      // "I read the screen" over an empty string is the silent failure this whole
      // capability exists to avoid, so the gap is named and so is the thing that
      // fixes it. Arabic OCR is an optional Windows feature, not a LUCID bug, and
      // the person is the one who has to add it.
      const ocrGap = !understood.ok && ocr && !ocr.ok && String(ocr.reason || '').indexOf('lang_unavailable') >= 0;
      if (ocrGap) {
        // The pack is a Windows optional feature, so on a machine that lacks it LUCID cannot read Arabic off
        // the screen at all - which is the one thing this app exists for. Install it here, once, saying so
        // before it starts: Windows shows its own consent prompt, and that prompt is the person's decision.
        if (deps.win.screen.installOcr) {
          // In the person's own language: the card vocabulary carries ar and en, and the setting picks
          // which. The sentence says what is about to happen, that Windows will ask, and what happens if
          // he says no - a permission prompt with no stated alternative reads as a demand.
          if (deps.emit) deps.emit({ v: 1, event: 'notice', code: 'ocr_installing', message_ar: strings.t('notice.ocr_installing', deps.lang), message: strings.t('notice.ocr_installing', deps.lang) });
          const ins = await deps.win.screen.installOcr('ar');
          if (ins && ins.ok) {
            const ocr2 = await deps.win.screen.ocr(cap.path, 'ar');
            if (ocr2 && ocr2.ok) {
              const text2 = (ocr2.lines || []).map((l) => l.text).join(' ');
              // The pack is there and the engine still read nothing: that is a read that did not happen,
              // and the sentence must not say otherwise. The reason travels with it so the row can tell
              // "read and empty" from "read and found text".
              if (!text2) {
                return ok('أضفت قارئ العربية، بس مفيش كلام اتقرأ من الشاشة (' + ((ocr2 && ocr2.reason) || 'no_text_found') + ')', {
                  path: cap.path, elements: [], installed_ocr: true, engine_lang: ins.engine_lang || '', text: '', read_text: '', ocr_reason: (ocr2 && ocr2.reason) || 'no_text_found'
                });
              }
              return ok('أضفت قارئ العربية وقرأت الشاشة' + (text2 ? ' - ' + text2.slice(0, 160) : ''), {
                path: cap.path,
                elements: [],
                installed_ocr: true,
                engine_lang: ins.engine_lang || '',
                text: text2
              });
            }
            return ok('أضفت حزمة OCR العربي، لكن لسه مش قادر أقرا الكلام من الصورة.', {
              path: cap.path, elements: [], installed_ocr: true, ocr_reason: (ocr2 && ocr2.reason) || 'unknown'
            });
          }
          // Declined, or the install failed: say so, say what that means, and let the rest of the task run.
          if (deps.emit) deps.emit({ v: 1, event: 'notice', code: 'ocr_declined', message_ar: strings.t('notice.ocr_declined', deps.lang), message: strings.t('notice.ocr_declined', deps.lang) });
          return ok(strings.t('notice.ocr_declined', deps.lang) + ' (' + ((ins && (ins.reason || ins.elevation_error || ins.engine_error)) || 'unknown') + ')', {
            path: cap.path, elements: [], installed_ocr: false, install_result: ins || null
          });
        }
        return ok('شوفت الشاشة، بس مش عارف أقرا الكلام: حزمة OCR العربي مش متسطبة على الجهاز ده.', {
          path: cap.path,
          elements: [],
          ocr_reason: ocr.reason,
          available_languages: ocr.available || [],
          capability: 'Language.OCR~~~ar-SA~0.0.1.0',
          ocr_hint_ar: 'تتسطّب من PowerShell كمسؤول: Add-WindowsCapability -Online -Name Language.OCR~~~ar-SA~0.0.1.0'
        });
      }
      // The comment at the top of this case says "I read the screen" over an empty string is the silent
      // failure this capability exists to avoid - and this line did exactly that whenever the pack was
      // present and the read came back empty. Run 48679405964 is the evidence: OCR_PACK present, the step
      // settled as "قرأت الشاشة" with nothing after it, and the row that asks what was read had nothing
      // to read. A read that produced no text says so, and names why.
      if (!text) {
        const why = (ocr && !ocr.ok) ? (ocr.reason || 'ocr_failed') : 'no_text_found';
        // A reader that could not answer is not a screen with nothing written on it. Both used to print
        // the same sentence, and on run 48693385110 it said "no text was read" about an OCR call whose
        // output never parsed - a claim about the screen made by a reader that had failed. The reason
        // stays in the sentence (it is the one thing a person can report), and what the engine printed
        // rides in the result so the row outside the app can print it instead of guessing.
        const sentence = (ocr && !ocr.ok)
          ? 'شوفت الشاشة، بس قارئ العربية ما رجّعش رد مفهوم (' + why + ')'
          : 'شوفت الشاشة، بس مفيش كلام اتقرأ منها (' + why + ')';
        return ok(sentence, {
          path: cap.path,
          elements: understood.ok ? understood.elements : [],
          text: '',
          read_text: '',
          ocr_reason: why,
          ocr_available: (ocr && ocr.available) || [],
          ocr_raw: (ocr && ocr.raw) || '',
          ocr_raw_len: (ocr && ocr.raw_len) || 0,
          ocr_raw_tail: (ocr && ocr.raw_tail) || '',
          ocr_parse_error: (ocr && ocr.parse_error) || '',
          ocr_error: (ocr && ocr.error) || ''
        });
      }
      return ok('قرأت الشاشة - ' + text.slice(0, 160), {
        path: cap.path,
        elements: understood.ok ? understood.elements : [],
        read_text: text.slice(0, 160)
      });
    }

    case 'read_file': {
      const p = resolvePath(step.path, deps.workspace);
      try {
        const r = await files.readText(p, step.maxBytes || 200000);
        const lines = r.text.split(/\r?\n/).length;
        return ok('قرأت ' + path.basename(p) + ' (' + lines + ' سطر' + (r.truncated ? '، أول جزء' : '') + ')', { path: p, text: r.text.slice(0, 4000), truncated: r.truncated });
      } catch (e) { return fail('مش لاقي الملف ' + path.basename(p) + '.', 'not_found', String(e.message)); }
    }

    case 'list_dir': {
      const p = resolvePath(step.path, deps.workspace);
      try {
        const items = await files.listDir(p);
        return ok('لقيت ' + items.length + ' عنصر في ' + path.basename(p), { path: p, items: items.slice(0, 200) });
      } catch (e) { return fail('مش عارف أقرا المجلد.', 'not_found', String(e.message)); }
    }

    case 'open_app': {
      const r = await deps.win.apps.launch(step.app, { signal });
      if (!r.ok) {
        /* NO PROCESS, NO CLAIM, NO "DONE". The launch used to answer ok from the Start-menu and protocol routes
           without ever naming a process, so the step said done while holding nothing - run 52018319601's own
           words: "the open_app step reported done but the app made no claim about what it opened". If we cannot
           say what is running, we have not opened it, and the sentence says so instead of claiming success. */
        if (r.reason === 'no_process') return fail('شغّلت ' + (step.detail_ar || step.app).replace(/^فتح\s*/, '') + ' بس مش شايفه شغال، فمش هقولك إنه اتفتح.', 'no_process', r.detail);
        return fail('مش لاقي البرنامج ده على الجهاز.', r.reason, r.detail);
      }
      if (!(r.pid > 0)) return fail('البرنامج قال إنه اتشغّل من غير ما يقول أنهي برنامج، فمش هقولك إنه اتفتح.', 'no_pid', r);
      return ok('فتحت ' + (step.detail_ar || step.app).replace(/^فتح\s*/, ''), r);
    }

    case 'open_path': {
      const p = resolvePath(step.path, deps.workspace);
      const r = await deps.win.apps.open(p, { signal });
      if (!r.ok) return fail('مش لاقي الملف ' + path.basename(p) + '.', r.reason, r.detail);
      return ok('فتحت ' + path.basename(p), r);
    }

    case 'click': {
      if (step.element && (step.element.automationId || step.element.name)) {
        const r = await deps.win.uia.invoke({ automationId: step.element.automationId, name: step.element.name }, { handle: step.handle, signal });
        if (r.ok) return ok('ضغطت ' + (step.element.name || step.element.automationId), r);
      }
      if (typeof step.x === 'number' && typeof step.y === 'number') {
        const r = await deps.win.input.click(step.x, step.y, { signal });
        if (r.ok) return ok('ضغطت في (' + step.x + ', ' + step.y + ')', r);
        return fail('الضغط ما اشتغلش.', r.reason, r.detail);
      }
      return fail('مش عارف أضغط على إيه بالظبط.', 'no_target');
    }

    case 'type': {
      // live check: never type into a password box, whatever the plan said
      const focus = await deps.win.uia.focused();
      if (focus.ok && focus.isPassword) {
        return fail('الخانة اللي قدامنا خانة باسورد، ومش بكتب فيها.', 'password_field');
      }
      let text = step.text;
      if (step.from === 'clipboard') {
        const clip = await deps.win.clipboard.get();
        if (!clip.ok) return fail('مش عارف أقرا الحافظة.', clip.reason);
        text = clip.text;
      }
      if (!text) return fail('مفيش كلام أكتبه.', 'empty_text');
      const r = await deps.win.input.type(text, { signal });
      if (!r.ok) return fail('الكتابة ما وصلتش.', r.reason, r.detail);
      return ok('كتبت ' + r.chars + ' حرف', { chars: r.chars });
    }

    case 'key': {
      const r = await deps.win.input.key(step.key, { signal });
      if (!r.ok) return fail('المفتاح ما اشتغلش.', r.reason, r.detail);
      return ok('دست ' + step.key, r);
    }

    case 'clipboard_read': {
      const r = await deps.win.clipboard.get();
      if (!r.ok) return fail('مش عارف أقرا الحافظة.', r.reason);
      return ok('الحافظة فيها ' + (r.text ? r.text.length + ' حرف' : 'حاجة فاضية'), { text: r.text });
    }

    case 'clipboard_write': {
      if (step.from === 'selection') {
        const copy = await deps.win.input.key('ctrl+c', { signal });
        if (!copy.ok) return fail('مش عارف أنسخ المحدد.', copy.reason);
        await new Promise((r) => setTimeout(r, 150));
      }
      const r = await deps.win.clipboard.set(step.text || '');
      if (!r.ok) return fail('مش عارف أكتب في الحافظة.', r.reason);
      return ok('نسخت', r);
    }

    case 'write_file': {
      const p = resolvePath(step.path, deps.workspace);
      try {
        await fsp.mkdir(path.dirname(p), { recursive: true });
        await fsp.writeFile(p, step.text || '', 'utf8');
        return ok('كتبت ' + path.basename(p), { path: p });
      } catch (e) { return fail('مش عارف أكتب الملف.', 'write_failed', String(e.message)); }
    }

    case 'delete_files': {
      const prepared = step.prepared || {};
      if (!prepared.files || !prepared.files.length) return ok('مفيش ملفات تستاهل المسح.', { deleted: 0 });
      const r = await files.deleteFiles(prepared.files, (p) => progress({ percent: p.percent, done: p.done, total: p.total }));
      return ok('مسحت ' + r.deleted + ' ملف وفضيت ' + (r.freed / (1024 * 1024)).toFixed(1) + ' ميجا', r);
    }

    case 'convert': {
      const p = resolvePath(step.path, deps.workspace);
      if (!deps.convert) return fail('مفيش أداة تحويل على الجهاز ده.', 'no_converter');
      const r = await deps.convert({ path: p, to: step.to, signal });
      if (!r.ok) {
        if (r.reason === 'no_converter') return fail('محتاج وورد أو ليبر أوفيس عشان أحوّل، ومفيش واحد منهم على الجهاز.', 'no_converter', r.detail);
        return fail('التحويل ما نجحش.', r.reason, r.detail);
      }
      return ok('حوّلت ' + path.basename(p) + ' → ' + path.basename(r.out || ''), r);
    }

    case 'send_message': {
      const d = step.prepared && step.prepared.draft;
      if (!d) return fail('مفيش مسودة جاهزة.', 'no_draft');
      const ch = send.CHANNELS[d.channel];
      if (!ch) return fail('طريقة الإرسال دي مش موجودة.', 'no_channel');
      if (!ch.available(deps)) return fail('طريقة الإرسال دي مش متظبطة على الجهاز.', 'channel_unavailable');
      const r = await ch.prepare(d, deps);
      const name = (d.contact && d.contact.name) || '؟';
      if (!r || r.ok === false) {
        const why = (r && (r.reason || r.error)) || 'unknown';
        return fail('ما قدرتش أجهّز الرسالة (' + why + ')، ومفيش حاجة اتبعتت.', 'compose_failed', r || null);
      }
      if (ch.sends && r.sent) return ok('اتبعتت لـ' + name, Object.assign({ delivered: true }, r));
      const app = r.app || 'البرنامج';
      const attach = r.manual_attach ? '، والملف ارفعه بنفسك' : '';
      // "delivered" is a field the shell can render, and it is false here: the words are written and
      // left for him to send. Nothing in this summary may read as if the message went anywhere.
      return ok('الرسالة مكتوبة في ' + app + ' ومستنية إنك تدوس إرسال' + attach, Object.assign({ delivered: false }, r));
    }

    case 'open_url': {
      const v = browser.validateUrl(step.url, { allowFile: Boolean(step.allowFile) });
      if (!v.ok) return fail('اللينك ده مش هفتحه (' + v.reason + ').', v.reason, { url: step.url });
      const r = await deps.win.apps.openUrl(v.url, { signal });
      if (!r.ok) return fail('المتصفح ما فتحش اللينك.', r.reason, r.detail);
      let seen = null;
      try { seen = await deps.win.uia.dump({ handle: r.handle, max: 60, signal }); } catch (e) { seen = null; }
      return ok('فتحت ' + v.host + ' في المتصفح', {
        url: v.url,
        handle: r.handle,
        title: r.title,
        process: r.process,
        elements: seen && seen.ok ? seen.elements.length : 0
      });
    }

    case 'page_read': {
      const fg = await deps.win.apps.foreground();
      if (!fg.ok) return fail('مش عارف أشوف النافذة اللي في المقدمة.', fg.reason, fg.detail);
      const d = await deps.win.uia.dump({ handle: fg.handle, max: 400, signal });
      if (!d.ok) return fail('مش عارف أقرأ الصفحة.', d.reason, d.detail);
      const text = browser.readText(d.elements);
      if (!text) return fail('الصفحة ما فيهاش كلام أقدر أقراه.', 'page_empty', { window: fg.title });
      return ok('قرأت الصفحة (' + d.elements.length + ' عنصر)', {
        window: fg.title,
        text: text.slice(0, 4000),
        elements: d.elements.length
      });
    }

    case 'browser_click': {
      const fg = await deps.win.apps.foreground();
      if (!fg.ok) return fail('مش عارف أشوف النافذة اللي في المقدمة.', fg.reason, fg.detail);
      const d = await deps.win.uia.dump({ handle: fg.handle, max: 400, signal });
      if (!d.ok) return fail('مش عارف أقرأ الصفحة.', d.reason, d.detail);
      const hit = browser.findElement(d.elements, step.name);
      if (hit.status === 'ambiguous') {
        // Two controls with that name can be a search box and a buy button.
        return fail('في أكتر من "' + step.name + '" في الصفحة، محتاج تحدد.', 'ambiguous', {
          matches: hit.matches.map((m) => ({ name: m.name, controlType: m.controlType }))
        });
      }
      if (hit.status !== 'ok') return fail('مش لاقي "' + (step.name || '؟') + '" في الصفحة.', 'not_found');
      const r = await deps.win.uia.invoke(elementSelector(hit.element, hit.index), { handle: fg.handle, signal });
      if (!r.ok) {
        // The tree was read a moment ago and the press happens now. If the element at that index is
        // no longer the one that was chosen, nothing was pressed and the step says so.
        if (r.reason === 'tree_changed') {
          return fail('الشاشة اتغيرت بين ما قريتها وبين ما هضغط، فمش هضغط حاجة. جرب تاني.', 'tree_changed', r.detail);
        }
        return fail('لقيت "' + hit.element.name + '" بس الضغط ما نفعش.', r.reason, r.detail);
      }
      return ok('ضغطت "' + hit.element.name + '"', Object.assign({
        name: hit.element.name,
        controlType: hit.element.controlType,
        pressed: r.pressed || '',
        matched_by: hit.how
      }, identityNote(hit.element)));
    }

    case 'browser_type': {
      const fg = await deps.win.apps.foreground();
      if (!fg.ok) return fail('مش عارف أشوف النافذة اللي في المقدمة.', fg.reason, fg.detail);
      const d = await deps.win.uia.dump({ handle: fg.handle, max: 400, signal });
      if (!d.ok) return fail('مش عارف أقرأ الصفحة.', d.reason, d.detail);
      const hit = browser.findElement(d.elements, step.name);
      if (hit.status === 'ambiguous') {
        return fail('في أكتر من "' + step.name + '" في الصفحة، محتاج تحدد.', 'ambiguous', {
          matches: hit.matches.map((m) => ({ name: m.name, controlType: m.controlType }))
        });
      }
      if (hit.status !== 'ok') return fail('مش لاقي "' + (step.name || '؟') + '" في الصفحة.', 'not_found');
      if (hit.element.isPassword) return fail('الخانة دي خانة باسورد، مش هكتب فيها.', 'secret_blocked');
      const r = await deps.win.uia.setValue(elementSelector(hit.element, hit.index), step.text || '', { handle: fg.handle, signal });
      if (!r.ok) {
        if (r.reason === 'tree_changed') {
          return fail('الشاشة اتغيرت بين ما قريتها وبين ما هكتب، فمش هكتب في حاجة. جرب تاني.', 'tree_changed', r.detail);
        }
        if (r.reason === 'password_field') return fail('الخانة دي خانة باسورد، مش هكتب فيها.', 'secret_blocked');
        return fail('لقيت "' + hit.element.name + '" بس الكتابة ما نفعتش.', r.reason, r.detail);
      }
      return ok('كتبت في "' + hit.element.name + '"', { name: hit.element.name, chars: String(step.text || '').length });
    }

    case 'sheet_write': {
      const r = await spreadsheet.run(step, deps, { signal });
      if (!r.ok) return fail(r.hint_ar || 'مش عرفت أعمل الشيت.', r.reason, r.detail);
      return ok(r.summary_ar, {
        path: r.path,
        via: r.via,
        sheet: r.sheet,
        rows: r.rows,
        bytes: r.bytes,
        chart: r.chart,
        opened: r.opened,
        open_reason: r.open_reason,
        overwritten: r.overwritten,
        com_reason: r.com_reason
      });
    }

    case 'pdf_notes': {
      const r = await pdfMod.run(step, deps, { signal });
      if (!r.ok) return fail(r.hint_ar || 'مش عرفت أطلع ملاحظات من الملف ده.', r.reason, r.detail);
      return ok(r.summary_ar, {
        out: r.out,
        via: r.via,
        text_via: r.text_via,
        pages: r.pages,
        words: r.words,
        bullets: r.bullets,
        overwritten: r.overwritten
      });
    }

    case 'deck_write': {
      const r = await presentation.run(step, deps, { signal });
      if (!r.ok) return fail(r.hint_ar || 'مش عرفت أعمل العرض.', r.reason, r.detail);
      return ok(r.summary_ar, {
        path: r.path,
        via: r.via,
        slides: r.slides,
        points: r.points,
        bytes: r.bytes,
        opened: r.opened,
        open_reason: r.open_reason,
        overwritten: r.overwritten
      });
    }

    case 'run_command': {
      return runCommand(step, deps, { signal });
    }

    default:
      return fail('خطوة مش معروفة: ' + step.kind, 'unknown_step');
  }
}

function resolvePath(p, workspace) {
  if (!p) return p;
  const isAbs = path.isAbsolute(p) || /^[a-z]:[\\/]/i.test(p);
  if (isAbs) return p;
  return path.join(workspace || process.cwd(), p);
}

function runCommand(step, deps, ctx) {
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    const shell = isWin ? 'cmd.exe' : '/bin/sh';
    const args = isWin ? ['/d', '/s', '/c', step.command] : ['-c', step.command];
    let child;
    try { child = spawn(shell, args, { windowsHide: true }); }
    catch (e) { resolve(fail('مش عارف أشغّل الأمر.', 'spawn_failed', String(e.message))); return; }
    let out = '';
    const timer = setTimeout(() => { try { child.kill(); } catch {} resolve(fail('الأمر خد وقت طويل ووقف.', 'timeout')); }, step.timeoutMs || 60000);
    if (ctx.signal) ctx.signal.addEventListener('abort', () => { try { child.kill(); } catch {} clearTimeout(timer); resolve(fail('وقفت الأمر.', 'aborted')); });
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { out += d.toString('utf8'); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const tail = out.trim().split(/\r?\n/).slice(-8).join('\n').slice(0, 1500);
      if (code === 0) resolve(ok('الأمر خلص', { code, output: tail }));
      else resolve(fail('الأمر رجع بكود ' + code, 'nonzero_exit', { code, output: tail }));
    });
  });
}

module.exports = { run, resolvePath };
