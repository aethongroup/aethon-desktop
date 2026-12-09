'use strict';
// Newline-delimited JSON over a Windows named pipe (a unix socket on other
// platforms, same protocol, so the shell side can be tested anywhere).
//
//   server -> client   {"v":1,"app":"lucid-island","version":"1.0.0","caps":[...]}
//   client -> server   {"v":1,"id":"1","op":"state"}
//   server -> client   {"v":1,"id":"1","ok":true,"result":{...}}
//   server -> client   {"v":1,"event":"media","data":{...}}

const net = require('net');
const fs = require('fs');
const path = require('path');

const CAPS = ['media', 'timer', 'notify', 'calendar', 'assistant'];
const VERSION = '1.0.0';

class Pipe {
  constructor({ name, island, settings, handlers, onLog }) {
    this.name = name;
    this.island = island;
    this.settings = settings;
    this.handlers = handlers || {};
    this.onLog = onLog || (() => {});
    this.clients = new Set();
    this.server = null;
  }

  address() {
    if (process.platform === 'win32') return `\\\\.\\pipe\\${this.name}`;
    const dir = process.env.XDG_RUNTIME_DIR || '/tmp';
    return path.join(dir, `${this.name}.sock`);
  }

  start() {
    const addr = this.address();
    if (process.platform !== 'win32') {
      try { fs.unlinkSync(addr); } catch (_) {}
    }
    this.server = net.createServer((sock) => this._onConnection(sock));
    this.server.on('error', (e) => this.onLog(`server error: ${e.message}`));
    this.server.listen(addr, () => this.onLog(`listening on ${addr}`));
    this.addr = addr;
  }

  stop() {
    try { this.server && this.server.close(); } catch (_) {}
    for (const c of this.clients) { try { c.destroy(); } catch (_) {} }
    this.clients.clear();
    if (process.platform !== 'win32') { try { fs.unlinkSync(this.address()); } catch (_) {} }
  }

  _send(sock, obj) {
    try { sock.write(JSON.stringify(obj) + '\n'); } catch (_) {}
  }

  _onConnection(sock) {
    this.clients.add(sock);
    sock.setEncoding('utf8');
    this._send(sock, { v: 1, app: 'lucid-island', version: VERSION, caps: CAPS });
    this._send(sock, { v: 1, event: 'state', data: this.island.snapshot() });

    let buf = '';
    sock.on('data', (chunk) => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) this._onLine(sock, line);
      }
      if (buf.length > 1024 * 1024) buf = ''; // never grow without bound on junk
    });
    sock.on('error', () => { this.clients.delete(sock); });
    sock.on('close', () => { this.clients.delete(sock); });
  }

  _onLine(sock, line) {
    let msg;
    try { msg = JSON.parse(line); } catch (_) { this.onLog('bad json'); return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.v !== undefined && msg.v !== 1) this._send(sock, { v: 1, id: msg.id, ok: false, error: 'unsupported_version' });
    const op = msg.op;
    const id = msg.id;

    if (op === 'state') {
      this._send(sock, { v: 1, id, ok: true, result: this.island.snapshot() });
      return;
    }
    const fn = this.handlers[op];
    if (!fn) { this._send(sock, { v: 1, id, ok: false, error: 'unknown_op', op }); return; }
    Promise.resolve()
      .then(() => fn(msg))
      .then((result) => this._send(sock, { v: 1, id, ok: true, result: result === undefined ? {} : result }))
      .catch((e) => this._send(sock, { v: 1, id, ok: false, error: String((e && e.message) || e) }));
  }

  emitEvent(event, data) {
    for (const c of this.clients) this._send(c, { v: 1, event, data });
  }
}

module.exports = Pipe;
