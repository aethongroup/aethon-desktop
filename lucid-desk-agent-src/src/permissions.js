'use strict';
// Permission gate. Three answers, the KORUS shape: deny / allow once / always.
// "Always" is scoped to one action+target and is revocable from settings.
const crypto = require('crypto');
const policy = require('./policy');

class Permissions {
  constructor(opts) {
    const o = opts || {};
    this.grants = [];            // persisted "always" grants
    this.onceTokens = new Set(); // single-use tokens, never persisted
    this.pending = new Map();    // requestId -> {step, scope, resolve, timer}
    this.onRequest = o.onRequest || (() => {});
    this.ttlMs = o.ttlMs || 120000;
  }

  load(grants) {
    this.grants = Array.isArray(grants) ? grants.filter((g) => g && g.key && g.source === 'always') : [];
    return this.grants;
  }

  list() { return this.grants.map((g) => Object.assign({}, g)); }

  revoke(idOrKey) {
    const before = this.grants.length;
    this.grants = this.grants.filter((g) => g.id !== idOrKey && g.key !== idOrKey);
    return before !== this.grants.length;
  }

  revokeAll() { const n = this.grants.length; this.grants = []; return n; }

  // Ask the shell to render the prompt; resolves with 'deny' | 'once' | 'always'.
  request(step) {
    const scope = policy.scopeOf(step);
    const key = policy.scopeKey(scope);
    if (this.grants.some((g) => g.key === key)) return Promise.resolve('always');
    const requestId = 'p' + crypto.randomBytes(6).toString('hex');
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        resolve('deny');
      }, this.ttlMs);
      if (timer.unref) timer.unref();
      this.pending.set(requestId, { step, scope, key, resolve, timer });
      this.onRequest({
        step,
        requestId,
        stepId: step.id,
        kind: step.kind,
        label_ar: step.label_ar,
        detail_ar: step.detail_ar || '',
        scope,
        answers: ['deny', 'once', 'always']
      });
    });
  }

  decide(requestId, decision) {
    const p = this.pending.get(requestId);
    if (!p) return { ok: false, reason: 'unknown_request' };
    this.pending.delete(requestId);
    clearTimeout(p.timer);
    if (decision === 'always') {
      const grant = { id: 'g' + crypto.randomBytes(4).toString('hex'), key: p.key, scope: p.scope, source: 'always', created_at: new Date().toISOString() };
      if (!this.grants.some((g) => g.key === p.key)) this.grants.push(grant);
      p.resolve('always');
      return { ok: true, decision, grant };
    }
    if (decision === 'once') {
      this.onceTokens.add(p.key);
      p.resolve('once');
      return { ok: true, decision };
    }
    p.resolve('deny');
    return { ok: true, decision: 'deny' };
  }

  // Called by the executor right before a gated step runs.
  consume(step) {
    const key = policy.scopeKey(policy.scopeOf(step));
    if (this.onceTokens.has(key)) { this.onceTokens.delete(key); return 'once'; }
    if (this.grants.some((g) => g.key === key)) return 'always';
    return null;
  }

  pendingCount() { return this.pending.size; }
  denyAllPending() {
    for (const [id, p] of this.pending) { clearTimeout(p.timer); p.resolve('deny'); this.pending.delete(id); }
  }
}

module.exports = { Permissions };
