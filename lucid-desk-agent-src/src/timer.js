'use strict';
// The island's countdown, owned by the one agent. A shell that sets a timer over
// the pipe and a strip that renders one then cannot drift apart: there is a
// single timer state and both read it.
//
// Actions: start, stop, reset, pause, resume, pomodoro, pomodoro-off, add, sub.
// 'stop' used to be missing here and fell through to the unknown-action path, so
// a shell asking to stop a timer was told it had worked while the countdown kept
// running. 'stop' and 'reset' both cancel now.

const ACTIONS = ['start', 'stop', 'reset', 'pause', 'resume', 'pomodoro', 'pomodoro-off', 'add', 'sub'];

function idle() {
  return { status: 'idle', durationMs: 0, remainingMs: 0, endsAt: null, label: null, phase: null, round: 0 };
}

class Timer {
  constructor(opts) {
    const o = opts || {};
    this.onChange = o.onChange || (() => {});
    this.onDone = o.onDone || (() => {});
    this.onNotify = o.onNotify || (() => {});
    this.timer = idle();
    this.pomodoro = { on: false, focusMin: 25, breakMin: 5, longBreakMin: 15, every: 4 };
    this._lastSec = -1;
    this._ticker = setInterval(() => this.tick(), 250);
    if (this._ticker.unref) this._ticker.unref();
  }

  snapshot() {
    const t = this.timer;
    if (t.status === 'running' && t.endsAt) t.remainingMs = Math.max(0, t.endsAt - Date.now());
    return Object.assign({}, t);
  }

  // Returns { accepted, action, timer } or, for an action this timer does not
  // have, { accepted:false, error:'unknown_timer_action', action, timer }. The
  // second shape is the point: an unknown action answers instead of going quiet.
  action(name, seconds) {
    const t = this.timer;
    const now = Date.now();
    if (ACTIONS.indexOf(name) < 0) {
      return { accepted: false, error: 'unknown_timer_action', action: name, timer: this.snapshot() };
    }
    switch (name) {
      case 'start': {
        const secs = Number(seconds) > 0 ? Number(seconds) : (t.remainingMs > 0 ? Math.round(t.remainingMs / 1000) : 300);
        t.durationMs = t.durationMs > 0 && t.remainingMs > 0 ? t.durationMs : secs * 1000;
        t.remainingMs = secs * 1000;
        t.endsAt = now + t.remainingMs;
        t.status = 'running';
        break;
      }
      case 'pause':
        if (t.status === 'running') { t.remainingMs = Math.max(0, t.endsAt - now); t.endsAt = null; t.status = 'paused'; }
        break;
      case 'resume':
        if (t.status === 'paused' || t.status === 'done') { t.endsAt = now + (t.remainingMs || t.durationMs); t.status = 'running'; }
        break;
      case 'reset':
      case 'stop':
        t.status = 'idle'; t.remainingMs = 0; t.durationMs = 0; t.endsAt = null; t.label = null;
        t.phase = null; t.round = 0; this.pomodoro.on = false;
        break;
      case 'pomodoro': {
        this.pomodoro.on = true;
        t.phase = 'focus';
        if (!t.round) t.round = 1;
        t.durationMs = this.pomodoro.focusMin * 60000;
        t.remainingMs = t.durationMs;
        t.endsAt = now + t.remainingMs;
        t.status = 'running';
        t.label = null;
        break;
      }
      case 'pomodoro-off':
        this.pomodoro.on = false;
        t.phase = null;
        t.status = 'idle'; t.remainingMs = 0; t.durationMs = 0; t.endsAt = null;
        break;
      case 'add':
      case 'sub': {
        const delta = (Number(seconds) || 60) * 1000 * (name === 'add' ? 1 : -1);
        if (t.status === 'running') { t.endsAt = Math.max(now + 1000, t.endsAt + delta); t.durationMs = Math.max(1000, t.durationMs + delta); }
        else if (t.status === 'paused') { t.remainingMs = Math.max(1000, t.remainingMs + delta); t.durationMs = Math.max(1000, t.durationMs + delta); }
        else { t.status = 'paused'; t.remainingMs = Math.max(60000, (t.remainingMs || 0) + delta); t.durationMs = t.remainingMs; }
        break;
      }
      default:
        break;
    }
    this._lastSec = -1;
    const snap = this.snapshot();
    this.onChange(snap);
    return { accepted: true, action: name, timer: snap };
  }

  tick() {
    const t = this.timer;
    if (t.status !== 'running') return;
    const left = Math.max(0, t.endsAt - Date.now());
    t.remainingMs = left;
    if (left > 0) {
      const sec = Math.ceil(left / 1000);
      if (sec !== this._lastSec) { this._lastSec = sec; this.onChange(this.snapshot()); }
      return;
    }
    if (this.pomodoro.on && t.phase) {
      const wasFocus = t.phase === 'focus';
      if (wasFocus) {
        const long = t.round % this.pomodoro.every === 0;
        t.phase = 'break';
        const mins = long ? this.pomodoro.longBreakMin : this.pomodoro.breakMin;
        t.durationMs = mins * 60000;
        t.remainingMs = t.durationMs;
        t.endsAt = Date.now() + t.remainingMs;
        t.status = 'running';
        this.onNotify({ source: 'LUCID', title: long ? 'استراحة طويلة' : 'استراحة', body: `${mins} دقائق`, kind: 'timer' });
      } else {
        t.phase = 'focus';
        t.round += 1;
        const mins = this.pomodoro.focusMin;
        t.durationMs = mins * 60000;
        t.remainingMs = t.durationMs;
        t.endsAt = Date.now() + t.remainingMs;
        t.status = 'running';
        this.onNotify({ source: 'LUCID', title: 'تركيز', body: `${mins} دقيقة · الجولة ${t.round}`, kind: 'timer' });
      }
      this._lastSec = -1;
      this.onDone(this.snapshot());
      this.onChange(this.snapshot());
      return;
    }
    t.status = 'done';
    t.endsAt = null;
    this.onDone(this.snapshot());
    this.onNotify({ source: 'LUCID', title: 'Timer finished', body: t.label || `${Math.round(t.durationMs / 60000)} min timer is up`, kind: 'timer' });
    this.onChange(this.snapshot());
  }

  stopTicking() { if (this._ticker) clearInterval(this._ticker); }
}

module.exports = { Timer, ACTIONS, idle };
