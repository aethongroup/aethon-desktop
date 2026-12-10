'use strict';
// Opening things the way a person does: Start-Process / ShellExecute, so the
// file opens in whatever app he actually uses for it.
const ps = require('./ps');

async function launch(app, opts) {
  const o = opts || {};
  const r = await ps.run('apps.ps1', { Mode: 'launch', Name: app }, { timeoutMs: 20000, signal: o.signal });
  return r.ok ? { ok: true, pid: r.pid, title: r.title || '' } : { ok: false, reason: r.reason || 'launch_failed', detail: r };
}

async function open(target, opts) {
  const o = opts || {};
  const r = await ps.run('apps.ps1', { Mode: 'open', Path: target }, { timeoutMs: 20000, signal: o.signal });
  return r.ok ? { ok: true, pid: r.pid } : { ok: false, reason: r.reason || 'open_failed', detail: r };
}

async function openUrl(url, opts) {
  const o = opts || {};
  const r = await ps.run('apps.ps1', { Mode: 'url', Path: url }, { timeoutMs: 25000, signal: o.signal });
  return r.ok ? { ok: true, handle: r.handle, title: r.title || '', process: r.process || '' } : { ok: false, reason: r.reason || 'open_url_failed', detail: r };
}

async function foreground() {
  const r = await ps.run('apps.ps1', { Mode: 'foreground' }, { timeoutMs: 8000 });
  return r.ok ? { ok: true, title: r.title || '', pid: r.pid, handle: r.handle } : { ok: false, reason: r.reason || 'foreground_failed' };
}

module.exports = { launch, open, openUrl, foreground };
