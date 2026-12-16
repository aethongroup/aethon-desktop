#!/usr/bin/env node
'use strict';
/*
 * FERRY engine, Node edition. Serves the product page and moves files in both directions over
 * whatever network the machine is on - the point of FERRY is that this is a phone hotspot with
 * no internet, so nothing here reaches out and nothing here is fetched from anywhere.
 *
 * Zero dependencies on purpose: the app has to start on a machine that has never seen npm.
 *
 *   node engine/node/ferry-server.js --port 8080
 *
 * See PROTOCOL.md for the wire contract. This file implements it and nothing else.
 */

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const PAGE = path.join(ROOT, 'page');
const CHUNK = 64 * 1024; // the pipe size for every copy this process makes

function readVersion() {
  try {
    const v = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
    if (v) return v;
  } catch (e) { /* no VERSION next to the engine: fall through to the page */ }
  // The package carries no VERSION file beside the engine, so the engine used to answer "v0" - a
  // value that looks like a version and is not one. Anything comparing it to the page's stamp would
  // find a mismatch that means nothing and would hide one that meant something. The page the
  // package carries has the stamp in it, and that is the same string the app shows: one source, not
  // two copies that can drift.
  try {
    const html = fs.readFileSync(path.join(ROOT, 'page', 'index.html'), 'utf8');
    const m = /<meta\s+name="build"\s+content="([^"]+)"/.exec(html);
    if (m && m[1]) return m[1];
  } catch (e) { /* no page either: v0 is the honest answer */ }
  return 'v0';
}

const VERSION = readVersion();
const argOf = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

let PORT = parseInt(argOf('port', process.env.FERRY_PORT || '8080'), 10);
const BIND = argOf('bind', process.env.FERRY_BIND || '0.0.0.0');
const DATA = path.resolve(argOf('data', process.env.FERRY_DATA || path.join(os.homedir(), '.ferry')));
const INBOX = path.join(DATA, 'inbox');
const SHARE = path.join(DATA, 'share');
const PARTS = path.join(DATA, 'parts');
/* The transfer log. A device and a finished transfer are things the screen must never invent, and
 * this file is the only place either of them is ever learned. One JSON object per line, newest
 * last, capped so a long life on a phone cannot fill it. */
const TRANSFERS = path.join(DATA, 'transfers.log');
for (const d of [DATA, INBOX, SHARE, PARTS]) fs.mkdirSync(d, { recursive: true });

function peerOf(req) {
  let a = (req.socket && req.socket.remoteAddress) || '';
  if (a.indexOf('::ffff:') === 0) a = a.slice(7);
  return a;
}

/* The name a person would use for the device on the other end, from its own User-Agent. It exists
 * so a screen can say "Mac" instead of an address: the app shows no network address anywhere, and
 * the transfer log used to carry nothing but the peer's IP, which left a row with either a lie or
 * a number where a name belongs. A string the client writes about itself, never a location. */
function clientOf(req) {
  const ua = String((req.headers && req.headers['user-agent']) || '');
  if (!ua) return '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Browser';
}

function logTransfer(rec) {
  try {
    let lines = [];
    try { lines = fs.readFileSync(TRANSFERS, 'utf8').split('\n').filter(Boolean); } catch (e) {}
    lines.push(JSON.stringify(rec));
    if (lines.length > 500) lines = lines.slice(-500);
    fs.writeFileSync(TRANSFERS, lines.join('\n') + '\n');
  } catch (e) {
    process.stderr.write('ferry: could not write the transfer log: ' + e.message + '\n');
  }
}

function readTransfers() {
  try {
    return fs.readFileSync(TRANSFERS, 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch (e) { return null; }
    }).filter(Boolean);
  } catch (e) { return []; }
}

const DEVICE = (process.env.FERRY_DEVICE || os.hostname() || 'FERRY').slice(0, 40);

/* ---------------------------------------------------------------- small helpers */

function json(res, code, body) {
  const buf = Buffer.from(JSON.stringify(body));
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(buf);
}

function fail(res, code, message) {
  json(res, code, { error: message });
}

// A name that arrives over the network is data. Reduce it to one path segment and refuse the
// names that mean something to a filesystem rather than a person.
function safeName(raw) {
  let s = String(raw == null ? '' : raw).replace(/\\/g, '/');
  s = s.split('/').pop() || '';
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/^\.+/, '').trim();
  if (!s || s === '.' || s === '..') return null;
  if (s.length > 180) s = s.slice(0, 180);
  return s;
}

// A relative folder path from a dropped directory, as segments we are willing to create.
function safeRel(raw) {
  const out = [];
  for (const seg of String(raw == null ? '' : raw).replace(/\\/g, '/').split('/')) {
    const s = seg.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!s || s === '.' || s === '..') continue;
    out.push(s.slice(0, 120));
    if (out.length >= 12) break;
  }
  return out.join('/');
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const chunks = [];
    req.on('data', (c) => {
      n += c.length;
      if (n > (limit || 64 * 1024)) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function mimeFor(name) {
  const ext = path.extname(name).toLowerCase();
  const map = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
    '.pdf': 'application/pdf', '.zip': 'application/zip', '.apk': 'application/vnd.android.package-archive'
  };
  return map[ext] || 'application/octet-stream';
}

// Stream a file out, honouring Range so a browser that lost the connection can ask for the tail
// of a 2 GB file instead of all of it again.
function streamFile(req, res, abs, name, download) {
  let st;
  try {
    st = fs.statSync(abs);
  } catch (e) {
    return fail(res, 404, 'not found');
  }
  if (!st.isFile()) return fail(res, 404, 'not found');
  const etag = '"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
  const headers = {
    'Content-Type': mimeFor(name),
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Cache-Control': 'no-cache',
    'Last-Modified': new Date(st.mtimeMs).toUTCString(),
    'X-Content-Type-Options': 'nosniff'
  };
  if (download) {
    headers['Content-Disposition'] =
      'attachment; filename="' + name.replace(/["\\]/g, '_') + '"; filename*=UTF-8\'\'' + encodeURIComponent(name);
  }
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  const range = req.headers.range;
  let start = 0;
  let end = st.size - 1;
  let code = 200;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (m) {
      if (m[1] === '' && m[2] !== '') {
        start = Math.max(0, st.size - parseInt(m[2], 10));
      } else {
        start = parseInt(m[1] || '0', 10);
        if (m[2] !== '') end = Math.min(parseInt(m[2], 10), st.size - 1);
      }
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + st.size });
        return res.end();
      }
      code = 206;
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + st.size;
    }
  }
  headers['Content-Length'] = Math.max(0, end - start + 1);
  res.writeHead(code, headers);
  if (req.method === 'HEAD') return res.end();
  const rs = fs.createReadStream(abs, { start, end, highWaterMark: CHUNK });
  rs.on('error', () => res.destroy());
  rs.pipe(res);
}

/* ---------------------------------------------------------------- upload state */

const uploads = new Map(); // id -> record
const byKey = new Map(); // name|size|lastModified -> id, so a retry resumes instead of restarting

function recordPath(id) {
  return path.join(PARTS, id + '.json');
}

function saveRecord(rec) {
  fs.writeFileSync(recordPath(rec.id), JSON.stringify(rec));
}

function loadRecords() {
  let names = [];
  try {
    names = fs.readdirSync(PARTS).filter((n) => n.endsWith('.json'));
  } catch (e) {
    return;
  }
  for (const n of names) {
    try {
      const rec = JSON.parse(fs.readFileSync(path.join(PARTS, n), 'utf8'));
      if (!rec || !rec.id) continue;
      const st = fs.existsSync(rec.part) ? fs.statSync(rec.part) : null;
      rec.received = st ? st.size : 0;
      uploads.set(rec.id, rec);
      byKey.set(rec.key, rec.id);
    } catch (e) {
      /* a record we cannot read is a record we drop */
    }
  }
}

function dropRecord(rec, keepPart) {
  uploads.delete(rec.id);
  byKey.delete(rec.key);
  try { fs.unlinkSync(recordPath(rec.id)); } catch (e) {}
  if (!keepPart) { try { fs.unlinkSync(rec.part); } catch (e) {} }
}

loadRecords();

/* ---------------------------------------------------------------- routes */

function info() {
  const addrs = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const a of ifaces[name] || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      addrs.push({ iface: name, address: a.address, url: 'http://' + a.address + ':' + PORT + '/' });
    }
  }
  // What kind of network an address belongs to, and whether the other phone can reach it at all.
  //
  // The screen used to rank 192.168.43.x first and then take whatever was left, which meant a phone
  // with no hotspot on showed its carrier address - 10.180.62.110 on his phone on 2026-12-14 - as
  // the address to type on the other device. Nothing can reach that: it is the address the mobile
  // network gave the phone, not one anything on the phone's own network can dial. An address that
  // looks authoritative and cannot work is worse than an empty slot, because he hands the phone to
  // someone and it fails with nothing to explain it.
  //
  // So an address is classified by the interface it is on (the names are Android's and Linux's) and
  // by the block it is in, tethering comes first, and a carrier address is never offered as the
  // address to type. 10.x is only treated as carrier when the interface says it is mobile data:
  // plenty of home routers hand out 10.x, and calling those unreachable would be the same lie the
  // other way round.
  const TETHER_NAMES = /^(ap|swlan|softap|wlan1|wlan2|rndis)/i;
  const TETHER_BLOCKS = [/^192\.168\.(42|43|44|49)\./, /^172\.20\.10\./];
  const CARRIER_NAMES = /^(rmnet|ccmni|pdp|wwan|clat|v4-rmnet|dummy)/i;
  const kindOf = (name, ip) => {
    if (TETHER_NAMES.test(name) || TETHER_BLOCKS.some((re) => re.test(ip))) return 'hotspot';
    if (CARRIER_NAMES.test(name)) return 'carrier';
    if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return 'carrier';
    return 'wifi';
  };
  for (const a of addrs) a.kind = kindOf(a.iface, a.address);
  const rank = (a) => ({ hotspot: 0, wifi: 1, carrier: 2 }[a.kind] ?? 3);
  addrs.sort((x, y) => rank(x) - rank(y));
  // What the page may offer as an address to type. A carrier address is not one.
  const usable = addrs.filter((a) => a.kind !== 'carrier');
  return {
    app: 'FERRY',
    by: 'DATUM',
    version: VERSION,
    device: DEVICE,
    platform: process.platform,
    port: PORT,
    addresses: addrs,
    usable: usable,
    main: usable.length ? usable[0] : null,
    inbox: listDir(INBOX),
    share: listDir(SHARE),
    limits: { chunk: 8 * 1024 * 1024 }
  };
}

function listDir(dir) {
  let out = [];
  let names = [];
  try { names = fs.readdirSync(dir); } catch (e) { return out; }
  for (const n of names) {
    if (n.startsWith('.')) continue;
    const abs = path.join(dir, n);
    let st;
    try { st = fs.statSync(abs); } catch (e) { continue; }
    if (st.isDirectory()) {
      // one level of folder, which is what a dropped folder leaves behind
      let inner = [];
      try { inner = fs.readdirSync(abs); } catch (e) {}
      for (const m of inner) {
        if (m.startsWith('.')) continue;
        const p = path.join(abs, m);
        let s2;
        try { s2 = fs.statSync(p); } catch (e) { continue; }
        if (s2.isFile()) out.push(entry(n + '/' + m, s2));
      }
    } else {
      out.push(entry(n, st));
    }
  }
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
}

function entry(rel, st) {
  return { name: rel.split('/').pop(), rel, size: st.size, mtime: Math.round(st.mtimeMs) };
}


/* ---------------------------------------------------------------- who is here now
 *
 * A device is reachable when it is on this hotspot with the page open, and that is a fact this
 * process can see for itself: every page on the hotspot asks this engine for its state, and each
 * ask carries the id and the name the page gave itself. Nothing here is stored and nothing here
 * is written to disk - a device that stops asking is gone in twenty seconds, which is exactly
 * what "nearby" should mean.
 *
 * The name comes from the device, never from its address: this map holds no address at all.
 */
const PRESENT = new Map();
const PRESENT_TTL = 20000;

function notePresent(u) {
  const id = String(u.searchParams.get('cid') || '').slice(0, 64);
  if (!id) return;
  const name = String(u.searchParams.get('cname') || '').slice(0, 48);
  PRESENT.set(id, { id, name: name || '', at: Date.now() });
}

function presentList(exceptId) {
  const now = Date.now();
  const out = [];
  for (const [id, row] of PRESENT) {
    if (now - row.at > PRESENT_TTL) { PRESENT.delete(id); continue; }
    if (exceptId && id === exceptId) continue;
    out.push({ id, name: row.name, at: row.at });
  }
  out.sort((a, b) => b.at - a.at);
  return out;
}

function handle(req, res) {
  const u = new URL(req.url, 'http://ferry.local');
  const p = decodeURIComponent(u.pathname);
  const method = req.method;

  notePresent(u);
  if (p === '/api/health') return json(res, 200, { ok: true, version: VERSION });
  /* who else is on this hotspot right now, minus whoever is asking */
  if (p === '/api/present') return json(res, 200, { present: presentList(String(u.searchParams.get('cid') || '')) });
  if (p === '/api/info') return json(res, 200, info());

  /* ---- uploads ---- */
  if (p === '/api/upload/init' && method === 'POST') {
    return readBody(req).then((body) => {
      let b;
      try { b = JSON.parse(body || '{}'); } catch (e) { return fail(res, 400, 'bad json'); }
      const name = safeName(b.name);
      if (!name) return fail(res, 400, 'bad name');
      const size = Math.max(0, parseInt(b.size, 10) || 0);
      const rel = safeRel(b.rel);
      const lm = parseInt(b.lastModified, 10) || 0;
      const key = name + '|' + size + '|' + lm;
      const priorId = byKey.get(key);
      if (priorId && uploads.has(priorId)) {
        const prior = uploads.get(priorId);
        let held = 0;
        try { held = fs.statSync(prior.part).size; } catch (e) { held = 0; }
        prior.received = held;
        return json(res, 200, { id: prior.id, offset: held, size: prior.size, resumed: held > 0 });
      }
      const id = 'u_' + crypto.randomBytes(6).toString('hex');
      const rec = {
        id, key, name, rel, size, lastModified: lm, received: 0,
        part: path.join(PARTS, id + '.part'), started: Date.now()
      };
      fs.writeFileSync(rec.part, Buffer.alloc(0));
      saveRecord(rec);
      uploads.set(id, rec);
      byKey.set(key, id);
      return json(res, 200, { id, offset: 0, size, resumed: false });
    }).catch((e) => fail(res, 400, e.message));
  }

  let m = /^\/api\/upload\/([A-Za-z0-9_]+)(\/done)?$/.exec(p);
  if (m) {
    const rec = uploads.get(m[1]);
    if (!rec) return fail(res, 404, 'no such upload');

    if (method === 'GET' && !m[2]) {
      let held = 0;
      try { held = fs.statSync(rec.part).size; } catch (e) { held = 0; }
      rec.received = held;
      return json(res, 200, { id: rec.id, received: held, size: rec.size, name: rec.name, rel: rec.rel });
    }

    if (method === 'PUT' && !m[2]) {
      const offset = parseInt(u.searchParams.get('offset') || '0', 10);
      let held = 0;
      try { held = fs.statSync(rec.part).size; } catch (e) { held = 0; }
      if (offset !== held) return json(res, 409, { error: 'offset', received: held });
      const fd = fs.openSync(rec.part, 'r+');
      const ws = fs.createWriteStream(null, { fd, start: offset, autoClose: true });
      let written = 0;
      req.on('data', (c) => { written += c.length; });
      req.on('aborted', () => { ws.destroy(); });
      req.pipe(ws);
      ws.on('finish', () => {
        rec.received = offset + written;
        try { saveRecord(rec); } catch (e) {}
        json(res, 200, { received: rec.received, size: rec.size });
      });
      ws.on('error', (e) => fail(res, 500, e.message));
      return;
    }

    if (method === 'POST' && m[2]) {
      // Stream the finished part once to hash it. Constant memory: 64 KiB in flight.
      const hash = crypto.createHash('sha256');
      const rs = fs.createReadStream(rec.part, { highWaterMark: CHUNK });
      rs.on('data', (c) => hash.update(c));
      rs.on('error', (e) => fail(res, 500, e.message));
      rs.on('end', () => {
        let st;
        try { st = fs.statSync(rec.part); } catch (e) { return fail(res, 500, 'part vanished'); }
        if (rec.size && st.size !== rec.size) {
          return fail(res, 400, 'size ' + st.size + ' is not ' + rec.size);
        }
        const dir = rec.rel ? path.join(INBOX, rec.rel) : INBOX;
        const destDir = path.resolve(dir);
        if (destDir !== INBOX && !destDir.startsWith(INBOX + path.sep)) return fail(res, 400, 'bad path');
        fs.mkdirSync(destDir, { recursive: true });
        let dest = path.join(destDir, rec.name);
        // never overwrite: a second file with the same name gets a counter, the way a phone's
        // own file manager does it
        if (fs.existsSync(dest)) {
          const ext = path.extname(rec.name);
          const base = rec.name.slice(0, rec.name.length - ext.length);
          let i = 2;
          while (fs.existsSync(dest)) { dest = path.join(destDir, base + ' (' + i + ')' + ext); i++; }
        }
        try {
          fs.renameSync(rec.part, dest);
        } catch (e) {
          // rename across devices, or a file the phone still has open: copy then unlink
          fs.copyFileSync(rec.part, dest);
          try { fs.unlinkSync(rec.part); } catch (e2) {}
        }
        dropRecord(rec, true);
        // digest() can only be read once: taken here, and both the log and the response use the one
        // value. Reading it twice killed the engine on the first finished upload, which is what
        // running it locally caught before any phone saw it.
        const digest = hash.digest('hex');
        logTransfer({
          kind: 'in', name: path.basename(dest), size: st.size,
          sha256: digest, from: peerOf(req), client: clientOf(req), at: Date.now()
        });
        json(res, 200, {
          name: path.basename(dest), rel: path.relative(INBOX, dest).split(path.sep).join('/'),
          size: st.size, sha256: digest
        });
      });
      return;
    }

    if (method === 'DELETE') {
      dropRecord(rec, false);
      return json(res, 200, { cancelled: true });
    }
  }

  if (p === '/api/transfers') return json(res, 200, { transfers: readTransfers(), version: VERSION });
  if (p === '/api/inbox') return json(res, 200, { files: listDir(INBOX), version: VERSION });
  if (p === '/api/share') return json(res, 200, { files: listDir(SHARE), version: VERSION });
  if (p === '/api/share/clear' && method === 'POST') {
    for (const f of listDir(SHARE)) {
      try { fs.unlinkSync(path.join(SHARE, f.rel)); } catch (e) {}
    }
    return json(res, 200, { files: listDir(SHARE) });
  }

  m = /^\/api\/(inbox|share)\/(.+)$/.exec(p);
  if (m && (method === 'GET' || method === 'HEAD')) {
    const base = m[1] === 'inbox' ? INBOX : SHARE;
    const rel = safeRel(m[2]);
    if (!rel) return fail(res, 400, 'bad name');
    const abs = path.resolve(base, rel);
    if (!abs.startsWith(base + path.sep)) return fail(res, 400, 'bad path');
    if (base === SHARE && method === 'GET') {
      let size = 0;
      try { size = fs.statSync(abs).size; } catch (e) {}
      logTransfer({ kind: 'out', name: path.basename(rel), size: size, to: peerOf(req), client: clientOf(req), at: Date.now() });
    }
    return streamFile(req, res, abs, path.basename(rel), true);
  }

  /* ---- the page and its assets ---- */
  if (method === 'GET' || method === 'HEAD') {
    const rel = p === '/' ? 'index.html' : safeRel(p);
    if (rel) {
      const abs = path.resolve(PAGE, rel);
      if (abs.startsWith(PAGE + path.sep) || abs === path.join(PAGE, 'index.html')) {
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
          return streamFile(req, res, abs, path.basename(abs), false);
        }
      }
    }
  }

  fail(res, 404, 'not found');
}

/* ---------------------------------------------------------------- start */

const server = http.createServer((req, res) => {
  try {
    handle(req, res);
  } catch (e) {
    fail(res, 500, e.message);
  }
});

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

// A 2 GB transfer over a hotspot is not a slow-loris attack; the default timeouts are far too
// short for one that stalls behind a phone that went to sleep.
server.keepAliveTimeout = 120000;
server.headersTimeout = 130000;
server.requestTimeout = 0;

/* THE PORT IS A PREFERENCE, NOT A CLAIM ON THE MACHINE. A desktop app shares its computer with everything
   else a person runs, and this one used to take 0.0.0.0:8080 and nothing else: if anything already held
   8080, the main process threw EADDRINUSE and the app died at start-up - a dead window on a healthy
   computer. Measured 2026-12-14 on a machine whose own service holds 8080: "main process threw: listen
   EADDRINUSE: address already in use 0.0.0.0:8080".

   So 8080 is tried first, because when it is free the address stays the one a person can predict, and the
   next twenty ports after it are tried when it is not. The port that was actually taken is what is printed
   and what the ready message carries, and the shell reads it from this server object rather than assuming
   the number - so the page learns where the engine landed without being told twice. */
const PORT_TRIES = 20;
function listen(port, attempt) {
  const onError = (e) => {
    if (e && e.code === 'EADDRINUSE' && attempt < PORT_TRIES) {
      server.removeListener('error', onError);
      const next = attempt === 0 ? port + 1 : port + 1;
      if (attempt === 0) {
        process.stdout.write('FERRY: port ' + port + ' is already taken on this machine, trying the next ' + PORT_TRIES + '\n');
      }
      listen(next, attempt + 1);
      return;
    }
    process.stdout.write('FERRY could not listen on any port from ' + PORT + ' to ' + (PORT + PORT_TRIES) + ': ' + (e && e.message) + '\n');
    process.exitCode = 1;
  };
  server.once('error', onError);
  server.listen(port, BIND, () => {
    server.removeListener('error', onError);
    PORT = server.address().port;
    const i = info();
    const urls = i.addresses.map((a) => a.url).join('\n              ');
    process.stdout.write('FERRY ' + VERSION + ' on ' + BIND + ':' + PORT + '\n');
    process.stdout.write('  open:       ' + urls + '\n');
    process.stdout.write('  data:       ' + DATA + '\n');
    if (process.send) process.send({ ferry: 'ready', port: PORT, version: VERSION });
  });
}
listen(PORT, 0);

module.exports = { server };
