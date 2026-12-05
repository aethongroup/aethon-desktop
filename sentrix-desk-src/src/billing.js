'use strict';
// Plans, monthly usage limits and Stripe subscriptions, per workspace.
// Without a Stripe key nothing is limited (self-hosted). The "main" workspace is never limited.
const crypto = require('crypto');
const { httpError } = require('./engine');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS billing (workspace_id TEXT PRIMARY KEY, plan TEXT NOT NULL, status TEXT NOT NULL, customer TEXT, subscription TEXT, period_end INTEGER, event_at INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS billing_customer ON billing (customer);
CREATE TABLE IF NOT EXISTS usage (workspace_id TEXT NOT NULL, month TEXT NOT NULL, runs INTEGER NOT NULL DEFAULT 0, agent INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (workspace_id, month));`;
const DEFAULT_PLANS = [
  { id: 'free', name: 'Free', limits: { workflows: 3, runsPerMonth: 100, members: 2, agentCalls: 20 } },
  { id: 'pro', name: 'Pro', priceEnv: 'SENTRIX_STRIPE_PRICE_PRO', limits: { workflows: 50, runsPerMonth: 5000, members: 10, agentCalls: 500 } },
  { id: 'business', name: 'Business', priceEnv: 'SENTRIX_STRIPE_PRICE_BUSINESS', limits: { workflows: 500, runsPerMonth: 50000, members: 50, agentCalls: 5000 } },
];
const month = () => new Date().toISOString().slice(0, 7);
const form = (o, pre = '', out = []) => { for (const [k, v] of Object.entries(o)) { const key = pre ? `${pre}[${k}]` : k; if (v && typeof v === 'object') form(v, key, out); else if (v !== undefined) out.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`); } return out; };

class Billing {
  constructor(db, { env = {}, publicUrl = '' }) {
    this.db = db; db.exec(SCHEMA); this.env = env; this.publicUrl = publicUrl;
    this.key = env.SENTRIX_STRIPE_KEY || ''; this.hookSecret = env.SENTRIX_STRIPE_WEBHOOK_SECRET || ''; this.api = String(env.SENTRIX_STRIPE_API || 'https://api.stripe.com').replace(/\/+$/, '');
    let plans = DEFAULT_PLANS; if (env.SENTRIX_PLANS) { try { plans = JSON.parse(env.SENTRIX_PLANS); } catch { throw new Error('SENTRIX_PLANS is not valid JSON'); } }
    this.plans = plans.map((p) => ({ ...p, priceId: p.priceId || (p.priceEnv && env[p.priceEnv]) || '' }));
    if (!this.plans.find((p) => p.id === 'free')) throw new Error('SENTRIX_PLANS needs a plan with id "free"');
  }
  get enabled() { return !!this.key; }
  plan(id) { return this.plans.find((p) => p.id === id) || this.plans.find((p) => p.id === 'free'); }
  state(wid) { return this.db.prepare('SELECT plan, status, customer, subscription, period_end AS periodEnd FROM billing WHERE workspace_id = ?').get(wid) || { plan: 'free', status: 'free', customer: null, subscription: null, periodEnd: null }; }
  /** the limits that apply now, or null for "no limits" */
  limits(wid) {
    if (!this.enabled || wid === 'main') return null;
    const s = this.state(wid); return this.plan(['active', 'trialing', 'past_due'].includes(s.status) ? s.plan : 'free').limits;
  }
  used(wid) { return this.db.prepare('SELECT runs, agent FROM usage WHERE workspace_id = ? AND month = ?').get(wid, month()) || { runs: 0, agent: 0 }; }
  consume(wid, kind) { // kind: runs | agent
    const lim = this.limits(wid); if (!lim) return;
    const max = kind === 'runs' ? lim.runsPerMonth : lim.agentCalls, used = this.used(wid)[kind];
    if (max !== undefined && max !== null && used >= max) throw httpError(402, `plan limit reached: ${used} of ${max} ${kind === 'runs' ? 'runs' : 'agent calls'} used this month. Upgrade the plan to continue.`);
    this.db.prepare(`INSERT INTO usage (workspace_id, month, ${kind}) VALUES (?, ?, 1) ON CONFLICT(workspace_id, month) DO UPDATE SET ${kind} = ${kind} + 1`).run(wid, month());
  }
  checkWorkflows(wid, count) { const lim = this.limits(wid); if (lim && lim.workflows !== undefined && count >= lim.workflows) throw httpError(402, `plan limit reached: ${lim.workflows} workflows. Archive one or upgrade the plan.`); }
  checkMembers(wid, count) { const lim = this.limits(wid); if (lim && lim.members !== undefined && count >= lim.members) throw httpError(402, `plan limit reached: ${lim.members} members. Upgrade the plan to add more.`); }

  async stripe(path, params) {
    const r = await fetch(this.api + path, { method: 'POST', headers: { authorization: 'Bearer ' + this.key, 'content-type': 'application/x-www-form-urlencoded' }, body: form(params).join('&'), signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw httpError(502, 'Stripe: ' + ((j.error && j.error.message) || r.status)); return j;
  }
  async checkout(wid, planId, email, base) {
    if (!this.enabled) throw httpError(400, 'billing is not set up on this server');
    const p = this.plans.find((x) => x.id === planId && x.priceId); if (!p) throw httpError(400, 'this plan cannot be bought');
    const s = this.state(wid), meta = { workspace_id: wid, plan: p.id };
    const j = await this.stripe('/v1/checkout/sessions', { mode: 'subscription', line_items: [{ price: p.priceId, quantity: 1 }], success_url: `${base}/#billing=success`, cancel_url: `${base}/#billing=cancel`, client_reference_id: wid, ...(s.customer ? { customer: s.customer } : email ? { customer_email: email } : {}), metadata: meta, subscription_data: { metadata: meta } });
    return { url: j.url };
  }
  async portal(wid, base) {
    const s = this.state(wid); if (!this.enabled || !s.customer) throw httpError(400, 'there is no subscription to manage yet');
    return { url: (await this.stripe('/v1/billing_portal/sessions', { customer: s.customer, return_url: base })).url };
  }
  view(wid, extra) {
    const s = this.state(wid), lim = this.limits(wid), u = this.used(wid), eff = this.plan(['active', 'trialing', 'past_due'].includes(s.status) ? s.plan : 'free'); // a cancelled subscription shows as the free plan
    return { enabled: this.enabled, unlimited: !lim, plan: wid === 'main' ? 'internal' : eff.id, planName: wid === 'main' ? 'Internal' : eff.name, status: s.status, periodEnd: s.periodEnd, limits: lim, usage: { runs: u.runs, agentCalls: u.agent, ...extra },
      plans: this.plans.map((p) => ({ id: p.id, name: p.name, label: p.label || '', limits: p.limits, purchasable: !!p.priceId })), canManage: !!s.customer };
  }

  // ---- Stripe webhook: the signature is checked first, everything else trusts only the verified event
  verify(raw, header) {
    if (!this.hookSecret) return false;
    const parts = String(header || '').split(',').map((x) => x.split('=')), t = (parts.find((x) => x[0] === 't') || [])[1];
    if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
    const want = crypto.createHmac('sha256', this.hookSecret).update(`${t}.${raw}`).digest('hex');
    return parts.filter((x) => x[0] === 'v1').some((x) => x[1] && x[1].length === want.length && crypto.timingSafeEqual(Buffer.from(x[1]), Buffer.from(want)));
  }
  handle(raw, header) {
    if (!this.verify(raw, header)) throw httpError(400, 'bad signature');
    const ev = JSON.parse(raw), o = (ev.data && ev.data.object) || {}, at = Number(ev.created) || 0;
    const byCustomer = (c) => (c ? (this.db.prepare('SELECT workspace_id AS w FROM billing WHERE customer = ?').get(c) || {}).w : null);
    const wid = (o.metadata && o.metadata.workspace_id) || o.client_reference_id || byCustomer(o.customer);
    if (!wid) return { ignored: true };
    const cur = this.db.prepare('SELECT event_at FROM billing WHERE workspace_id = ?').get(wid); if (cur && cur.event_at > at) return { ignored: 'stale' };
    const put = (f) => { const s = { ...this.state(wid), ...f }; this.db.prepare('INSERT INTO billing (workspace_id, plan, status, customer, subscription, period_end, event_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id) DO UPDATE SET plan = excluded.plan, status = excluded.status, customer = excluded.customer, subscription = excluded.subscription, period_end = excluded.period_end, event_at = excluded.event_at').run(wid, s.plan, s.status, s.customer, s.subscription, s.periodEnd, at); };
    const planFor = (price, meta) => (this.plans.find((p) => p.priceId && p.priceId === price) || this.plans.find((p) => meta && p.id === meta.plan) || {}).id;
    if (ev.type === 'checkout.session.completed') put({ plan: planFor(null, o.metadata) || 'free', status: 'active', customer: o.customer, subscription: o.subscription });
    else if (/^customer\.subscription\.(created|updated)$/.test(ev.type)) { const price = o.items && o.items.data && o.items.data[0] && o.items.data[0].price && o.items.data[0].price.id; put({ plan: planFor(price, o.metadata) || this.state(wid).plan, status: o.status, customer: o.customer, subscription: o.id, periodEnd: o.current_period_end || null }); }
    else if (ev.type === 'customer.subscription.deleted') put({ status: 'canceled' });
    else if (ev.type === 'invoice.payment_failed') put({ status: 'past_due' });
    else return { ignored: ev.type };
    return { workspace: wid, type: ev.type };
  }
}
module.exports = { Billing };
