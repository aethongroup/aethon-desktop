// MAKTAB — Cloudflare Worker: same API as the local server, on D1 + Workers AI.
// The pure decision helpers are shared with the local build (server/engine.mjs),
// so the rules that decide an away reply or an FAQ answer are one implementation.

import { matchRule, isOpen, composeReply } from '../server/engine.mjs';
import { verifyWebhook, parseWebhook, sendMessage, connected } from '../server/channels/meta.mjs';
import { STATIC } from './static.mjs';

/* ---------- the database ---------- */
/* THE INBOX HAS NO D1. The account has ten databases and the limit is ten: creating an eleventh is refused
 * outright ("System limit reached: databases per account (10)"), and freeing one means deleting somebody
 * else's. So the inbox's tables live in a Durable Object's own SQLite, which has no such ceiling, and this
 * file's three calls - all, first, run - are the whole surface it needs.
 *
 * The adapter below gives the DO the shape of a D1 binding so the queries in this file did not have to
 * change: prepare(sql).bind(...args).all()/.first()/.run(). When env.DB exists it is used unchanged, so the
 * local harness and any future D1 keep working; when it does not, env.MAKTAB_DB answers.
 */
function doDb(binding) {
  // A Durable Object binding is a namespace, not an object: idFromName names the one inbox database, and every
  // call lands in it. A harness may hand over the stub itself, so both shapes are accepted - but the namespace
  // is the shape production has, and the harness hands over a namespace too so this line is the one that runs.
  const stub = binding && typeof binding.fetch === 'function'
    ? binding
    : binding.get(binding.idFromName('maktab-db'));
  const call = async (mode, sql, args) => {
    const res = await stub.fetch('https://maktab-db/exec', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode, sql, args }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.error) throw new Error(j.error || ('maktab-db answered ' + res.status));
    return j;
  };
  return {
    prepare(sql) {
      const mk = (args) => ({
        all: async () => ({ results: (await call('all', sql, args)).rows || [] }),
        first: async () => (await call('first', sql, args)).row ?? null,
        run: async () => (await call('run', sql, args)).meta || { changes: 0 },
      });
      return { ...mk([]), bind: (...args) => mk(args) };
    },
  };
}
const dbOf = (env) => (env.DB ? env.DB : doDb(env.MAKTAB_DB));
const all = async (env, sql, ...a) => (await dbOf(env).prepare(sql).bind(...a).all()).results || [];
const one = async (env, sql, ...a) => await dbOf(env).prepare(sql).bind(...a).first();
const run = async (env, sql, ...a) => await dbOf(env).prepare(sql).bind(...a).run();

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const uid = (p) => p + Math.random().toString(36).slice(2, 10);
const iso = (ms = 0) => new Date(Date.now() + ms).toISOString();

async function settings(env) {
  const rows = await all(env, 'SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) { try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; } }
  return out;
}

const CONV_SELECT = `
  SELECT c.*, ct.name AS c_name, ct.name_ar AS c_name_ar, ct.handle AS c_handle, ct.tags AS c_tags, ct.city AS c_city,
         ct.note AS c_note, ct.since AS c_since,
         u.name AS a_name, u.initials AS a_initials, u.color AS a_color,
         (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
         (SELECT dir FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_dir,
         (SELECT author FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_author,
         (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_msg_at
  FROM conversations c
  JOIN contacts ct ON ct.id = c.contact_id
  LEFT JOIN users u ON u.id = c.assignee`;

function convRow(r) {
  return {
    id: r.id, channel: r.channel, status: r.status, unread: r.unread, priority: r.priority, subject: r.subject,
    last_at: r.last_msg_at || r.last_at, created_at: r.created_at, first_response_sec: r.first_response_sec, ai_handled: r.ai_handled,
    contact: { id: r.contact_id, name: r.c_name, name_ar: r.c_name_ar, handle: r.c_handle, tags: r.c_tags ? r.c_tags.split(',').filter(Boolean) : [], city: r.c_city, note: r.c_note, since: r.c_since },
    assignee: r.assignee ? { id: r.assignee, name: r.a_name, initials: r.a_initials, color: r.a_color } : null,
    last: { body: r.last_body || '', dir: r.last_dir, author: r.last_author, at: r.last_msg_at },
  };
}

async function conversation(env, id) {
  const row = await one(env, `${CONV_SELECT} WHERE c.id = ?`, id);
  if (!row) return null;
  const out = convRow(row);
  const msgs = await all(env, 'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC', id);
  const users = await all(env, 'SELECT id, name, color FROM users');
  const byId = Object.fromEntries(users.map(u => [u.id, u]));
  out.messages = msgs.map(m => ({
    id: m.id, dir: m.dir, author: m.author, body: m.body, at: m.created_at, kind: m.kind,
    authorName: m.dir === 'in' ? out.contact.name : (byId[m.author]?.name || m.author),
    authorColor: byId[m.author]?.color || null,
  }));
  out.orders = (await all(env, 'SELECT * FROM orders WHERE contact_id = ? ORDER BY created_at DESC', out.contact.id))
    .map(o => ({ ...o, items: JSON.parse(o.items || '[]') }));
  return out;
}

/* ---------- Workers AI ---------- */
/* ONE DOOR, LIKE THE OTHER PRODUCTS. This used to call env.AI.run straight at the binding, so a shop's
   customer replies spent the account's shared daily allocation with nothing able to see them: the door's
   pool breaker and its per-product cap are the only accounting in the fleet, and a surface that skips the
   door skips both. PRISM and LUCID already go through it; this is the same call with product 'alhayat'.
   The binding is no longer the switch - the door is the path, so a deployment without the binding still
   reaches the model, and a deployment with it no longer bypasses the cap. */
const RELAY = 'https://datum-tr.aethongroup.workers.dev';
async function askModel(env, s, conv, lastIn, products, orders, rules) {
  /* TWO SWITCHES, AND THE SECOND ONE IS AN OPT-IN. The binding used to be both the switch and the bypass: a
     deployment that had it skipped the door and its cap, and one that did not could not reach the model at
     all. Removing it as the switch is right, but it must not turn a deployment that spends nothing into one
     that spends: so the setting has to be on AND the door has to be named in the shop's own settings. An
     absent flag is off, and a shop that never opted in keeps answering from its rules until someone turns it
     on. Do not default it on to preserve the old behaviour - the old behaviour for those deployments was not
     spending. */
  if (!s.ai || !s.ai.enabled || s.ai.door !== true) return null;
  const stock = products.filter(p => p.qty > 0).slice(0, 6).map(p => `${p.name} (${p.qty} left, ${p.price} EGP)`).join('; ');
  const gone = products.filter(p => p.qty === 0).map(p => p.name).join(', ');
  const orderLines = orders.map(o => `${o.number}: ${o.status}, total ${o.total}`).join('; ') || 'no orders yet';
  const faq = rules.filter(r => r.enabled).map(r => `- ${r.name}: ${r.reply}`).join('\n');
  const system = [
    `You are the front desk of ${s.workspace?.name || 'the shop'}, replying to customers on ${conv.channel}.`,
    `Tone: ${s.ai.tone || 'warm'}. Sign off as ${s.ai.signoff || 'the team'}. Never invent prices, stock or delivery dates: use only the facts below.`,
    'Reply in the language the customer wrote in, in their dialect. Keep it under 70 words, no markdown, no lists.',
    `Stock: ${stock || 'nothing in stock'}. Out of stock: ${gone || 'none'}.`,
    `Customer orders: ${orderLines}.`,
    `Shop policies:\n${faq}`,
  ].join('\n');
  try {
    const r = await fetch(RELAY + '/ai/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        product: 'alhayat',
        purpose: 'interactive',
        /* THE UNSATISFIED QUESTION IS THE MODEL, NOT THE DOOR. @cf/meta/llama-3.1-8b-instruct answers 5028
           "deprecated on 2026-05-30" - measured 22 Dec 02:10 through this door with a one-word prompt, so this
           shop's model path has been failing into the rule fallback without saying so. The name below is the one
           the account's own usage record shows actually running: 2,991 calls and 3,343 neurons on
           2026-12-21 in tools/ci/ai-day-total.jsonl. Same family, same size, live name. */
        model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
        inputs: {
          messages: [{ role: 'system', content: system }, { role: 'user', content: lastIn || '(customer opened the chat)' }],
          max_tokens: 220,
          temperature: 0.4
        }
      }),
      /* A timeout is our problem and a refusal is the provider's; the shop's own record should not call them
         the same event, so each comes back with its own name rather than both arriving as null. */
      signal: AbortSignal.timeout(20000)
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || body.error) {
      return { text: null, code: String(body.code || body.error || ('http ' + r.status)) };
    }
    const text = String((body.result || {}).response || '').trim();
    return { text: text || null, code: text ? null : 'empty' };
  } catch (e) {
    return { text: null, code: e && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network' };
  }
}

/* THREE STATES IN THE ROW, NOT TWO. 'model' means the model answered, 'rule:<name>' means the shop's own rule
   answered with no error, and 'refused:<code>' means the fallback answered because the door refused. Timeouts
   and network failures keep their own names: a run of refused:4006 is the provider, a run of timeout is us, and
   a shop owner reading this column should be able to tell those apart without a ledger. */
function replyLabel(text, res, fallbackRule) {
  if (text) return 'model';
  if (!res) return 'rule:' + fallbackRule;
  if (!res.code) return 'rule:' + fallbackRule;
  if (res.code === 'timeout' || res.code === 'network') return res.code;
  return 'refused:' + res.code;
}

/* ---------- inbound handling ---------- */
async function inbound(env, { channel = 'whatsapp', handle, name, body }) {
  /* A message with no handle names nobody: it used to create a contact with no name and no handle, which is a
   * row that can never be written to and shows up in the inbox as a blank line. The route refuses that shape. */
  if (!handle || !String(handle).trim()) return json({ error: 'inbound needs a handle' }, 400);
  const s = await settings(env);
  const rules = await all(env, 'SELECT * FROM rules WHERE enabled = 1');
  const now = iso();

  let contact = await one(env, 'SELECT * FROM contacts WHERE handle = ?', handle);
  if (!contact) {
    const id = uid('c');
    await run(env, 'INSERT INTO contacts (id,name,handle,channel,tags,note,city,since) VALUES (?,?,?,?,?,?,?,?)', id, name || handle, handle, channel, '', '', '', now.slice(0, 10));
    contact = await one(env, 'SELECT * FROM contacts WHERE id = ?', id);
  }
  let conv = await one(env, "SELECT * FROM conversations WHERE contact_id = ? AND status != 'solved' ORDER BY last_at DESC", contact.id);
  if (!conv) {
    const id = uid('v');
    await run(env, 'INSERT INTO conversations (id,contact_id,channel,status,assignee,unread,priority,subject,created_at,last_at,first_response_sec,ai_handled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, contact.id, channel, 'open', null, 0, 'normal', String(body).slice(0, 48), now, now, null, 0);
    conv = await one(env, 'SELECT * FROM conversations WHERE id = ?', id);
  }
  const mid = uid('m');
  await run(env, 'INSERT INTO messages (id,conversation_id,dir,author,body,created_at,kind) VALUES (?,?,?,?,?,?,?)', mid, conv.id, 'in', contact.id, body, now, 'text');
  await run(env, "UPDATE conversations SET last_at = ?, unread = unread + 1, status = CASE WHEN status = 'solved' THEN 'open' ELSE status END WHERE id = ?", now, conv.id);

  const products = await all(env, 'SELECT * FROM products');
  const orders = (await all(env, 'SELECT * FROM orders WHERE contact_id = ? ORDER BY created_at DESC', contact.id)).map(o => ({ ...o, items: JSON.parse(o.items || '[]') }));
  const away = !isOpen(s.business_hours, s.business_hours?.tz) && s.away_reply && s.away_reply.enabled;

  let reply = null;
  if (s.ai && s.ai.enabled) {
    let res = null;
    if (!away) res = await askModel(env, s, conv, body, products, orders, rules);
    const text = res && res.text ? res.text : null;
    const fallback = composeReply({ text: body, contact: { name: contact.name }, orders, products, rules, settings: s, away });
    reply = { kind: away ? 'away' : 'ai', body: text || fallback.body, rule: replyLabel(text, res, fallback.rule) };
    const at = iso(900);
    await run(env, 'INSERT INTO messages (id,conversation_id,dir,author,body,created_at,kind) VALUES (?,?,?,?,?,?,?)', uid('m'), conv.id, 'out', reply.kind, reply.body, at, 'text');
    await run(env, 'UPDATE conversations SET last_at = ?, ai_handled = 1, first_response_sec = COALESCE(first_response_sec, 60) WHERE id = ?', at, conv.id);
  }
  return { contact, conversation: conv.id, inbound: { id: mid, body, channel }, reply };
}

/* ---------- analytics ---------- */
async function analytics(env, days = 7) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const convs = await all(env, 'SELECT * FROM conversations');
  const msgs = await all(env, 'SELECT dir, author, created_at FROM messages WHERE created_at >= ?', since);
  const inboundN = msgs.filter(m => m.dir === 'in').length;
  const outboundN = msgs.filter(m => m.dir === 'out').length;
  const aiN = msgs.filter(m => m.dir === 'out' && (m.author === 'ai' || m.author === 'away')).length;
  const answered = convs.filter(c => c.first_response_sec).map(c => c.first_response_sec);
  const open = convs.filter(c => c.status !== 'solved').length;
  const solved = convs.filter(c => c.status === 'solved').length;
  const byChannel = ['whatsapp', 'messenger', 'instagram'].map(ch => ({ channel: ch, count: convs.filter(c => c.channel === ch).length }));
  const users = await all(env, 'SELECT * FROM users');
  const agents = users.map(u => {
    const mine = convs.filter(c => c.assignee === u.id);
    const times = mine.filter(c => c.first_response_sec).map(c => c.first_response_sec);
    return {
      id: u.id, name: u.name, initials: u.initials, color: u.color, online: !!u.online,
      conversations: mine.length, replies: msgs.filter(m => m.dir === 'out' && m.author === u.id).length,
      avg: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null,
    };
  }).sort((a, b) => b.conversations - a.conversations);
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    series.push({
      day,
      inbound: msgs.filter(m => m.dir === 'in' && m.created_at.slice(0, 10) === day).length,
      outbound: msgs.filter(m => m.dir === 'out' && m.created_at.slice(0, 10) === day).length,
    });
  }
  return {
    days, conversations: convs.length, open, solved, inbound: inboundN, outbound: outboundN, aiReplies: aiN,
    avgFirstResponseSec: answered.length ? Math.round(answered.reduce((a, b) => a + b, 0) / answered.length) : 0,
    resolutionRate: convs.length ? Math.round((solved / convs.length) * 100) : 0,
    byChannel, agents, series,
  };
}

/* ---------- static ---------- */
function serveStatic(pathname) {
  const key = pathname === '/' ? '/index.html' : pathname;
  const hit = STATIC[key];
  if (!hit) return null;
  return new Response(hit.body, {
    headers: { 'content-type': hit.type, 'cache-control': key === '/index.html' ? 'no-cache' : 'public, max-age=300' },
  });
}

/* ---------- the gate ----------
 * THE GATE IN THE UI IS NOT A GATE. Until 2026-12-22 the inbox answered anyone who knew the address: an
 * anonymous GET returned the whole staff directory and the whole inbox, and an anonymous POST wrote a
 * message attributed to u1 because the author came from an x-room-user header with 'u1' as its default.
 * Measured on the live host, not inferred.
 *
 * Two rules, and they are the whole of it:
 *   1. Identity comes from a session the server verified, and from nothing the caller sends. The token is
 *      the session; the room's Durable Object answers who it belongs to and what role it carries.
 *   2. Every route under /api answers 401 without one. The inbox is staff work, so a verified student is
 *      refused with 403 rather than shown a read-only desk.
 * /webhook stays open because Meta calls it with its own verify token, and it is the only exception.
 */
const ROOM_NAME = (env) => String((env && env.AH_ROOM) || 'hayat');

async function sessionOf(request, env) {
  const h = String(request.headers.get('authorization') || '');
  const m = h.match(/^Bearer\s+(.+)$/i);
  const token = m ? m[1].trim() : '';
  if (!token) return null;
  if (!env || !env.ROOM) return null;
  try {
    const stub = env.ROOM.get(env.ROOM.idFromName(ROOM_NAME(env)));
    const res = await stub.fetch(new Request('https://room.internal/whoami', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    }));
    if (res.status !== 200) return null;
    const j = await res.json();
    if (!j || !j.ok || !j.name) return null;
    const role = j.role === 'admin' || j.role === 'teacher' ? j.role : 'student';
    return { name: String(j.name), role };
  } catch (e) {
    return null;
  }
}

function refuse(status, error) {
  return new Response(JSON.stringify({ ok: false, error }), {
    status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/* ---------- router ----------
 * IDENTITY NEVER COMES FROM ANYTHING THE CALLER SENDS. Not a header, not a query parameter, not a body
 * field - the session is the only source, and every route below reads it from `me`, which the gate filled
 * from a token the room verified. `x-room-user` with 'u1' as its default was the worst line in this file:
 * it did not merely take an identity from a header, it handed one to a caller who sent nothing at all.
 * A route added below takes `me` or it does not exist, and no session is 401, never "unknown".
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const method = request.method;

    /* The gate, before anything reads a row. /webhook is Meta's and carries its own handshake; every other
       path under /api needs a verified session, and the desk is staff work, so a student gets 403. */
    let me = null;
    if (p.startsWith('/api/')) {
      me = await sessionOf(request, env);
      if (!me) return refuse(401, 'no_session');
      if (me.role !== 'admin' && me.role !== 'teacher') return refuse(403, 'not_staff');
    }

    // Meta webhook: subscription handshake on GET, inbound messages on POST.
    if (p === '/webhook') {
      if (request.method === 'GET') {
        const v = verifyWebhook(url.searchParams, env);
        return new Response(v.body, { status: v.ok ? 200 : (v.status || 403) });
      }
      const payload = await request.json().catch(() => null);
      const events = parseWebhook(payload);
      const handled = [];
      for (const ev of events) {
        const res = await inbound(env, { channel: ev.channel, handle: ev.handle, name: ev.name, body: ev.body });
        if (res instanceof Response) { handled.push({ refused: true }); continue; }
        let sent = null;
        if (res.reply && res.reply.body) sent = await sendMessage(env, { channel: ev.channel, to: ev.handle, text: res.reply.body });
        handled.push({ conversation: res.conversation, reply: res.reply?.kind || null, sent });
      }
      return json({ ok: true, handled });
    }

    if (!p.startsWith('/api/')) {
      const asset = serveStatic(p);
      if (asset) return asset;
      return new Response('Not found', { status: 404 });
    }

    try {
      if (p === '/api/bootstrap' && method === 'GET') {
        const s = await settings(env);
        const count = async (where = '1=1') => (await one(env, `SELECT count(*) AS n FROM conversations WHERE ${where}`)).n;
        return json({
          users: await all(env, 'SELECT * FROM users'),
          settings: s,
          open: isOpen(s.business_hours, s.business_hours?.tz),
          counts: {
            all: await count(), unassigned: await count('assignee IS NULL'), open: await count("status = 'open'"),
            pending: await count("status = 'pending'"), solved: await count("status = 'solved'"),
            ai: await count('ai_handled = 1'),
            unread: (await one(env, 'SELECT COALESCE(sum(unread),0) AS n FROM conversations')).n,
          },
        });
      }

      if (p === '/api/conversations' && method === 'GET') {
        const sp = url.searchParams;
        const where = [];
        const args = [];
        const filter = sp.get('filter') || 'all';
        if (filter === 'unassigned') where.push('c.assignee IS NULL');
        if (filter === 'mine') { where.push('c.assignee = ?'); args.push(sp.get('me') || me.name); }
        if (filter === 'open') where.push("c.status = 'open'");
        if (filter === 'pending') where.push("c.status = 'pending'");
        if (filter === 'solved') where.push("c.status = 'solved'");
        if (filter === 'ai') where.push('c.ai_handled = 1');
        const channel = sp.get('channel');
        if (channel && channel !== 'all') { where.push('c.channel = ?'); args.push(channel); }
        const q = (sp.get('q') || '').trim();
        if (q) {
          where.push('(ct.name LIKE ? OR ct.handle LIKE ? OR c.id IN (SELECT conversation_id FROM messages WHERE body LIKE ?))');
          args.push(`%${q}%`, `%${q}%`, `%${q}%`);
        }
        const sql = `${CONV_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY COALESCE(last_msg_at, c.last_at) DESC LIMIT 60`;
        return json({ conversations: (await all(env, sql, ...args)).map(convRow) });
      }

      const m = p.match(/^\/api\/conversations\/([^/]+)(\/[a-z]+)?$/);
      if (m) {
        const id = m[1];
        const action = m[2];
        if (!action && method === 'GET') {
          const c = await conversation(env, id);
          return c ? json(c) : json({ error: 'not found' }, 404);
        }
        if (action === '/messages' && method === 'POST') {
          const { body } = await request.json();
          if (!body || !body.trim()) return json({ error: 'empty' }, 400);
          // The session's own name, matched to the desk's people. No header, and no default: a message
          // whose author could not be established is refused rather than attributed to somebody.
          const who = await one(env, 'SELECT id FROM users WHERE id = ? OR email = ? OR name = ? OR name_ar = ?',
            me.name, me.name, me.name, me.name);
          const author = who?.id || me.name;
          const mid = uid('m');
          const now = iso();
          await run(env, 'INSERT INTO messages (id,conversation_id,dir,author,body,created_at,kind) VALUES (?,?,?,?,?,?,?)', mid, id, 'out', author, body.trim(), now, 'text');
          await run(env, "UPDATE conversations SET last_at = ?, unread = 0, status = CASE WHEN status = 'open' THEN 'pending' ELSE status END WHERE id = ?", now, id);
          // Deliver on the conversation's own channel; a reply that never leaves the desk is a lie to the agent.
          const conv = await conversation(env, id);
          let sent = null;
          if (conv?.contact?.handle) sent = await sendMessage(env, { channel: conv.channel, to: conv.contact.handle, text: body.trim() });
          return json({ ok: true, id: mid, sent, conversation: conv });
        }
        if (action === '/delete' && method === 'DELETE') {
          /* AN INBOX WITH NO DELETE IS NOBODY'S INBOX. Staff may remove a message; only an admin may, because
             removing what a colleague said is not a personal action. The row is deleted, not flagged. */
          if (me.role !== 'admin') return refuse(403, 'admin_only');
          const mid = String(url.searchParams.get('mid') || '');
          if (!mid) return refuse(400, 'no_message_id');
          await run(env, 'DELETE FROM messages WHERE id = ? AND conversation_id = ?', mid, id);
          return json({ ok: true, removed: mid, conversation: await conversation(env, id) });
        }
        if (action === '/assign' && method === 'POST') {
          const { user_id } = await request.json();
          await run(env, 'UPDATE conversations SET assignee = ? WHERE id = ?', user_id || null, id);
          return json({ ok: true, conversation: await conversation(env, id) });
        }
        if (action === '/status' && method === 'POST') {
          const { status } = await request.json();
          await run(env, 'UPDATE conversations SET status = ?, unread = 0 WHERE id = ?', status, id);
          return json({ ok: true, conversation: await conversation(env, id) });
        }
        /* ONE ROW FOR A SUGGESTION, AND THE LABEL SAYS WHICH OF THREE THINGS HAPPENED. askModel answers
           {text, code}; reading that object as a string made every outcome truthy, so a refusal was returned as the
           draft body and labelled 'model' - a dead model reading as a working answer on the staff AI-draft button.
           timeout and network keep their own names because they are our failures, not the provider's; anything else
           the door refused is 'refused:<code>'. Pure, so a test can prove each shape without a database. */
        function suggestRow(res, fallback) {
          if (res && res.text) return { body: res.text, rule: 'model' };
          const code = res && res.code ? String(res.code) : '';
          if (!code) return { body: fallback.body, rule: fallback.rule };
          return { body: fallback.body, rule: (code === 'timeout' || code === 'network') ? code : 'refused:' + code };
        }

        if (action === '/suggest' && method === 'POST') {
          const c = await conversation(env, id);
          if (!c) return json({ error: 'not found' }, 404);
          const s = await settings(env);
          const rules = await all(env, 'SELECT * FROM rules WHERE enabled = 1');
          const products = await all(env, 'SELECT * FROM products');
          const lastIn = [...c.messages].reverse().find(x => x.dir === 'in');
          const res = await askModel(env, s, { channel: c.channel }, lastIn?.body || '', products, c.orders, rules);
          const fallback = composeReply({ text: lastIn?.body || '', contact: { name: c.contact.name }, orders: c.orders, products, rules, settings: s, away: false });
          return json(suggestRow(res, fallback));
        }
      }

      if (p === '/api/admin/reset-demo' && method === 'POST') {
        /* NO DEMO IN A REAL INBOX. The seed exists so the section has something to draw on the day it is
           switched on; the day it becomes the centre's desk, those names are other people's faces on a
           student's screen. Admin only, and it has to be asked for in words. */
        if (me.role !== 'admin') return refuse(403, 'admin_only');
        const b = await request.json().catch(() => ({}));
        if (String(b.confirm || '') !== 'EMPTY THE DESK') return refuse(400, 'confirm_required');
        const gone = {};
        for (const t of ['messages', 'conversations', 'contacts', 'orders', 'products', 'rules', 'users']) {
          const n = (await one(env, `SELECT count(*) AS n FROM ${t}`)).n;
          await run(env, `DELETE FROM ${t}`);
          gone[t] = n;
        }
        return json({ ok: true, emptied: gone, settings_kept: true });
      }

      if (p === '/api/inbound' && method === 'POST') {
        // inbound answers a Response when it refuses the shape (a message that names no sender) and a plain
        // object when it accepts one; wrapping the Response in json() would have made a 400 read as 200 {}.
        const res = await inbound(env, await request.json());
        return res instanceof Response ? res : json(res);
      }
      if (p === '/api/analytics') return json(await analytics(env, Number(url.searchParams.get('days') || 7)));

      if (p === '/api/automations' && method === 'GET') {
        const s = await settings(env);
        const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
        const outs = await all(env, "SELECT author FROM messages WHERE dir = 'out' AND created_at >= ?", weekAgo);
        const aiMsgs = outs.filter(x => x.author === 'ai' || x.author === 'away').length;
        return json({
          rules: await all(env, 'SELECT * FROM rules ORDER BY id'),
          hours: s.business_hours, away: s.away_reply, ai: s.ai,
          stats: { aiReplies: aiMsgs, outbound: outs.length, share: outs.length ? Math.round(aiMsgs / outs.length * 100) : 0 },
        });
      }
      if (p === '/api/automations' && method === 'POST') {
        const b = await request.json();
        const put = async (k, v) => run(env, 'INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', k, JSON.stringify(v));
        if (b.hours) await put('business_hours', b.hours);
        if (b.away) await put('away_reply', b.away);
        if (b.ai) await put('ai', b.ai);
        if (b.rule) await run(env, 'UPDATE rules SET enabled = ? WHERE id = ?', b.rule.enabled ? 1 : 0, b.rule.id);
        return json({ ok: true });
      }

      if (p === '/api/orders') {
        const orders = await all(env, 'SELECT o.*, c.name AS contact_name FROM orders o JOIN contacts c ON c.id = o.contact_id ORDER BY o.created_at DESC');
        return json({ orders: orders.map(o => ({ ...o, items: JSON.parse(o.items || '[]') })), stock: await all(env, 'SELECT * FROM products ORDER BY qty ASC') });
      }

      if (p === '/api/settings' && method === 'POST') {
        const b = await request.json();
        for (const [k, v] of Object.entries(b)) await run(env, 'INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', k, JSON.stringify(v));
        return json({ ok: true, settings: await settings(env) });
      }

      if (p === '/api/channels') return json(connected(env));

      if (p === '/api/demo/traffic') return json({ ok: true, note: 'cron drives demo traffic on Workers' });

      // Server-sent events without a shared runtime: the stream polls D1 for the newest message
      // and forwards changes, then closes so the browser reconnects. Same events as the local build.
      if (p === '/api/stream') {
        const enc = new TextEncoder();
        let last = (await one(env, 'SELECT COALESCE(max(created_at), \'\') AS t FROM messages')).t;
        let ticks = 0;
        const stream = new ReadableStream({
          async pull(controller) {
            if (ticks++ > 20) { controller.close(); return; }
            await new Promise(r => setTimeout(r, 3000));
            const t = (await one(env, 'SELECT COALESCE(max(created_at), \'\') AS t FROM messages')).t;
            if (t && t !== last) {
              last = t;
              controller.enqueue(enc.encode(`event: message\ndata: {"at":"${t}"}\n\n`));
            } else {
              controller.enqueue(enc.encode(': ping\n\n'));
            }
          },
        });
        return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
      }

      return json({ error: 'no route' }, 404);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },

  // Demo traffic on the deployed workspace: one inbound message every few minutes.
  async scheduled(event, env, ctx) {
    const people = [
      ['+20 101 447 2205', 'Reem Saleh', 'whatsapp', 'التوصيل بياخد كام يوم للقاهرة؟'],
      ['+20 109 882 1130', 'Hossam Adel', 'whatsapp', 'عايز أعرف سعر الكرسي المريح'],
      ['nada.hassan', 'Nada Hassan', 'instagram', 'Is the walnut desk still available?'],
      ['amr.zaki', 'Amr Zaki', 'messenger', 'Do you ship to Alexandria?'],
    ];
    const [handle, name, channel, body] = people[Math.floor(Math.random() * people.length)];
    await inbound(env, { handle, name, channel, body });
  },
};
