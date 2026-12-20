import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { makeD1 } from './d1-shim.mjs';
import worker from './worker.mjs';

const file = '/tmp/maktab-worker.db';
for (const f of [file, file + '-wal', file + '-shm']) fs.rmSync(f, { force: true });
const sqlite = new DatabaseSync(file);
const { SCHEMA } = await import('../server/db.mjs');
sqlite.exec(SCHEMA);
sqlite.exec(fs.readFileSync(new URL('./seed.sql', import.meta.url).pathname, 'utf8'));

const env = { DB: makeD1(file) };
const call = async (path, opts = {}) => {
  const res = await worker.fetch(new Request('http://x' + path, opts), env);
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
};

const boot = await call('/api/bootstrap');
const list = await call('/api/conversations?filter=all');
const firstConv = list.body.conversations[0];
const detail = await call('/api/conversations/' + firstConv.id);
const sent = await call(`/api/conversations/${firstConv.id}/messages`, { method: 'POST', body: JSON.stringify({ body: 'رد تجريبي من الفريق' }) });
const assigned = await call(`/api/conversations/${firstConv.id}/assign`, { method: 'POST', body: JSON.stringify({ user_id: 'u4' }) });
const inb = await call('/api/inbound', { method: 'POST', body: JSON.stringify({ handle: '+20 100 000 0001', name: 'Test Person', channel: 'whatsapp', body: 'الضمان كام سنة؟' }) });
const an = await call('/api/analytics?days=7');
const auto = await call('/api/automations');
const sug = await call(`/api/conversations/${firstConv.id}/suggest`, { method: 'POST', body: '{}' });
const orders = await call('/api/orders');
const page = await call('/');
const js = await call('/app.js');

console.log(JSON.stringify({
  boot: { status: boot.status, users: boot.body.users?.length, counts: boot.body.counts },
  list: { status: list.status, n: list.body.conversations?.length, first: firstConv.contact.name },
  detail: { msgs: detail.body.messages?.length, orders: detail.body.orders?.length },
  sent: { status: sent.status, msgs: sent.body.conversation?.messages.length, last: sent.body.conversation?.messages.at(-1)?.body },
  assigned: assigned.body.conversation?.assignee?.name,
  inbound: { contact: inb.body.contact?.name, replyKind: inb.body.reply?.kind, reply: inb.body.reply?.body?.slice(0, 60) },
  analytics: { conversations: an.body.conversations, replies: an.body.outbound, avg: an.body.avgFirstResponseSec, series: an.body.series.length },
  automations: { rules: auto.body.rules?.length, stats: auto.body.stats },
  suggest: sug.body.rule,
  orders: { orders: orders.body.orders?.length, stock: orders.body.stock?.length },
  staticOk: { html: page.status, js: js.status, bytes: String(js.body).length },
}, null, 1));
