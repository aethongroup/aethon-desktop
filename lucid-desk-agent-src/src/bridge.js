'use strict';
// The one entry point LUCID's desktop shell talks to. Newline-delimited JSON,
// UTF-8, every message carries v:1, handshake on connect.
const net = require('net');

const PROTOCOL = 1;

function createBridge(opts) {
  const o = opts || {};
  const clients = new Set();
  const server = net.createServer((sock) => {
    clients.add(sock);
    sock.setEncoding('utf8');
    let buffer = '';
    const send = (obj) => {
      if (sock.destroyed) return;
      try { sock.write(JSON.stringify(Object.assign({ v: PROTOCOL }, obj)) + '\n'); } catch {}
    };
    if (o.handshake) send(o.handshake);
    sock.on('data', (chunk) => {
      buffer += chunk;
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (!msg || msg.v !== PROTOCOL || typeof msg.op !== 'string') continue;
        try {
          Promise.resolve(o.onMessage(msg, send)).catch((e) => {
            send({ event: 'error', code: 'handler_failed', message_ar: 'حصل خطأ داخلي.', detail: String(e && e.message) });
          });
        } catch (e) {
          send({ event: 'error', code: 'handler_failed', message_ar: 'حصل خطأ داخلي.' });
        }
      }
    });
    sock.on('error', () => {});
    sock.on('close', () => clients.delete(sock));
  });

  return {
    server,
    clients,
    listen(pipePath) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(pipePath, () => {
          server.removeListener('error', reject);
          resolve(pipePath);
        });
      });
    },
    broadcast(obj) {
      for (const c of clients) {
        if (c.destroyed) continue;
        try { c.write(JSON.stringify(Object.assign({ v: PROTOCOL }, obj)) + '\n'); } catch {}
      }
    },
    close() {
      for (const c of clients) { try { c.destroy(); } catch {} }
      clients.clear();
      return new Promise((r) => server.close(() => r()));
    }
  };
}

module.exports = { createBridge, PROTOCOL };
