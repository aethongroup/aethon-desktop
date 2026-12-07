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

/* Every check below reads the file with its comments stripped.
   A source-pattern check that reads the comments too can be satisfied by prose: this file's own
   compositor-ceiling check matched the paragraph explaining that the ceiling had just been removed,
   and passed on a file that still had it. A comment is not behaviour, and a gate that accepts one is
   feeding itself a friendlier input than production sends (FORGE, 2026-12-07: their stub set the
   paint signal to true where the page sets 1, so the overlay never hid and the gate passed). */
const strip = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:\\"'`])\/\/[^\n]*/g, '$1');
const CODE = strip(OPEN);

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
  assert(!/PerformanceObserver/.test(CODE),
    'lucid-open.js observes paint entries - a renderer paint is not a frame on the screen');
  assert(!/lucid:firstpaint/.test(CODE),
    'lucid-open.js still listens for lucid:firstpaint, a name any paint signal can satisfy');
  const calls = (CODE.match(/appPainted\(\)/g) || []).length;
  assert(calls === 1, `appPainted() is called from ${calls} place(s) besides its definition`);
  assert(/setTimeout\(appPainted, HOLD_MS\)/.test(CODE),
    'the announcement does not schedule the hide itself - it is back to waiting on a frame that may never come');
  return 'the announcement schedules it, on a timer';
});

check('the hide waits for the app to say it is built', () => {
  assert(/data-lucid-ready/.test(CODE), 'lucid-open.js does not wait for data-lucid-ready');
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

check('the page reports itself up, by all three of its channels', () => {
  /* The build-time guard. REDLINE's web page had no dispatch at all and its mark sat out the 8s
     backstop on every visit; no test caught it because the test handed the overlay a report itself.
     A runtime test cannot tell which channel carried the report when two of the three still work, so
     the page's own source is checked here: the app's up instant, the attribute, and the event. */
  const ready = APP.slice(APP.indexOf('function markReady()'));
  const body = ready.slice(0, ready.indexOf('\n}'));
  assert(/window\.__lucidAppUp\s*=/.test(body), 'markReady does not stamp the app up instant - the gate reads that number');
  assert(/setAttribute\('data-lucid-ready',\s*'1'\)/.test(body), 'markReady does not set data-lucid-ready - the attribute poll has nothing to read');
  assert(/dispatchEvent\(new Event\('lucid:ready'\)\)/.test(body), 'markReady does not dispatch lucid:ready - the listener would wait for a frame that may never come');
  assert(/requestAnimationFrame\(function \(\) \{\s*requestAnimationFrame/.test(ready),
    'markReady no longer waits two frames, so it can report an app that has not been laid out');
  return 'appup + attribute + event, two frames after the first render';
});

check('the hide is driven by the app\'s own announcement, not a second test', () => {
  /* 1.9.29 on the emulator: the app announced itself at 2838ms and the mark sat until the 8s backstop,
     because the hide listened to a separate box test that never passed. One fact, one signal. */
  assert(/addEventListener\('lucid:ready'/.test(CODE), 'the overlay does not listen for the app announcement');
  assert(/data-lucid-ready'\) === '1'/.test(CODE), 'the overlay does not read the announcement attribute either');
  assert(!/chromeShown|boxVisible/.test(CODE),
    'a second, independent "is the app up" test is back in the overlay - that is the test that never passed');
  /* 1.9.32 on the emulator: evt=1760 (on time), frames=3 (the watch had already stopped), ticks=71
     (the timer ran the whole time). The hide waited on a frame that was never delivered. So the
     settle is a timer and nothing about the hide may depend on a frame count. */
  const ms = CODE.match(/HOLD_MS = (\d+)/);
  assert(ms && Number(ms[1]) >= 100, 'the settle after the announcement spans less than 100ms');
  assert(/setTimeout\(appPainted, HOLD_MS\)/.test(CODE), 'the hide is not scheduled by the announcement');
  assert(!/HOLD_FRAMES/.test(CODE), 'a frame-count gate is back in the hide path - rAF is not serviced while the WebView is not drawing');
  const poll = CODE.slice(CODE.indexOf('diagTimer = setInterval'), CODE.indexOf('countFrames'));
  assert(/data-lucid-ready'?\)? === '1'/.test(poll) || /getAttribute\('data-lucid-ready'\) === '1'/.test(poll),
    'the interval does not read the attribute - a missed event would then have no second path');
  assert(/announced\(\)/.test(poll), 'the interval does not act on the attribute it reads');
  return `timer settle ${ms[1]}ms, attribute polled by the interval that runs without frames`;
});

check('the mark stays until the app paints, and the backstop is the only timer', () => {
  /* The rule from 2026-12-07, for every program: the mark stays until the app has painted. A 3.5 s
     cold launch keeps its mark for 3.5 s - the mark is what tells the person the app is coming, and a
     blank fill tells them it is broken. What is bounded is the motion (freeze at 2.5 s), the flash on a
     fast launch (floor 0.65 s), and a page that never paints at all (8 s backstop). */
  const freeze = CODE.match(/FREEZE = ([\d.]+)/);
  const floor = CODE.match(/FLOOR = ([\d.]+)/);
  const backstop = CODE.match(/BACKSTOP = ([\d.]+)/);
  assert(freeze && Number(freeze[1]) === 2.5, 'the freeze point changed - the mark must settle, not keep moving');
  assert(floor && Number(floor[1]) >= 0.6 && Number(floor[1]) <= 0.7, 'the floor is outside 600-700ms');
  assert(backstop && Number(backstop[1]) === 8, 'the backstop is not 8s');
  assert(/setTimeout\(function \(\) \{ fadeNow\('backstop'\); \}, BACKSTOP \* 1000\)/.test(CODE),
    'the backstop is not wired to the fade, or it does not name itself when it fires');
  /* The name, not the shorthand: `animation:ae-splash-ceiling` misses
     `root.style.animation = 'ae-splash-ceiling ...'`, which is how it was actually applied. */
  assert(!/ae-splash-ceiling/.test(CODE),
    'the element still carries a compositor ceiling animation - it uncovers the screen whether or not the app is up');
  assert(/if \(t >= DUR\) \{ raf = 0; return; \}/.test(CODE),
    'the motion does not freeze and hold - a mark still moving at four seconds looks stuck');
  return `freeze ${freeze[1]}s, floor ${floor[1]}s, backstop ${backstop[1]}s`;
});

check('the hide line says which trigger fired, and what the overlay saw', () => {
  /* Three builds in a row hid at start + 8000 on the device and no run said why. This line is the
     difference between reading the device and inferring it: it names the trigger and reports the
     event time, the attribute at init and at hide, and both the frame count and the timer count. */
  assert(/function fadeNow\(via\)/.test(CODE), 'fadeNow does not take the trigger that called it');
  assert(/fadeNow\('appup'\)/.test(CODE), 'the app-report path does not name itself');
  assert(/fadeNow\('backstop'\)/.test(CODE), 'the backstop does not name itself');
  assert(/hidewhy = why/.test(CODE), 'the hide line is not written onto window.__lucidOverlay for the activity to read');
  for (const key of ['via=', 'evt=', 'init=', 'attr=', 'frames=', 'first=', 'ticks=']) {
    assert(CODE.includes(key), `the hide line does not carry ${key}`);
  }
  assert(/diagTimer = setInterval/.test(CODE) && /diag\.ticks\+\+/.test(CODE),
    'there is no timer witness next to the frame count - a starved frame loop would look like a broken attribute');
  return 'via/evt/init/attr/frames/first/ticks';
});

check('the overlay reports its own clock in the gate format', () => {
  assert(/console\.log\('overlay ' \+ what \+ ' nav='/.test(CODE),
    'no overlay start/hide line: the gate cannot check the ceiling at a 1.2s-per-frame capture rate');
  assert(/clockMark\('start'\)/.test(CODE), 'the start line is not emitted where the overlay is created');
  const fade = CODE.slice(CODE.indexOf('function fadeNow(via)'), CODE.indexOf('function finish()'));
  assert(/clockMark\('hide'/.test(fade), 'the hide line is not emitted when the overlay starts to hide');
  return 'overlay start nav= / overlay hide nav=';
});

check('the hide line is the instant the cover goes, and a fast launch is not flashed away', () => {
  const fade = CODE.slice(CODE.indexOf('function fadeNow(via)'), CODE.indexOf('function finish()'));
  /* The gate reads hide - start as the mark's life and hide - paint as how long it lingered. Both are
     only true if the line carries the instant the fade actually started. A stale instant (the old
     ceiling path reported one) made a late hide read as punctual. */
  assert(/clockMark\('hide', now\)/.test(fade), 'the hide line does not carry the instant the fade starts');
  assert(!/clockMark\('hide', ceilingAt\)/.test(fade), 'the hide line reports a stored instant, not the fade');
  /* The floor: defer the fade to 0.65s rather than skip it, so a 200ms launch still shows one screen. */
  assert(/now - t0 < FLOOR \* 1000/.test(fade), 'no floor: a fast paint would flash the mark away');
  assert(/setTimeout\(function \(\) \{ fadeNow\(via\); \}, Math\.ceil\(FLOOR \* 1000 - \(now - t0\)\)\)/.test(fade),
    'the floor defers nothing - the fade is not re-armed for the floor');
  return 'hide at the fade instant, floor deferred not skipped';
});

check('the first frame can only draw the embedded mark', () => {
  /* PRISM's bug, which cost a night: the call site handed play() a mark path, play() preferred the
     passed mark over the embedded one, and every fix to the embedded mark was dead code - the
     overlay fetched and decoded the file again on each launch. Both halves are checked here,
     because fixing either one alone leaves the other free to regress. */
  assert(!/\bo\.mark\b/.test(CODE), 'play() takes an option that can replace the embedded mark');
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

check('the stylesheets stay render-blocking', () => {
  const index = readFileSync('lucid-web/index.html', 'utf8');
  assert(/<link rel="stylesheet" href="styles.css/.test(index),
    'styles.css is no longer render-blocking - it was measured and reverted, see the note in index.html');
  return 'render-blocking, as measured';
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
