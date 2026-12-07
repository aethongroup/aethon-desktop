#!/usr/bin/env node
/*
 * The opening screen may not hide on a signal its own fill can satisfy.
 *
 * Both wrong versions of this rule shipped: a fixed timer (the mark left over a blank page on a
 * slow phone), then a paint signal - first-contentful-paint, then an Element Timing entry on #app.
 * A paint entry is a paint the renderer recorded for a box, and on an Android WebView it can be
 * recorded frames before anything is on the screen; the strip showed the mark leave and four empty
 * frames follow. What is allowed to hide the overlay now is the app saying it is built, plus the
 * app's own chrome surviving several presented frames. The mark's own checks (data URI, assigned
 * where the layer is created, hash of the source) live in tests/open-mark-embedded-regression.mjs.
 *
 * Run: node tests/lucid-open-trigger.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';

const OPEN = readFileSync('lucid-web/lucid-open.js', 'utf8');
const APP = readFileSync('lucid-web/app.js', 'utf8');

const failures = [];
const passed = [];

function check(name, fn) {
  try {
    const detail = fn();
    passed.push(`${name}${detail ? ' - ' + detail : ''}`);
  } catch (e) {
    failures.push(`${name} - ${e.message}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

check('no paint entry can hide the overlay', () => {
  assert(!/PerformanceObserver/.test(OPEN),
    'lucid-open.js observes paint entries - a renderer paint is not a frame on the screen');
  assert(!/lucid:firstpaint/.test(OPEN),
    'lucid-open.js still listens for lucid:firstpaint, a name any paint signal can satisfy');
  const calls = (OPEN.match(/appPainted\(\)/g) || []).length;
  assert(calls === 2, `appPainted() appears ${calls} times (expected the definition and one call)`);
  const watch = OPEN.slice(OPEN.indexOf('function watchShell'), OPEN.indexOf('lucid:ready'));
  assert(/appPainted\(\)/.test(watch), 'appPainted() is not called from the shell watch');
  return 'the shell watch is the only path';
});

check('the hide waits for the app to say it is built', () => {
  assert(/data-lucid-ready/.test(OPEN), 'lucid-open.js does not wait for data-lucid-ready');
  assert(/data-lucid-ready/.test(APP), 'app.js never sets data-lucid-ready');
  const init = APP.slice(APP.indexOf('async function init()'));
  const marker = init.indexOf('markReady();');
  assert(marker > -1, 'markReady() is not called in app.js init()');
  const before = init.slice(0, marker);
  assert(before.includes('renderAll()'), 'the chrome is not rendered before markReady()');
  assert(before.includes('applyTheme()'), 'the language and theme are not applied before markReady()');
  assert(!before.includes('await loadChats()'),
    'markReady() waits for the chat list - the opening screen would hold for the database');
  return 'after the chrome, before the chat list';
});

check('the hide waits for the app chrome over presented frames', () => {
  assert(/function chromeShown\(/.test(OPEN), 'no chrome test in lucid-open.js');
  const frames = OPEN.match(/HOLD_FRAMES = (\d+)/);
  const ms = OPEN.match(/HOLD_MS = (\d+)/);
  assert(frames && Number(frames[1]) >= 4, 'the chrome hold is shorter than 4 frames');
  assert(ms && Number(ms[1]) >= 150, 'the chrome hold spans less than 150ms of frame time');
  return `${frames[1]} frames / ${ms[1]}ms`;
});

check('the ceiling is still there, and is not a timer for the normal case', () => {
  const ceiling = OPEN.match(/CEILING = ([\d.]+)/);
  assert(ceiling && Number(ceiling[1]) === 2.5, 'the 2.5s ceiling changed - it is the backstop, not the rule');
  assert(/setTimeout\(fadeNow, CEILING \* 1000/.test(OPEN), 'the ceiling is not wired to the fade');
  return '2.5s';
});

check('the overlay reports its own clock in the gate format', () => {
  assert(/console\.log\('overlay ' \+ what \+ ' nav='/.test(OPEN),
    'no overlay start/hide line: the gate cannot check the ceiling at a 1.2s-per-frame capture rate');
  assert(/clockMark\('start'\)/.test(OPEN), 'the start line is not emitted where the overlay is created');
  const fade = OPEN.slice(OPEN.indexOf('function fadeNow()'), OPEN.indexOf('function finish()'));
  assert(/clockMark\('hide'/.test(fade), 'the hide line is not emitted when the overlay starts to hide');
  return 'overlay start nav= / overlay hide nav=';
});

check('the hide mark is when the cover really ends, not a late timer', () => {
  const m = OPEN.match(/setTimeout\(fadeNow, CEILING \* 1000 - (\d+)\)/);
  assert(m, 'the backstop timer is not scheduled inside the ceiling');
  assert(Number(m[1]) >= 20 && Number(m[1]) <= 100, `the margin is ${m[1]}ms, which is not a timer-lateness margin`);
  /* The compositor runs the element's own ceiling animation on its own clock; a setTimeout armed for
     the same instant fired 2.4s late at 20x CPU throttle, so the timer cannot be the number the gate
     reads. Measured: opacity left 1 at t0+2310 and reached 0 at t0+2600. */
  assert(/var ceilingAt = t0 \+ \(CEILING - 0\.20\) \* 1000/.test(OPEN),
    'the ceiling instant is not derived from the element being attached');
  const fade = OPEN.slice(OPEN.indexOf('function fadeNow()'), OPEN.indexOf('function finish()'));
  assert(/now >= ceilingAt/.test(fade), 'the fade does not check whether the ceiling already uncovered the screen');
  const guard = fade.slice(fade.indexOf('now >= ceilingAt'), fade.indexOf('clockMark(\'hide\', now)'));
  assert(/clockMark\('hide', ceilingAt\)/.test(guard), 'the ceiling path does not report the ceiling instant');
  assert(!/ae-splash-out/.test(guard),
    'the ceiling path restarts the fade - measured, that painted the mark back over the app 1.9s after it had gone');
  return `${m[1]}ms margin, hide reported at the ceiling instant`;
});

check('the first frame can only draw the embedded mark', () => {
  /* PRISM's bug, which cost a night: the call site handed play() a mark path, play() preferred the
     passed mark over the embedded one, and every fix to the embedded mark was dead code - the
     overlay fetched and decoded the file again on each launch. Both halves are checked here,
     because fixing either one alone leaves the other free to regress. */
  assert(!/\bo\.mark\b/.test(OPEN), 'play() takes an option that can replace the embedded mark');
  const files = readdirSync('lucid-web').filter(f => /\.(html|js)$/.test(f) && f !== 'lucid-open.js');
  const bad = [];
  for (const f of files) {
    const src = readFileSync('lucid-web/' + f, 'utf8');
    const re = /LUCIDOpen\.play\s*\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(src))) {
      const args = m[1].trim();
      if (args && /mark|\.(png|webp|jpg|jpeg|svg|gif)/i.test(args)) bad.push(`${f}: play(${args})`);
    }
  }
  assert(!bad.length, 'a call site hands the overlay a mark file: ' + bad.join('; '));
  return 'no call site passes a mark; the embedded constant is the only source';
});

check('the chrome test checks the stylesheet was applied', () => {
  assert(/getComputedStyle\(app\)\.display !== 'grid'/.test(OPEN),
    'the chrome test does not check that the stylesheet was applied');
  const index = readFileSync('lucid-web/index.html', 'utf8');
  assert(/<link rel="stylesheet" href="styles.css/.test(index),
    'styles.css is no longer render-blocking - it was measured and reverted, see the note in index.html');
  return 'computed display + render-blocking stylesheet, as measured';
});

check('the page policy lets the embedded mark be drawn', () => {
  /* REDLINE's third way: `default-src 'self'` with no img-src meant the data: URI could never render,
     and the mark they saw was a PNG fetched from disk - so a code path that could not run looked
     correct for an hour. Every surface carries its own policy, so every surface is read here: the
     page's meta, the Pages headers file, the Pages worker, and the desktop shell. */
  const surfaces = [
    ['lucid-web/index.html', readFileSync('lucid-web/index.html', 'utf8')],
    ['lucid-web/_headers', readFileSync('lucid-web/_headers', 'utf8')],
    ['lucid-web/_worker.js', readFileSync('lucid-web/_worker.js', 'utf8')],
    ['lucid-desk-src/main.js', readFileSync('lucid-desk-src/main.js', 'utf8')],
    ['lucid-desk-src/preload.js', readFileSync('lucid-desk-src/preload.js', 'utf8')],
  ];
  const seen = [];
  for (const [name, src] of surfaces) {
    const re = /Content-Security-Policy/gi;
    let m;
    while ((m = re.exec(src))) {
      const window = src.slice(m.index, m.index + 400);
      const policy = (window.match(/[^'"`\n]*default-src[^'"`\n]*/) || [''])[0];
      if (!policy) continue;
      seen.push(name);
      const imgSrc = (policy.match(/img-src([^;]*)/) || [null, ''])[1];
      assert(imgSrc.includes('data:'),
        `${name} sets a policy whose img-src does not allow data: - the embedded mark cannot render there`);
    }
  }
  return seen.length ? 'policy present, img-src allows data: (' + seen.join(', ') + ')' : 'no CSP on any surface';
});

check('the opening screen starts on the page, not on an attribute', () => {
  /* The second way: a self-start gated on `data-icon` meant the shared splash silently never ran. */
  const index = readFileSync('lucid-web/index.html', 'utf8');
  assert(/LUCIDOpen\.play\(\)/.test(index), 'index.html does not start the opening screen');
  assert(!/aethon-splash\.js/.test(index),
    'index.html loads the shared splash as well - two overlays on one launch, and the shared one is not LUCID\'s');
  return 'LUCIDOpen.play() in the page, no shared splash loaded';
});

for (const line of passed) console.log('  ok   ' + line);
for (const line of failures) console.log('  FAIL ' + line);
console.log(`\n${passed.length} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
