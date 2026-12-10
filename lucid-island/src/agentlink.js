'use strict';
// The island's end of the desk agent. One agent, one pipe: the island spawns the
// agent from resources/agent, forwards the ops it does not own (timer, media) to
// it, and renders the events it emits. The island does not keep a second timer or
// a second media session.
//
// A reply is matched by the id it was asked with; events are passed through as
// they arrive. Both are needed: the desk card reads events, and a caller that
// asks a question needs its own answer.

const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PIPE = process.platform === 'win32'
  ? '\\\\.\\pipe\\lucid-agent-v1'
  : path.join(os.tmpdir(), 'lucid-agent-v1.sock');

// Packaged: resources/agent beside the app. Unpackaged: the sibling tree.
function entryPoint() {
  const candidates = [
    path.join(process.resourcesPath || '', 'agent', 'src', 'index.js'),
    path.join(__dirname, '..', '..', 'lucid-desk-agent-src', 'src', 'index.js'),
    path.join(__dirname, '..', '..', 'agent', 'src', 'index.js')
  ];
  return candidates.find((p) => { try { return fs.existsSync(p); } catch (_) { return false; } }) || '';
}

class AgentLink {
  constructor(opts) {
    const o = opts || {};
    this.onEvent = o.onEvent || (() => {});
    this.onState = o.onState || (() => {});
    this.pipe = o.pipe || PIPE;
    this.entry = o.entry || entryPoint();
    this.child = null;
    this.sock = null;
    this.buffer = '';
    this.nextId = 1;
    this.waiting = new Map();
    this.state = { started: false, connected: false, lastError: '', handshake: null };
  }

  _note(msg) { this.state.lastError = String(msg || ''); this.onState(this.state); }

  _connectOnce() {
    return new Promise((resolve) => {
      const s = net.connect(this.pipe);
      let settled = false;
      const finish = (ok) => { if (!settled) { settled = true; resolve(ok ? s : null); } };
      s.setEncoding('utf8');
      s.on('connect', () => { this.state.connected = true; this.onState(this.state); finish(true); });
      s.on('data', (chunk) => {
        this.buffer += chunk;
        let i;
        while ((i = this.buffer.indexOf('\n')) >= 0) {
          const line = this.buffer.slice(0, i).trim();
          this.buffer = this.buffer.slice(i + 1);
          if (!line) continue;
          let msg;
          try { msg = JSON.parse(line); } catch (_) { continue; }
          if (!msg) continue;
          if (msg.app) { this.state.handshake = msg; continue; }
          if (msg.id && this.waiting.has(msg.id)) {
            const w = this.waiting.get(msg.id);
            this.waiting.delete(msg.id);
            clearTimeout(w.timer);
            w.resolve(msg);
            continue;
          }
          try { this.onEvent(msg); } catch (_) { }
        }
      });
      s.on('error', (e) => { this._note(e && e.message); finish(false); });
      s.on('close', () => { this.state.connected = false; if (this.sock === s) this.sock = null; finish(false); });
    });
  }

  async start(timeoutMs = 15000) {
    if (this.state.connected) return { ok: true, already: true, pipe: this.pipe };
    if (!this.entry) return { ok: false, reason: 'agent_not_found', detail: 'no agent beside the app and none in the repo' };
    if (!this.child) {
      // The app's own binary is the runtime, so shipping the agent does not mean
      // shipping a second Node.
      this.child = spawn(process.execPath, [this.entry], {
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1', LUCID_AGENT_PIPE: this.pipe }),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
      });
      this.state.started = true;
      this.child.on('error', (e) => this._note('spawn failed: ' + (e && e.message)));
      this.child.stdout.on('data', (d) => { if (process.env.LUCID_ISLAND_DEBUG) process.stdout.write('[agent] ' + d); });
      this.child.stderr.on('data', (d) => { this._note(String(d).trim()); if (process.env.LUCID_ISLAND_DEBUG) process.stderr.write('[agent] ' + d); });
      this.child.on('exit', (code) => { this.state.connected = false; this.sock = null; this._note('agent exited code=' + code); });
    }
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const s = await this._connectOnce();
      if (s) { this.sock = s; return { ok: true, pipe: this.pipe, handshake: this.state.handshake }; }
      await new Promise((r) => setTimeout(r, 250));
    }
    return { ok: false, reason: 'agent_not_running', detail: this.state.lastError || 'the pipe did not accept a connection' };
  }

  // One request, one answer, matched by id. A command that cannot be written is
  // reported, never swallowed.
  request(op, payload, timeoutMs = 5000) {
    return new Promise((resolve) => {
      if (!this.sock || !this.state.connected) return resolve({ ok: false, reason: 'agent_not_running' });
      const id = 'isl' + (this.nextId++);
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve({ ok: false, reason: 'timeout', id, op, after_ms: timeoutMs });
      }, timeoutMs);
      this.waiting.set(id, { resolve, timer });
      // The link's own id wins: a payload that carried the caller's id would overwrite it
      // and the reply would never match, which looks exactly like an agent that never answers.
      const body = Object.assign({}, payload || {}, { v: 1, id, op });
      try {
        this.sock.write(JSON.stringify(body) + '\n');
      } catch (e) {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve({ ok: false, reason: 'write_failed', detail: String(e && e.message) });
      }
    });
  }

  stop() {
    for (const [, w] of this.waiting) { clearTimeout(w.timer); w.resolve({ ok: false, reason: 'stopped' }); }
    this.waiting.clear();
    try { if (this.sock) this.sock.destroy(); } catch (_) { }
    this.sock = null;
    try { if (this.child) this.child.kill(); } catch (_) { }
    this.child = null;
    this.state.connected = false;
  }
}

module.exports = { AgentLink, PIPE, entryPoint };
