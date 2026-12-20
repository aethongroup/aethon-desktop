import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { initDb } from './db.mjs';
import { readSettings, handleInbound, startDemoTraffic, isOpen, composeReply } from './engine.mjs';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const WEB = path.join(ROOT, 'web');
const db = initDb();
const PORT = process.env.PORT || 4173;

const clients = new Set();
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) { try { res.write(payload); } catch {} }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mjs': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); } });
  });
}

const userById = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

function convRow(row) {
  const c = db.prepare('SELECT * FROM contacts WHERE id = ?').get(row.contact_id) || {};
  const last = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1').get(row.id) || {};
  const assignee = row.assignee ? userById(row.assignee) : null;
  return {
    id: row.id, channel: row.channel, status: row.status, unread: row.unread, priority: row.priority,
    subject: row.subject, last_at: row.last_at, created_at: row.created_at,
    first_response_sec: row.first_response_sec, ai_handled: row.ai_handled,
    contact: { id: c.id, name: c.name, name_ar: c.name_ar, handle: c.handle, tags: c.tags ? c.tags.split(',').filter(Boolean) : [], city: c.city, note: c.note, since: c.since },
    assignee: assignee ? { id: assignee.id, name: assignee.name, name_ar: assignee.name_ar, initials: assignee.initials, color: assignee.color } : null,
    last: { body: last.body || '', dir: last.dir, author: last.author, at: last.created_at },
  };
}

function listConversations(url) {
  const p = url.searchParams;
  const where = [];
  const args = [];
  const filter = p.get('filter') || 'all';
  if (filter === 'unassigned') where.push('assignee IS NULL');
  if (filter === 'mine') { where.push('assignee = ?'); args.push(p.get('me') || 'u1'); }
  if (filter === 'open') where.push("status = 'open'");
  if (filter === 'pending') where.push("status = 'pending'");
  if (filter === 'solved') where.push("status = 'solved'");
  if (filter === 'ai') where.push('ai_handled = 1');
  if (p.get('channel') && p.get('channel') !== 'all') { where.push('channel = ?'); args.push(p.get('channel')); }
  const q = (p.get('q') || '').trim();
  if (q) {
    where.push('(contact_id IN (SELECT id FROM contacts WHERE name LIKE ? OR name_ar LIKE ? OR handle LIKE ?) OR id IN (SELECT conversation_id FROM messages WHERE body LIKE ?))');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const sql = `SELECT * FROM conversations ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY last_at DESC LIMIT 60`;
  return db.prepare(sql).all(...args).map(convRow);
}

function conversation(id) {
  const row = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!row) return null;
  const out = convRow(row);
  out.messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC').all(id).map(m => ({
    id: m.id, dir: m.dir, author: m.author, body: m.body, at: m.created_at, kind: m.kind,
    authorNameAr: m.dir === 'in' ? out.contact.name_ar : (m.author?.startsWith('u') ? (userById(m.author)?.name_ar || null) : null),
    authorName: m.dir === 'in' ? out.contact.name : (m.author?.startsWith('u') ? (userById(m.author)?.name || m.author) : m.author),
    authorColor: m.author?.startsWith('u') ? userById(m.author)?.color : null,
  }));
  out.orders = db.prepare('SELECT * FROM orders WHERE contact_id = ? ORDER BY created_at DESC').all(out.contact.id)
    .map(o => ({ ...o, items: JSON.parse(o.items || '[]') }));
  return out;
}

function analytics(days = 7) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const convs = db.prepare('SELECT * FROM conversations').all();
  const msgs = db.prepare('SELECT * FROM messages WHERE created_at >= ?').all(since);
  const inbound = msgs.filter(m => m.dir === 'in').length;
  const outbound = msgs.filter(m => m.dir === 'out').length;
  const aiReplies = msgs.filter(m => m.dir === 'out' && (m.author === 'ai' || m.author === 'away')).length;
  const answered = convs.filter(c => c.first_response_sec).map(c => c.first_response_sec);
  const avgFirst = answered.length ? Math.round(answered.reduce((a, b) => a + b, 0) / answered.length) : 0;
  const open = convs.filter(c => c.status !== 'solved').length;
  const solved = convs.filter(c => c.status === 'solved').length;
  const byChannel = ['whatsapp', 'messenger', 'instagram'].map(ch => ({ channel: ch, count: convs.filter(c => c.channel === ch).length }));
  const agents = db.prepare('SELECT * FROM users').all().map(u => {
    const mine = convs.filter(c => c.assignee === u.id);
    const replies = msgs.filter(m => m.dir === 'out' && m.author === u.id).length;
    const times = mine.filter(c => c.first_response_sec).map(c => c.first_response_sec);
    return { id: u.id, name: u.name, initials: u.initials, color: u.color, online: !!u.online, conversations: mine.length, replies, avg: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : null };
  }).sort((a, b) => b.conversations - a.conversations);
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const inDay = db.prepare("SELECT count(*) n FROM messages WHERE dir='in' AND substr(created_at,1,10) = ?").get(key).n;
    const outDay = db.prepare("SELECT count(*) n FROM messages WHERE dir='out' AND substr(created_at,1,10) = ?").get(key).n;
    series.push({ day: key, inbound: inDay, outbound: outDay });
  }
  return {
    days, conversations: convs.length, open, solved, inbound, outbound, aiReplies,
    avgFirstResponseSec: avgFirst, resolutionRate: convs.length ? Math.round((solved / convs.length) * 100) : 0,
    byChannel, agents, series,
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;

  if (p === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }

  if (p.startsWith('/api/')) {
    try {
      if (p === '/api/bootstrap' && req.method === 'GET') {
        const settings = readSettings(db);
        return json(res, 200, {
          users: db.prepare('SELECT * FROM users').all(),
          settings,
          open: isOpen(settings.business_hours, settings.business_hours?.tz),
          counts: {
            all: db.prepare('SELECT count(*) n FROM conversations').get().n,
            unassigned: db.prepare('SELECT count(*) n FROM conversations WHERE assignee IS NULL').get().n,
            open: db.prepare("SELECT count(*) n FROM conversations WHERE status='open'").get().n,
            pending: db.prepare("SELECT count(*) n FROM conversations WHERE status='pending'").get().n,
            solved: db.prepare("SELECT count(*) n FROM conversations WHERE status='solved'").get().n,
            ai: db.prepare('SELECT count(*) n FROM conversations WHERE ai_handled=1').get().n,
            unread: db.prepare('SELECT COALESCE(sum(unread),0) n FROM conversations').get().n,
          },
        });
      }
      if (p === '/api/conversations' && req.method === 'GET') return json(res, 200, { conversations: listConversations(url) });
      if (p.match(/^\/api\/conversations\/[^/]+$/) && req.method === 'GET') {
        const c = conversation(p.split('/')[3]);
        return c ? json(res, 200, c) : json(res, 404, { error: 'not found' });
      }
      if (p.match(/^\/api\/conversations\/[^/]+\/messages$/) && req.method === 'POST') {
        const id = p.split('/')[3];
        const { body, author = 'u1' } = await readBody(req);
        if (!body || !body.trim()) return json(res, 400, { error: 'empty' });
        const mid = 'm' + Math.random().toString(36).slice(2, 10);
        const nowIso = new Date().toISOString();
        db.prepare('INSERT INTO messages VALUES (?,?,?,?,?,?,?)').run(mid, id, 'out', author, body.trim(), nowIso, 'text');
        db.prepare("UPDATE conversations SET last_at = ?, unread = 0, status = CASE WHEN status = 'open' THEN 'pending' ELSE status END WHERE id = ?").run(nowIso, id);
        broadcast('message', { conversation_id: id, message: { id: mid, dir: 'out', author, body: body.trim(), at: nowIso } });
        return json(res, 200, { ok: true, id: mid, conversation: conversation(id) });
      }
      if (p.match(/^\/api\/conversations\/[^/]+\/assign$/) && req.method === 'POST') {
        const id = p.split('/')[3];
        const { user_id } = await readBody(req);
        db.prepare('UPDATE conversations SET assignee = ? WHERE id = ?').run(user_id || null, id);
        broadcast('conversation', { conversation_id: id });
        return json(res, 200, { ok: true, conversation: conversation(id) });
      }
      if (p.match(/^\/api\/conversations\/[^/]+\/status$/) && req.method === 'POST') {
        const id = p.split('/')[3];
        const { status } = await readBody(req);
        db.prepare('UPDATE conversations SET status = ?, unread = 0 WHERE id = ?').run(status, id);
        broadcast('conversation', { conversation_id: id });
        return json(res, 200, { ok: true, conversation: conversation(id) });
      }
      if (p.match(/^\/api\/conversations\/[^/]+\/suggest$/) && req.method === 'POST') {
        const id = p.split('/')[3];
        const c = conversation(id);
        if (!c) return json(res, 404, { error: 'not found' });
        const lastIn = [...c.messages].reverse().find(m => m.dir === 'in');
        const settings = readSettings(db);
        const contact = db.prepare('SELECT * FROM contacts WHERE id = ?').get(c.contact.id);
        const orders = c.orders;
        const products = db.prepare('SELECT * FROM products').all();
        const rules = db.prepare('SELECT * FROM rules WHERE enabled = 1').all();
        const reply = composeReply({ text: lastIn ? lastIn.body : '', contact, orders, products, rules, settings, away: false });
        return json(res, 200, { body: reply.body, rule: reply.rule });
      }
      if (p === '/api/inbound' && req.method === 'POST') {
        const b = await readBody(req);
        const out = handleInbound(db, b);
        broadcast('inbound', { conversation_id: out.conversation, contact: out.contact.name, reply: out.reply?.body || null });
        return json(res, 200, out);
      }
      if (p === '/api/analytics') return json(res, 200, analytics(Number(url.searchParams.get('days') || 7)));
      if (p === '/api/automations' && req.method === 'GET') {
        const settings = readSettings(db);
        const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
        const outMsgs = db.prepare("SELECT author FROM messages WHERE dir='out' AND created_at >= ?").all(weekAgo);
        const aiMsgs = outMsgs.filter(m => m.author === 'ai' || m.author === 'away').length;
        return json(res, 200, {
          rules: db.prepare('SELECT * FROM rules ORDER BY id').all(),
          hours: settings.business_hours, away: settings.away_reply, ai: settings.ai,
          stats: { aiReplies: aiMsgs, outbound: outMsgs.length, share: outMsgs.length ? Math.round(aiMsgs / outMsgs.length * 100) : 0 },
        });
      }
      if (p === '/api/automations' && req.method === 'POST') {
        const b = await readBody(req);
        if (b.hours) db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('business_hours', JSON.stringify(b.hours));
        if (b.away) db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('away_reply', JSON.stringify(b.away));
        if (b.ai) db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('ai', JSON.stringify(b.ai));
        if (b.rule) db.prepare('UPDATE rules SET enabled = ? WHERE id = ?').run(b.rule.enabled ? 1 : 0, b.rule.id);
        broadcast('settings', {});
        return json(res, 200, { ok: true });
      }
      if (p === '/api/orders') return json(res, 200, {
        orders: db.prepare('SELECT o.*, c.name contact_name FROM orders o JOIN contacts c ON c.id = o.contact_id ORDER BY o.created_at DESC').all().map(o => ({ ...o, items: JSON.parse(o.items || '[]') })),
        stock: db.prepare('SELECT * FROM products ORDER BY qty ASC').all(),
      });
      if (p === '/api/settings' && req.method === 'POST') {
        const b = await readBody(req);
        for (const [k, v] of Object.entries(b)) db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(k, JSON.stringify(v));
        return json(res, 200, { ok: true, settings: readSettings(db) });
      }
      if (p === '/api/demo/traffic' && req.method === 'POST') {
        const b = await readBody(req);
        if (b.on) startDemoTraffic(db, Number(b.everyMs) || 75000);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'no route' });
    } catch (e) {
      console.error(e);
      return json(res, 500, { error: String(e && e.message || e) });
    }
  }

  let file = path.join(WEB, p === '/' ? 'index.html' : p);
  if (!file.startsWith(WEB)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(WEB, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, () => console.log(`MAKTAB on http://localhost:${PORT}`));
