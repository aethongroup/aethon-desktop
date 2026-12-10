'use strict';
// The one entry point LUCID's desktop shell talks to. Newline-delimited JSON,
// UTF-8, every message carries v:1, handshake on connect.
const net = require('net');
const fs = require('fs');
const { isNamedPipe } = require('./pipe-path');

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
    listen(pipePath, opts) {
      const platform = (opts && opts.platform) || process.platform;
      if (platform === 'win32' && !isNamedPipe(pipePath)) {
        // A filesystem path here becomes a Unix domain socket, which Windows
        // does not have. Say so instead of letting bind fail with EACCES.
        return Promise.reject(new Error('win32 needs a named pipe like \\\\.\\pipe\\' + 'name, got: ' + pipePath));
      }
      if (platform !== 'win32') {
        // A killed process leaves its socket file behind and the next bind fails
        // with EADDRINUSE. Named pipes on Windows do not have this problem.
        try {
          const st = fs.statSync(pipePath);
          if (st.isSocket()) fs.unlinkSync(pipePath);
        } catch { }
      }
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
