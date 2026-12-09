'use strict';
// The stop chord has to work while a game owns the screen. That means a global
// keyboard hook, not a hotkey registered to our own window: a fullscreen game
// has the focus, so anything that needs our window to be active never fires.
//
// This file is the pure half: it turns "ctrl+alt+s" into a virtual-key code and
// a modifier set, and refuses a chord it does not understand instead of
// registering nothing and reporting success.

const VK = {
  backspace: 0x08, tab: 0x09, enter: 0x0D, esc: 0x1B, escape: 0x1B, space: 0x20,
  pageup: 0x21, pagedown: 0x22, end: 0x23, home: 0x24,
  left: 0x25, up: 0x26, right: 0x27, down: 0x28,
  insert: 0x2D, delete: 0x2E,
  '-': 0xBD, '=': 0xBB, '[': 0xDB, ']': 0xDD, ';': 0xBA, "'": 0xDE, ',': 0xBC, '.': 0xBE, '/': 0xBF, '\\': 0xDC, '`': 0xC0
};
for (let c = 65; c <= 90; c++) VK[String.fromCharCode(c).toLowerCase()] = c;
for (let d = 48; d <= 57; d++) VK[String.fromCharCode(d)] = d;
for (let f = 1; f <= 24; f++) VK['f' + f] = 0x6F + f;

const MODS = { ctrl: 'ctrl', control: 'ctrl', alt: 'alt', shift: 'shift', win: 'win', meta: 'win' };

function parseChord(chord) {
  const raw = String(chord || '').trim().toLowerCase();
  if (!raw) return { ok: false, reason: 'empty_chord' };
  const parts = raw.split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, reason: 'empty_chord' };
  const key = parts[parts.length - 1];
  const mods = [];
  for (const p of parts.slice(0, -1)) {
    const m = MODS[p];
    if (!m) return { ok: false, reason: 'unknown_modifier', modifier: p };
    if (mods.indexOf(m) < 0) mods.push(m);
  }
  if (!Object.prototype.hasOwnProperty.call(VK, key)) {
    return { ok: false, reason: 'unknown_key', key };
  }
  if (!mods.length) {
    // A bare key would swallow that key everywhere, including inside the game.
    return { ok: false, reason: 'needs_a_modifier', key };
  }
  const order = ['ctrl', 'alt', 'shift', 'win'].filter((m) => mods.indexOf(m) >= 0);
  return {
    ok: true,
    chord: order.concat([key]).join('+'),
    key,
    vk: VK[key],
    mods: order,
    mods_arg: order.join(',')
  };
}

// What the listener script needs, and nothing more.
function toListenerArgs(stop, summon) {
  const args = { StopVk: stop.vk, StopMods: stop.mods_arg };
  if (summon && summon.ok) {
    args.SummonVk = summon.vk;
    args.SummonMods = summon.mods_arg;
  }
  return args;
}

module.exports = { parseChord, toListenerArgs, VK };
