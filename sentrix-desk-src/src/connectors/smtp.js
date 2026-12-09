'use strict';
// Minimal SMTP client (EHLO, STARTTLS, AUTH PLAIN/LOGIN, MAIL/RCPT/DATA) with no dependencies.
const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

const bad = (s) => /[\r\n]/.test(String(s));
function perr(msg, retryable) { const e = new Error(msg); e.retryable = retryable; return e; }
const addrOf = (s) => { const m = String(s).match(/<([^<>]+)>/); return (m ? m[1] : String(s)).trim(); };
const isAddr = (a) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a) || /^[^\s@<>]+@localhost$/.test(a);
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const enc = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap76 = (s) => s.replace(/(.{76})/g, '$1\r\n');

function buildMessage({ from, to, subject, text, html, date = new Date(), messageId }) {
  for (const [k, v] of [['from', from], ['subject', subject], ...to.map((t) => ['to', t])]) if (bad(v)) throw perr(`newline not allowed in ${k}`, false);
  const id = messageId || `<${crypto.randomUUID()}@sentrix>`;
  const h = [`From: ${from}`, `To: ${to.join(', ')}`, `Subject: ${enc(subject)}`, `Date: ${date.toUTCString()}`, `Message-ID: ${id}`, 'MIME-Version: 1.0'];
  let body;
  if (html) {
    const bnd = 'sx' + crypto.randomBytes(8).toString('hex');
    h.push(`Content-Type: multipart/alternative; boundary="${bnd}"`);
    const part = (type, content) => `--${bnd}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(b64(content))}\r\n`;
    body = part('text/plain', text || '') + part('text/html', html) + `--${bnd}--\r\n`;
  } else {
    h.push('Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64');
    body = wrap76(b64(text || '')) + '\r\n';
  }
  return { raw: h.join('\r\n') + '\r\n\r\n' + body, messageId: id };
}

class Conn {
  constructor(socket) { this.s = socket; this.buf = ''; this.waiters = []; this.err = null; this.attach(socket); }
  attach(s) {
    this.s = s; s.setEncoding('utf8');
    s.on('data', (d) => { this.buf += d; this.pump(); });
    s.on('error', (e) => { this.err = e; this.pump(); });
    s.on('close', () => { this.err = this.err || new Error('connection closed'); this.pump(); });
  }
  pump() {
    while (this.waiters.length) {
      const lines = this.buf.split('\r\n');
      let end = -1;
      for (let i = 0; i < lines.length - 1; i++) if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) { end = i; break; }
      if (end >= 0) {
        const got = lines.slice(0, end + 1);
        this.buf = lines.slice(end + 1).join('\r\n');
        this.waiters.shift().resolve({ code: Number(got[end].slice(0, 3)), lines: got.map((l) => l.slice(4)) });
        continue;
      }
      if (this.err) { this.waiters.shift().reject(this.err); continue; }
      break;
    }
  }
  reply() { return new Promise((resolve, reject) => { this.waiters.push({ resolve, reject }); this.pump(); }); }
  write(x) { this.s.write(x); }
  async cmd(line, ok) {
    this.write(line + '\r\n');
    const r = await this.reply();
    if (!ok.includes(r.code)) throw perr(`SMTP ${r.code} ${r.lines.join(' ')}`.slice(0, 300), r.code >= 400 && r.code < 500);
    return r;
  }
}

function isLoopback(h) { return h === 'localhost' || h === '127.0.0.1' || h === '::1'; }

async function sendMail(o) {
  const { host, port = 587, secure = false, user, pass, from, to, raw, timeoutMs = 20000, hostname = 'sentrix.local', requireTls = false, rejectUnauthorized = true } = o;
  const envFrom = addrOf(from), rcpts = to.map(addrOf);
  if (!isAddr(envFrom)) throw perr(`invalid from address`, false);
  for (const r of rcpts) if (!isAddr(r)) throw perr(`invalid recipient address "${r}"`, false);
  let sock = await new Promise((resolve, reject) => {
    const t = setTimeout(() => { reject(perr('SMTP connect timeout', true)); }, timeoutMs);
    const done = (s) => { clearTimeout(t); resolve(s); };
    const s = secure ? tls.connect({ host, port, servername: host, rejectUnauthorized }, () => done(s)) : net.connect({ host, port }, () => done(s));
    s.once('error', (e) => { clearTimeout(t); reject(perr(`SMTP connect: ${e.message}`, true)); });
  });
  const conn = new Conn(sock);
  const timer = setTimeout(() => sock.destroy(new Error('SMTP timeout')), timeoutMs);
  let encrypted = secure;
  try {
    const greet = await conn.reply();
    if (greet.code !== 220) throw perr(`SMTP greeting ${greet.code}`, greet.code >= 400 && greet.code < 500);
    let ehlo = await conn.cmd(`EHLO ${hostname}`, [250]);
    const caps = ehlo.lines.map((l) => l.toUpperCase());
    if (!secure && caps.some((c) => c.startsWith('STARTTLS'))) {
      await conn.cmd('STARTTLS', [220]);
      const old = sock; old.removeAllListeners('data'); old.removeAllListeners('error'); old.removeAllListeners('close');
      sock = tls.connect({ socket: old, servername: host, rejectUnauthorized });
      await new Promise((res, rej) => { sock.once('secureConnect', res); sock.once('error', rej); });
      conn.buf = ''; conn.attach(sock); encrypted = true;
      ehlo = await conn.cmd(`EHLO ${hostname}`, [250]);
    } else if (!secure && requireTls) throw perr('server does not offer STARTTLS', false);
    if (user) {
      if (!encrypted && !isLoopback(host)) throw perr('refusing to send credentials without TLS', false);
      const authCaps = ehlo.lines.find((l) => /^AUTH\b/i.test(l)) || '';
      if (/PLAIN/i.test(authCaps) || !authCaps) await conn.cmd('AUTH PLAIN ' + b64(`\0${user}\0${pass || ''}`), [235]);
      else if (/LOGIN/i.test(authCaps)) { await conn.cmd('AUTH LOGIN', [334]); await conn.cmd(b64(user), [334]); await conn.cmd(b64(pass || ''), [235]); }
      else throw perr('no supported AUTH mechanism', false);
    }
    await conn.cmd(`MAIL FROM:<${envFrom}>`, [250]);
    for (const r of rcpts) await conn.cmd(`RCPT TO:<${r}>`, [250, 251]);
    await conn.cmd('DATA', [354]);
    const stuffed = raw.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    conn.write(stuffed + (stuffed.endsWith('\r\n') ? '' : '\r\n') + '.\r\n');
    const fin = await conn.reply();
    if (fin.code !== 250) throw perr(`SMTP ${fin.code} ${fin.lines.join(' ')}`.slice(0, 300), fin.code >= 400 && fin.code < 500);
    try { await conn.cmd('QUIT', [221]); } catch {}
    return { accepted: rcpts, response: fin.lines.join(' ').slice(0, 200), encrypted };
  } finally { clearTimeout(timer); sock.destroy(); }
}

module.exports = {
  type: 'email.smtp',
  buildMessage, sendMail,
  validate(p) {
    const e = [];
    if (!p.to) e.push('params.to is required');
    if (!p.subject) e.push('params.subject is required');
    if (p.text === undefined && !p.html) e.push('params.text or params.html is required');
    return e;
  },
  async run(p, ctx) {
    const cfg = ctx.smtp || {};
    const host = p.host || cfg.host, from = p.from || cfg.from;
    if (!host) throw perr('SMTP host not set (params.host or SENTRIX_SMTP_HOST)', false);
    if (!from) throw perr('from address not set (params.from or SENTRIX_SMTP_FROM)', false);
    const to = (Array.isArray(p.to) ? p.to : String(p.to).split(',')).map((s) => String(s).trim()).filter(Boolean);
    if (!to.length) throw perr('no recipients', false);
    if (to.length > 50) throw perr('too many recipients (max 50)', false);
    const { raw, messageId } = buildMessage({ from, to, subject: String(p.subject), text: p.text === undefined ? undefined : String(p.text), html: p.html ? String(p.html) : undefined });
    const port = Number(p.port || cfg.port || 587);
    const r = await sendMail({
      host, port, secure: p.secure !== undefined ? !!p.secure : cfg.secure !== undefined ? cfg.secure : port === 465,
      user: p.user || cfg.user, pass: p.pass || cfg.pass, from, to, raw,
      requireTls: p.requireTls !== undefined ? !!p.requireTls : !!cfg.requireTls,
      rejectUnauthorized: p.rejectUnauthorized !== false,
    });
    return { output: { messageId, accepted: r.accepted, response: r.response, encrypted: r.encrypted } };
  },
};
