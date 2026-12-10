'use strict';
const EventEmitter = require('events');

const VERSION = '1.0.0';
let seq = 0;
const nid = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

class Island extends EventEmitter {
  constructor(stateFile) {
    super();
    this.stateFile = stateFile;
    this.nowPlaying = null;
    this.calendar = [];
    this.notifications = [];
    this.assistant = { connected: false, name: 'LUCID' };
    // A LUCID agent card (computer control and friends). Its height is not
    // known ahead of time: the footer and the notice are free text and wrap.
    this.agent = null;
    this.timer = { status: 'idle', durationMs: 0, remainingMs: 0, endsAt: null, label: null, phase: null, round: 0 };
    // Pomodoro: focus and break alternate; the fourth focus earns a long break.
    this.pomodoro = { on: false, focusMin: 25, breakMin: 5, longBreakMin: 15, every: 4 };
    this._lastSec = -1;
    this._ticker = setInterval(() => this._tick(), 250);
    if (this._ticker.unref) this._ticker.unref();
  }

  // ---------- now playing ----------
  setNowPlaying(np) {
    const next = np ? {
      title: np.title || '',
      artist: np.artist || '',
      album: np.album || '',
      artUrl: np.artUrl || '',
      playing: !!np.playing,
      positionMs: Math.max(0, np.positionMs | 0),
      durationMs: Math.max(0, np.durationMs | 0),
      source: np.source || '',
      rate: typeof np.rate === 'number' ? np.rate : 1,
      updatedAt: Date.now(),
    } : null;

    const a = this.nowPlaying;
    const same = (!a && !next) || (a && next &&
      a.title === next.title && a.artist === next.artist && a.album === next.album &&
      a.playing === next.playing && a.artUrl === next.artUrl &&
      Math.abs((a.positionMs | 0) - (next.positionMs | 0)) < 1200 &&
      a.durationMs === next.durationMs && a.source === next.source);
    if (same) {
      // Keep the clock honest even when nothing else changed.
      if (a && next) { a.updatedAt = next.updatedAt; a.positionMs = next.positionMs; }
      return false;
    }
    this.nowPlaying = next;
    this.emit('change');
    return true;
  }

  // ---------- agent card ----------
  // Text is kept verbatim and never truncated here. Wrapping is the renderer's
  // job; clipping a footer the agent wrote is worse than a tall card.
  setAgent(a) {
    if (!a) { if (this.agent) { this.agent = null; this.emit('change'); } return true; }
    const str = (v) => (typeof v === 'string' ? v : (v == null ? '' : String(v)));
    // A confirm rides on the same card: the plan stays the plan, the question is
    // its own object, and the card is 'waiting' until an answer comes back.
    const c = a.confirm && typeof a.confirm === 'object' ? a.confirm : null;
    const confirm = c ? {
      requestId: str(c.request_id || c.requestId) || str(a.id) || 'agent',
      title: str(c.title),
      lines: Array.isArray(c.lines) ? c.lines.slice(0, 12).map((x) => str(x)).filter((x) => x) : [],
      irreversible: !!c.irreversible,
      irreversibleText: str(c.irreversible_text || c.irreversibleText),
      answers: Array.isArray(c.answers) ? c.answers.slice(0, 4).map((x) => ({
        key: str(x && x.key),
        decision: str(x && (x.decision != null ? x.decision : x.key)),
        label: str(x && x.label),
      })).filter((x) => x.label) : [],
      defaultDecision: str(c.default_decision != null ? c.default_decision : c.defaultDecision),
      focus: str(c.focus),
      decided: null,
    } : null;
    const next = {
      id: str(a.id) || 'agent',
      title: str(a.title),
      state: confirm ? 'waiting' : (str(a.state) || 'running'),   // running | done | stopped | waiting
      steps: Array.isArray(a.steps) ? a.steps.slice(0, 12).map((st) => ({
        label: str(typeof st === 'string' ? st : st && st.label),
        done: !!(st && st.done),
      })) : [],
      progress: (a.progress && typeof a.progress === 'object') ? {
        value: Math.max(0, Number(a.progress.value) || 0),
        max: Math.max(1, Number(a.progress.max) || 100),
        label: str(a.progress.label),
      } : null,
      footer: str(a.footer),                  // long, wraps, may be hundreds of chars
      notice: str(a.notice),                  // stop-anywhere style notice, wraps
      canStop: a.canStop !== false,
      confirm,
      updatedAt: Date.now(),
    };
    this.agent = next;
    this.emit('change');
    return true;
  }

  decideAgent(decision) {
    if (!this.agent || !this.agent.confirm) return null;
    if (this.agent.confirm.decided) return this.agent.confirm.decided;
    const c = this.agent.confirm;
    const picked = c.answers.find((x) => x.key === decision || x.decision === decision);
    c.decided = picked ? picked.decision : String(decision);
    this.emit('change');
    return c.decided;
  }

  // The countdown now comes from the agent, which owns it. The island renders what
  // the agent reports instead of running a second timer that can drift from it.
  setTimer(t) {
    if (!t) return;
    this.timer = {
      status: t.status || 'idle',
      durationMs: Math.max(0, t.durationMs | 0),
      remainingMs: Math.max(0, t.remainingMs | 0),
      endsAt: t.endsAt || null,
      label: t.label || null,
      phase: t.phase || null,
      round: t.round | 0
    };
    this._lastSec = -1;
    this.emit('change');
  }

  // ---------- timer ----------
  timerAction(action, seconds) {
    const t = this.timer;
    const now = Date.now();
    switch (action) {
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
        // 'stop' and 'reset' are the same thing to a caller: cancel the timer and leave it idle.
        // 'stop' used to fall through to default and return the still-running timer with ok=true,
        // so a shell asking to stop a timer was told it had worked while nothing changed.
        t.status = 'idle'; t.remainingMs = 0; t.durationMs = 0; t.endsAt = null; t.label = null;
        t.phase = null; t.round = 0; this.pomodoro.on = false;
        break;
      case 'pomodoro': {
        // Start the cycle (or resume it) at the focus phase.
        this.pomodoro.on = true;
        t.phase = 'focus';
        if (!t.round) t.round = 1;
        const mins = this.pomodoro.focusMin;
        t.durationMs = mins * 60000;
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
        const delta = (Number(seconds) || 60) * 1000 * (action === 'add' ? 1 : -1);
        if (t.status === 'running') { t.endsAt = Math.max(now + 1000, t.endsAt + delta); t.durationMs = Math.max(1000, t.durationMs + delta); }
        else if (t.status === 'paused') { t.remainingMs = Math.max(1000, t.remainingMs + delta); t.durationMs = Math.max(1000, t.durationMs + delta); }
        else { t.status = 'paused'; t.remainingMs = Math.max(60000, (t.remainingMs || 0) + delta); t.durationMs = t.remainingMs; }
        break;
      }
      default:
        return this.timer;
    }
    this._lastSec = -1;
    this.emit('change');
    return this.timer;
  }

  _tick() {
    const t = this.timer;
    if (t.status === 'running') {
      const left = Math.max(0, t.endsAt - Date.now());
      t.remainingMs = left;
      if (left === 0) {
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
            this.push({ source: 'LUCID', title: long ? 'استراحة طويلة' : 'استراحة', body: `${mins} دقائق`, kind: 'timer' });
          } else {
            t.phase = 'focus';
            t.round += 1;
            const mins = this.pomodoro.focusMin;
            t.durationMs = mins * 60000;
            t.remainingMs = t.durationMs;
            t.endsAt = Date.now() + t.remainingMs;
            t.status = 'running';
            this.push({ source: 'LUCID', title: 'تركيز', body: `${mins} دقيقة · الجولة ${t.round}`, kind: 'timer' });
          }
          this._lastSec = -1;
          this.emit('timer-done');
          this.emit('change');
          return;
        }
        t.status = 'done';
        t.endsAt = null;
        this.emit('timer-done');
        this.push({ source: 'LUCID', title: 'Timer finished', body: t.label || `${Math.round(t.durationMs / 60000)} min timer is up`, kind: 'timer' });
        this.emit('change');
        return;
      }
      const sec = Math.ceil(left / 1000);
      if (sec !== this._lastSec) { this._lastSec = sec; this.emit('tick'); }
    }
  }

  // ---------- notifications ----------
  push(n) {
    const item = { id: nid(), source: n.source || 'LUCID', title: n.title || '', body: n.body || '', kind: n.kind || 'push', ts: Date.now() };
    this.notifications.unshift(item);
    if (this.notifications.length > 30) this.notifications.length = 30;
    this.emit('notification', item);
    this.emit('change');
    return item;
  }
  dismiss(id) {
    const before = this.notifications.length;
    this.notifications = this.notifications.filter((n) => n.id !== id);
    if (this.notifications.length !== before) this.emit('change');
    return before !== this.notifications.length;
  }
  dismissAll() { this.notifications = []; this.emit('change'); }

  setCalendar(events) {
    this.calendar = (events || []).slice(0, 8);
    this.emit('change');
  }

  // ---------- wire ----------
  snapshot() {
    const t = this.timer;
    return {
      v: 1,
      app: 'lucid-island',
      version: VERSION,
      nowPlaying: this.nowPlaying ? { ...this.nowPlaying } : null,
      timer: {
        status: t.status,
        remainingMs: Math.max(0, Math.round(t.status === 'running' ? t.endsAt - Date.now() : t.remainingMs)),
        durationMs: t.durationMs,
        label: t.label,
        phase: t.phase,
        round: t.round,
      },
      notifications: this.notifications.map((n) => ({ ...n })),
      calendar: this.calendar.map((c) => ({ ...c })),
      assistant: { ...this.assistant },
      pomodoro: { ...this.pomodoro },
      agent: this.agent ? { ...this.agent, steps: this.agent.steps.map((x) => ({ ...x })) } : null,
    };
  }
}

module.exports = Island;
