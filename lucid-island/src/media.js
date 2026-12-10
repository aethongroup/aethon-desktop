'use strict';
// Now-playing source.
//
// win32: one long-lived PowerShell child that talks to the Windows Global
// System Media Transport Controls (the same session Windows shows in its own
// media flyout), so the island reads and drives whatever is actually playing.
// other platforms: a simulator with the same interface, used for testing the
// island itself (and for the LUCID shell on Linux).

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ART_CACHE = new Map();

function artToDataUri(file) {
  try {
    const st = fs.statSync(file);
    const key = `${file}:${st.size}:${st.mtimeMs}`;
    if (ART_CACHE.has(key)) return ART_CACHE.get(key);
    const b64 = fs.readFileSync(file).toString('base64');
    const uri = `data:image/png;base64,${b64}`;
    ART_CACHE.clear();
    ART_CACHE.set(key, uri);
    return uri;
  } catch (_) { return ''; }
}

class WindowsMedia {
  constructor({ onChange, onVolume }) {
    this.onChange = onChange;
    this.onVolume = onVolume || (() => {});
    this.child = null;
    this.stopped = false;
    this.restarts = 0;
  }

  script() {
    // In a packaged app the script sits beside the app; in development it is in resources/.
    const candidates = [
      path.join(__dirname, '..', 'resources', 'media-smtc.ps1'),
      path.join(process.resourcesPath || '', 'resources', 'media-smtc.ps1'),
      path.join(process.resourcesPath || '', 'media-smtc.ps1'),
    ];
    return candidates.find((p) => { try { return fs.existsSync(p); } catch (_) { return false; } }) || candidates[0];
  }

  start() {
    const file = this.script();
    const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file];
    this.child = spawn('powershell.exe', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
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
        try { msg = JSON.parse(line); } catch (_) { continue; }
        if (msg.type === 'volume') {
          const v = msg.data || {};
          if (typeof v.level === 'number') this.onVolume({ level: v.level, muted: !!v.muted });
          return;
        }
        if (msg.type === 'media') {
          if (msg.data === null) { this.onChange(null); return; }
          const d = msg.data || {};
          this.onChange({
            title: d.title || '',
            artist: d.artist || '',
            album: d.album || '',
            playing: !!d.playing,
            positionMs: d.positionMs | 0,
            durationMs: d.durationMs | 0,
            source: d.source || 'Windows',
            artUrl: d.artPath ? artToDataUri(d.artPath) : '',
          });
        }
      }
    });
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (d) => { if (process.env.LUCID_ISLAND_DEBUG) console.error('[media]', String(d).trim()); });
    this.child.on('exit', () => {
      if (this.stopped || this.restarts > 20) return;
      this.restarts += 1;
      setTimeout(() => { if (!this.stopped) this.start(); }, Math.min(30000, 1000 * this.restarts));
    });
  }

  command(action, extra) {
    return new Promise((resolve) => {
      if (!this.child || !this.child.stdin.writable) return resolve({ ok: false, error: 'bridge_not_running' });
      const payload = Object.assign({}, extra || {}, { action });
      try { this.child.stdin.write(JSON.stringify(payload) + '\n'); } catch (e) { return resolve({ ok: false, error: String(e.message) }); }
      resolve({ ok: true });
    });
  }

  stop() {
    this.stopped = true;
    try { this.child && this.child.kill(); } catch (_) {}
  }
}

class MockMedia {
  constructor({ onChange, onVolume }) {
    this.onChange = onChange;
    this.onVolume = onVolume || (() => {});
    this.level = 0.5;
    this.muted = false;
    this.tracks = [
      { title: 'Blue Hours', artist: 'Tide Club', album: 'Windows Down', durationMs: 214000 },
      { title: 'ليلة هادية', artist: 'نور', album: 'أغاني المدينة', durationMs: 187000 },
      { title: 'Paper Lanterns', artist: 'Mira Vance', album: 'Slow Light', durationMs: 243000 },
    ];
    this.i = 0;
    this.playing = true;
    this.pos = 48000;
    this.timer = null;
  }

  art(track) {
    const hue = [212, 292, 28][this.tracks.indexOf(track)] || 260;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,58%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},65%,26%)"/></linearGradient></defs><rect width="128" height="128" fill="url(#g)"/><circle cx="64" cy="64" r="30" fill="rgba(255,255,255,0.16)"/><circle cx="64" cy="64" r="12" fill="rgba(255,255,255,0.55)"/></svg>`;
    return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  }

  emit() {
    const t = this.tracks[this.i];
    this.onChange({
      title: t.title, artist: t.artist, album: t.album,
      playing: this.playing, positionMs: this.pos, durationMs: t.durationMs,
      source: 'LUCID Player', artUrl: this.art(t),
    });
  }

  start() {
    this.emit();
    this.timer = setInterval(() => {
      if (this.playing) {
        this.pos += 1000;
        const t = this.tracks[this.i];
        if (this.pos >= t.durationMs) { this.i = (this.i + 1) % this.tracks.length; this.pos = 0; }
      }
      this.emit();
    }, 1000);
    if (this.timer.unref) this.timer.unref();
  }

  command(action, extra) {
    const t = this.tracks[this.i];
    if (action && typeof action === 'object') { extra = action; action = action.action; }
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
    else if (action === 'seek' && typeof action === 'object') { /* noop */ }
    else if (action && typeof action === 'object' && action.action === 'seek') { this.pos = action.positionMs | 0; }
    else if (action === 'seek') { /* handled below */ }
    if (action && typeof action === 'object') {
      if (action.action === 'seek') this.pos = Math.max(0, Math.min(t.durationMs, action.positionMs | 0));
      if (action.action === 'play') this.playing = true;
      if (action.action === 'pause') this.playing = false;
    }
    this.emit();
    return Promise.resolve({ ok: true });
  }

  stop() { if (this.timer) clearInterval(this.timer); }
}

function createMedia(opts) {
  if (opts.mock || process.platform !== 'win32') return new MockMedia(opts);
  return new WindowsMedia(opts);
}

module.exports = createMedia;
module.exports.WindowsMedia = WindowsMedia;
module.exports.MockMedia = MockMedia;
