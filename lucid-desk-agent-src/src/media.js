'use strict';
// Now-playing and transport, owned by the one agent so the strip and the desk
// card drive the same session.
//
// win32: one long-lived PowerShell child talking to the Windows Global System
// Media Transport Controls - the same session Windows shows in its own media
// flyout. other platforms: a simulator with the same interface, so the pipe can
// be exercised anywhere.
//
// The child is started on the first media op, not at boot: a bridge that is
// never asked for should never be a process the runner has to wait on.

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ART_CACHE = new Map();

function artToDataUri(file) {
  try {
    const st = fs.statSync(file);
    const key = `${file}:${st.size}:${st.mtimeMs}`;
    if (ART_CACHE.has(key)) return ART_CACHE.get(key);
    const b64 = fs.readFileSync(file).toString('base64');
    const uri = 'data:image/png;base64,' + b64;
    ART_CACHE.clear();
    ART_CACHE.set(key, uri);
    return uri;
  } catch { return ''; }
}

class WindowsMedia {
  constructor(opts) {
    const o = opts || {};
    this.onChange = o.onChange || (() => {});
    this.onVolume = o.onVolume || (() => {});
    this.child = null;
    this.stopped = false;
    this.restarts = 0;
    this.started = false;
  }

  script() {
    // resources/media-smtc.ps1 beside the agent directory when the shell copies
    // this agent into resources/agent, then the agent's own directory.
    const candidates = [
      path.join(__dirname, '..', '..', 'media-smtc.ps1'),
      path.join(__dirname, '..', 'media-smtc.ps1'),
      path.join(process.cwd(), 'media-smtc.ps1'),
      path.join(process.cwd(), 'resources', 'media-smtc.ps1')
    ];
    return candidates.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || candidates[0];
  }

  start() {
    if (this.started || this.stopped) return;
    this.started = true;
    const file = this.script();
    const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file];
    this.child = spawn('powershell.exe', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    // A child that cannot start must not take the agent with it: without this
    // listener an ENOENT on spawn is an uncaught error in the main process.
    this.child.on('error', (e) => { this.started = false; if (process.env.LUCID_AGENT_DEBUG) console.error('[media] spawn failed:', e && e.message); });
    let buf = '';
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.type === 'volume') {
          const v = msg.data || {};
          if (typeof v.level === 'number') this.onVolume({ level: v.level, muted: !!v.muted });
          continue;
        }
        if (msg.type === 'media') {
          if (msg.data === null) { this.onChange(null); continue; }
          const d = msg.data || {};
          this.onChange({
            title: d.title || '', artist: d.artist || '', album: d.album || '',
            playing: !!d.playing, positionMs: d.positionMs | 0, durationMs: d.durationMs | 0,
            source: d.source || 'Windows', artUrl: d.artPath ? artToDataUri(d.artPath) : ''
          });
        }
      }
    });
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (d) => { if (process.env.LUCID_AGENT_DEBUG) console.error('[media]', String(d).trim()); });
    this.child.on('exit', () => {
      this.started = false;
      if (this.stopped || this.restarts > 20) return;
      this.restarts += 1;
      setTimeout(() => { if (!this.stopped) this.start(); }, Math.min(30000, 1000 * this.restarts));
    });
  }

  command(action, extra) {
    if (!this.started) this.start();
    return new Promise((resolve) => {
      if (!this.child || !this.child.stdin.writable) return resolve({ ok: false, error: 'bridge_not_running' });
      const payload = Object.assign({}, extra || {}, { action });
      try { this.child.stdin.write(JSON.stringify(payload) + '\n'); } catch (e) { return resolve({ ok: false, error: String(e.message) }); }
      resolve({ ok: true });
    });
  }

  stop() {
    this.stopped = true;
    try { this.child && this.child.kill(); } catch { }
  }
}

class MockMedia {
  constructor(opts) {
    const o = opts || {};
    this.onChange = o.onChange || (() => {});
    this.onVolume = o.onVolume || (() => {});
    this.level = 0.5;
    this.muted = false;
    this.tracks = [
      { title: 'Blue Hours', artist: 'Tide Club', album: 'Windows Down', durationMs: 214000 },
      { title: 'ليلة هادية', artist: 'نور', album: 'أغاني المدينة', durationMs: 187000 }
    ];
    this.i = 0;
    this.playing = true;
    this.pos = 48000;
  }

  start() { this.emit(); }

  emit() {
    const t = this.tracks[this.i];
    this.onChange({
      title: t.title, artist: t.artist, album: t.album, playing: this.playing,
      positionMs: this.pos, durationMs: t.durationMs, source: 'LUCID Player', artUrl: ''
    });
  }

  command(action, extra) {
    const t = this.tracks[this.i];
    if (action === 'volume') {
      const p = extra || {};
      if (typeof p.level === 'number') { this.level = Math.max(0, Math.min(1, p.level)); this.muted = this.level === 0; }
      if (typeof p.mute === 'boolean') this.muted = p.mute;
      if (p.toggleMute) this.muted = !this.muted;
      if (typeof p.step === 'number') { this.level = Math.max(0, Math.min(1, this.level + p.step)); this.muted = this.level === 0; }
      this.onVolume({ level: this.level, muted: this.muted });
      return Promise.resolve({ ok: true, level: this.level, muted: this.muted });
    }
    if (action === 'play') this.playing = true;
    else if (action === 'pause') this.playing = false;
    else if (action === 'toggle') this.playing = !this.playing;
    else if (action === 'next') { this.i = (this.i + 1) % this.tracks.length; this.pos = 0; this.playing = true; }
    else if (action === 'prev') { this.i = (this.i + this.tracks.length - 1) % this.tracks.length; this.pos = 0; this.playing = true; }
    else if (action === 'seek') this.pos = Math.max(0, Math.min(t.durationMs, Number((extra || {}).positionMs) || 0));
    this.emit();
    return Promise.resolve({ ok: true, playing: this.playing, title: this.tracks[this.i].title });
  }

  stop() { }
}

function createMedia(opts) {
  const o = opts || {};
  if (o.mock || process.platform !== 'win32') return new MockMedia(o);
  return new WindowsMedia(o);
}

module.exports = { createMedia, WindowsMedia, MockMedia };
