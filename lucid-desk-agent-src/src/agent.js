'use strict';
// The loop: instruction -> plan -> approved plan -> one step at a time, each
// step announced before it runs and reported after, a confirm card for anything
// that deletes, overwrites, sends or spends, and a stop that always lands.
const crypto = require('crypto');
const fsp = require('fs/promises');
const policy = require('./policy');
const describe = require('./describe');
const executors = require('./executors');
const send = require('./send');
const contactsMod = require('./contacts');
const files = require('./files');
const card = require('./card');
const agentCard = require('./agent-card');
const pdfMod = require('./pdf');

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

class Agent {
  constructor(deps) {
    this.deps = deps;
    this.state = 'idle';
    this.stopFlag = false;
    this.currentPlan = null;
    this.abort = null;
    this.planWaiter = null;
    this.askWaiter = null;
    this.lastResult = null;
    this.pendingConfirm = null;
    this.stopAnywhere = Boolean(this.deps.stopAnywhere);
    if (this.deps.perms) this.deps.perms.onRequest = (req) => this.emitPermission(req);
  }

  // The dispatch boundary, written to the process's own output so a packaged build can answer the question
  // the event stream cannot: did an approved plan reach the runner at all? The shell redirects this to
  // app.log, and a missing line is the answer "the runner was never entered" rather than a silence.
  log(line) { try { process.stdout.write('agent: ' + line + '\n'); } catch (e) { /* a log that breaks the task is worse than no log */ } }

  emit(evt) {
    // Every result path, including the ones that never reach finish(), leaves
    // the terminal state the card shows. Capture it here so none can be missed.
    if (evt.event === 'result') this.lastResult = evt;
    this.deps.emit(Object.assign({ v: 1 }, evt));
    if (evt.event !== 'agent') this.emitAgent();
  }

  // The island lane's contract shape, emitted after every event so the strip and
  // the card always show the same thing. Written straight to the sink so it can
  // never recurse, and it must never break the task it describes.
  emitAgent() {
    try {
      this.deps.emit(agentCard.project(this, { lang: this.deps.lang, stopAnywhere: this.stopAnywhere }));
    } catch (e) { /* projection failure is not task failure */ }
  }
  emitState(extra) { this.emit(Object.assign({ event: 'state', state: this.state }, extra || {})); }

  publicSteps(steps) {
    return steps.map((s) => ({
      id: s.id,
      kind: s.kind,
      label_ar: s.label_ar,
      detail_ar: s.detail_ar || '',
      gated: policy.needsPermission(s, this.ctx())
    }));
  }

  ctx() {
    return {
      workspace: this.deps.workspace,
      grantsOf: () => this.deps.perms.grants.concat([...this.deps.perms.onceTokens].map((k) => ({ key: k })))
    };
  }

  async handle(msg) {
    /* THE DENY IS THE ONE COMMAND THAT GETS NO REPLY, AND NOTHING BETWEEN THE PAGE AND THIS LINE IS LIT. Measured
       2026-12-27, run 52067501445: the page wrote LUCID-DENY sent, the pipe was connected with two round trips, the
       approve run acted (pid 380) - and the deny's promise never settled at all, not even as the page's own 20s timeout.
       So the next run has to say whether the command reaches this handler. These two events carry the id the shell sent,
       because the id is the whole question: a reply with the id settles the page, a reply without it does not. */
    if (msg && msg.op === 'deny') {
      this.emit({ event: 'deny_seen', id: msg.id === undefined ? null : msg.id, planId: msg.planId || null });
    }
    switch (msg.op) {
      case 'task': return this.onTask(msg);
      case 'approve': return this.onPlanDecision(msg, true);
      case 'deny': return this.onPlanDecision(msg, false);
      case 'permission': return this.onPermission(msg);
      case 'answer': return this.onAnswer(msg);
      case 'stop': return this.onStop();
      case 'state': this.emitState(); return;
      case 'agent': {
        // The island lane's inbound shape: one op, an action.
        if (msg.action === 'stop') return this.onStop();
        if (msg.action === 'decide' && msg.request_id) return this.deps.perms.decide(msg.request_id, msg.decision);
        if (msg.action === 'approve' && msg.id) return this.onPlanDecision({ planId: msg.id }, true);
        if (msg.action === 'deny' && msg.id) return this.onPlanDecision({ planId: msg.id }, false);
        return;
      }
      case 'permissions.list': this.emit({ event: 'permissions', grants: this.deps.perms.list() }); return;
      case 'permissions.revoke': {
        const done = this.deps.perms.revoke(msg.id || msg.key);
        this.emit({ event: 'permissions', grants: this.deps.perms.list(), revoked: done });
        return;
      }
      case 'timer': return this.onTimer(msg);
      case 'media': return this.onMedia(msg);
      default:
        // An unknown op answers instead of going quiet. Silence is indistinguishable
        // from a dead agent, and a shell cannot tell a typo from a crash.
        return { accepted: false, error: 'unknown_op', op: msg && msg.op };
    }
  }

  // The island's countdown and transport, answered here so there is one agent and
  // one contract: the strip renders what this answers, it does not keep its own.
  onTimer(msg) {
    if (!this.deps.timer) return { accepted: false, error: 'no_timer' };
    const hasSeconds = msg.seconds !== undefined && msg.seconds !== null;
    const hasMinutes = msg.minutes !== undefined && msg.minutes !== null;
    const secs = hasSeconds ? msg.seconds : (hasMinutes ? Number(msg.minutes) * 60 : undefined);
    return this.deps.timer.action(msg.action, secs);
  }

  onMedia(msg) {
    if (!this.deps.media) return { accepted: false, error: 'no_media_session' };
    const action = msg.action || (msg.media && msg.media.action);
    return Promise.resolve(this.deps.media.command(action, msg)).then((r) => Object.assign({ accepted: !!(r && r.ok), action }, r || {}));
  }

  async onTask(msg) {
    if (this.state !== 'idle') {
      this.emit({ event: 'error', code: 'busy', message_ar: 'في مهمة شغالة دلوقتي. قول "وقف" الأول.' });
      return;
    }
    const instruction = String(msg.instruction || '').trim();
    // AN EMPTY INSTRUCTION IS A REFUSAL, NOT SILENCE. Returning nothing here is how a caller that sent the
    // wrong key name (the page sent {text:...} for seven Windows runs) got {ok:true, result:{}} back and read
    // it as success while no plan was ever made. The refusal names the field the contract expects.
    if (!instruction) return { accepted: false, error: 'no_instruction', field: 'instruction' };

    this.stopFlag = false;
    this.state = 'planning';
    this.emitState();

    let plan;
    try {
      plan = await this.deps.planner.plan(instruction, {
        scope: msg.scope,
        llm: this.deps.llm,
        defaultChannel: this.deps.defaultChannel,
        workspace: this.deps.workspace
      });
    } catch (e) {
      this.state = 'idle'; this.emitState();
      this.emit({ event: 'result', ok: false, code: 'plan_failed', message_ar: 'مش عارف أخطط للطلب ده دلوقتي.' });
      return;
    }

    if (plan.refused) {
      this.state = 'idle'; this.emitState();
      this.emit({ event: 'result', ok: false, code: plan.refused.code, message_ar: plan.refused.message_ar });
      return;
    }
    if (!plan.steps || !plan.steps.length) {
      this.state = 'idle'; this.emitState();
      this.emit({ event: 'result', ok: false, code: 'no_steps', message_ar: 'مش لاقي خطوات أعملها للطلب ده.' });
      return;
    }

    const planId = 'pl' + crypto.randomBytes(4).toString('hex');
    this.currentPlan = { planId, instruction, steps: plan.steps, needs: plan.needs || [], source: plan.source };
    const publicSteps = this.publicSteps(plan.steps);
    this.emit({
      event: 'plan',
      planId,
      instruction,
      source: plan.source,
      ...(msg.scope === 'open_app' ? { scope: 'open_app' } : {}),
      needs: plan.needs || [],
      steps: publicSteps,
      card: card.planCard({ instruction, steps: publicSteps, lang: this.deps.lang })
    });
    this.state = 'awaiting_approval';
    this.emitState({ planId });

    const w = deferred();
    this.planWaiter = { planId, resolve: w.resolve };
    const decision = await withTimeout(w.promise, 300000, 'timeout');
    this.planWaiter = null;

    if (decision !== 'approve') {
      this.state = 'idle';
      this.emitState();
      this.emit({
        event: 'result',
        ok: false,
        planId,
        code: decision === 'timeout' ? 'approval_timeout' : 'cancelled',
        message_ar: decision === 'timeout' ? 'الخطة استنت على الموافقة، فمش هعمل حاجة.' : 'تمام، مش هعمل حاجة.'
      });
      return;
    }
    await this.execute(this.currentPlan);
  }

  onPlanDecision(msg, approve) {
    this.emit({ event: 'deny_decided', id: msg && msg.id !== undefined ? msg.id : null, approve: !!approve,
                pending: !!this.planWaiter, planId: (msg && msg.planId) || null });
    if (!this.planWaiter) return;
    if (msg.planId && msg.planId !== this.planWaiter.planId) return;
    this.planWaiter.resolve(approve ? 'approve' : 'deny');
  }

  onPermission(msg) {
    return this.deps.perms.decide(msg.requestId, msg.decision);
  }

  onAnswer(msg) {
    if (!this.askWaiter || msg.askId !== this.askWaiter.askId) return;
    const w = this.askWaiter;
    this.askWaiter = null;
    w.resolve(String(msg.answer == null ? '' : msg.answer));
  }

  onStop() {
    this.stopFlag = true;
    this.pendingConfirm = null;
    this.deps.perms.denyAllPending();
    if (this.abort) this.abort.abort();
    if (this.planWaiter) { this.planWaiter.resolve('deny'); this.planWaiter = null; }
    if (this.askWaiter) { this.askWaiter.resolve(''); this.askWaiter = null; }
    this.emit({ event: 'stopped', planId: this.currentPlan && this.currentPlan.planId, message_ar: 'وقفت.' });
  }

  emitPermission(req) {
    const cons = describe.consequence(req.step);
    this.pendingConfirm = card.confirmCard({ step: req.step, lang: this.deps.lang });
    const was = this.state;
    this.state = 'awaiting_permission';
    this.emitState({ requestId: req.requestId });
    this.emit({
      event: 'permission',
      requestId: req.requestId,
      stepId: req.stepId,
      kind: req.kind,
      title_ar: cons.title_ar,
      lines_ar: cons.lines_ar,
      irreversible: cons.irreversible,
      irreversible_ar: cons.irreversible_ar,
      confirm_label_ar: cons.confirm_label_ar,
      cancel_label_ar: cons.cancel_label_ar,
      answers: ['deny', 'once', 'always'],
      default_answer: 'deny',
      focus: 'cancel',
      card: card.confirmCard({ step: req.step, lang: this.deps.lang })
    });
    const restore = () => {
      this.pendingConfirm = null;
      if (this.state === 'awaiting_permission') { this.state = was; this.emitState(); }
    };
    const origDecide = this.deps.perms.decide.bind(this.deps.perms);
    this.deps.perms.decide = (id, decision) => {
      const r = origDecide(id, decision);
      if (id === req.requestId) { this.deps.perms.decide = origDecide; restore(); }
      return r;
    };
  }

  async ask(question_ar, detail_ar, extra) {
    const askId = 'a' + crypto.randomBytes(4).toString('hex');
    const w = deferred();
    this.askWaiter = { askId, resolve: w.resolve };
    this.emit(Object.assign({ event: 'ask', askId, question_ar, detail_ar: detail_ar || '' }, extra || {}));
    const answer = await withTimeout(w.promise, 180000, '');
    this.askWaiter = null;
    return answer;
  }

  // Save the number he just gave. If the store cannot write, the message still
  // goes ahead with that number for this run, and the card says it was not kept.
  async learnContact(name, digits, step) {
    const entry = {
      name: String(name || '').trim(),
      phone: digits,
      channel: (step && step.channel && step.channel !== 'compose') ? step.channel : 'whatsapp',
      source: 'taught'
    };
    const learn = this.deps.contacts && this.deps.contacts.learn;
    if (!learn) return Object.assign(entry, { saved: false, save_reason: 'no_store' });
    try {
      const saved = await learn(entry);
      return Object.assign({}, entry, saved || {}, { saved: true });
    } catch (e) {
      return Object.assign(entry, { saved: false, save_reason: String((e && e.message) || e) });
    }
  }

  async prepare(step) {
    if (step.kind === 'send_message') {
      let name = step.contact && step.contact.name;
      const list = await this.deps.contacts();
      let res = contactsMod.resolve(name, list);
      if (res.status === 'ambiguous') {
        const options = res.matches.slice(0, 6).map((c) => c.name + (c.channel ? ' (' + c.channel + ')' : ''));
        const picked = await this.ask('في أكتر من واحد بالاسم ده. مين فيهم؟', options.join(' / '), { options });
        res = contactsMod.resolve(picked, list);
      }
      if (res.status !== 'ok') {
        // One question, and the answer is kept: a number he gives is a mapping
        // he confirmed, so the next "ابعت لسارة" does not ask again. A number he
        // did not give is never guessed.
        const typed = await this.ask(
          'مفيش رقم لـ"' + (name || '؟') + '" عندي. اكتب الرقم اللي أبعت عليه وهحفظه، أو اكتب الاسم بالظبط.',
          'مش هبعت لأي رقم ما أكدتوش.'
        );
        const typedDigits = String(typed || '').replace(/[^\d]/g, '');
        if (typedDigits.length >= 8 && typedDigits.length <= 15) {
          const learned = await this.learnContact(name, typedDigits, step);
          res = { status: 'ok', contact: learned, matched: 'taught' };
        } else {
          res = contactsMod.resolve(typed, list);
        }
        if (res.status !== 'ok') {
          throw new policy.PolicyError('contact_unknown', 'مش لاقي الشخص ده، فمش هبعت لحد غلط.', { name });
        }
      }
      step.contact = res.contact;
      let text = step.body || '';
      const attachments = step.file ? [executors.resolvePath(step.file, this.deps.workspace)] : [];
      if (!text && !attachments.length) {
        text = await this.ask('أبعتله إيه؟', 'اكتب الكلام اللي هيتبعت بالظبط.');
        if (!text) throw new policy.PolicyError('no_message', 'مفيش كلام أكتبه، فمش هبعت.');
        step.body = text;
      }
      step.prepared = {
        draft: send.draft({
          channel: step.channel || 'compose',
          contact: res.contact,
          text,
          attachments
        })
      };
      return;
    }

    if (step.kind === 'delete_files') {
      const folder = executors.resolvePath(step.folder || this.deps.downloadsFolder, this.deps.workspace);
      const days = step.olderThanDays || 30;
      const found = await files.scanOldFiles(folder, days);
      const size = found.reduce((a, b) => a + b.size, 0);
      step.prepared = { folder, count: found.length, size, olderThanDays: days, files: found };
      return;
    }

    if (step.kind === 'write_file') {
      const p = executors.resolvePath(step.path, this.deps.workspace);
      let exists = false;
      try { await fsp.access(p); exists = true; } catch { exists = false; }
      step.prepared = { exists };
      return;
    }

    if (step.kind === 'deck_write') {
      const p = executors.resolvePath(step.path, this.deps.workspace);
      if (p) step.path = p;
      let exists = false;
      try { await fsp.access(p); exists = true; } catch { exists = false; }
      step.prepared = { exists };
      return;
    }

    if (step.kind === 'pdf_notes') {
      // The card has to name the file the notes will land in, and whether that
      // file is already there.
      const v = pdfMod.validate(step, this.deps.workspace);
      if (v.ok) {
        step.path = v.input;
        step.out = v.out;
        step.prepared = { exists: v.exists, out: v.out };
      }
      return;
    }

    if (step.kind === 'sheet_write') {
      // The card has to show the real place, and an existing file has to be
      // visible as an overwrite before he says yes.
      const p = executors.resolvePath(step.path, this.deps.workspace);
      if (p) step.path = p;
      let exists = false;
      try { await fsp.access(p); exists = true; } catch { exists = false; }
      step.prepared = { exists };
      return;
    }
  }

  async execute(plan) {
    this.log('dispatch: execute entered plan=' + plan.planId + ' steps=' + (plan.steps || []).map((s) => s.id + ':' + s.kind).join(','));
    this.state = 'running';
    this.emitState();
    this.abort = new AbortController();
    const done = [];
    const ctx = this.ctx();

    for (const step of plan.steps) {
      if (this.stopFlag) return this.finish('stopped', done, step);
      step.status = 'running';
      this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, detail_ar: step.detail_ar || '', status: 'running' });

      try {
        if (step.kind === 'ask') {
          const answer = await this.ask(step.question_ar || step.detail_ar || '', step.detail_ar || '');
          if (!answer) {
            step.status = 'cancelled';
            this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'cancelled', summary_ar: 'مفيش إجابة' });
            return this.finish('stopped', done, step);
          }
          step.status = 'done';
          this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'done', summary_ar: 'عرفت: ' + answer });
          done.push(step.id);
          continue;
        }

        await this.prepare(step);

        const deny = policy.hardDeny(step, ctx);
        if (deny) {
          step.status = 'failed';
          this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'failed', summary_ar: deny.message_ar, code: deny.code });
          return this.finish('blocked', done, step, deny.message_ar, deny.code);
        }

        if (policy.needsPermission(step, ctx)) {
          const decision = await this.deps.perms.request(step);
          if (decision === 'deny') {
            step.status = 'denied';
            this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'denied', summary_ar: 'مش مسموح' });
            return this.finish('stopped', done, step, 'تمام، مش هعمل الخطوة دي.', 'denied');
          }
        }
        policy.assertExecutable(step, ctx);

        this.log('dispatch: running step=' + step.id + ' kind=' + step.kind);
        const result = await executors.run(step, this.deps, {
          signal: this.abort.signal,
          progress: (p) => this.emit({ event: 'progress', planId: plan.planId, stepId: step.id, percent: p.percent, done: p.done, total: p.total })
        });

        this.log('dispatch: step=' + step.id + ' returned ok=' + (result && result.ok) + ' reason=' + (result && result.reason));
        if (!result.ok) {
          step.status = 'failed';
          this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'failed', summary_ar: result.summary_ar, code: result.reason });
          return this.finish('failed', done, step, result.summary_ar, result.reason);
        }

        step.status = 'done';
        step.summary_ar = result.summary_ar;
        // The file the step produced, when it produced one. Without this the card can say a screenshot was
        // taken and cannot point at it, and a reader outside the app has no effect to check - the path was
        // in the executor's own result and was dropped here.
        const produced = {};
        if (result.data) {
          if (result.data.path) produced.path = result.data.path;
          /* WHAT AN OPEN ACTUALLY OPENED HAS TO REACH THE TRACE. Run 52023783898 carried approveSent true,
             stepStatus done and claim null on all three approve runs, with the launch fixed to answer a pid: the
             executor's result held the pid and this block dropped it, because only path and the OCR fields were
             copied. A step that says done has to say what it did, in the record someone can check. */
          if (step.kind === 'open_app') {
            if (result.data.pid) produced.pid = result.data.pid;
            if (result.data.title) produced.title = String(result.data.title).slice(0, 200);
          }
          // A read that came back empty has to carry what the reader said. On run 48693385110 the event
          // carried the sentence and nothing else, so the only record of why was the word bad_json, and
          // the string the engine printed was gone. These three fields are that record.
          if (result.data.ocr_reason) produced.ocr_reason = result.data.ocr_reason;
          if (result.data.ocr_raw) produced.ocr_raw = String(result.data.ocr_raw).slice(0, 400);
          // Both ends of the string, and how long it was: "printed a clean object" and "printed half an
          // object" are the same 400 characters and different bugs.
          if (result.data.ocr_raw_len) produced.ocr_raw_len = result.data.ocr_raw_len;
          if (result.data.ocr_raw_tail) produced.ocr_raw_tail = String(result.data.ocr_raw_tail).slice(-200);
          if (result.data.ocr_parse_error) produced.ocr_parse_error = String(result.data.ocr_parse_error).slice(0, 200);
          if (result.data.ocr_error) produced.ocr_error = String(result.data.ocr_error).slice(0, 300);
          if (result.data.ocr_available) produced.ocr_available = result.data.ocr_available;
        }
        this.emit(Object.assign({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'done', summary_ar: result.summary_ar }, produced));
        done.push(step.id);
      } catch (e) {
        const msg = e && e.message_ar ? e.message_ar : 'الخطوة دي ما اشتغلتش.';
        const code = e && e.code ? e.code : 'step_failed';
        this.log('dispatch: step=' + step.id + ' threw code=' + code + ' message=' + (e && e.message ? e.message : ''));
        step.status = 'failed';
        this.emit({ event: 'step', planId: plan.planId, stepId: step.id, kind: step.kind, label_ar: step.label_ar, status: 'failed', summary_ar: msg, code });
        return this.finish('failed', done, step, msg, code);
      }
    }

    return this.finish('done', done, null);
  }

  finish(status, done, step, message_ar, code) {
    const wasRunning = this.state !== 'idle';
    this.state = 'idle';
    this.abort = null;
    const finished = { event: 'result', planId: this.currentPlan && this.currentPlan.planId, ok: status === 'done', status, completed: done.length };
    if (step) {
      finished.failed_step = { id: step.id, kind: step.kind, label_ar: step.label_ar };
      finished.message_ar = message_ar || ('وقفت عند: ' + step.label_ar);
      if (code) finished.code = code;
    } else {
      finished.message_ar = 'خلصت ' + done.length + ' خطوة.';
    }
    this.lastResult = finished;
    if (wasRunning) this.emitState();
    this.emit(finished);
    return finished;
  }
}

function withTimeout(promise, ms, onTimeout) {
  return Promise.race([
    promise,
    new Promise((r) => {
      const t = setTimeout(() => r(onTimeout), ms);
      if (t.unref) t.unref();
    })
  ]);
}

module.exports = { Agent };
