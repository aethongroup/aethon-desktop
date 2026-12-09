'use strict';
const fs = require('fs');

const DEFAULTS = {
  visible: true,
  theme: 'dark',              // dark | light | system
  language: 'ar',             // ar (default) | en | auto
  size: 'm',                  // s | m | l
  monitor: 'primary',         // primary | <display id>
  peekDelayMs: 260,
  expandOnHover: false,
  showClock: true,
  clock24: true,
  showSeconds: false,
  accent: 'purple',
  calendarUrl: '',
  lucidUrl: 'https://lucid-aethon.pages.dev',
  askUrl: '',                 // optional endpoint that accepts {q}
  notifications: true,
  notifyDurationMs: 5200,
  soundOnTimerEnd: true,
  timerPresets: [5, 10, 25, 50],
  reduceMotion: false,
  dockUnder: false,           // sit just below a notch instead of at the very top
  offsetX: 0,
  offsetY: 6,
  mascot: true,
  shelfEnabled: true,
  shelfMax: 6,
  showLyrics: true,
  pomodoro: true,
  mediaSource: 'system',
};

class Settings {
  constructor(file) {
    this.file = file;
    this.data = { ...DEFAULTS };
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.data = { ...DEFAULTS, ...raw };
    } catch (_) {}
  }
  all() { return { ...this.data }; }
  get(k) { return this.data[k]; }
  set(k, v) {
    this.data[k] = v;
    try { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); } catch (_) {}
    return this.data[k];
  }
  static get defaults() { return { ...DEFAULTS }; }
}

module.exports = Settings;
