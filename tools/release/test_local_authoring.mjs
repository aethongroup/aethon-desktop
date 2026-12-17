/* Authoring with no connection, tested against the real module and a small DOM.

   The module ships inside the phone page, so this reads the script out of the phone layer the page is built
   from and runs it with a fake window. The engine underneath is the real one, from android/sentrix/assets, so
   "the workflow was kept" means the store the device would run it from holds it.

   The first case is the one the 12:37 run on 2.2.62 measured: New, a name, OK, and nothing created. Every
   case after it is a rule that stops the local section from becoming a second, quieter lie. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const LocalEngine = require('../../android/sentrix/assets/engine.js');

const layer = readFileSync(new URL('../../android/sentrix/phone-layer/body.html', import.meta.url), 'utf8');
const m = layer.match(/<!-- sx-local-authoring:start -->([\s\S]*?)<!-- sx-local-authoring:end -->/);
if (!m) { console.error('FAIL: the local-authoring block is not in the phone layer'); process.exit(1); }
const script = m[1].match(/<script>([\s\S]*?)<\/script>/)[1];

class El {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.textContent = ''; this.className = ''; this.id = ''; this.parentNode = null; this.firstChild = null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); this.firstChild = this.children[0] || null; return c; }
  insertBefore(c, ref) { c.parentNode = this; const i = ref ? this.children.indexOf(ref) : 0; this.children.splice(i < 0 ? this.children.length : i, 0, c); this.firstChild = this.children[0] || null; return c; }
  remove() { if (!this.parentNode) return; const p = this.parentNode; p.children = p.children.filter((x) => x !== this); p.firstChild = p.children[0] || null; this.parentNode = null; }
  get text() { return [this.textContent, ...this.children.map((c) => c.text)].join(' ').replace(/\s+/g, ' ').trim(); }
  querySelector(sel) {
    const test = sel.startsWith('#') ? (n) => n.id === sel.slice(1) : (n) => n.tagName === sel.toUpperCase();
    const walk = (n) => { for (const c of n.children) { if (test(c)) return c; const got = walk(c); if (got) return got; } return null; };
    return walk(this);
  }
  querySelectorAll(sel) {
    const tag = sel.toUpperCase(); const out = [];
    const walk = (n) => { for (const c of n.children) { if (c.tagName === tag) out.push(c); walk(c); } };
    walk(this); return out;
  }
}

function makeDoc() {
  const body = new El('body');
  const view = body.appendChild(new El('div'));
  const list = view.appendChild(new El('div')); list.id = 'list';
  const nw = view.appendChild(new El('button')); nw.id = 'new'; nw.textContent = 'New';
  const imp = view.appendChild(new El('button')); imp.id = 'imp'; imp.textContent = 'Import';
  const impf = view.appendChild(new El('input')); impf.id = 'impf';
  const pane = body.appendChild(new El('section')); pane.id = 'view';
  const find = (sel) => {
    const walk = (n, test) => { if (test(n)) return n; for (const c of n.children) { const got = walk(c, test); if (got) return got; } return null; };
    if (sel.startsWith('#')) { const want = sel.slice(1); return walk(body, (n) => n.id === want); }
    const tag = sel.toUpperCase(); return walk(body, (n) => n.tagName === tag);
  };
  const qsa = (sel) => { const tag = sel.toUpperCase(); const out = []; const walk = (n) => { if (n.tagName === tag) out.push(n); n.children.forEach(walk); }; walk(body); return out; };
  return { body, view, list, nw, imp, impf, pane, querySelector: find, querySelectorAll: qsa, createElement: (t) => new El(t) };
}

function makeWindow(doc, { api, promptText = 'Offline probe', alertLog = [], observers = [] } = {}) {
  const win = {
    document: doc, prompt: () => promptText, alert: (t) => alertLog.push(String(t)),
    FileReader: class { readAsText(f) { this.result = f._text; this.onload(); } },
    MutationObserver: class { constructor(cb) { this.cb = cb; observers.push(cb); } observe() {} },
    eval: (name) => win[name],
    api, loadList: null, open: null, sxRunHere: null,
  };
  win.alertLog = alertLog; win.observers = observers;
  return win;
}

function load(win) {
  const engine = new LocalEngine({ load: () => null, save: () => {} });
  win.SX_ENGINE = engine;
  new Function('window', script)(win);
  return { engine, mod: win.SX_LOCAL_AUTHORING };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
let bad = 0, checks = 0;
const want = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); checks++; bad += ok ? 0 : 1; };

// Real parse order: the module runs in head, then the console assigns its handler in body.
{
  const doc = makeDoc();
  const query = doc.querySelector;
  let ready;
  doc.readyState = 'loading';
  doc.querySelector = () => null;
  doc.addEventListener = (type, fn) => { if (type === 'DOMContentLoaded') ready = fn; };
  let posts = 0, oldHandler = 0;
  const win = makeWindow(doc, { api: () => { posts++; return Promise.reject(new Error('no network')); } });
  win.navigator = { onLine: false };
  const { engine, mod } = load(win);
  doc.querySelector = query;
  doc.nw.onclick = () => oldHandler++;
  doc.readyState = 'interactive';
  if (ready) ready();
  await doc.nw.onclick();
  const box = doc.querySelector('#sx-local');
  want('phone parse order: New uses local authoring after the console binds, without a POST',
    oldHandler === 0 && posts === 0 && mod.localRows(engine).length === 1 && !!box && box.text.includes('Offline probe'),
    JSON.stringify({ oldHandler, posts, rows: mod.localRows(engine).length }));
}

// 1. No server at all: New keeps the workflow on the phone, and the screen says what it is.
{
  const doc = makeDoc(); const alerts = [];
  const win = makeWindow(doc, { alertLog: alerts });
  const { engine, mod } = load(win);
  await doc.nw.onclick();
  const kept = mod.localRows(engine);
  const box = doc.querySelector('#sx-local');
  want('New with no server keeps the workflow on the phone', kept.length === 1 && kept[0].name === 'Offline probe',
    JSON.stringify(kept));
  want('the local section says it is not synced', !!box && box.text.includes('On this device, not synced yet'),
    box ? box.text : 'no section');
  want('a local row is its own kind of row',
    !!box && box.children.some((c) => c.className === 'sx-local-wf' && c.text.includes('Local only')),
    box ? JSON.stringify(box.children.map((c) => c.className)) : 'no section');
}

// 2. The server answering: the console's own behaviour, and nothing local is created.
{
  const doc = makeDoc();
  const win = makeWindow(doc, { api: () => Promise.resolve({ id: 'srv-1' }) });
  const { engine, mod } = load(win);
  await doc.nw.onclick();
  await tick();
  want('a server that answers creates nothing on the device', mod.localRows(engine).length === 0,
    JSON.stringify(mod.localRows(engine)));
}

// 3. The server failing: kept locally, not lost.
{
  const doc = makeDoc();
  const win = makeWindow(doc, { api: () => Promise.reject(new Error('the server could not answer just now')) });
  const { engine, mod } = load(win);
  await doc.nw.onclick();
  await tick();
  want('a server that fails falls back to the device', mod.localRows(engine).length === 1,
    JSON.stringify(mod.localRows(engine)));
}

// 4. Import reads the file here and stores it, with no request.
{
  const doc = makeDoc();
  const win = makeWindow(doc);
  const { engine, mod } = load(win);
  doc.impf.files = [{ _text: JSON.stringify({ name: 'From a file', graph: { nodes: [{ id: 'a', type: 'trigger.manual' }], edges: [] } }) }];
  doc.impf.value = 'C:\\fakepath\\from-a-file.json';
  doc.impf.onchange({ target: doc.impf });
  const kept = mod.localRows(engine);
  want('Import keeps the file on the phone', kept.length === 1 && kept[0].name === 'From a file', JSON.stringify(kept));
  want('the import control is cleared for the next file', doc.impf.value === '', String(doc.impf.value));
}

// 5. A file that is not a workflow is refused in words, and nothing is stored.
{
  const doc = makeDoc(); const alerts = [];
  const win = makeWindow(doc, { alertLog: alerts });
  const { engine, mod } = load(win);
  doc.impf.files = [{ _text: 'not json at all' }];
  doc.impf.onchange({ target: doc.impf });
  want('a file that is not JSON is refused', mod.localRows(engine).length === 0 && /Import failed/.test(alerts[0] || ''),
    JSON.stringify(alerts));
}

// 6. Repainting does not duplicate the section, and a repaint after a connection returns does not hide it.
{
  const doc = makeDoc();
  const win = makeWindow(doc);
  const { engine, mod } = load(win);
  await doc.nw.onclick();
  const host = doc.list.parentNode;
  mod.render(doc, host, engine, null);
  mod.render(doc, host, engine, null);
  const boxes = host.children.filter((c) => c.id === 'sx-local');
  want('the section exists exactly once after three paints', boxes.length === 1, String(boxes.length));
  win.observers.forEach((cb) => cb());
  const after = host.children.filter((c) => c.id === 'sx-local');
  want('a repaint by the console keeps one section', after.length === 1, String(after.length));
}

// 7. A workflow that came from the server is not shown in the local section.
{
  const doc = makeDoc();
  const win = makeWindow(doc);
  const { engine, mod } = load(win);
  engine.data.workflows = [{ id: 'srv-1', name: 'From the server', graph: { nodes: [{ id: 'a', type: 'trigger.manual' }], edges: [] } }];
  mod.render(doc, doc.list.parentNode, engine, null);
  want('a server workflow is not painted as local', doc.querySelector('#sx-local') === null,
    'the section was painted with no local workflows');
}

// 8. The row's Run here goes to the device's own run function, with that workflow.
{
  const doc = makeDoc();
  let ran = null;
  const win = makeWindow(doc);
  const { engine, mod } = load(win);
  win.sxRunHere = (w, out) => { ran = w.name; out.textContent = 'Ran on this device: success, 2 step(s).'; };
  mod.install(win);
  await doc.nw.onclick();
  const box = doc.querySelector('#sx-local');
  const row = box.children.find((c) => c.className === 'sx-local-wf');
  const btn = row.children.find((c) => c.tagName === 'BUTTON');
  btn.onclick();
  want('Run here on a local row runs that workflow on the device', ran === 'Offline probe', String(ran));
  want('and says where it ran', row.text.includes('Ran on this device'), row.text);
}

// 9. A run that happened on the device is shown on the Runs screen, in its own words, with no server mention.
{
  const doc = makeDoc();
  const win = makeWindow(doc);
  const { engine, mod } = load(win);
  doc.querySelector = ((query) => (sel) => sel === '#tabs button.on' ? { textContent: 'Runs' } : query(sel))(doc.querySelector);
  engine.data.runs = [{ id: 'r1', name: 'Offline text probe', status: 'success', steps: [
    { node: 'start', type: 'trigger.manual', status: 'success', output: {} },
    { node: 'say', type: 'text', status: 'success', output: 'Offline text: on this device' }] }];
  mod.install(win);
  const box = doc.querySelector('#sx-local-runs');
  want('a device run is shown on the Runs screen', !!box, 'no section');
  want('it says where it ran, in the app own words',
    !!box && box.text.includes('Ran on this device') && box.text.includes('Offline text: on this device'), box ? box.text : '');
  want('no server language on a device run', !!box && !/server/i.test(box.text), box ? box.text : '');
  want('the account list is scoped, not hidden',
    !!doc.querySelector('#sx-local-scope') && doc.querySelector('#sx-local-scope').text.includes("Your account's runs"),
    'no scope line');
}

// 10. With no device runs, the Runs screen is left exactly as the console drew it.
{
  const doc = makeDoc();
  const win = makeWindow(doc);
  const { mod } = load(win);
  doc.querySelector = ((query) => (sel) => sel === '#tabs button.on' ? { textContent: 'Runs' } : query(sel))(doc.querySelector);
  mod.install(win);
  want('no section when nothing ran on the device',
    doc.querySelector('#sx-local-runs') === null && doc.querySelector('#sx-local-scope') === null,
    'a section was painted with no runs');
}

console.log(`local authoring: ${checks - bad} of ${checks} checks correct`);
process.exit(bad === 0 ? 0 : 1);
