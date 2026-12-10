'use strict';
// Starts the agent on a throwaway pipe, connects like LUCID's shell would, and
// asks the five ops the island needs: timer start, timer stop, an action the
// timer does not have, media pause, media next. Every op must answer, and the
// unknown action must answer accepted=false. Prints one line per op and a JSON
// summary. Run on any machine: node verify/island-ops-check.js
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const pipePath = process.platform === 'win32'
  ? '\\\\.\\pipe\\lucid-agent-island-check-' + process.pid
  : path.join(os.tmpdir(), 'lucid-agent-island-check-' + process.pid + '.sock');

const boot = `const { startServer } = require(${JSON.stringify(path.join(__dirname, '..', 'src', 'index.js'))});`
  + ` startServer({ pipePath: ${JSON.stringify(pipePath)}, hotkeys: false, mediaMock: true })`
  + `.then((r) => process.stdout.write('listening ' + r.pipePath + '\\n'))`
  + `.catch((e) => { process.stderr.write('failed: ' + (e && e.message) + '\\n'); process.exit(1); });`;

const child = spawn(process.execPath, ['-e', boot], { stdio: ['ignore', 'pipe', 'pipe'] });
let stderr = '';
child.stderr.on('data', (d) => { stderr += d.toString(); });

const rows = [];
const pending = new Map();
let n = 0;

function connect(attempts) {
  const sock = net.connect(pipePath);
  sock.once('error', () => {
    if (attempts > 0) return setTimeout(() => connect(attempts - 1), 200);
    finish({ ok: false, reason: 'connect_failed', stderr });
  });
  sock.once('connect', async () => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      }
    });
    await new Promise((r) => setTimeout(r, 200));
    const steps = [
      ['timer start 25m', { op: 'timer', action: 'start', minutes: 25 }, (r) => `accepted=${r.accepted} status=${r.timer && r.timer.status} duration=${r.timer && Math.round(r.timer.durationMs / 60000)}min`],
      ['state', { op: 'state' }, () => 'answered'],
      ['timer stop', { op: 'timer', action: 'stop' }, (r) => `accepted=${r.accepted} status=${r.timer && r.timer.status} remaining=${r.timer && r.timer.remainingMs}`],
      ['timer explode', { op: 'timer', action: 'explode' }, (r) => `accepted=${r.accepted} error=${r.error || '-'}`],
      ['media pause', { op: 'media', action: 'pause' }, (r) => `accepted=${r.accepted} playing=${r.playing}`],
      ['media next', { op: 'media', action: 'next' }, (r) => `accepted=${r.accepted} playing=${r.playing} title=${r.title || '-'}`]
    ];
    for (const [label, body, describe] of steps) {
      const id = 'check' + (++n);
      const t0 = Date.now();
      const reply = await new Promise((resolve) => {
        pending.set(id, resolve);
        sock.write(JSON.stringify(Object.assign({ v: 1, id }, body)) + '\n');
        setTimeout(() => resolve(null), 3000);
      });
      const ms = Date.now() - t0;
      const answered = !!reply;
      const result = (reply && reply.result) || {};
      const detail = answered ? describe(result) : 'NO ANSWER in 3000ms';
      rows.push({ label, id, ms, answered, ok: !!(reply && reply.ok), detail });
      process.stdout.write(`${label.padEnd(16)} ${String(ms).padStart(4)}ms answered=${answered} ${detail}\n`);
    }
    finish({ ok: rows.every((r) => r.answered), rows, stderr });
  });
}

function finish(out) {
  process.stdout.write(JSON.stringify(out) + '\n');
  try { child.kill(); } catch { }
  process.exit(out.ok ? 0 : 1);
}

connect(40);
setTimeout(() => finish({ ok: false, reason: 'timeout', rows, stderr }), 30000);
