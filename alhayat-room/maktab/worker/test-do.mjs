/* The inbox over a Durable Object's SQLite, route by route.
 *
 * Same queries, same schema, same worker: the only difference from test.mjs is that env has MAKTAB_DB (a stub
 * speaking the real object's contract) instead of DB (a D1 shim). Every route the المكتب section calls is
 * exercised here, plus the static page and the demo traffic route, because "the API answers" is not the same
 * claim as "every screen the section draws has something behind it".
 */
import fs from 'node:fs';
import worker from './worker.mjs';
import { makeDoStub } from './do-shim.mjs';

const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url).pathname, 'utf8');
const seed = fs.readFileSync(new URL('./seed.sql', import.meta.url).pathname, 'utf8');
const db = makeDoStub('/tmp/maktab-do.db', schema);
const stub = db.get(db.idFromName('maktab-db'));
const env = { MAKTAB_DB: db, AH_MAKTAB: '1' };
/* The seed is the fixture's own data, written through the same contract the app uses. */
{
  const stmts = seed.split(';').map((s) => s.trim()).filter(Boolean);
  for (const sql of stmts) await stub.fetch('https://maktab-db/exec', { method: 'POST', body: JSON.stringify({ mode: 'run', sql, args: [] }) });
}

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log('PASS  ' + name + (detail ? '  ->  ' + detail : '')); }
  else { fail++; console.log('FAIL  ' + name + '  ->  ' + detail); }
};
const call = async (path, opts = {}) => {
  const res = await worker.fetch(new Request('http://x' + path, opts), env);
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
};

/* ---- every route the section calls ---- */
const boot = await call('/api/bootstrap');
check('bootstrap answers 200 with users and counts', boot.status === 200 && Array.isArray(boot.body.users) && boot.body.users.length > 0, JSON.stringify({ status: boot.status, users: boot.body.users && boot.body.users.length }));

const list = await call('/api/conversations?filter=all');
const first = list.body.conversations && list.body.conversations[0];
check('conversations answers 200 with a list', list.status === 200 && !!first, JSON.stringify({ status: list.status, n: list.body.conversations && list.body.conversations.length }));

const detail = await call('/api/conversations/' + first.id);
check('a conversation opens with its messages', detail.status === 200 && Array.isArray(detail.body.messages), JSON.stringify({ status: detail.status, msgs: detail.body.messages && detail.body.messages.length }));

const sent = await call('/api/conversations/' + first.id + '/messages', { method: 'POST', body: JSON.stringify({ body: 'رد من الفريق عبر الكائن' }) });
check('a reply is written and comes back in the conversation', sent.status === 200 && (sent.body.conversation?.messages || []).some((m) => m.body === 'رد من الفريق عبر الكائن'), JSON.stringify({ status: sent.status }));

const assigned = await call('/api/conversations/' + first.id + '/assign', { method: 'POST', body: JSON.stringify({ user_id: 'u4' }) });
check('assignment answers 200', assigned.status === 200, JSON.stringify({ status: assigned.status }));

const inb = await call('/api/inbound', { method: 'POST', body: JSON.stringify({ handle: '+20 100 000 0009', name: 'عميل جديد', channel: 'whatsapp', body: 'الضمان كام سنة؟' }) });
check('an inbound message is accepted and answered', inb.status === 200 && !!inb.body.reply, JSON.stringify({ status: inb.status, kind: inb.body.reply && inb.body.reply.kind }));
const inbBad = await call('/api/inbound', { method: 'POST', body: JSON.stringify({ channel: 'whatsapp', body: 'no sender named' }) });
check('an inbound with no handle is refused, so no blank contact is made', inbBad.status === 400, JSON.stringify({ status: inbBad.status, error: inbBad.body && inbBad.body.error }));

const an = await call('/api/analytics?days=7');
check('analytics answers 200 with a series', an.status === 200 && Array.isArray(an.body.series), JSON.stringify({ status: an.status, series: an.body.series && an.body.series.length }));

const auto = await call('/api/automations');
check('automations answers 200 with rules', auto.status === 200 && Array.isArray(auto.body.rules), JSON.stringify({ status: auto.status, rules: auto.body.rules && auto.body.rules.length }));

const autoPost = await call('/api/automations', { method: 'POST', body: JSON.stringify({ kind: 'faq', name: 'سؤال جديد', keywords: 'ضمان', reply: 'سنتان' }) });
check('creating an automation answers 200', autoPost.status === 200, JSON.stringify({ status: autoPost.status }));

const orders = await call('/api/orders');
check('orders answers 200', orders.status === 200, JSON.stringify({ status: orders.status }));

const settings = await call('/api/settings', { method: 'POST', body: JSON.stringify({ key: 'demo', value: true }) });
check('settings can be written', settings.status === 200, JSON.stringify({ status: settings.status }));

const channels = await call('/api/channels');
check('channels answers 200', channels.status === 200, JSON.stringify({ status: channels.status }));

const demo = await call('/api/demo/traffic');
check('demo traffic answers 200', demo.status === 200, JSON.stringify({ status: demo.status }));

const stream = await worker.fetch(new Request('http://x/api/stream'), env);
check('the stream opens with an event-stream', stream.status === 200 && String(stream.headers.get('content-type') || '').includes('event-stream'), 'status ' + stream.status);

/* ---- the page itself, and the proof that no query fell back to a D1 ---- */
const page = await call('/');
check('the inbox page is served', page.status === 200 && String(page.body).includes('<html'), 'status ' + page.status);
check('every query went through the object, not a D1', db.calls.all + db.calls.first + db.calls.run > 20 && env.DB === undefined, JSON.stringify(db.calls));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
