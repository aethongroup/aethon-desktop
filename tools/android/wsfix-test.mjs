// Does the files column survive its own actions?
//
// Loads the room at a phone size with a seeded account, goes to the code route, and drives the workspace panel
// the way a thumb does: open the files column, press "new file", and look at the naming field that is supposed to
// appear. Then the same for a rename, which goes through the same render.
//
// The point of the test is that the column is drawn only while the panel carries the class `files-open`
// (styles.css:2422), and that class is set straight on the element by the files icon and never stored anywhere -
// so any render() replaces the panel with markup that does not have it. A field that exists with zero size is
// exactly what a person cannot see.
//
// Three cases:
//   A  column open, "new file" pressed  -> the naming field is on the screen (w > 0 and h > 0)
//   B  nothing open                     -> a re-render changes nothing: same markup, no files-open class
//   C  column open, a file's pencil pressed -> the naming field is on the screen (rename goes through the same render)
//
// usage: node wsfix-test.mjs <url> [--css 360x800]
import http from 'node:http';

const [url, ...rest] = process.argv.slice(2);
const CSS = (rest.includes('--css') ? rest[rest.indexOf('--css') + 1] : '360x800').split('x').map(Number);
const [W, H] = CSS;
const PORT = process.env.CDP_PORT || 9222;

const get = (p) => new Promise((res, rej) => {
  http.get({ host: '127.0.0.1', port: PORT, path: p }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});

const v = await get('/json/version');
const ws = new WebSocket(v.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
const send = (m, p = {}, s) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p, sessionId: s })); });
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
await new Promise((r) => (ws.onopen = r));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true, screenWidth: W, screenHeight: H });
await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

const load = async (u) => {
  const done = new Promise((r) => { const on = (ev) => { const m = JSON.parse(ev.data); if (m.method === 'Page.loadEventFired') { ws.removeEventListener('message', on); r(); } }; ws.addEventListener('message', on); });
  await S('Page.navigate', { url: u }); await done; await new Promise((r) => setTimeout(r, 700));
};
const ev = async (expr) => {
  const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page threw: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};

let pass = 0, fail = 0;
const check = (ok, line) => { console.log((ok ? 'PASS: ' : 'FAIL: ') + line); ok ? pass++ : fail++; };

const seed = `(function(){
  localStorage.setItem('ah.name', JSON.stringify('قياس'));
  localStorage.setItem('ah.token', JSON.stringify('test-token'));
  localStorage.setItem('ah.pending', JSON.stringify({name:'قياس',pin:'1234'}));
  localStorage.setItem('ah.permsAsked', 'true');
  localStorage.setItem('ah.ws', JSON.stringify({v:1,nodes:[{p:'main.js',t:'// main.js\\n'},{p:'notes.txt',t:'hello'}],tabs:['main.js'],active:'main.js'}));
  return 1;
})()`;

const toCode = `(function(){ location.hash = '#/code'; return location.hash; })()`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the card's own markup, with any class order normalised, so "identical" means identical
const cardHTML = `(function(){
  var el = document.getElementById('ws');
  if (!el) return null;
  var c = el.cloneNode(true);
  c.querySelectorAll('*').forEach(function(n){ if (n.attributes) Array.from(n.attributes).forEach(function(a){
    if (a.name === 'style' || a.name === 'data-live-bound') n.removeAttribute(a.name);
  }); });
  return c.outerHTML;
})()`;
const fieldBox = `(function(){
  var e = document.getElementById('wsNewName');
  if (!e) return {there:false};
  var b = e.getBoundingClientRect();
  var cs = getComputedStyle(e);
  return {there:true, w:Math.round(b.width), h:Math.round(b.height), display:cs.display, vis:cs.visibility,
          columnOpen: !!document.querySelector('#ws.files-open')};
})()`;

// ---------------------------------------------------------------- A and C, one session
await load(url);
await ev(seed);
await load(url);
await ev(toCode);
await wait(900);
const opened = await ev(`(function(){ var b=document.querySelector('[data-wsfiles="1"]'); if(!b) return 'no-toggle'; b.click(); return document.querySelector('#ws').classList.contains('files-open'); })()`);
check(opened === true, 'the files column opens on the files control (files-open: ' + opened + ')');
await wait(300);
const pressed = await ev(`(function(){ var b=document.querySelector('[data-wsnew="file"]'); if(!b) return 'no-button'; b.click(); return true; })()`);
check(pressed === true, 'the new-file control is present and was pressed (' + pressed + ')');
await wait(600);
let box = await ev(fieldBox);
check(box.there === true && box.w > 0 && box.h > 0,
  'CASE A: after pressing new file the naming field is on the screen - ' + JSON.stringify(box));

// C: rename through the same render
await ev(`(function(){ var x=document.querySelector('[data-wsnewcancel]'); if(x) x.click(); return 1; })()`);
await wait(300);
const reopened = await ev(`(function(){ var w=document.getElementById('ws'); return !!(w && w.classList.contains('files-open')); })()`);
if (!reopened) await ev(`(function(){ var b=document.querySelector('[data-wsfiles="1"]'); if(b) b.click(); return 1; })()`);
await wait(300);
const pencil = await ev(`(function(){ var p=document.querySelector('[data-wsrename]'); if(!p) return 'no-pencil'; p.click(); return true; })()`);
check(pencil === true, 'a file row has a pencil and it was pressed (' + pencil + ')');
await wait(600);
box = await ev(fieldBox);
check(box.there === true && box.w > 0 && box.h > 0,
  'CASE C: after pressing a file pencil the naming field is on the screen - ' + JSON.stringify(box));

// ---------------------------------------------------------------- B, a fresh load with nothing open
await load(url);
await ev(toCode);
await wait(900);
const before = await ev(cardHTML);
{ const fs = await import('node:fs'); fs.writeFileSync('/tmp/wsfix-card-closed.html', before || ''); }
const hadClass = await ev(`!!document.querySelector('#ws.files-open')`);
await ev(`(function(){ if (window.WS && WS.render) { WS.render(); return 1; } return 0; })()`);
await wait(500);
const after = await ev(cardHTML);
check(hadClass === false, 'CASE B: nothing is open on a fresh code screen (files-open absent)');
if (before !== after) {
  const fs = await import('node:fs');
  fs.writeFileSync('/tmp/wsfix-b-before.html', before || '');
  fs.writeFileSync('/tmp/wsfix-b-after.html', after || '');
  let i = 0; while (i < (before || '').length && before[i] === (after || '')[i]) i++;
  console.log('DIFF at byte ' + i + ':');
  console.log('  before: ' + JSON.stringify((before || '').slice(Math.max(0, i - 60), i + 80)));
  console.log('  after : ' + JSON.stringify((after || '').slice(Math.max(0, i - 60), i + 80)));
}
check(before === after && before !== null,
  'CASE B: a re-render of the closed panel changes nothing - ' + (before === after ? 'markup identical (' + (before || '').length + ' bytes)' : 'markup DIFFERS'));
const cls = await ev(`(function(){ var w=document.getElementById('ws'); return w ? w.className : null; })()`);
check(!/files-open/.test(cls || ''), 'CASE B: no files-open class was added by the re-render (class="' + cls + '")');

console.log(`wsfix: ${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail === 0 ? 0 : 1);
