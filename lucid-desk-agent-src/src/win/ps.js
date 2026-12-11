'use strict';
// One place that talks to Windows. Everything is a PowerShell script that
// prints one JSON object; a script that cannot do its job says so instead of
// failing silently, so the agent can name the step and the reason in Arabic.
const path = require('path');
const { spawn } = require('child_process');

const PS_DIR = path.join(__dirname, '..', '..', 'ps');

function psArgs(scriptPath, args) {
  const out = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
  for (const [k, v] of Object.entries(args || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (v === true) { out.push('-' + k); continue; }
    out.push('-' + k, String(v));
  }
  return out;
}

function parseJson(stdout) {
  const t = String(stdout || '').replace(/^\uFEFF/, '').trim();
  if (!t) return { ok: false, reason: 'no_output' };
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end < start) return { ok: false, reason: 'not_json', raw: t.slice(0, 400) };
  try { return JSON.parse(t.slice(start, end + 1)); }
  catch (e) {
    /* What was compared, both ends: a script that printed one well-formed object and a script whose
       output was cut in half both land here, and the first 400 characters cannot tell them apart. Run
       48699534996 printed a clean {"lang":"ar-SA","ok":true,"lines":[ ... and still failed to parse, so
       the length and the last characters are what says whether the tail arrived. */
    return { ok: false, reason: 'bad_json', raw: t.slice(0, 400), len: t.length, tail: t.slice(-200), parse_error: String((e && e.message) || e) };
  }
}

function run(script, args, opts) {
  const o = opts || {};
  const scriptPath = path.join(PS_DIR, script);
  const timeoutMs = o.timeoutMs || 20000;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('powershell.exe', psArgs(scriptPath, args), { windowsHide: true });
    } catch (e) {
      resolve({ ok: false, reason: 'powershell_missing', error: String(e && e.message) });
      return;
    }
    let stdout = '';
    let stderr = '';
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      finish({ ok: false, reason: 'timeout', timeout_ms: timeoutMs });
    }, timeoutMs);
    if (o.signal) {
      o.signal.addEventListener('abort', () => {
        try { child.kill(); } catch {}
        clearTimeout(timer);
        finish({ ok: false, reason: 'aborted' });
      });
    }
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); finish({ ok: false, reason: 'spawn_failed', error: String(e && e.message) }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const parsed = parseJson(stdout);
      if (code !== 0 && !parsed.ok) {
        finish(Object.assign({ ok: false, exit: code, stderr: stderr.slice(0, 800) }, parsed));
        return;
      }
      finish(parsed);
    });
  });
}

module.exports = { run, psArgs, parseJson, PS_DIR };
