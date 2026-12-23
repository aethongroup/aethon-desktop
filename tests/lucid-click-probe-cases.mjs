#!/usr/bin/env node
/* THE CLICK LINE THE GATE GREPS, ASSERTED BY ITS OWN WORDS.
 *
 * The device gate's tap confirmation reads "probe=click tag=<tag> id=<id>" out of logcat, and the send half of
 * the gate refuses to guess between the microphone and the send control when the frame cannot tell them apart
 * (run 51226762012, 360 CSS px: two accent-filled circles lit to within 0.05). This is the page side of that
 * contract: the line has to exist, carry the control's id, and be produced for a tap on the button's icon as
 * well as on the button itself, because the send control's content is an <svg>.
 *
 * Run: node tests/lucid-click-probe-cases.mjs
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const probe = require(path.join(here, '..', 'lucid-web', 'click-probe.js'));

let fails = 0;
const check = (name, got, want) => {
  if (got === want) { console.log(`PASS: ${name} -> ${got}`); return; }
  console.log(`FAIL: ${name} -> ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); fails++;
};

/* A minimal element: closest() walks to the nearest ancestor carrying an id, which is how a tap on the send
   button's <svg> reports the button rather than the icon. */
const el = (tag, id, parent) => ({
  tagName: tag.toUpperCase(),
  id: id || '',
  parent: parent || null,
  closest(sel) {
    if (!this.id) return this.parent ? this.parent.closest(sel) : null;
    return this;
  },
});

const button = el('button', 'sendBtn');
const svg = el('svg', '', el('span', '', button));
const plain = el('div', '', null);

check('a tap on the send button names it', probe.format(button), 'probe=click tag=button id=sendBtn');
check('a tap on the send button\'s icon names the button, not the icon', probe.format(svg), 'probe=click tag=button id=sendBtn');
check('a tap on an unnamed element still reports a line', probe.format(plain), 'probe=click tag=div id=-');
check('no element is no line', probe.format(null), '');

/* The exact pattern the gate greps, so a format change cannot pass this test and break the gate. */
const gatePattern = /probe=click tag=[^ ]* id=[^ ]*/;
const line = probe.format(button);
check('the line matches the gate\'s own grep', gatePattern.test(line) ? 'matches' : 'does not match', 'matches');
check('the send control is recognisable in the line', /sendBtn/.test(line) ? 'named' : 'not named', 'named');

/* A TAP THAT IS NOT A CLICK STILL REPORTS, AND A TARGET WITH NO IDENTITY STILL REPORTS.
   Run 51244828357 saw no click line for a tap that demonstrably worked (the composer took focus and the
   composer check passed). Two silent paths could do that: a target that is the document rather than an
   element, and a tap that produces pointer/touch events without a click. Both are asserted here, through the
   real bind() with a fake document. */
const listeners = {};
const logged = [];
const fakeDoc = { addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); } };
const fakeWin = { console: { log: (l) => logged.push(l) }, LucidAndroid: {} };
const bound = probe.bind(fakeWin, fakeDoc);
check('bind() listens for pointerdown, touchend and click', Object.keys(listeners).sort().join(','), 'click,pointerdown,touchend');
listeners.pointerdown.forEach((fn) => fn({ target: button }));
check('a pointerdown on the send button reports it, with its phase', logged[logged.length - 1], 'probe=click tag=button id=sendBtn ev=down');
listeners.touchend.forEach((fn) => fn({ target: svg }));
check('a touchend on the button\'s icon names the button, with its phase', logged[logged.length - 1], 'probe=click tag=button id=sendBtn ev=up');
listeners.click.forEach((fn) => fn({ target: { } }));
check('a click whose target has no tagName still reports a line', /^probe=click tag=unknown id=- ev=click$/.test(logged[logged.length - 1]) ? 'reported' : 'dropped: ' + logged[logged.length - 1], 'reported');
check('the module reports through console.log when the bridge has no probe', logged.length >= 3 ? 'reported' : 'nothing reported', 'reported');
/* AND IT SAYS THAT IT STARTED. Without this line a missing click line cannot be told apart from a module that
   never initialised, which is the difference between fixing the listener and fixing the load. */
check('bind() says it started, in the same channel', logged[0], 'probe=clickprobe bound 3');

/* And it is wired into the page, or nothing above ever runs. */
const html = readFileSync(path.join(here, '..', 'lucid-web', 'index.html'), 'utf8');
check('index.html loads click-probe.js', /<script src="click-probe\.js\?v=[0-9a-f]+"><\/script>/.test(html) ? 'loaded' : 'missing', 'loaded');
check('index.html starts it', /__lucidClickProbe\.bind\(window,document\)/.test(html) ? 'bound' : 'not bound', 'bound');
check('index.html says so when the module is missing', /probe=clickprobe missing/.test(html) ? 'says so' : 'silent', 'says so');

console.log();
if (fails) { console.log(`RESULT: ${fails} case(s) failed`); process.exit(1); }
console.log('RESULT: all cases passed');
