#!/usr/bin/env node
/* The card's "no" has to reach the agent.

   lucid-desk-agent.js used to answer denyPlan() with a sentence and send nothing, so the agent's plan waiter ran its
   full 300 seconds and then emitted 'approval_timeout' - the app told a person who had said no that the plan timed out.
   Run 52037179187 measured it: "the deny button was pressed but neither the page's answer flag nor the app's own
   cancelled result reached the trace", with the trace carrying zero events.

   This drives the real module with a bridge that records what it is asked to send, and fails if a deny sends nothing.

   Usage: node tools/ci/lucid-desk-deny-selftest.mjs [path to lucid-desk-agent.js]
   exit 0 all cases pass, 1 a case failed. */
import path from 'node:path';
import { createRequire } from 'node:module';

const target = path.resolve(process.argv[2] || 'lucid-web/lucid-desk-agent.js');
const calls = [];

globalThis.window = {
  aethonDesktop: {
    agent: {
      request: (type, payload) => { calls.push([type, payload]); return Promise.resolve({ ok: true }); },
      state: () => Promise.resolve({ running: true }),
      start: () => Promise.resolve({ ok: true }),
      onEvent: () => () => {}
    }
  }
};
globalThis.document = { documentElement: { lang: 'ar' } };

const require = createRequire(import.meta.url);
let desk;
try {
  desk = require(target);
} catch (e) {
  console.log('FAIL: the module could not be loaded from ' + target + ' (' + e.message + ')');
  process.exit(1);
}

const cases = [];
const check = (name, got, want) => cases.push([name, got, want]);

const task = desk.run('افتح كروم');
check('the sentence becomes a plan', !!(task && task.kind === 'task'), true);
if (!task || task.kind !== 'task') {
  console.log('FAIL: "افتح كروم" did not become a plan, so the deny path could not be driven');
  process.exit(1);
}

await task.denyPlan('pl-deny-1');
const deny = calls.find((c) => c[0] === 'deny');
check('the deny is sent to the agent', !!deny, true);
check('the deny carries the plan id', JSON.stringify(deny ? deny[1] : null), JSON.stringify({ planId: 'pl-deny-1' }));

calls.length = 0;
await task.approvePlan('pl-approve-1');
const approve = calls.find((c) => c[0] === 'approve');
check('the approve still carries the plan id', JSON.stringify(approve ? approve[1] : null), JSON.stringify({ planId: 'pl-approve-1' }));

calls.length = 0;
const r = await task.denyPlan('pl-deny-2');
check('a deny still answers with the denied sentence', typeof (r && r.text) === 'string' && r.text.length > 0, true);

/* THE PAGE'S OWN HANDLER HAS TO USE IT, AND ITS ANSWER HAS TO BE WRITTEN DOWN. The three cases above drive the module,
   so they are green on a page whose deny button never calls denyPlan - which is exactly the shape that failed on run
   52045653495: the module sent the deny, the page threw the promise's .text away and recorded nothing, and the probe
   read events:0, denied:false. These two cases read the page itself, and each fails when the call is never made. */
const fs = await import('node:fs');
const appJs = (() => { try { return fs.readFileSync(path.resolve('lucid-web/app.js'), 'utf8'); } catch (e) { return ''; } })();
check('the page has a deny handler at all', appJs.includes('no.onclick'), true);
/* THE HANDLER IS READ TO ITS OWN CLOSING BRACE, NOT TO A CHARACTER COUNT. These two cases used a 3000-character window, so
   a handler that grew - which it did, when the deny path gained the listener that was missing - pushed its own call out of
   the window and the cases went red on a page that was correct. A check that names a length breaks when the code grows; a
   check that names the block does not. */
const denyStart = appJs.indexOf('no.onclick = () => {');
const denyEnd = denyStart < 0 ? -1 : appJs.indexOf('\n      };', denyStart);
const denyBody = denyStart < 0 ? '' : appJs.slice(denyStart, denyEnd < 0 ? appJs.length : denyEnd);
check('the card\'s no calls denyPlan', /d\.denyPlan\(/.test(denyBody), true);
check('the deny answer is recorded in the trace', /denyAnswer\s*=/.test(appJs), true);
check('the deny answer is read from the promise, not from the promise object', /denied\.then\(/.test(appJs), true);
/* THE MARKER HAS TO BE THE FIRST STATEMENT OF THE HANDLER, and it has to be a property write: the trace is an object, so
   a push() there would throw on the line meant to catch a throw. Main's line, 27 Dec 05:46. */
const handlerBody = denyBody;
check('the deny handler marks that it was reached', /denyClicked\s*=/.test(handlerBody), true);
check('the marker is a property write, not a push on an object', /\.push\(/.test(handlerBody.split('\n')[1] || ''), false);
/* AND THE CALL IS CAUGHT, so a throw names itself: run 52052789788 showed the handler ran and wrote nothing, with no
   exception reported, which is only answerable if the message is recorded. */
check('the deny call is inside a try', /try\s*\{[\s\S]{0,120}?d\.denyPlan\(/.test(handlerBody), true);
check('the throw is recorded as denyError', /denyError\s*=/.test(handlerBody), true);

let bad = 0;
for (const [name, got, want] of cases) {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    bad++;
    console.log('FAIL selftest: ' + name + ' -> wanted ' + JSON.stringify(want) + ', got ' + JSON.stringify(got));
  } else {
    console.log('ok   selftest: ' + name);
  }
}
// THE DENY PATH HAS TO LISTEN, AND THIS IS THE CASE THAT SAYS SO. Run 52076073493's deny RESULT carried no denyHops key
// at all while the packaged app carried all four hops: the page subscribed to the shell's 'lucid:agent:event' stream in
// exactly one place, inside the APPROVE handler, so every hop a deny produced went to a page with no listener. The check
// reads lucid-web/app.js - the page, not the bridge - and requires a d.onEvent( subscription inside the no.onclick
// handler, before the deny is sent. Its failing side was seen first: with the subscription removed this case prints FAIL
// and the suite exits 1.
{
  const page = path.resolve(process.argv[2] || 'lucid-web/lucid-desk-agent.js').replace(/lucid-desk-agent\.js$/, 'app.js');
  let src = '';
  try { src = fs.readFileSync(page, 'utf8'); } catch (e) { src = ''; }
  if (!src) {
    console.log('COULD-NOT-RUN selftest: the deny path listens -> ' + page + ' could not be read');
    process.exitCode = 3;
  } else {
    const start = src.indexOf('no.onclick = () => {');
    const end = start < 0 ? -1 : src.indexOf('\n      };', start);
    const body = start < 0 ? '' : src.slice(start, end < 0 ? src.length : end);
    const listens = /d\.onEvent\(/.test(body);
    const sends = /denyPlan\(/.test(body);
    if (start < 0) { console.log('FAIL selftest: the deny path listens -> no no.onclick handler in ' + page); bad++; }
    else if (!sends) { console.log('FAIL selftest: the deny path listens -> the handler does not call denyPlan, so this case read the wrong block'); bad++; }
    else if (!listens) { console.log('FAIL selftest: the deny path listens -> the deny handler never subscribes to the shell\'s events, so every hop it produces lands nowhere'); bad++; }
    else console.log('ok   selftest: the deny path listens to the shell\'s hops before it sends');
  }
}

console.log('CASES RUN: ' + cases.length);
if (bad) {
  console.log('FAIL: lucid-desk deny self-test: ' + bad + ' of ' + cases.length + ' cases did not behave');
  process.exit(1);
}
console.log('PASS: lucid-desk deny self-test');
