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

/* BOTH FACTS ON EVERY LINE: the control that would receive the click, and the element the finger landed on.
   Run 51259243717 refused a tap that had landed exactly where the page aimed, because the line carried only
   one of the two and it was the wrong one of the two - the icon inside the button. */
check('a tap on the send button names it', probe.format(button), 'probe=click tag=button id=sendBtn at=button#sendBtn');
check('a tap on the send button\'s icon names the button, and says what was under the finger', probe.format(svg), 'probe=click tag=button id=sendBtn at=svg#-');
check('a tap on an unnamed element still reports a line', probe.format(plain), 'probe=click tag=div id=- at=div#-');
check('no element is no line', probe.format(null), '');

/* The exact pattern the gate greps, so a format change cannot pass this test and break the gate. */
const gatePattern = /probe=click tag=[^ ]* id=[^ ]*/;
const line = probe.format(button);
check('the line matches the gate\'s own grep', gatePattern.test(line) ? 'matches' : 'does not match', 'matches');
check('the line carries what the tap reached as well as the control', /at=[a-z]+#/.test(line) ? 'carries it' : 'missing', 'carries it');
check('the send control is recognisable in the line', /sendBtn/.test(line) ? 'named' : 'not named', 'named');

/* AN ID ON THE ICON DOES NOT MAKE THE ICON THE CONTROL. The real DOM on run 51259243717 was a <span id="sendIco">
   inside <button id="sendBtn">, and the probe named the span because it stopped at the nearest id. This fake
   honours the selector, so it can tell the two behaviours apart - the older fake below ignores the selector and
   would have passed either way. */
const realNode = (tag, id, parent) => ({
  tagName: tag.toUpperCase(), id: id || '', parent: parent || null,
  closest(sel) {
    for (let n = this; n; n = n.parent) {
      const ok = sel.split(',').some((part) => {
        const t = part.trim();
        if (t === '[id]') return !!n.id;
        if (t.startsWith('[data-')) return !!n.dataAct;
        return n.tagName === t.toUpperCase();
      });
      if (ok) return n;
    }
    return null;
  },
});
const realButton = realNode('button', 'sendBtn');
const realSpan = realNode('span', 'sendIco', realButton);
const realIcon = realNode('svg', '', realSpan);
check('a tap on an icon with its own id inside the button names the button, not the icon',
  probe.format(realIcon), 'probe=click tag=button id=sendBtn at=svg#-');
check('a tap on the id-bearing span itself still names the button around it',
  probe.format(realSpan), 'probe=click tag=button id=sendBtn at=span#sendIco');
check('the span inside the button has no button of its own, so the button is found above it',
  probe.identify(realSpan).id, 'sendBtn');

/* A TAP THAT IS NOT A CLICK STILL REPORTS, AND A TARGET WITH NO IDENTITY STILL REPORTS.
   Run 51244828357 saw no click line for a tap that demonstrably worked (the composer took focus and the
   composer check passed). Two silent paths could do that: a target that is the document rather than an
   element, and a tap that produces pointer/touch events without a click. Both are asserted here, through the
   real bind() with a fake document. */
const listeners = {};
const logged = [];
const fakeDoc = { addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); } };
const fakeWin = { console: { log: (l) => logged.push(l) }, LucidAndroid: {}, setTimeout: () => 1, setInterval: () => 1, addEventListener: () => {} };
const bound = probe.bind(fakeWin, fakeDoc);
check('bind() listens for pointerdown, touchend and click', ['pointerdown', 'touchend', 'click'].every((t) => listeners[t] && listeners[t].length).toString(), 'true');
check('bind() also watches the document for typing, so a grown composer is re-reported', ['input', 'focusin', 'focusout', 'keyup'].every((t) => listeners[t] && listeners[t].length).toString(), 'true');
listeners.pointerdown.forEach((fn) => fn({ target: button }));
check('a pointerdown on the send button reports it, with its phase', logged[logged.length - 1], 'probe=click tag=button id=sendBtn at=button#sendBtn ev=down');
listeners.touchend.forEach((fn) => fn({ target: svg }));
check('a touchend on the button\'s icon names the button, with its phase', logged[logged.length - 1], 'probe=click tag=button id=sendBtn at=svg#- ev=up');
listeners.click.forEach((fn) => fn({ target: { } }));
check('a click whose target has no tagName still reports a line', /^probe=click tag=unknown id=- at=unknown#- ev=click$/.test(logged[logged.length - 1]) ? 'reported' : 'dropped: ' + logged[logged.length - 1], 'reported');
check('the module reports through console.log when the bridge has no probe', logged.length >= 3 ? 'reported' : 'nothing reported', 'reported');
/* AND IT SAYS THAT IT STARTED. Without this line a missing click line cannot be told apart from a module that
   never initialised, which is the difference between fixing the listener and fixing the load. */
check('bind() says it started, in the same channel', logged[0], 'probe=clickprobe bound 3');

/* WHERE THE CONTROLS ARE, SAID BY THE PAGE. The gate taps the send control at the point this line gives and
   greps it by shape, so the shape and the numbers are asserted here. Run 51253478996 is why it exists: the gate
   mirrored a recorded left-to-right x into a right-to-left layout and the tap reached div id=app at both widths,
   while the composer tap in the same run reached tag=textarea id=input. */
const rectDoc = {
  addEventListener: () => {},
  getElementById: (id) => ({
    getBoundingClientRect: () => (id === 'sendBtn'
      ? { left: 302, top: 562, right: 342, bottom: 602, width: 40, height: 40 }
      : { left: 14, top: 559, right: 397, bottom: 620, width: 383, height: 61 }),
  }),
};
const rectLog = [];
const rectWin = {
  console: { log: (l) => rectLog.push(l) }, LucidAndroid: {},
  innerWidth: 411, innerHeight: 731,
  visualViewport: { width: 411, height: 731, addEventListener: () => {} },
  addEventListener: () => {}, setTimeout: () => 1, setInterval: () => 1,
};
const boundRects = probe.bind(rectWin, rectDoc);
boundRects.reportRects();
check('the page says where its send control is, in CSS px', rectLog[rectLog.length - 1],
  'probe=rect send=302,562,342,602 composer=14,559,397,620 vw=411 vh=731');
check('the rect line matches the gate\'s own grep',
  /probe=rect send=[^ ]* composer=[^ ]* vw=\d+ vh=\d+/.test(rectLog[rectLog.length - 1]) ? 'matches' : 'does not match', 'matches');
/* It speaks only when the numbers move, so a still page does not fill the buffer the gate reads. */
const quiet = rectLog.length;
boundRects.reportRects();
check('an unchanged layout is not reported twice', rectLog.length, quiet);
/* A control with no box is said out loud rather than left as zeros the gate would tap. */
const emptyDoc = { addEventListener: () => {}, getElementById: () => ({ getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) }) };
const emptyLog = [];
const emptyWin = { console: { log: (l) => emptyLog.push(l) }, LucidAndroid: {}, innerWidth: 411, innerHeight: 731, addEventListener: () => {}, setTimeout: () => 1, setInterval: () => 1 };
const boundEmpty = probe.bind(emptyWin, emptyDoc);
boundEmpty.reportRects();
check('a control with no box is reported as none', /send=none composer=none/.test(emptyLog[emptyLog.length - 1]) ? 'none' : emptyLog[emptyLog.length - 1], 'none');
/* A page whose layout changed says so again: the keyboard going down is a resize, and that is the layout the
   send is tapped in. */
rectDoc.getElementById = (id) => ({
  getBoundingClientRect: () => (id === 'sendBtn'
    ? { left: 302, top: 630, right: 342, bottom: 670, width: 40, height: 40 }
    : { left: 14, top: 627, right: 397, bottom: 688, width: 383, height: 61 }),
});
boundRects.reportRects();
check('a moved control is reported again', rectLog[rectLog.length - 1],
  'probe=rect send=302,630,342,670 composer=14,627,397,688 vw=411 vh=731');

/* THE DIRECT QUESTION: how many messages, and what the last one says. A percentage was a proxy for "a message
   appeared" and run 51264045717 measured 2.7% against a 3% bar on a send that had worked. */
const msgsDoc = {
  addEventListener: () => {},
  getElementById: (id) => (id === 'messages'
    ? { querySelectorAll: () => ([{ textContent: 'first reply' }, { textContent: 'gate  check\n' }]) }
    : null),
};
const msgsLog = [];
const msgsWin = { console: { log: (l) => msgsLog.push(l) }, LucidAndroid: {}, addEventListener: () => {}, setTimeout: () => 1, setInterval: () => 1 };
const boundMsgs = probe.bind(msgsWin, msgsDoc);
boundMsgs.reportCount();
check('the page says how many messages it holds, and the last one\'s words', msgsLog[msgsLog.length - 1],
  'probe=count msgs=2 last=gate check');
check('the count line matches the gate\'s own grep', /^probe=count msgs=\d+ last=/.test(msgsLog[msgsLog.length - 1]) ? 'matches' : 'does not match', 'matches');
const emptyMsgs = probe.bind(msgsWin, { addEventListener: () => {}, getElementById: () => ({ querySelectorAll: () => [] }) });
emptyMsgs.reportCount();
check('a page with no messages says zero, not nothing', msgsLog[msgsLog.length - 1], 'probe=count msgs=0 last=-');
const noBox = probe.bind(msgsWin, { addEventListener: () => {}, getElementById: () => null });
noBox.reportCount();
check('a page with no message list says so rather than reporting zero', msgsLog[msgsLog.length - 1], 'probe=count msgs=- last=-');

/* AND IT REPEATS ITSELF, BECAUSE THE GATE CLEARS THE BUFFER. Run 51270984128 asked for a before-value the
   page had no reason to repeat: the count was deduped, the gate cleared logcat before each tap, and the read
   found nothing while the buffer plainly held count lines from after the tap. */
const repeatLog = [];
const repeatWin = { console: { log: (l) => repeatLog.push(l) }, LucidAndroid: {}, addEventListener: () => {}, setTimeout: () => 1, setInterval: () => 1 };
const repeatDoc = { addEventListener: () => {}, getElementById: () => ({ querySelectorAll: () => [{ textContent: 'one message' }] }) };
const boundRepeat = probe.bind(repeatWin, repeatDoc);
const before = repeatLog.length;
boundRepeat.reportCount();
boundRepeat.reportCount();
check('the count is reported again even when it has not changed', repeatLog.length - before, 2);
check('both repeat lines say the same thing', repeatLog[repeatLog.length - 1] === repeatLog[repeatLog.length - 2] ? 'same' : 'differ', 'same');

/* And it is wired into the page, or nothing above ever runs. */
const html = readFileSync(path.join(here, '..', 'lucid-web', 'index.html'), 'utf8');
check('index.html loads click-probe.js', /<script src="click-probe\.js\?v=[0-9a-f]+"><\/script>/.test(html) ? 'loaded' : 'missing', 'loaded');
check('index.html starts it', /__lucidClickProbe\.bind\(window,document\)/.test(html) ? 'bound' : 'not bound', 'bound');
check('index.html says so when the module is missing', /probe=clickprobe missing/.test(html) ? 'says so' : 'silent', 'says so');

console.log();
if (fails) { console.log(`RESULT: ${fails} case(s) failed`); process.exit(1); }
console.log('RESULT: all cases passed');
