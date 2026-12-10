'use strict';
const { Agent } = require('../src/agent');
const { Permissions } = require('../src/permissions');
const planner = require('../src/planner');

function fakeWin(overrides) {
  const o = overrides || {};
  return {
    screen: Object.assign({
      capture: async () => ({ ok: true, path: '/tmp/shot.png', width: 1920, height: 1080, dpi: 1 }),
      understand: async () => ({ ok: false, reason: 'no_vision' }),
      ocr: async () => ({ ok: true, lines: [{ text: 'مرحبا' }] })
    }, o.screen),
    uia: Object.assign({
      focused: async () => ({ ok: true, isPassword: false, name: 'Search', controlType: 'Edit' }),
      invoke: async () => ({ ok: true, element: { name: 'x' } }),
      dump: async () => ({ ok: true, elements: [] })
    }, o.uia),
    input: Object.assign({
      click: async () => ({ ok: true }),
      type: async (t) => ({ ok: true, chars: String(t).length }),
      key: async () => ({ ok: true })
    }, o.input),
    clipboard: Object.assign({
      get: async () => ({ ok: true, text: 'clip' }),
      set: async () => ({ ok: true })
    }, o.clipboard),
    apps: Object.assign({
      launch: async () => ({ ok: true, pid: 4242 }),
      open: async () => ({ ok: true, pid: 4243 }),
      foreground: async () => ({ ok: true, title: 'Word' })
    }, o.apps)
  };
}

class Harness {
  constructor(config) {
    this.events = [];
    this.waiters = [];
    this.perms = new Permissions({ ttlMs: 2000 });
    this.sent = [];
    this.composed = [];
    this.learned = [];
    const cfg = config || {};
    this.agent = new Agent({
      emit: (e) => this.push(e),
      planner,
      perms: this.perms,
      contacts: Object.assign(async () => cfg.contacts || [], {
        learn: cfg.learn === false ? undefined : async (e) => { this.learned.push(e); return Object.assign({}, e, { saved: true }); }
      }),
      workspace: cfg.workspace || '/tmp/lucid-ws',
      downloadsFolder: cfg.downloadsFolder || '/tmp/lucid-dl',
      defaultChannel: 'compose',
      llm: cfg.llm || null,
      vision: cfg.vision || null,
      convert: cfg.convert || (async () => ({ ok: true, out: '/tmp/out.pdf', via: 'word' })),
      compose: async (d) => {
        this.composed.push(d);
        return { ok: true, sent: false, prepared: true, app: 'WhatsApp', manual_attach: d.attachments.length > 0 };
      },
      telegramBotToken: null,
      telegramSend: async (id, text) => { this.sent.push({ id, text }); return { ok: true }; },
      win: cfg.win || fakeWin()
    });
  }

  push(e) {
    this.events.push(e);
    for (const w of this.waiters.slice()) {
      if (w.pred(e)) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve(e);
      }
    }
  }

  // Future events only: callers register the waiter, then trigger the action.
  waitFor(pred, ms) {
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      this.waiters.push(w);
      const t = setTimeout(() => {
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new Error('timeout; events: ' + this.events.map((e) => e.event + ':' + (e.status || e.state || '')).join(',')));
      }, ms || 3000);
      if (t.unref) t.unref();
    });
  }

  async task(instruction) {
    const p = this.waitFor((e) => e.event === 'plan' || (e.event === 'result' && !e.ok), 3000);
    this.agent.handle({ v: 1, op: 'task', instruction });
    return p;
  }

  async approve(planId) {
    const p = this.waitFor((e) => e.event === 'result' || e.event === 'permission' || e.event === 'ask', 5000);
    this.agent.handle({ v: 1, op: 'approve', planId });
    return p;
  }

  async permission(requestId, decision) {
    const p = this.waitFor((e) => e.event === 'result' || e.event === 'permission' || e.event === 'ask', 5000);
    this.agent.handle({ v: 1, op: 'permission', requestId, decision });
    return p;
  }

  async answer(askId, answer) {
    const p = this.waitFor((e) => e.event === 'result' || e.event === 'permission' || e.event === 'ask', 5000);
    this.agent.handle({ v: 1, op: 'answer', askId, answer });
    return p;
  }

  steps() { return this.events.filter((e) => e.event === 'step'); }
}

module.exports = { Harness, fakeWin };
