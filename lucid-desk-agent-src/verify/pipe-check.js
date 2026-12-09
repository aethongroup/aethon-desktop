'use strict';
// Starts the agent on a throwaway pipe, connects like the shell would, runs one
// task, and prints a single JSON line. Run on the Windows machine: node pipe-check.js
const net = require('net');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const isWin = process.platform === 'win32';
const pipePath = isWin ? '\\\\.\\pipe\\lucid-agent-check' : path.join(os.tmpdir(), 'lucid-agent-check.sock');

function out(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], {
  env: Object.assign({}, process.env, { LUCID_AGENT_PIPE: pipePath }),
  windowsHide: true
});

let stderr = '';
child.stderr.on('data', (d) => { stderr += d.toString(); });

const events = [];
const t0 = Date.now();

function connect(attempts) {
  const sock = net.connect(pipePath);
  sock.once('error', () => {
    if (attempts > 0) setTimeout(() => connect(attempts - 1), 250);
    else { out({ ok: false, reason: 'connect_failed', stderr }); child.kill(); process.exit(0); }
  });
  sock.once('connect', () => {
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
        events.push(msg);
        if (msg.app === 'lucid-agent') {
          sock.write(JSON.stringify({ v: 1, op: 'task', instruction: 'شوف الشاشة' }) + '\n');
        }
        if (msg.event === 'plan') {
          sock.write(JSON.stringify({ v: 1, op: 'approve', planId: msg.planId }) + '\n');
        }
        if (msg.event === 'result') {
          const handshake = events.find((e) => e.app === 'lucid-agent');
          const plan = events.find((e) => e.event === 'plan');
          const steps = events.filter((e) => e.event === 'step' && e.status === 'done');
          out({
            ok: true,
            pipe: pipePath,
            handshake_caps: handshake ? handshake.caps : [],
            planned: plan ? plan.steps.map((s) => s.kind) : [],
            steps_done: steps.map((s) => s.label_ar + ': ' + (s.summary_ar || '')),
            result: msg.message_ar,
            ms: Date.now() - t0
          });
          sock.destroy();
          child.kill();
          process.exit(0);
        }
      }
    });
    sock.write(JSON.stringify({ v: 1, op: 'state' }) + '\n');
  });
}

setTimeout(() => { out({ ok: false, reason: 'timeout', events: events.map((e) => e.event || e.app), stderr }); child.kill(); process.exit(0); }, 30000);
connect(20);
