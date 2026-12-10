/* The shell's end of the desk agent.
 *
 * LUCID's desktop shell does not import the agent's internals: it spawns the agent as one process and
 * talks to it over a named pipe, newline-delimited JSON, every message carrying v:1. That is the
 * agent's own contract (lucid-desk-agent-src/src/index.js), and this file is the only place the shell
 * knows about it.
 *
 * Why this exists at all: on 10 Dec the agent was a working program in the product's tree that nothing
 * started. The capability was built and unit-tested and one end-to-end press was proved on a real
 * Windows runner, and a person installing LUCID could not reach any of it, because the shell never
 * spawned the agent and never spoke its pipe. This is the wire.
 *
 * What it deliberately does not do: no retries on a dead pipe, no queueing of commands for later, and
 * no pretending a command succeeded. If the agent is not running the caller gets
 * { ok:false, reason:'agent_not_running' } and that is the whole answer - a silent success is the
 * defect this project keeps finding.
 */
'use strict';
const { spawn } = require('child_process');
const net = require('net');
const os = require('os');
const path = require('path');
const fs = require('fs');

const PIPE = process.platform === 'win32'
  ? '\\\\.\\pipe\\lucid-agent-v1'
  : path.join(os.tmpdir(), 'lucid-agent-v1.sock');
const V = 1;
const START_TIMEOUT_MS = 8000;

/* What counts as the answer to an op. The agent's contract is events, not replies: its README lists the
 * ops the shell sends and the events it emits, and no event carries the id of the op that caused it -
 * src/agent.js emits through bridge.broadcast, which never sees the request. A client that waited for a
 * reply bearing its own id waited forever and reported every command as a timeout, which is worse than a
 * refusal: it reads as a dead agent while the agent is answering. So the answer is the first event the op
 * can produce, named here per op, and 'error' always answers because an error is an answer. */
const ANSWERS = {
  state: ['state'],
  'permissions.list': ['permissions'],
  'permissions.revoke': ['permissions'],
  task: ['plan', 'result', 'error'],
  approve: ['result', 'error', 'stopped', 'permission', 'ask'],
  deny: ['stopped', 'error'],
  permission: ['permissions', 'error'],
  answer: ['result', 'error'],
  stop: ['stopped', 'error']
};

function agentEntry() {
  // Packaged: the agent is copied beside the app under resources/agent, so its path does not depend on
  // where the installer put the exe. Unpackaged: the sibling tree in the repo.
  const packaged = path.join(process.resourcesPath || '', 'agent', 'src', 'index.js');
  if (fs.existsSync(packaged)) return packaged;
  const dev = path.join(__dirname, '..', 'lucid-desk-agent-src', 'src', 'index.js');
  if (fs.existsSync(dev)) return dev;
  return '';
}

function createAgentClient(opts) {
  const o = opts || {};
  const pipe = o.pipe || PIPE;
  const entry = o.entry || agentEntry();
  let child = null;
  let sock = null;
  let buffer = '';
  let nextId = 1;
  const waiting = new Map();   // id -> { resolve, timer }
  const events = [];           // bounded: a client that grows a list per keystroke is a leak
  // `connected` means the pipe accepted a connection - that is the pipe answering, not an intent. What it
  // does NOT mean is that a handshake was received, so the two are separate fields: on 10 Dec a run
  // reported {connected:true, handshake:null, lastError:'connect ENOENT ...'} and a reader could take any
  // of three different meanings from it. lastError is cleared on a successful connect (a stale ENOENT from
  // an earlier attempt is kept as lastErrorBeforeConnect), and handshake is an object that says whether one
  // arrived rather than a null that could mean either "no" or "not looked for".
  const state = { started: false, connected: false, handshake: null, handshakeReceived: false,
                  lastError: '', lastErrorBeforeConnect: '', commands: 0 };

  function note(err) { state.lastError = String((err && err.message) || err || ''); }

  function connectOnce() {
    return new Promise((resolve) => {
      const s = net.connect(pipe);
      let settled = false;
      const finish = (ok) => { if (!settled) { settled = true; resolve(ok ? s : null); } };
      s.setEncoding('utf8');
      s.on('connect', () => {
        state.connected = true;
        // A connect that succeeds ends the error it followed. Keeping the old string beside connected:true
        // is how "connect ENOENT" sat next to "connected: true" in a report and read as a contradiction.
        if (state.lastError) { state.lastErrorBeforeConnect = state.lastError; state.lastError = ''; }
        finish(true);
      });
      s.on('data', (chunk) => {
        buffer += chunk;
        let i;
        while ((i = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, i).trim();
          buffer = buffer.slice(i + 1);
          if (!line) continue;
          let msg;
          try { msg = JSON.parse(line); } catch { continue; }
          if (!msg || msg.v !== V) continue;
          if (msg.event === 'handshake' || (msg.capabilities && !state.handshake)) {
            state.handshake = msg.capabilities || msg;
            state.handshakeReceived = true;
            continue;
          }
          if (msg.id && waiting.has(msg.id)) {
            const w = waiting.get(msg.id);
            waiting.delete(msg.id);
            clearTimeout(w.timer);
            // The same rule on the id path as on the event path: a reply that says the command was not
            // accepted is an answer, and it is not a success.
            const refusedById = msg.event === 'error' || (msg.result && msg.result.accepted === false);
            w.resolve(Object.assign({ ok: !refusedById }, msg));
            continue;
          }
          if (typeof o.onEvent === 'function') { try { o.onEvent(msg); } catch {} }
          if (msg.event) {
            for (const [wid, w] of waiting) {
              if (!w.answers || w.answers.indexOf(msg.event) >= 0) {
                waiting.delete(wid);
                clearTimeout(w.timer);
                // A refusal is an answer, not a success: the agent replies to an op it cannot do with
                // {result:{accepted:false,error:'unknown_op'}}, and calling that ok would be the silent
                // success this client exists to avoid (run 48575486575).
                const refused = msg.event === 'error' || (msg.result && msg.result.accepted === false);
                w.resolve(Object.assign({ ok: !refused }, msg));
                break;
              }
            }
          }
          events.push(msg);
          if (events.length > 50) events.shift();
        }
      });
      s.on('error', (e) => { note(e); finish(false); });
      s.on('close', () => { state.connected = false; if (sock === s) sock = null; finish(false); });
    });
  }

  async function start() {
    if (state.connected) return { ok: true, already: true, pipe, handshake: state.handshake };
    if (!entry) return { ok: false, reason: 'agent_not_found', detail: 'no agent entry point beside the app and none in the repo' };
    if (!child) {
      // ELECTRON_RUN_AS_NODE: the app's own binary is the runtime, so shipping the agent does not mean
      // shipping a second Node, and a packaged app does not need `node` on PATH.
      child = spawn(process.execPath, [entry], {
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1', LUCID_AGENT_PIPE: pipe }),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
      });
      child.stdout.on('data', (d) => { if (process.env.LUCID_AGENT_DEBUG) process.stdout.write('[agent] ' + d); });
      child.stderr.on('data', (d) => { note(d); if (process.env.LUCID_AGENT_DEBUG) process.stderr.write('[agent] ' + d); });
      child.on('exit', (code) => { state.connected = false; sock = null; note('agent exited code=' + code); });
      state.started = true;
    }
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const s = await connectOnce();
      if (s) {
        sock = s;
        return { ok: true, pipe, handshake: state.handshake, started: true };
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    return { ok: false, reason: 'agent_not_running', detail: state.lastError || 'the pipe did not accept a connection' };
  }

  // One request, one answer. A command that cannot be written is reported, never swallowed.
  function request(op, payload, timeoutMs) {
    return new Promise((resolve) => {
      if (!sock || !state.connected) return resolve({ ok: false, reason: 'agent_not_running' });
      const id = 'c' + (nextId++);
      const timer = setTimeout(() => {
        waiting.delete(id);
        resolve({
          ok: false, reason: 'timeout', id, op, after_ms: timeoutMs || 30000,
          expected: ANSWERS[op] || 'any event',
          events_seen: events.slice(-6).map((e) => e.event || '?')
        });
      }, timeoutMs || 30000);
      waiting.set(id, { resolve, timer, answers: ANSWERS[op] || null });
      state.commands++;
      try {
        sock.write(JSON.stringify(Object.assign({ v: V, id, op }, payload || {})) + '\n');
      } catch (e) {
        clearTimeout(timer);
        waiting.delete(id);
        note(e);
        resolve({ ok: false, reason: 'write_failed', detail: String((e && e.message) || e) });
      }
    });
  }

  return {
    start,
    request,
    // handshakeReceived is the field a reader should trust for "the agent introduced itself"; handshake
    // carries what it said, or null when it has said nothing yet.
    state: () => Object.assign({}, state, { events: events.length }),
    stop() {
      try { if (sock) sock.destroy(); } catch {}
      try { if (child) child.kill(); } catch {}
      child = null; sock = null; state.connected = false;
    },
    pipe
  };
}

module.exports = { createAgentClient, PIPE, agentEntry };
