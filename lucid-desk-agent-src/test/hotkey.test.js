'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { parseChord, toListenerArgs } = require('../src/hotkey');
const winHotkey = require('../src/win/hotkey');
const { startHotkeys } = require('../src/index');

test('a chord becomes a virtual key and a modifier set', () => {
  const c = parseChord('ctrl+alt+s');
  assert.strictEqual(c.ok, true);
  assert.strictEqual(c.vk, 0x53);
  assert.deepStrictEqual(c.mods, ['ctrl', 'alt']);
  assert.strictEqual(c.chord, 'ctrl+alt+s');
  assert.strictEqual(c.mods_arg, 'ctrl,alt');
  const shifted = parseChord('Shift+Alt+S');
  assert.strictEqual(shifted.chord, 'alt+shift+s', 'order is normalized so the card and the hook agree');
});

test('a chord that cannot work is refused, not registered as nothing', () => {
  assert.strictEqual(parseChord('s').reason, 'needs_a_modifier');
  assert.strictEqual(parseChord('ctrl+nosuchkey').reason, 'unknown_key');
  assert.strictEqual(parseChord('hyper+s').reason, 'unknown_modifier');
  assert.strictEqual(parseChord('').reason, 'empty_chord');
  assert.strictEqual(parseChord('ctrl+').reason, 'unknown_key');
});

test('the listener gets exactly the numbers it needs', () => {
  const stop = parseChord('ctrl+alt+s');
  const summon = parseChord('ctrl+alt+l');
  assert.deepStrictEqual(toListenerArgs(stop, summon), { StopVk: 0x53, StopMods: 'ctrl,alt', SummonVk: 0x4C, SummonMods: 'ctrl,alt' });
  assert.deepStrictEqual(toListenerArgs(stop, { ok: false }), { StopVk: 0x53, StopMods: 'ctrl,alt' });
});

function fakeSpawn() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.pid = 4242;
  child.killed = false;
  child.kill = () => { child.killed = true; };
  return child;
}

test('the hook process is turned into events, even when a line arrives in pieces', () => {
  const child = fakeSpawn();
  const seen = [];
  const h = winHotkey.start({ spawnFn: () => child, args: { StopVk: 0x53, StopMods: 'ctrl,alt' }, onEvent: (which) => seen.push(which) });
  child.stdout.emit('data', Buffer.from('{"event":"ready","ok":true}\n'));
  child.stdout.emit('data', Buffer.from('{"event":"hotk'));
  child.stdout.emit('data', Buffer.from('ey","which":"stop"}\n'));
  assert.deepStrictEqual(seen, ['ready', 'stop']);
  assert.strictEqual(h.running, true);
  h.stop();
  assert.strictEqual(child.killed, true);
});

test('a hook that dies is reported, and one we stopped is not', () => {
  const child = fakeSpawn();
  const seen = [];
  const h = winHotkey.start({ spawnFn: () => child, onEvent: (which, msg) => seen.push(which + ':' + ((msg && msg.reason) || '')) });
  child.emit('exit', 1);
  assert.deepStrictEqual(seen, ['exit:hook_exited']);
  const child2 = fakeSpawn();
  const seen2 = [];
  const h2 = winHotkey.start({ spawnFn: () => child2, onEvent: (which) => seen2.push(which) });
  h2.stop();
  child2.emit('exit', 0);
  assert.deepStrictEqual(seen2, [], 'stopping it ourselves is not a failure');
});

test('a bad stop chord is reported instead of leaving the stop unbound', () => {
  const events = [];
  let started = false;
  const r = startHotkeys({
    agent: { handle: () => {} },
    broadcast: (e) => events.push(e),
    startListener: () => { started = true; return { running: true, stop() {} }; },
    stopChord: 'just-s'
  });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'stop_chord_invalid');
  assert.strictEqual(started, false, 'nothing was started with a chord that cannot work');
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].ok, false);
});

test('the stop chord stops the agent from anywhere, and confirms it audibly', async () => {
  const handled = [];
  const events = [];
  let fire = null;
  const r = startHotkeys({
    agent: { handle: (m) => handled.push(m) },
    broadcast: (e) => events.push(e),
    startListener: (opts) => { fire = opts.onEvent; return { running: true, stop() {} }; },
    stopChord: 'ctrl+alt+s',
    summonChord: 'ctrl+alt+l'
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.stop, 'ctrl+alt+s');
  assert.strictEqual(r.summon, 'ctrl+alt+l');

  fire('ready', { ok: true });
  assert.strictEqual(events.pop().ok, true);

  fire('stop', {});
  assert.deepStrictEqual(handled[0], { op: 'stop' }, 'the same stop the card uses, from the keyboard');

  fire('summon', {});
  assert.deepStrictEqual(handled[1], { op: 'state' });

  fire('error', { reason: 'hook_install_failed', error: 5 });
  const last = events.pop();
  assert.strictEqual(last.ok, false);
  assert.strictEqual(last.reason, 'hook_install_failed');
});
