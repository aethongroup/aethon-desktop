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
}

function makeDoc() {
  const body = new El('body');
  const view = body.appendChild(new El('div'));
  const list = view.appendChild(new El('div')); list.id = 'list';
  const nw = view.appendChild(new El('button')); nw.id = 'new'; nw.textContent = 'New';
  const imp = view.appendChild(new El('button')); imp.id = 'imp'; imp.textContent = 'Import';
  const impf = view.appendChild(new El('input')); impf.id = 'impf';
  const find = (sel) => {
    const want = sel.replace(/^#/, '');
    const walk = (n) => { if (n.id === want) return n; for (const c of n.children) { const got = walk(c); if (got) return got; } return null; };
    return walk(body);
  };
  return { body, view, list, nw, imp, impf, querySelector: find, createElement: (t) => new El(t) };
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
let bad = 0;
const want = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`); bad += ok ? 0 : 1; };

// 1. No server at all: New keeps the workflow on the phone, and the screen says what it is.
{
  const doc = makeDoc(); const alerts = [];
  const win = makeWindow(doc, { alertLog: alerts });
  const { engine, mod } = load(win);
  doc.nw.onclick();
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
  doc.nw.onclick();
  await tick();
  want('a server that answers creates nothing on the device', mod.localRows(engine).length === 0,
    JSON.stringify(mod.localRows(engine)));
}

// 3. The server failing: kept locally, not lost.
{
  const doc = makeDoc();
  const win = makeWindow(doc, { api: () => Promise.reject(new Error('the server could not answer just now')) });
  const { engine, mod } = load(win);
  doc.nw.onclick();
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
  doc.nw.onclick();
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
  doc.nw.onclick();
  const box = doc.querySelector('#sx-local');
  const row = box.children.find((c) => c.className === 'sx-local-wf');
  const btn = row.children.find((c) => c.tagName === 'BUTTON');
  btn.onclick();
  want('Run here on a local row runs that workflow on the device', ran === 'Offline probe', String(ran));
  want('and says where it ran', row.text.includes('Ran on this device'), row.text);
}

console.log(`local authoring: ${8 - bad} of 8 cases correct`);
process.exit(bad === 0 ? 0 : 1);
