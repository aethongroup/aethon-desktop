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
  // WHAT `connected` MEANS, because a word that answers a different question than it implies is how run
  // 51500790241 (1.10.149) reported health it never tested: it printed {started:true, connected:true} while
  // the last error was 'connect ENOENT \\.\pipe\lucid-agent-v1'. `connected` is now ONE COMMAND THAT CAME
  // BACK - a request written to the pipe and an answer read from it - with the time of that round-trip.
  // The two cheaper facts are recorded separately and named for what they measure: pipeExists is the pipe
  // path being there (fs), pipeConnected is the socket accepting a connection (net). Neither is health, and
  // neither is called connected. A missing pipe says the pipe is missing, which is a sentence somebody can
  // act on. handshake stays its own field: an object when one arrived, null when none has.
  const state = { started: false, pipeExists: false, pipeConnected: false,
                  connected: false, roundTrips: 0, lastRoundTripAt: '',
                  handshake: null, handshakeReceived: false,
                  lastError: '', lastErrorBeforeConnect: '', commands: 0 };

  function note(err) { state.lastError = String((err && err.message) || err || ''); }

  // The only place `connected` is set true: an answer actually came back over the pipe. The timestamp is
  // the fact a reader can judge age by - "connected" with no time is what let a stale ENOENT sit beside it.
  function markRoundTrip() {
    state.connected = true;
    state.roundTrips++;
    state.lastRoundTripAt = new Date().toISOString();
  }

  function connectOnce() {
    return new Promise((resolve) => {
      const s = net.connect(pipe);
      let settled = false;
      const finish = (ok) => { if (!settled) { settled = true; resolve(ok ? s : null); } };
      s.setEncoding('utf8');
      s.on('connect', () => {
        state.pipeConnected = true;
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
            markRoundTrip();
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
                markRoundTrip();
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
      s.on('close', () => { state.pipeConnected = false; state.connected = false; if (sock === s) sock = null; finish(false); });
    });
  }

  async function start() {
    if (state.connected) return { ok: true, already: true, pipe, handshake: state.handshake, lastRoundTripAt: state.lastRoundTripAt };
    if (!entry && o.spawn !== false) return { ok: false, reason: 'agent_not_found', detail: 'no agent entry point beside the app and none in the repo' };
    if (!child && o.spawn !== false) {
      // ELECTRON_RUN_AS_NODE: the app's own binary is the runtime, so shipping the agent does not mean
      // shipping a second Node, and a packaged app does not need `node` on PATH.
      child = spawn(process.execPath, [entry], {
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1', LUCID_AGENT_PIPE: pipe }),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true
      });
      child.stdout.on('data', (d) => { if (process.env.LUCID_AGENT_DEBUG) process.stdout.write('[agent] ' + d); });
      child.stderr.on('data', (d) => { note(d); if (process.env.LUCID_AGENT_DEBUG) process.stderr.write('[agent] ' + d); });
      child.on('exit', (code) => { state.pipeConnected = false; state.connected = false; sock = null; note('agent exited code=' + code); });
      state.started = true;
    }
    const deadline = Date.now() + (o.startTimeoutMs || START_TIMEOUT_MS);
    while (Date.now() < deadline) {
      state.pipeExists = fs.existsSync(pipe);
      const s = await connectOnce();
      if (s) {
        sock = s;
        // THE PIPE ACCEPTED A CONNECTION. That is the socket answering, not the agent working, so the answer
        // says exactly that: pipeConnected true, connected FALSE with no round-trip time, because no command
        // has come back yet. The first command that does come back sets connected and stamps the time. No
        // probe is sent here on purpose: a probe would spend a command's slot in the events a caller reads.
        return { ok: true, pipe, handshake: state.handshake, started: true,
                 pipeExists: true, pipeConnected: true, connected: false,
                 roundTrips: 0, lastRoundTripAt: '',
                 note: 'the pipe accepted a connection; connected turns true only when a command comes back' };
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    state.pipeExists = fs.existsSync(pipe);
    return { ok: false, reason: 'agent_not_running', pipe, started: state.started,
             pipeExists: state.pipeExists, pipeConnected: false, connected: false,
             detail: state.pipeExists
               ? (state.lastError || 'the pipe is there and did not accept a connection')
               : 'there is no pipe at ' + pipe,
             lastError: state.lastError };
  }

  // One request, one answer. A command that cannot be written is reported, never swallowed.
  function request(op, payload, timeoutMs) {
    return new Promise((resolve) => {
      if (!sock || !state.pipeConnected) {
        // THE THIRD HOP, SAID WHEN IT DOES NOT HAPPEN TOO. A command that never reaches the socket and a command written to a
        // socket nobody reads look identical from the page; this names which.
        try { if (o.onEvent) o.onEvent({ event: 'deny_hop', hop: 'client-nowire', op: op, reason: 'agent_not_running' }); } catch (e) {}
        return resolve({ ok: false, reason: 'agent_not_running', pipeConnected: state.pipeConnected, pipeExists: state.pipeExists });
      }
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
        try { if (op === 'deny' && o.onEvent) o.onEvent({ event: 'deny_hop', hop: 'client-write', op: op, id: id }); } catch (e) {}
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
      child = null; sock = null; state.connected = false; state.pipeConnected = false;
    },
    pipe
  };
}

module.exports = { createAgentClient, PIPE, agentEntry };
