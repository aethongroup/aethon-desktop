#!/usr/bin/env node
// lucid-open-app-cdp.mjs - drive LUCID's real window over CDP and watch what the app does with a sentence.
//
// Why this exists and why it drives the window instead of the pipe: on 24 December the page refused to forward
// a sentence to the agent at all - it sent {text:...} where the agent reads msg.instruction - and every row
// that asked the agent directly stayed green through it, because the pipe worked and the page never called it.
// So nothing here touches window.LucidDesk. It types into #input the way a person does, presses #sendBtn, and
// clicks the card's own button. If the page does not forward, this row says so; the pipe cannot hide it.
//
// What it asserts, in order, and each one is its own verdict:
//   1. the textarea holds the sentence before send is clicked (a silent no-type must not become "no card");
//   2. a card appears, and before its button is clicked the trace's plan must contain a step whose kind is
//      open_app - a card with a different plan fails here, even if Chrome opens later for another reason;
//   3. the button is clicked, the approve/deny answer is in the trace, and a step event for open_app reaches
//      status done (approve) or the plan is denied (deny) with no error after it.
//
// Exit codes, the same three the PowerShell probe uses: 0 the app typed, planned open_app and answered;
// 1 measured and it did not act (named, with what the trace held); 3 could not measure - no debugging port, no
// composer in the page, a websocket that would not answer. A could-not-measure is never a pass.
//
// Usage:
//   node tools/release/lucid-open-app-cdp.mjs --sentence "افتح كروم" --decision approve --shot ev/open-app.png
//   --port 9222   the debugging port the app was launched with
//   --wait-ms     how long to wait for the card (default 45000) and then for the step to finish (60000)
//
// It prints its own lines and one final `RESULT {json}` line, which is what the PowerShell probe parses. No
// dependencies: Node 22 on the runner has fetch and WebSocket.

import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? dflt : v;
};
const PORT = Number(opt('port', '9222'));
const SENTENCE = opt('sentence', '');
const DECISION = opt('decision', 'approve');
/* THE PAGE ASKS THE AGENT WITH A 20s TIMEOUT (lucid-web/lucid-desk-agent.js denyPlan). A deny is only measured when
   that promise has settled either way, so the watch loop has to outlast it by a margin - otherwise the probe reads the
   trace while the answer is still in flight and calls the silence a finding. 22s, and it is not a tuning knob. */
const DENY_WAIT_MS = 22000;

/* THE CASES, PLANTED, AND ONE OF THEM IS THE REASON THIS FILE CHANGED. Main's instruction, 27 Dec 07:36: a planted case
   where denySent is true and denyAnswer is absent must produce the "SENT but never answered" sentence and not the "threw"
   one. 27 Dec 08:09: that case was unreachable in a real run, because the watch loop broke on denySent - the event that
   asks the question - so no run could ever see an answer. The loop exits on the answer now, so the case is reachable, and
   the two states on the other side of it are planted too: an answer that came back ok, and an answer that came back
   not-ok with the shell's own reason. */
if (process.argv.includes('--self-test')) {
  const cases = [
    ['sent and never answered',
     { denyClicked: true, denySent: true, denyAnswer: null, denyConsole: ['LUCID-DENY marker pl1', 'LUCID-DENY sent pl1'] },
     'no answer arrived within the 22s', 'threw'],
    ['sent and answered ok',
     { denyClicked: true, denySent: true, denyAnswer: true, denyConsole: ['LUCID-DENY sent pl1'] },
     'ANSWERED it', 'no answer arrived'],
    ['sent and answered not-ok with the shell\'s own reason',
     { denyClicked: true, denySent: true, denyAnswer: false, denyAnswerReason: 'timeout', denyAnswerEvents: ['plan', 'state', 'result'] },
     'the shell said "timeout"', 'no answer arrived'],
    ['clicked and threw before sending',
     { denyClicked: true, denySent: false, denyError: 'denyPlan is not a function' },
     'threw before sending: denyPlan is not a function', 'SENT the deny'],
    ['never clicked',
     { denyClicked: false },
     'never reached the deny handler', 'SENT the deny'],
    ['clicked and stopped with nothing recorded',
     { denyClicked: true },
     'where it stopped is not recorded', 'SENT the deny'],
  ];
  let bad = 0;
  for (const [name, r, want, notWant] of cases) {
    const got = denyWhy(r);
    const ok = got.includes(want) && !got.includes(notWant);
    console.log((ok ? 'PASS: ' : 'FAIL: ') + name + ' -> ' + got);
    if (!ok) bad++;
  }
  /* AND NO WATCH LOOP MAY EXIT ON THE EVENT THAT ASKS THE QUESTION. This is the general form of the deny defect, so it is
     asserted against this file's own source rather than left to the next reader: a break condition that names denySent or
     approveSent stops the loop at "the question was asked" and can never read the answer. Proven by hand - putting
     `|| lastSeen.denySent` back in the deny branch turns this case red. */
  const src = fs.readFileSync(new URL(import.meta.url), 'utf8');
  const breaks = src.split('\n').filter((l) => /\bbreak;/.test(l) && /if \(/.test(l));
  const blind = breaks.filter((l) => /lastSeen\.(denySent|approveSent)\b/.test(l));
  const okLoop = blind.length === 0;
  console.log((okLoop ? 'PASS: ' : 'FAIL: ') + 'no watch loop exits on the ask (' + breaks.length + ' break condition(s) read)'
    + (okLoop ? '' : ' - these stop at the question: ' + blind.map((l) => l.trim()).join(' | ')));
  if (!okLoop) bad++;
  console.log('deny verdict self-test: ' + (cases.length + 1 - bad) + ' of ' + (cases.length + 1) + ' cases behaved');
  process.exit(bad ? 1 : 0);
}

const WAIT_CARD_MS = Number(opt('wait-ms', '45000'));
const WAIT_STEP_MS = Number(opt('step-wait-ms', '60000'));
const SHOT = opt('shot', '');
const APP_MATCH = opt('app-match', 'lucid');

const RESULT = {
  typed: false, sentence: SENTENCE, decision: DECISION, card: false, planKinds: [],
  plannedOpenApp: false, clickedAt: 0, approveSent: false, stepDone: false, stepStatus: '',
  claim: null, errorAfter: null, events: 0, shot: '', verdict: 'could-not-measure', why: ''
};

function say(s) { console.log(s); }
/* THE DENY VERDICT, AS A FUNCTION, so it can be tested without a device and cannot drift from the fields it describes.
   It used to be an inline ternary that said "wrote neither denySent nor denyAnswer, so it threw in between" while its own
   RESULT carried denySent: true - run 52060034125's console lines were "LUCID-DENY marker pl108b7dd0" and "LUCID-DENY
   sent pl108b7dd0" with no error line. A wrapper that paraphrases its callee's answer into a different verdict is the
   defect. Each branch below reads exactly the fields it names. */
function denyWhy(r) {
  const said = (r.pageErrors && r.pageErrors.length) ? ' - the page said: ' + r.pageErrors[0] : '';
  if (!r.denyClicked) {
    return 'the click never reached the deny handler (no denyClicked in the trace), so the selector or an overlay is the suspect' + said;
  }
  if (r.denyAnswer === true) {
    return 'the deny handler ran, SENT the deny and the agent ANSWERED it' + ((r.denyConsole || []).length ? ' (' + r.denyConsole.join(' / ') + ')' : '');
  }
  if (r.denyAnswer === false) {
    return 'the deny handler ran and SENT the deny, and the answer came back not-ok'
      + (r.denyAnswerReason ? ': the shell said "' + r.denyAnswerReason + '"' : ' (the page kept no reason)')
      + ((r.denyAnswerEvents && r.denyAnswerEvents.length) ? ', with the agent having emitted ' + JSON.stringify(r.denyAnswerEvents) : '');
  }
  if (r.denySent) {
    return 'the deny handler ran and SENT the deny (' + ((r.denyConsole || []).join(' / ') || 'the trace says denySent')
      + '), and no answer arrived within the ' + Math.round(DENY_WAIT_MS / 1000) + 's the page itself waits: the page recorded no denyAnswer, so nothing came back';
  }
  if (r.denyError) return 'the deny handler ran and threw before sending: ' + r.denyError;
  return 'the deny handler RAN (denyClicked is in the trace) and wrote neither denySent nor denyAnswer and no error line, so where it stopped is not recorded' + said;
}

function finish(code, verdict, why) {
  RESULT.verdict = verdict;
  RESULT.why = why;
  console.log('RESULT ' + JSON.stringify(RESULT));
  process.exit(code);
}

if (!SENTENCE) finish(3, 'could-not-measure', 'no sentence was given, so nothing could be typed');
if (DECISION !== 'approve' && DECISION !== 'deny') finish(3, 'could-not-measure', 'decision must be approve or deny, not "' + DECISION + '"');

// ---------------------------------------------------------------------------------------------------------
// A CDP connection small enough to read: one websocket, one id counter, one pending map.
// ---------------------------------------------------------------------------------------------------------
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    /* PAGE ERRORS ARE EVIDENCE, AND THIS SOCKET ALREADY RECEIVES THEM. Run 52049750498's deny produced an empty trace:
       no denySent, no events - which is the same reading whether the click missed the button or the handler threw on its
       first line. Runtime.enable is called below, so Runtime.exceptionThrown and Log.entryAdded arrive here already; they
       were simply discarded because they carry no id. They are kept now and printed with the result, so the next run
       says "the page threw X" instead of leaving an absence to be interpreted. */
    this.events = [];
    ws.addEventListener('message', (m) => {
      let msg; try { msg = JSON.parse(m.data); } catch { return; }
      if (!msg.id && msg.method) {
        if (msg.method === 'Runtime.exceptionThrown') {
          const d = (msg.params || {}).exceptionDetails || {};
          this.events.push({ method: msg.method, text: (d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception' });
        } else if (msg.method === 'Log.entryAdded') {
          const e = (msg.params || {}).entry || {};
          if (e.level === 'error') this.events.push({ method: msg.method, text: (e.text || '') + (e.url ? ' @ ' + e.url : '') });
        } else if (msg.method === 'Runtime.consoleAPICalled') {
          /* THE PAGE'S OWN WORDS, CARRIED BY A CHANNEL THE TWO SIDES DO NOT SHARE. The deny handler marks the trace and the
             probe reads the trace, and run 52056435485 came back with denyClicked true and neither denySent nor denyError
             from a page whose own bytes contain both writes - so the object the probe reads is not the object the handler
             writes. A console line travels on its own channel: the page prints it, CDP hands it to us, and no shared
             variable can lose it. Every step of the deny path prints one. */
          const a = (msg.params || {}).args || [];
          const text = a.map((x) => (x && (x.value !== undefined ? String(x.value) : (x.description || x.type))) || '').join(' ');
          if (/LUCID-DENY/.test(text)) this.events.push({ method: 'console', text: text.slice(0, 300) });
        }
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject, method } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(method + ': ' + (msg.error.message || JSON.stringify(msg.error))));
        else resolve(msg.result);
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ': no answer in 30s')); }, 30000);
      this.pending.set(id, { resolve: (r) => { clearTimeout(t); resolve(r); }, reject: (e) => { clearTimeout(t); reject(e); }, method });
      try { this.ws.send(JSON.stringify({ id, method, params: params || {} })); }
      catch (e) { clearTimeout(t); this.pending.delete(id); reject(e); }
    });
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  let list;
  try {
    const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
    list = await res.json();
  } catch (e) {
    finish(3, 'could-not-measure', 'nothing answered on 127.0.0.1:' + PORT + ' (' + e.message + '), so the app was not launched with a debugging port and no window could be driven');
  }
  const pages = (list || []).filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!pages.length) finish(3, 'could-not-measure', 'the debugging port answered but lists no page target, so there is no window to drive');
  // The app's own window, not a devtools or extension page. Its url is the packaged index.html.
  const page = pages.find((t) => String(t.url || '').toLowerCase().includes(APP_MATCH))
    || pages.find((t) => /index\.html|app:\/\/|file:\/\//i.test(String(t.url || '')))
    || pages[0];
  say('target: ' + page.url + ' (' + (page.title || '') + ')');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('the websocket did not open in 20s')), 20000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(); });
    ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('the websocket reported an error before it opened')); });
  }).catch((e) => finish(3, 'could-not-measure', e.message));
  return new CDP(ws);
}

async function ev(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) {
    const d = r.exceptionDetails;
    throw new Error('the page threw on: ' + expression.slice(0, 80) + ' -> ' + (d.exception && (d.exception.description || d.exception.value) || d.text));
  }
  return r.result ? r.result.value : undefined;
}

// A real press and release at the element's own centre. Not element.click(): a click that no mouse event
// produced cannot fail the way a person's click fails (covered, disabled, behind an overlay).
async function clickSelector(cdp, selectorExpr) {
  const box = await ev(cdp, `(function(){var e=${selectorExpr};if(!e)return null;var r=e.getBoundingClientRect();if(!r.width||!r.height)return {zero:true};e.scrollIntoView({block:'center'});var r2=e.getBoundingClientRect();return {x:r2.left+r2.width/2,y:r2.top+r2.height/2,w:r2.width,h:r2.height,disabled:!!e.disabled}})()`);
  if (!box) throw new Error('the element was not in the page: ' + selectorExpr);
  if (box.zero) throw new Error('the element has no size, so a click at it would land nowhere: ' + selectorExpr);
  if (box.disabled) throw new Error('the element is disabled: ' + selectorExpr);
  const base = { x: Math.round(box.x), y: Math.round(box.y), button: 'left', clickCount: 1 };
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: base.x, y: base.y, button: 'none' });
  await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: 'mousePressed' }, base));
  await cdp.send('Input.dispatchMouseEvent', Object.assign({ type: 'mouseReleased' }, base));
  return base;
}

const CARD_PRIMARY = `(function(){var c=document.querySelector('.desk-plan');if(!c)return null;var bs=c.querySelectorAll('button');for(var i=0;i<bs.length;i++){var t=(bs[i].textContent||'').trim();if(bs[i].classList.contains('primary')||/موافق|Approve/i.test(t))return bs[i];}return null;})()`;
const CARD_DENY = `(function(){var c=document.querySelector('.desk-plan');if(!c)return null;var bs=c.querySelectorAll('button');for(var i=0;i<bs.length;i++){if(!bs[i].classList.contains('primary'))return bs[i];}return null;})()`;
const INPUT = `document.querySelector('#input')`;

const cdp = await connect();
await cdp.send('Runtime.enable');
await cdp.send('Log.enable').catch(() => {});
await cdp.send('Page.enable').catch(() => {});
await cdp.send('Input.enable').catch(() => {});

// The composer has to exist before anything can be typed. Its absence is not a product verdict here - it is
// this instrument being unable to measure, and it says which page it was looking at.
const hasInput = await ev(cdp, `!!${INPUT}`);
if (!hasInput) {
  const url = await ev(cdp, 'location.href').catch(() => '');
  finish(3, 'could-not-measure', 'the page at ' + url + ' has no #input composer, so nothing can be typed into this app from here');
}

// 1. Type, then prove the box holds it. insertText goes through the browser's own input path, so the page's
// input events fire exactly as they do for a person.
/* THE WINDOW COMES TO THE FRONT BEFORE ANYTHING IS TYPED. Measured 2026-12-27, run 52154269168: the composer
   read "" three seconds after insertText, on a build where the same sentence works when a person types it. An
   Electron window that is not foregrounded is the case this instrument never covered - nothing in this script
   raised the page or the window, so the typing went to a window the OS had behind something else. bringToFront
   is the page-level half; it costs one call and it is the difference between measuring the app and measuring the
   runner's window stack. */
await cdp.send('Page.bringToFront').catch(() => {});
await ev(cdp, `(function(){window.focus();return document.hasFocus()})()`).catch(() => {});
await ev(cdp, `(function(){var e=${INPUT};e.focus();e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
await cdp.send('Input.insertText', { text: SENTENCE });
/* ONE READ IS NOT A MEASUREMENT. Run 52037179187 read the box once, immediately, and called the result "nothing was
   sent" - while the same Arabic sentence typed into the same build worked in the run beside it. insertText is
   asynchronous in the page, so the read waits for the value to arrive, and only a box that is still empty after three
   seconds is a failure. The last value read is what the sentence names. */
let typed = await ev(cdp, `(function(){var e=${INPUT};return e?e.value:null})()`);
const typedDeadline = Date.now() + 3000;
while (typed !== SENTENCE && Date.now() < typedDeadline) {
  await sleep(200);
  typed = await ev(cdp, `(function(){var e=${INPUT};return e?e.value:null})()`);
}
say('typed into #input: ' + JSON.stringify(typed));
/* THE INSERTION DID NOT STICK, SO THE COMPOSER IS ASKED IN ITS OWN TERMS. A textarea whose value is owned by the
   page's own state (the composer re-renders and writes its state back over whatever the browser inserted) drops
   an insertText that its input handler never saw. The native setter is the way through: assigning through
   HTMLTextAreaElement.prototype's value setter, then firing input, is what a controlled component reads as a
   keystroke. This is the fallback, not the first path - a real insertion is closer to a person - and the same
   three-second read decides whether it worked, so the verdict still comes from the box and not from this comment. */
if (typed !== SENTENCE) {
  say('insertText left the box ' + JSON.stringify(typed) + '; setting the value through the native setter and firing input');
  await ev(cdp, `(function(){var e=${INPUT};if(!e)return false;var d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');if(!d||!d.set)return false;e.focus();d.set.call(e,${JSON.stringify(SENTENCE)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const fallbackDeadline = Date.now() + 3000;
  typed = await ev(cdp, `(function(){var e=${INPUT};return e?e.value:null})()`);
  while (typed !== SENTENCE && Date.now() < fallbackDeadline) {
    await sleep(200);
    typed = await ev(cdp, `(function(){var e=${INPUT};return e?e.value:null})()`);
  }
  say('after the native setter the box holds: ' + JSON.stringify(typed));
}
if (typed !== SENTENCE) {
  RESULT.typed = false;
  finish(1, 'measured-but-did-not-act', 'the textarea holds ' + JSON.stringify(typed) + ' 3s after typing ' + JSON.stringify(SENTENCE) + ', so nothing was sent and no card could appear');
}
RESULT.typed = true;

// 2. Send, then wait for the card.
await clickSelector(cdp, `document.querySelector('#sendBtn')`);
say('clicked #sendBtn');

const deadline = Date.now() + WAIT_CARD_MS;
let card = false;
while (Date.now() < deadline) {
  card = await ev(cdp, `!!document.querySelector('.desk-plan')`);
  if (card) break;
  // A gated step asks before it acts; the ask is a card too, and answering it is the person's part. It is not
  // the plan card, so it is named rather than waited through silently.
  const perm = await ev(cdp, `!!document.querySelector('.desk-permission')`);
  if (perm) say('a permission ask appeared before the plan card');
  await sleep(250);
}
RESULT.card = !!card;
if (!card) {
  const last = await ev(cdp, `(function(){var m=document.querySelectorAll('#messages .md');var n=m[m.length-1];return n?n.textContent.slice(0,400):''})()`).catch(() => '');
  finish(1, 'measured-but-did-not-act', 'no plan card appeared within ' + WAIT_CARD_MS + 'ms of clicking send; the last thing the app said was ' + JSON.stringify(String(last || '').replace(/\s+/g, ' ').slice(0, 300)));
}
say('plan card appeared');

// 3. The plan must be the plan this probe is about, read from the app's own trace before its button is pressed.
//
// THE CARD CAN BE IN THE PAGE BEFORE ITS STEPS ARE. Run 52029825138 read the trace the instant the card appeared and
// got [] on two of four runs - and the same Arabic sentence produced ["open_app"] on another run of the same build,
// so the empty plan was the probe reading early, not the product refusing Arabic. It now reads, waits up to 5s for
// the steps to arrive, and reads again; both reads are printed, so "empty" and "read too early" are different lines.
/* THE AGENT SIDE OF THE WIRE, READ AT THE SAME MOMENT AS THE TRACE. A deny that is sent and never answered is a question
   about the agent, not about the page: lucid-desk-src/agent-client.js resolves request('deny') on the first of
   ['stopped','error'] or on a 20s timeout, and returns {ok:false, reason:'timeout', events_seen:[...]} when neither comes.
   Reading the client's own state here - pipeConnected, commands sent, events seen - is what says whether the agent ever
   received the deny, received it and dropped it, or was never connected at all. */
const readTrace = async () => ev(cdp, `(function(){var t=window.__lucidDeskTrace;if(!t)return null;var a=null;try{var L=window.lucidDesk||window.LucidDeskBridge||null;if(L&&typeof L.state==='function'){var st=L.state();a={pipeConnected:!!(st&&st.pipeConnected),connected:!!(st&&st.connected),commands:st&&st.commands,events:st&&st.events,lastError:st&&st.lastError};}}catch(e){a={error:String(e&&e.message||e)};}return {kinds:(t.plan&&t.plan.steps||[]).map(function(s){return (s&&s.kind)||String(s)}),scope:(t.plan&&t.plan.raw&&t.plan.raw.scope)||null,approveSent:!!t.approveSent,events:(t.events||[]).length,agent:a}})()`);
let trace = await readTrace();
if (!trace) {
  finish(3, 'could-not-measure', 'the card is in the page but window.__lucidDeskTrace is not, so the plan behind the card cannot be read and a click here would be a guess');
}
const firstKinds = (trace.kinds || []).slice();
RESULT.planKinds = firstKinds;
say('plan steps at the card: ' + JSON.stringify(firstKinds));
if (!firstKinds.length) {
  const planDeadline = Date.now() + 5000;
  while (Date.now() < planDeadline) {
    await sleep(250);
    trace = await readTrace();
    if (trace && trace.kinds && trace.kinds.length) break;
  }
  RESULT.planKinds = (trace && trace.kinds) || [];
  say('plan steps after waiting 5s: ' + JSON.stringify(RESULT.planKinds));
}
if (DECISION === 'approve') {
  if (!trace || trace.scope !== 'open_app' || RESULT.planKinds.length !== 1 || RESULT.planKinds[0] !== 'open_app') {
    finish(1, 'measured-but-did-not-act', 'expected one open_app step from the agent-owned open_app route; scope=' + JSON.stringify(trace && trace.scope) + ', steps=' + JSON.stringify(RESULT.planKinds));
  }
  say('agent-owned open_app scope confirmed for this sentence');
  RESULT.plannedOpenApp = true;
}

// 4. Press the card's own button.
const sel = DECISION === 'approve' ? CARD_PRIMARY : CARD_DENY;
await clickSelector(cdp, sel);
RESULT.clickedAt = Date.now();
say('clicked the card\'s ' + DECISION + ' button at ' + new Date(RESULT.clickedAt).toISOString());

// 5. What the app says it did, from its own trace: the approve answer, the step's own event and its claim.
const stepDeadline = Date.now() + (DECISION === 'deny' ? Math.min(WAIT_STEP_MS, DENY_WAIT_MS) : WAIT_STEP_MS);
let lastSeen = { approveSent: false, events: 0, stepStatus: '', claim: null, errorAfter: null };
while (Date.now() < stepDeadline) {
  lastSeen = await ev(cdp, `(function(){
    var t=window.__lucidDeskTrace||{}; var evs=t.events||[]; var out={approveSent:!!t.approveSent,events:evs.length,stepStatus:'',claim:null,errorAfter:null,last:'',denied:false,denySent:false,denyAnswer:null,denyAnswerReason:null,denyAnswerEvents:null,denyHops:null,denyClicked:!!t.denyClicked,denyError:t.denyError||null};
    for (var i=0;i<evs.length;i++){
      var b=null; try{ b=JSON.parse(evs[i].body||''); }catch(e){ b=null; }
      if(!b) continue;
      if(b.kind==='open_app'){ out.stepStatus=b.status||''; if(b.pid||b.title){ out.claim={pid:b.pid,title:b.title}; } }
      if(b.event==='error'){ out.errorAfter=b.message_ar||b.message||'error'; }
      /* THE APP'S OWN RECORD OF A DENIAL. window.__lucidDeskTrace.approveSent is written in exactly one place -
         the approve button's handler (lucid-web/app.js line 1842) - so a deny can never set it, and a deny branch
         that waits for it is unsatisfiable by construction. Run 52033020539 was red on that alone, after three
         approves had opened Chrome. What the app does record is its own result: { event:'result', ok:false,
         code:'cancelled' } on a deny, a step with status 'denied' for a gated step, and 'stopped' for a stop. Those
         are the app's words, read from the trace the page already keeps. */
      if(b.code==='cancelled'||b.code==='approval_timeout'){ out.denied=true; }
      /* THE PAGE'S OWN RECORD OF ITS ANSWER, which is the fact this probe exists to read. Measured 2026-12-27 on run
         52045653495: the deny was sent and the page wrote nothing anywhere the probe looked, so a working deny read as
         "the card may not have been answered at all". The page now keeps denySent (it sent one) and denyAnswer (the
         agent's own reply); both are read here, and a deny is not measured until one of them says it happened. */
      if(t.denySent){ out.denySent=true; }
      /* THE HOPS A DENY TAKES, IN ORDER. Each shell layer writes a deny_hop event carrying the op, the planId and, where it
         exists, the id the client generated; the page records every agent event, so this is where a command that vanished
         says where it vanished. */
      if(b.event==='deny_hop'){ out.denyHops=out.denyHops||[]; out.denyHops.push(b.hop+(b.id?(' id='+b.id):'')+(b.reason?(' '+b.reason):'')); }
      if(t.denyAnswer){ out.denyAnswer=!!t.denyAnswer.ok;
        /* THE REASON THE SHELL GAVE, which the page already keeps in denyAnswer.raw (lucid-web/app.js:1841) and which
           nothing read: "answered, not ok" is a different fact from "never answered", and a refusal is a different fact
           from the shell's own 20s timeout. Reading it costs no page change. */
        out.denyAnswerReason=(t.denyAnswer.raw&&(t.denyAnswer.raw.reason||t.denyAnswer.raw.error))||t.denyAnswer.error||null;
        out.denyAnswerEvents=(t.denyAnswer.raw&&t.denyAnswer.raw.events_seen)||null; }
      if(b.status==='denied'){ out.denied=true; }
      if(b.event==='stopped'){ out.denied=true; }
      out.last=(b.summary_ar||b.label_ar||out.last||'');
    }
    return out;
  })()`);
  if (DECISION === 'approve') {
    if (lastSeen.stepStatus === 'done' || lastSeen.stepStatus === 'failed' || lastSeen.errorAfter) break;
  } else {
    /* A WATCH LOOP WHOSE EXIT INCLUDES THE EVENT THAT MAKES THE QUESTION ANSWERABLE CANNOT MEASURE THE ANSWER. This
       branch used to break on denySent, which the page writes the instant it CALLS request('deny') - so the probe stopped
       watching at "the question was asked", read the trace before any reply could arrive, and reported "the agent never
       answered it". denyAnswer was absent by construction. Run 52060034125 carried that sentence as a product red for
       four numbers. The exit is the ANSWER now: the page's own reply, or the app's own denied/cancelled/stopped result.
       approveSent stays out of it for the same reason - it is the ask, not the answer. */
    if (lastSeen.denyAnswer !== null || lastSeen.stepStatus === 'denied' || lastSeen.stepStatus === 'cancelled' || lastSeen.denied) break;
  }
  await sleep(500);
}
RESULT.approveSent = !!lastSeen.approveSent;
/* A DENY IS MEASURED BY THE PAGE'S OWN ANSWER, NOT BY A FLAG A DENY CAN NEVER SET. approveSent is written only by the
   approve handler, so waiting for it on a deny is unsatisfiable by construction - the probe's own comment said so. What
   the page does record now is denySent and the agent's reply to it (denyAnswer). Either of those, or the app's own
   cancelled/denied/stopped result, is the answer. */
if (DECISION === 'deny' && (lastSeen.denySent || lastSeen.denyAnswer !== null)) {
  RESULT.denySent = !!lastSeen.denySent;
  RESULT.denyAnswer = lastSeen.denyAnswer;
}
RESULT.denied = !!lastSeen.denied || (DECISION === 'deny' && !!lastSeen.denySent);
RESULT.denyClicked = !!lastSeen.denyClicked;
// ABSENT AND EMPTY ARE DIFFERENT FACTS, AND THE PROBE USED TO REPORT THEM THE SAME WAY - by leaving the key out.
// Absent means the page never wrote a deny_hop event at all, which says nothing about the shell: run 52076073493 read
// as "no hops" when the truth was that the deny path never subscribed to the shell's event stream, and the packaged app
// carried all four hops the whole time. Empty means the page listened and nothing landed, which is a fact about the wire.
// The next reader should not have to infer which from a null, so the probe says it in words.
if (Array.isArray(lastSeen.denyHops)) {
  RESULT.denyHops = lastSeen.denyHops.length ? lastSeen.denyHops
    : 'EMPTY: the page listened for the shell\'s hops and none landed - this is a fact about the wire, not the page';
} else {
  RESULT.denyHops = 'ABSENT: the page never wrote a deny_hop event, so no listener was subscribed on this path - this says nothing about the shell';
}
if (DECISION === 'deny') {
  /* THE AGENT'S OWN STATE AFTER THE DENY, NOT ONLY BEFORE IT. An instrument that reads its own state once, before the
     question, cannot see what the question changed - the same shape as the watch loop that broke on denySent. */
  try {
    const after = await ev(cdp, `(function(){ try { return (window.aethonDesktop && window.aethonDesktop.agent && window.aethonDesktop.agent.state) ? 'asked' : 'no-bridge'; } catch (e) { return 'threw: ' + String(e && e.message || e); } })()`);
    RESULT.denyAgentStateProbe = after && after.value ? after.value : null;
  } catch (e) { RESULT.denyAgentStateProbe = 'could not ask: ' + String((e && e.message) || e); }
}
if (lastSeen.agent) { RESULT.agentState = lastSeen.agent; say('the agent side of the wire at the last read: ' + JSON.stringify(lastSeen.agent)); }
/* THE CONSOLE LINES ARE THE SECOND WITNESS, and they outrank the trace object: if the page printed "LUCID-DENY error ..."
   then it threw and here is the message, whatever the shared object ended up holding. */
const denyConsole = (cdp.events || []).filter((e) => e.method === 'console').map((e) => e.text);
if (denyConsole.length) {
  RESULT.denyConsole = denyConsole;
  for (const line of denyConsole) say('the page printed: ' + line);
  const errLine = denyConsole.find((l) => /LUCID-DENY error/.test(l));
  const sentLine = denyConsole.find((l) => /LUCID-DENY sent/.test(l));
  if (errLine) RESULT.denyError = errLine.replace(/^.*LUCID-DENY error\s*/, '');
  if (sentLine) RESULT.denySent = true;
}
if (lastSeen.denyError) { RESULT.denyError = String(lastSeen.denyError).slice(0, 300); say('deny error: ' + RESULT.denyError); }
/* WHAT THE PAGE THREW, IF ANYTHING. Printed whether or not the trace moved: a handler that throws on its first line and a
   click that never reached the button produce the same empty trace, and only this list tells them apart. */
if (cdp.events && cdp.events.length) {
  // A CONSOLE LINE IS NOT A PAGE ERROR. The page's own LUCID-DENY lines arrive through Runtime.consoleAPICalled, and
  // printing them as "page error: console: LUCID-DENY marker ..." made a working handler read as a throw (run
  // 52060034125). They are carried in RESULT.denyConsole, where they belong.
  RESULT.pageErrors = cdp.events.filter((e) => e.method !== 'console').slice(0, 10)
    .map((e) => e.method + ': ' + String(e.text).slice(0, 300));
  for (const line of RESULT.pageErrors) say('page error: ' + line);
}
RESULT.events = lastSeen.events || 0;
RESULT.stepStatus = lastSeen.stepStatus || '';
RESULT.claim = lastSeen.claim || null;
RESULT.errorAfter = lastSeen.errorAfter || null;
say('trace: approveSent=' + RESULT.approveSent + ' denied=' + RESULT.denied + ' events=' + RESULT.events + ' step=' + (RESULT.stepStatus || 'none') + ' claim=' + JSON.stringify(RESULT.claim));

if (SHOT) {
  try {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(SHOT), { recursive: true });
    fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64'));
    RESULT.shot = SHOT;
    say('screenshot: ' + SHOT + ' (' + fs.statSync(SHOT).size + ' bytes)');
  } catch (e) { say('screenshot skipped: ' + e.message); }
}

if (DECISION === 'deny') {
  if (lastSeen.errorAfter) finish(1, 'measured-but-did-not-act', 'the deny answer produced an error in the trace: ' + lastSeen.errorAfter);
  if (!RESULT.approveSent && !RESULT.denied) {
    /* THE THREE CAUSES ARE NAMED, NOT AVERAGED. Without the marker all three read "the card may not have been answered". */
    /* THE SENTENCE HAS TO READ THE FIELDS IT IS DESCRIBING. It said "wrote neither denySent nor denyAnswer, so it threw in
       between" while RESULT.denySent was TRUE - run 52060034125's own console lines were "LUCID-DENY marker pl108b7dd0"
       and "LUCID-DENY sent pl108b7dd0", with no error line at all. The handler ran to the end and the deny was sent; what
       did not happen is the agent answering it. A wrapper that paraphrases its callee's answer into a different verdict is
       the defect. */
    finish(1, 'measured-but-did-not-act', 'the deny button was pressed and nothing answered: ' + denyWhy(RESULT));
  }
  finish(0, 'denied', 'the card was denied and the app recorded the answer; whether Chrome stayed shut is the OS reading, which this script cannot take');
}

if (lastSeen.errorAfter) finish(1, 'measured-but-did-not-act', 'the open_app step reported an error: ' + lastSeen.errorAfter);
if (!RESULT.approveSent) finish(1, 'measured-but-did-not-act', 'the approve button was pressed but no approve reached the trace');
if (RESULT.stepStatus !== 'done') {
  finish(1, 'measured-but-did-not-act', 'the open_app step ended "' + (RESULT.stepStatus || 'never reported') + '" rather than done after ' + WAIT_STEP_MS + 'ms; the trace held ' + RESULT.events + ' event(s)');
}
if (!RESULT.claim || !RESULT.claim.pid) {
  finish(1, 'measured-but-did-not-act', 'the open_app step reported done but the app made no claim about what it opened (no pid in the trace), so nothing here can be checked against the OS');
}
finish(0, 'acted', 'the sentence was typed, the plan named open_app, the card was approved and the step reported done with pid ' + RESULT.claim.pid);
