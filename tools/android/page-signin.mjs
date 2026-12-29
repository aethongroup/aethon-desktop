#!/usr/bin/env node
/* Drive the shipped page's own sign-in form in a real browser engine, and say what happened.
 *
 * WHY THIS EXISTS: the Al-Hayat Room app serves its bundled page from 127.0.0.1:8731 and draws it in
 * a WebView whose accessibility tree never reaches idle (measured 2026-12-29, runs 52571142435 and
 * 52573026751), so uiautomator cannot drive the app's UI at all. `adb forward tcp:8731 tcp:8731` puts
 * exactly that page on this machine, and this script types into it the way a student does - into the
 * two inputs the page itself gives ids to (#nameIn, #pinIn) - presses the door, and reads back the
 * session the page stored.
 *
 * WHAT IT MEASURES: the shipped page, in a browser engine. NOT the app's WebView: that container is
 * still unmeasured and the caller must say so in its own words. A row that says "sign-in works" when
 * this script measured a Chrome tab is the species of lie this whole day has been about.
 *
 * Usage: node page-signin.mjs --url http://127.0.0.1:8731/ --name NAME --pin PIN [--timeout 60]
 * Exit: 0 the page signed in and stored a session, 1 the page refused or did not sign in,
 *       3 could not run (no browser, no page, no form).
 */
import { spawn } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const URL_ = arg('url', 'http://127.0.0.1:8731/');
const NAME = arg('name', '');
const PIN = arg('pin', '');
const TIMEOUT = Number(arg('timeout', '60')) * 1000;
const CHROME = arg('chrome', process.env.CHROME_BIN || 'google-chrome');

function couldNotRun(why) { console.log('COULD-NOT-RUN: ' + why); process.exit(3); }
function fail(why) { console.log('FAIL: ' + why); process.exit(1); }
if (!NAME || !PIN) couldNotRun('no name or no PIN was given, so nothing was typed');

// A CDP client that lets the library do the transport. THIS IS THE THIRD TRANSPORT FAULT AND THE LAST: the first
// cut hand-rolled websocket framing, and it framed ON TOP of the ws library's own framing - so every request went
// out as bytes inside a message the library had already framed, and Chrome answered none of them ("the browser did
// not answer Target.createTarget within 20s", run 52588725585). Main's threshold was pre-committed: one more
// plumbing fault and the hand-rolling stops. So the ws library (or the platform's WebSocket) sends the JSON text
// and parses what comes back; this class only matches replies to requests and bounds each one at 20s.
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [];
    const onMessage = (data) => {
      let text = typeof data === 'string' ? data : Buffer.from(data).toString('utf8');
      let msg; try { msg = JSON.parse(text); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { res } = this.pending.get(msg.id); this.pending.delete(msg.id); res(msg);
      } else if (msg.method) {
        // EVENTS ARE THE PAGE'S OWN WORDS: an exception thrown during boot, a console line saying which route
        // it painted. A driver that reports "nothing readable" and cannot say why is the same defect as a
        // could-not-run with no reason.
        this.events.push(msg);
        if (this.events.length > 200) this.events.shift();
      }
    };
    if (typeof ws.on === 'function') ws.on('message', onMessage);
    else ws.onmessage = (e) => onMessage(e.data);
  }
  // sessionId IS A SIBLING OF method AND params, NOT A MEMBER OF params. The first version spread it into
  // params, so every command went to the BROWSER target rather than the page's session: the browser answered
  // "no such method for this target", the driver's evaluate came back with an error and no value, and the
  // refusal said "unreadable / the page could not be read" with no exceptions and no console - because the
  // session that would have carried them was never spoken to. Run 52593520292.
  send(method, params = {}, sessionId = undefined) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.ws.send(JSON.stringify(msg));
    // A REQUEST THAT IS NEVER ANSWERED MUST NOT WAIT FOREVER: run 52586243352 sat nine minutes in the step with
    // nothing printed because this promise had no ceiling. Twenty seconds is far above any reply on a local
    // socket, and a timeout here fails with a sentence naming the method instead of leaving the gate to die at
    // its own silence timeout with no reason recorded.
    return new Promise((res, rej) => {
      this.pending.set(id, { res });
      const t = setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('the browser did not answer ' + method + ' within 20s')); }
      }, 20000);
      if (typeof t.unref === 'function') t.unref();
    });
  }
}

async function main() {
  const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
    '--user-data-dir=/tmp/page-signin-profile', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('chrome did not print a devtools address in 25s')), 25000);
    chrome.stderr.on('data', (d) => {
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(d.toString());
      if (m) { clearTimeout(t); res(m[1]); }
    });
    chrome.on('exit', (c) => { clearTimeout(t); rej(new Error('chrome exited early with code ' + c)); });
  }).catch((e) => couldNotRun('no browser to drive the page with: ' + e.message));

  let WebSocket = null;
  try { WebSocket = (await import('ws')).default; } catch { WebSocket = globalThis.WebSocket; }
  if (!WebSocket) couldNotRun('no websocket client is available (neither the ws module nor a global WebSocket), so the browser could not be spoken to');
  // THE ADDRESS CHROME PRINTS IS THE ONE TO CONNECT TO, uuid and all. The first cut stripped the
  // /devtools/browser/<uuid> tail and rebuilt a shorter path, and Chrome answered 404 (run 52583452018) -
  // a driver that could not connect while looking like it had the address.
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    if (typeof ws.on === 'function') { ws.on('open', res); ws.on('error', rej); }
    else { ws.onopen = res; ws.onerror = (e) => rej(new Error('websocket error: ' + (e && e.message))); }
  });
  const cdp = new CDP(ws);

  const target = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const attached = await cdp.send('Target.attachToTarget', { targetId: target.result.targetId, flatten: true });
  const sessionId = attached.result.sessionId;
  const call = (method, params) => cdp.send(method, params || {}, sessionId);

  await call('Page.enable');
  await call('Runtime.enable').catch(() => {});
  await call('Log.enable').catch(() => {});
  await call('Page.navigate', { url: URL_ });
  const deadline = Date.now() + TIMEOUT;
  let ready = false;
  while (Date.now() < deadline) {
    const r = await call('Runtime.evaluate', { expression: 'document.readyState + "|" + !!document.querySelector("#nameIn") + "|" + !!document.querySelector("#pinIn")', returnByValue: true });
    const v = r.result?.result?.value || '';
    if (v.startsWith('complete') && v.endsWith('true|true')) { ready = true; break; }
    await new Promise((r2) => setTimeout(r2, 500));
  }
  if (!ready) {
    // A REFUSAL MUST CARRY WHAT IT SAW. Run 52590092387 reached the page and then said only that the form was not
    // there in 45s - which cannot distinguish a slow boot from a page that draws a different screen first. So the
    // sentence carries the state, the title, the number of inputs and the first words of the body.
    const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown')
      .map((e) => (e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description) ||
                  e.params.exceptionDetails.text || '').slice(0, 4);
    const consoleLines = cdp.events.filter((e) => e.method === 'Runtime.consoleAPICalled')
      .map((e) => (e.params.args || []).map((a) => a.value).filter((v) => v !== undefined).join(' ')).filter(Boolean).slice(-6);
    // WHERE THE BROWSER ACTUALLY IS, not where we asked it to go. "Nothing readable" is a transport or
    // navigation answer until this field proves otherwise: about:blank means the navigation never committed,
    // the loopback URL with an empty body means it committed and drew nothing, another URL means we measured a
    // different page. readyState separates "never finished loading" from "finished and drew nothing".
    const size = await call('Runtime.evaluate', { returnByValue: true, expression:
      `JSON.stringify({ url: document.URL, ready: document.readyState, history: history.length,
                        html: document.documentElement ? document.documentElement.outerHTML.length : -1,
                        body: document.body ? document.body.innerHTML.length : -1 })` })
      .then((r) => (r.error ? 'the browser refused the question: ' + JSON.stringify(r.error)
                            : (r.result?.result?.value || 'unreadable')))
      .catch((e) => 'evaluate failed: ' + e.message);
    const seen = await call('Runtime.evaluate', { returnByValue: true, expression: `JSON.stringify({
        ready: document.readyState, title: document.title,
        inputs: document.querySelectorAll('input').length,
        ids: [...document.querySelectorAll('[id]')].slice(0, 12).map(e => e.id).join(','),
        text: (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 220) })` });
    couldNotRun('the shipped page did not reach a state with #nameIn and #pinIn in it within ' + TIMEOUT / 1000 +
      's. Size: ' + size + '. What it showed: ' + (seen.result?.result?.value || 'the page could not be read') +
      '. Exceptions: ' + (exceptions.length ? exceptions.join(' | ') : 'none reported') +
      '. Console: ' + (consoleLines.length ? consoleLines.join(' | ') : 'none'));
  }

  const type = (sel, text) => call('Runtime.evaluate', { returnByValue: true, expression: `(function(){
      const el = document.querySelector(${JSON.stringify(sel)});
      el.focus(); el.value = ${JSON.stringify(text)};
      el.dispatchEvent(new Event('input', {bubbles:true}));
      el.dispatchEvent(new Event('change', {bubbles:true}));
      return el.value; })()` });
  await type('#nameIn', NAME);
  await type('#pinIn', PIN);
  console.log('typed the name and the PIN into the page\'s own #nameIn and #pinIn');

  // THE DOOR IS A BUTTON WITH AN ID, NOT A WORD ON THE PAGE. The first attempt searched for elements whose text
  // looked like a door and pressed the first one - which was the card carrying the placeholder "ادخل باسمك والـ PIN",
  // so the page was typed into and a div was clicked (run 52595273416: "pressed the page's own door: ادخل باسمك
  // والـ PIN", then no session). The door is `<button class="btn" id="nameBtn">` in the wel render function; press
  // that, and fall back to a button whose text is the door's word only if the id is absent.
  const clicked = await call('Runtime.evaluate', { returnByValue: true, expression: `(function(){
      let el = document.getElementById('nameBtn');
      if (!el) el = [...document.querySelectorAll('button')].find(b => /ادخل|دخول|Sign in|Enter/i.test((b.textContent||'').trim()));
      if (!el) return 'NO-DOOR';
      el.click(); return el.id || (el.textContent||'').trim(); })()` });
  const door = clicked.result?.result?.value;
  if (door === 'NO-DOOR') fail('the page carries no door this script recognises (#nameBtn and no button whose text is the door word), so nothing was pressed - and a form typed into but never submitted is not a sign-in');
  console.log('pressed the page\'s own door: ' + door);

  // THE DOOR IS LOCAL: submitName() writes the name and PIN on the device and goes to the room in the same press,
  // and only then syncs the account. So the first thing to look for is the page's own local state, and the token
  // is the second - a page that entered the room without a token is signed in locally and unsynced, which is a
  // different sentence from "it did not sign in".
  let token = null;
  while (Date.now() < deadline) {
    const r = await call('Runtime.evaluate', { returnByValue: true, expression: `(function(){try{return JSON.parse(localStorage.getItem('ah.token')||'null')}catch(e){return null}})()` });
    token = r.result?.result?.value;
    if (token) break;
    await new Promise((r2) => setTimeout(r2, 500));
  }
  const err = await call('Runtime.evaluate', { returnByValue: true, expression: `document.body.innerText.slice(0,200)` });
  const local = await call('Runtime.evaluate', { returnByValue: true, expression:
    `JSON.stringify({ name: localStorage.getItem('ah.name'), pending: localStorage.getItem('ah.pending'),
                      route: (location.hash || '').slice(0, 40) })` }).then((r) => r.result?.result?.value || 'unreadable');
  if (!token) {
    const said = (err.result?.result?.value || '').replace(/\s+/g, ' ').slice(0, 160);
    if (String(local).includes('ah.name') === false && local !== 'unreadable' && /"name":"?[^n]/.test(local)) {
      fail('the page was typed into and the door pressed, and it did not enter locally either. State: ' + local + ' | page says: ' + said);
    }
    fail('the page entered locally but stored no token, so the account is unsynced rather than absent. State: ' + local + ' | page says: ' + said);
  }
  console.log('SIGNED IN IN A BROWSER ENGINE: the shipped page stored a session (token length ' + String(token).length + '). THIS IS THE PAGE, NOT THE APP\'S WEBVIEW: the container that draws it is still unmeasured.');
  chrome.kill('SIGKILL');
  process.exit(0);
}

main().catch((e) => couldNotRun('the browser driver stopped: ' + e.message));
