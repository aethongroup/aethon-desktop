'use strict';
// Runs the global keyboard hook as a child process and turns its lines into
// events. The hook lives in its own process so a crash in it cannot take the
// agent down, and so the agent can restart it without losing a task.
const path = require('path');
const { spawn } = require('child_process');
const { psArgs } = require('./ps');

const PS_DIR = path.join(__dirname, '..', '..', 'ps');

function start(opts) {
  const o = opts || {};
  const spawnFn = o.spawnFn || spawn;
  const onEvent = o.onEvent || (() => {});
  const scriptPath = path.join(PS_DIR, 'hotkey.ps1');
  let child = null;
  let buf = '';
  let stopped = false;

  try {
    child = spawnFn('powershell.exe', psArgs(scriptPath, Object.assign({ Mode: 'listen' }, o.args || {})), { windowsHide: true });
  } catch (e) {
    onEvent(null, { ok: false, reason: 'hook_spawn_failed', error: String(e && e.message) });
    return { stop() {}, running: false };
  }

  const handleLine = (line) => {
    const t = String(line || '').trim();
    if (!t) return;
    let msg = null;
    try { msg = JSON.parse(t); } catch (e) { return; }
    if (!msg || !msg.event) return;
    if (msg.event === 'hotkey') onEvent(msg.which, msg);
    else onEvent(msg.event, msg);
  };

  if (child.stdout) {
    child.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      let i = buf.indexOf('\n');
      while (i >= 0) {
        handleLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
        i = buf.indexOf('\n');
      }
    });
  }
  if (child.stderr) {
    // A hook that cannot install says why on stderr; the agent reports it
    // instead of pretending the stop chord works.
    child.stderr.on('data', (d) => {
      const text = d.toString('utf8').trim();
      if (text) onEvent('error', { ok: false, reason: 'hook_error', error: text.slice(0, 400) });
    });
  }
  if (child.on) {
    child.on('error', (e) => onEvent('error', { ok: false, reason: 'hook_spawn_failed', error: String(e && e.message) }));
    child.on('exit', (code) => {
      if (!stopped) onEvent('exit', { ok: false, reason: 'hook_exited', code });
    });
  }

  return {
    running: true,
    pid: child.pid,
    stop() {
      stopped = true;
      try { if (child && child.kill) child.kill(); } catch (e) { /* nothing left to stop */ }
    }
  };
}

module.exports = { start };
