#!/usr/bin/env node
/* One command out through the packaged shell, and what comes back.
 *
 * The app under test is the one the build just made: win-unpacked/LUCID.exe, already launched with
 * --remote-debugging-port=9333 by build-lucid-desktop-win.sh. This connects to its own renderer over
 * CDP and uses nothing but the surface the product ships - window.aethonDesktop.agent, from preload.js.
 * There is no test hook here and none is added: the question is whether a person's command reaches the
 * desk agent and its answer reaches the card, so the row asks the same object the card asks.
 *
 * Endings: 0 the command went out and an answer came back, 1 it did not, 3 nothing could be measured
 * (no renderer, no agent surface in it). A failure names what did come back, because "no answer" and
 * "an answer nobody read" look identical from outside and are different defects.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import WebSocket from 'ws';

const PORT = process.env.LUCID_CDP_PORT || '9333';
const get = (u) => new Promise((res, rej) => http.get(u, (s) => { let d = ''; s.on('data', (c) => (d += c)); s.on('end', () => res(d)); }).on('error', rej));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = (s) => console.log(s);

async function main() {
  let target = null;
  for (let i = 0; i < 20; i++) {
    try {
      const list = JSON.parse(await get(`http://127.0.0.1:${PORT}/json`));
      target = list.find((t) => t.type === 'page' && String(t.url).includes('index.html'));
      if (target) break;
    } catch (e) {}
    await sleep(1000);
  }
  if (!target) { out('COULD NOT MEASURE: no renderer to drive on the debug port'); return 3; }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  let id = 0;
  const pend = new Map();
  ws.on('message', (m) => { const o = JSON.parse(m); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return { __threw: (r.result.exceptionDetails.exception || {}).description || 'threw' };
    return r.result && r.result.result ? r.result.result.value : undefined;
  };

  const has = await ev('!!(window.aethonDesktop && window.aethonDesktop.agent)');
  if (has !== true) { out('COULD NOT MEASURE: the packaged preload exposes no agent surface, so there is nothing to send a command to'); return 3; }

  const state = await ev('window.aethonDesktop.agent.state()');
  out('agent state: ' + JSON.stringify(state));
  if (!state || state.connected !== true) {
    /* LUCID's desk agent is Windows-only by construction, and that is a product decision rather than a
     * defect in this build: lucid-desk-src/main.js:264 creates the client inside
     * `if (process.platform === 'win32')`, and the start handler at :244 answers
     * `unsupported_platform` everywhere else. On such a platform the honest row is "the app launched,
     * the window drew, there is no agent here to send a command to" - not a red row, and not a pass
     * either. Exit 3 says exactly that: nothing failed, something could not be measured. */
    const offPlatform = process.platform !== 'win32' && (!state || state.reason === 'not_created' || state.reason === 'unsupported_platform');
    if (offPlatform) {
      out('NOT AVAILABLE ON THIS PLATFORM: the app launched and its window drew, but the desk agent is Windows-only (main.js:264 gates the client on win32, :244 answers unsupported_platform), so there is no agent on ' + process.platform + ' to send a command to. Agent state as the shell reported it: ' + JSON.stringify(state));
      return 3;
    }
    out('FAIL: the packaged shell did not connect to its own desk agent, so no command could go out: ' + JSON.stringify(state));
    return 1;
  }

  // The wire itself, with the smallest possible command: state in, state event back.
  const pong = await ev('window.aethonDesktop.agent.request("state", {}, 8000)');
  out('state command answered with: ' + JSON.stringify(pong));
  if (!pong || pong.ok !== true || pong.event !== 'state') {
    out('FAIL: a state command came back as ' + JSON.stringify(pong) + ' - the shell sent it and did not get the agent\'s answer');
    return 1;
  }

  // The agent's own permissions, read back. A second op, answered by a different event, so the wire is
  // shown to work for more than the one op the first check used.
  const grants = await ev('window.aethonDesktop.agent.request("permissions.list", {}, 8000)');
  out('permissions.list answered with: ' + JSON.stringify(grants && { ok: grants.ok, event: grants.event, grants: Array.isArray(grants.grants) ? grants.grants.length : null }));
  if (!grants || grants.ok !== true || grants.event !== 'permissions') {
    out('FAIL: permissions.list did not come back as the permissions event: ' + JSON.stringify(grants));
    return 1;
  }

  // An op this agent does not know must come back as a measured silence, not as a success. The agent
  // ignores unknown ops by design (src/agent.js default: return), so the only honest answer the shell
  // can give is a timeout that names the op and what did arrive - and this is the check that keeps a
  // future "unknown op reports ok" from passing unseen.
  const unknown = await ev('window.aethonDesktop.agent.request("lucid_op_that_does_not_exist", {}, 2500)');
  out('unknown op answered with: ' + JSON.stringify(unknown));
  // Either shape is honest as long as it is not a success: this agent replies {result:{accepted:false,
  // error:'unknown_op', op:<the op>}} (run 48575486575), and a client that waits for an event instead
  // reports a timeout naming the op. What must never happen is ok:true for a command nothing did.
  const namedByRefusal = unknown && unknown.result && unknown.result.accepted === false && unknown.result.op === 'lucid_op_that_does_not_exist';
  const namedByTimeout = unknown && unknown.reason === 'timeout' && unknown.op === 'lucid_op_that_does_not_exist';
  if (!unknown || unknown.ok !== false || !(namedByRefusal || namedByTimeout)) {
    out('FAIL: an op the agent does not know came back as ' + JSON.stringify(unknown) + ', and a command nothing did must not report success');
    return 1;
  }

  // Now a real command: the planner maps "شوف الشاشة" to a screenshot step, the step writes a file, and
  // the row reads the path out of the agent's own result. Collect every event on the way so the row can
  // say what the card would have shown.
  await ev('window.__drainEvents = []; window.aethonDesktop.agent.onEvent(function(e){ try{ window.__drainEvents.push(e); }catch(_){} }); 1');
  const plan = await ev('window.aethonDesktop.agent.request("task", { instruction: "شوف الشاشة" }, 20000)');
  out('task came back as: ' + JSON.stringify(plan && { ok: plan.ok, event: plan.event, planId: plan.planId, code: plan.code, steps: (plan.steps || []).map((s) => s.kind) }));
  if (!plan || plan.event !== 'plan' || !plan.planId) {
    out('FAIL: the task did not come back as a plan: ' + JSON.stringify(plan));
    return 1;
  }

  const done = await ev(`window.aethonDesktop.agent.request("approve", { planId: ${JSON.stringify(plan.planId)} }, 90000)`);
  out('approve came back as: ' + JSON.stringify(done && { ok: done.ok, event: done.event, code: done.code, message_ar: done.message_ar }));

  // The approve is acked the moment the agent takes it; the step runs after that ack. Reading the events at
  // the ack can only show what happened before the step started, so "no effect" there cannot tell "the
  // approved plan never reached the runner" from "it reached the runner a moment after I looked". Wait for
  // the step to settle and print every event as it lands; the dispatch boundary is then in this log either
  // way, and if nothing arrives in 90 s the row says exactly that.
  const settleStatuses = ['done', 'failed', 'cancelled', 'denied'];
  const printed = new Set();
  let events = [];
  let settled = null;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    events = JSON.parse((await ev('JSON.stringify(window.__drainEvents || [])')) || '[]');
    for (const e of events) {
      const key = JSON.stringify(e);
      if (printed.has(key)) continue;
      printed.add(key);
      out('event: ' + [e.event || '?', e.state ? 'state=' + e.state : '', e.status ? 'status=' + e.status : '',
        e.stepId ? 'step=' + e.stepId : '', e.kind ? 'kind=' + e.kind : '', e.code ? 'code=' + e.code : '',
        e.summary_ar ? 'summary_ar=' + e.summary_ar : ''].filter(Boolean).join(' '));
    }
    settled = events.find((e) => e.event === 'step' && settleStatuses.indexOf(e.status) >= 0) ||
              events.find((e) => e.event === 'result') ||
              events.find((e) => e.event === 'state' && e.state === 'idle');
    if (settled) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!settled) {
    out('events the card would have shown: ' + events.map((e) => e.event || '?').join(', '));
    out('FAIL: no step arrived within 90 s after approve - the approve was acked and then no step, result or idle state came back, so the packaged shell did not carry the command out and back');
    return 1;
  }
  out('step settled as: ' + JSON.stringify({ event: settled.event, status: settled.status, state: settled.state, code: settled.code, summary_ar: settled.summary_ar, ocr_reason: settled.ocr_reason, ocr_available: settled.ocr_available, ocr_error: settled.ocr_error }));
  // What the reader said, in its own words, whenever it said anything. A row that prints only the reason
  // tells the next person nothing they can act on: run 48693385110 printed bad_json and the string the
  // engine actually returned was dropped in three places between the engine and this log.
  if (settled.ocr_reason) out('the reader said: reason=' + settled.ocr_reason + (settled.ocr_error ? ' error=' + settled.ocr_error : '') + (settled.ocr_available ? ' available=' + JSON.stringify(settled.ocr_available) : ''));
  if (settled.ocr_raw) out('raw from the OCR script (first 400 chars, JSON-quoted): ' + JSON.stringify(String(settled.ocr_raw)));
  if (settled.ocr_raw_len) out('raw length: ' + settled.ocr_raw_len + ' chars; tail (JSON-quoted): ' + JSON.stringify(String(settled.ocr_raw_tail || '')));
  if (settled.ocr_parse_error) out('the parser said: ' + settled.ocr_parse_error);
  // What the step actually read off the screen, separated from its own fixed sentence: the summary is
  // "<sentence> - <the text it read>", so the part after the dash is the reading. Printed either way, so a
  // missing Arabic pack is a line in this log rather than an absence someone has to infer.
  const readText = String(settled.summary_ar || '').split(' - ').slice(1).join(' - ');
  const pack = process.env.OCR_PACK || '';
  if (readText) {
    out('arabic read from the screen: ' + readText);
  } else if (pack === 'present') {
    // The machine could read and the step read nothing: that is the product failing, and it says so.
    out('FAIL: the Arabic OCR pack is present on this machine and the step read no text off the screen: ' + String(settled.summary_ar || ''));
    return 1;
  } else if (pack === 'absent') {
    // Not a pass and not a failure: this machine cannot read Arabic at all, so nothing was measured.
    out('NOT MEASURED: the runner has no Windows Update source for the Arabic OCR capability, so no screen text could be read here');
  } else {
    out('NOT MEASURED: nothing said whether this machine can read Arabic, so the reading was not measured');
  }
  out('events the card would have shown: ' + events.map((e) => e.event || '?').join(', '));

  // The effect on the machine: a PNG the agent wrote while operating it. The path is the agent's own.
  const blob = JSON.stringify(events) + ' ' + JSON.stringify(done || {});
  // Windows paths reach here JSON-escaped, plain, or with forward slashes depending on which PowerShell
  // wrote them, so all three shapes are looked for rather than the one that happened to appear first.
  const png = (blob.match(/[A-Za-z]:\\\\[^"']*?\.png/) || blob.match(/[A-Za-z]:\\[^"']*?\.png/) || blob.match(/[A-Za-z]:\/[^"']*?\.png/) || [])[0];
  if (!png) {
    // The values compared, not only the verdict: what the agent's events and the approve answer carried,
    // and the three path shapes that were searched for (drive-letter with escaped, plain, or forward slashes).
    out('compared: blob length ' + blob.length + '; searched for a .png path as C:\\\\..., C:\\... and C:/...');
    try { const tmp = os.tmpdir(); out('listing of ' + tmp + ' (png and the agent dirs): ' + fs.readdirSync(tmp).filter((n) => /png|lucid|shot|screen/i.test(n)).slice(0, 40).join(', ')); } catch (e) { out('listing failed: ' + e.message); }
    out('approve answer: ' + JSON.stringify(done || null).slice(0, 1500));
    out('events: ' + JSON.stringify(events).slice(0, 3500));
    out('FAIL: the command ran but no file the agent wrote is named in its result, so there is no effect to point at');
    return 1;
  }
  const file = png.replace(/\\\\/g, '\\');
  if (!fs.existsSync(file)) { out('FAIL: the agent named ' + file + ' and it is not on disk'); return 1; }
  const size = fs.statSync(file).size;
  out('effect: ' + file + ' (' + size + ' bytes)');
  if (!(done && done.ok === true)) { out('FAIL: the step did not finish ok: ' + JSON.stringify(done)); return 1; }
  out('PASS: one command went out through the packaged shell, the agent answered, and the machine changed');
  return 0;
}

main().then((rc) => { try { process.exit(rc); } catch (e) { process.exit(1); } }).catch((e) => { console.log('COULD NOT MEASURE: the drain row threw: ' + (e && e.message)); process.exit(3); });
