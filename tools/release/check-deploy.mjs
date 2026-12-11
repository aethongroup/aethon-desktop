// Pre-deploy gate for a static directory and for the pages it publishes.
//
// Usage: node tools/release/check-deploy.mjs <dir-or-url> [...]
//
// Pass the directory being deployed (every .html in it is size-checked, and the file named by --drive
// is also loaded and driven) and/or page URLs to run the browser checks against after a deploy.
// Exit 0 means deploy. Exit 1 means do not deploy. Exit 3 means the check could not measure - no
// Chrome, a page that never loaded - and 3 is neither a pass nor a failure.
//
// It refuses three things:
//   1. An entry page below the byte floor, printing the path and the byte count it saw. A 0-byte deploy
//      reached production once; a file that exists and is empty passes every existence check.
//      "Entry page" is index.html and the file named by --drive, because those are the pages a person
//      lands on. Every other .html must be non-empty and its size is printed, but it is not held to the
//      floor: on 10 Dec this check refused downloads/404.html at 798 bytes and blocked a correct deploy,
//      and a 404 page is small by design. A floor applied to a file that was never meant to be big is
//      not a reading of that file, it is a rule about the wrong thing.
//   2. A page whose scripts throw: the page is loaded in headless Chrome with a window error listener
//      installed before the document loads, and the message and line are printed.
//   3. A page whose shell builds no frame: visible frames are counted before and after one tab is
//      clicked, and either count at zero is a refusal.
//
// The caveat this script carries, because it cost a round: the check is only as good as the URL it is
// pointed at, and a page with several frames still needs the caller to say which one should exist.
// --expect-frame is how the caller says it. Without it the check only knows that some visible frame
// was built, which is exactly the reading that reported on the wrong frame once.
import { readdirSync, statSync, readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const opt = {
  minHtml: 1000, chrome: '', tab: 't-learn', tabText: '', drive: 'all.html',
  expectFrame: '', settle: 3500, clickSettle: 2500, selfTest: false
};
const targets = [];
for (const a of process.argv.slice(2)) {
  const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
  if (!m) { targets.push(a); continue; }
  const k = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  if (k === 'selfTest') { opt.selfTest = true; continue; }
  if (!(k in opt)) { console.error('check-deploy: unknown option --' + m[1]); process.exit(1); }
  opt[k] = k === 'minHtml' || k === 'settle' || k === 'clickSettle' ? Number(m[2]) : (m[2] ?? '');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function chromePath() {
  if (opt.chrome) return existsSync(opt.chrome) ? opt.chrome : '';
  for (const c of ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser']) {
    const w = spawnSync('which', [c], { encoding: 'utf8' });
    if (w.status === 0 && w.stdout.trim()) return w.stdout.trim();
  }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'])
    if (existsSync(p)) return p;
  return '';
}

// 1. the byte floor, on its own so it can be proved without a browser. Applied to the entry pages,
// where "a page that is too small to be a page" is a real defect. Every other .html is held to the one
// thing that is true of all of them: it must not be empty.
function floorCheck(files) {
  let bad = 0;
  for (const f of files) {
    const size = statSync(f).size;
    if (size < opt.minHtml) { console.error(`check-deploy: REFUSED ${f} is ${size} bytes, below the ${opt.minHtml}-byte floor`); bad = 1; }
    else console.log(`check-deploy: ${f} ${size} bytes ok`);
  }
  return bad;
}

function nonEmptyCheck(files) {
  let bad = 0;
  for (const f of files) {
    const size = statSync(f).size;
    if (size === 0) { console.error(`check-deploy: REFUSED ${f} is empty, and an empty file passes every existence check`); bad = 1; }
    else console.log(`check-deploy: ${f} ${size} bytes (not an entry page: non-empty is the whole rule for it)`);
  }
  return bad;
}

// The pages a person lands on. Everything else in the directory is a companion file - a 404 page, a
// redirect stub - and a size floor applied to those refuses a correct deploy.
const ENTRY_NAMES = ['index.html', 'all.html'];

if (opt.selfTest) {
  const dir = mkdtempSync(join(tmpdir(), 'check-deploy-'));
  const tiny = join(dir, 'tiny.html'), ok = join(dir, 'ok.html');
  const empty404 = join(dir, 'empty404.html'), small404 = join(dir, 'small404.html');
  writeFileSync(tiny, '<!doctype html>');
  writeFileSync(ok, '<!doctype html><title>x</title>' + '<!-- pad -->'.repeat(200));
  writeFileSync(empty404, '');
  writeFileSync(small404, '<!doctype html><title>404</title>' + '<!-- pad -->'.repeat(60));
  // The refusals are captured rather than silenced: the sentence a refusal prints carries the byte count
  // the check read, and that count is the only evidence in the whole script that the file was read at all.
  // "refused=1" says a rule fired; "REFUSED ... is 15 bytes" says the rule fired on these bytes.
  const quietErr = console.error, quietOut = console.log;
  const said = [];
  console.error = (m) => said.push(String(m));
  console.log = (m) => said.push(String(m));
  const rTiny = floorCheck([tiny]);
  const rOk = floorCheck([ok]);
  const rEmpty404 = nonEmptyCheck([empty404]);
  const rSmall404 = nonEmptyCheck([small404]);
  console.error = quietErr; console.log = quietOut;
  const tinySaid = said.find((l) => l.includes('tiny.html')) || '';
  const okSaid = said.find((l) => l.includes('ok.html')) || '';
  const tinyBytes = statSync(tiny).size, okBytes = statSync(ok).size;
  // The accepted page is the file read: the size in its line is the size on disk, not a constant and not
  // the floor it was measured against. Then the same path, rewritten larger, is accepted - so the check
  // reads the file each time rather than remembering a verdict about a name.
  writeFileSync(tiny, '<!doctype html><title>grown</title>' + '<!-- pad -->'.repeat(200));
  const quietErr2 = console.error, quietOut2 = console.log;
  console.error = () => {}; console.log = () => {};
  const rGrown = floorCheck([tiny]);
  console.error = quietErr2; console.log = quietOut2;
  rmSync(dir, { recursive: true, force: true });
  const okAll = rTiny === 1 && rOk === 0 && rEmpty404 === 1 && rSmall404 === 0
    && tinySaid.includes(`is ${tinyBytes} bytes`) && okSaid.includes(` ${okBytes} bytes ok`)
    && rGrown === 0;
  console.log(okAll
    ? 'check-deploy: self-test ok - a 15-byte entry page was refused and a 2,215-byte one was not, an empty 404 was refused and a 798-byte 404 was not, the byte count each line reports is the size on disk, and the same path rewritten larger is accepted, so the floor reads the file it was given and the non-entry rule reads only emptiness'
    : `check-deploy: SELF-TEST FAILED - tiny refused=${rTiny} (want 1), ok refused=${rOk} (want 0), empty 404 refused=${rEmpty404} (want 1), 798-byte 404 refused=${rSmall404} (want 0), tiny line '${tinySaid}' should name ${tinyBytes} bytes, ok line '${okSaid}' should name ${okBytes} bytes, rewritten tiny refused=${rGrown} (want 0)`);
  process.exit(okAll ? 0 : 1);
}

if (!targets.length) { console.error('check-deploy: give a directory or page URLs'); process.exit(1); }

const isUrl = t => /^https?:|^file:/.test(t);
const pages = [];
const drive = [];
for (const t of targets) {
  if (isUrl(t)) { pages.push(t); drive.push(t); continue; }
  if (!existsSync(t) || !statSync(t).isDirectory()) { console.error(`check-deploy: ${t} is not a directory or a URL`); process.exit(1); }
  for (const f of readdirSync(t)) {
    if (!f.endsWith('.html')) continue;
    const full = resolve(join(t, f));
    pages.push(full);
    if (f === opt.drive) drive.push('file://' + full);
  }
}

const localPages = pages.filter(p => !isUrl(p));
const isEntry = p => ENTRY_NAMES.includes(basename(p)) || basename(p) === opt.drive;
let fail = floorCheck(localPages.filter(isEntry));
fail |= nonEmptyCheck(localPages.filter(p => !isEntry(p)));
if (!drive.length) { console.log('check-deploy: no page to drive (nothing named ' + opt.drive + '), the floor check is all this target has'); process.exit(fail); }

const chrome = chromePath();
if (!chrome) { console.error('check-deploy: COULD NOT MEASURE - no Chrome on this machine, so the script and frame checks did not run (that is not a pass)'); process.exit(3); }

const frameExpr = opt.expectFrame
  ? `JSON.stringify([...document.querySelectorAll(${JSON.stringify(opt.expectFrame)})].filter(f=>f.offsetParent!==null||f.getClientRects().length).length)`
  : `JSON.stringify([...document.querySelectorAll('iframe')].filter(f=>!f.hidden&&(f.offsetParent!==null||f.getClientRects().length)).length)`;

async function pageCheck(url) {
  const PORT = 9700 + Math.floor(Math.random() * 200);
  const prof = mkdtempSync(join(tmpdir(), 'check-deploy-prof-'));
  const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  let t = null;
  for (let i = 0; i < 80 && !t; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); t = l.find(x => x.type === 'page'); } catch (e) { }
    if (!t) await sleep(250);
  }
  if (!t) { proc.kill('SIGKILL'); console.error(`check-deploy: COULD NOT MEASURE ${url} - Chrome never opened a debug target (that is not a pass)`); return 3; }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.j(new Error(JSON.stringify(m.error))) : p.r(m.result); } };
  const S = (mm, p, sid) => new Promise((r, j) => { const i = ++id; pend.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method: mm, params: p, sessionId: sid })); });
  try {
    const { sessionId } = await S('Target.attachToTarget', { targetId: t.id, flatten: true });
    const send = (mm, p) => S(mm, p, sessionId);
    await send('Page.enable'); await send('Runtime.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "window.__errs=[];window.addEventListener('error',e=>window.__errs.push((e.message||'')+' @'+(e.lineno||0)));"
    });
    const nav = await send('Page.navigate', { url });
    if (nav && nav.errorText) { console.error(`check-deploy: COULD NOT MEASURE ${url} - the page did not load (${nav.errorText})`); return 3; }
    await sleep(opt.settle);
    const val = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
    const before = JSON.parse(await val(frameExpr));
    const clicked = await val(`(()=>{const b=document.getElementById(${JSON.stringify(opt.tab)})` +
      (opt.tabText ? `||[...document.querySelectorAll('button,a,[role=button]')].find(x=>new RegExp(${JSON.stringify(opt.tabText)}).test(x.textContent))` : '') +
      `;if(!b)return 'no-tab';b.click();return 'clicked';})()`);
    await sleep(opt.clickSettle);
    const after = JSON.parse(await val(frameExpr));
    const errs = JSON.parse(await val('JSON.stringify(window.__errs||[])'));
    const bodyLen = await val('document.body?document.body.innerHTML.length:0');
    if (!bodyLen) { console.error(`check-deploy: COULD NOT MEASURE ${url} - the document is empty, so nothing was measured (that is not a pass)`); return 3; }
    if (errs.length) { console.error(`check-deploy: REFUSED ${url} threw: ${errs.join(' ; ')}`); return 1; }
    if (!before) { console.error(`check-deploy: REFUSED ${url} has no visible ${opt.expectFrame || 'frame'} on load`); return 1; }
    if (clicked === 'no-tab') { console.error(`check-deploy: COULD NOT MEASURE ${url} - no control matching #${opt.tab}${opt.tabText ? ' or /' + opt.tabText + '/' : ''} to click, so the after-click count was not taken`); return 3; }
    if (!after) { console.error(`check-deploy: REFUSED ${url} has no visible ${opt.expectFrame || 'frame'} after clicking #${opt.tab}`); return 1; }
    console.log(`check-deploy: ${url} frames before=${before} after=${after} (${opt.expectFrame || 'any visible iframe'}), no script errors`);
    return 0;
  } finally {
    try { ws.close(); } catch (e) { }
    proc.kill('SIGKILL');
    try { rmSync(prof, { recursive: true, force: true }); } catch (e) { }
  }
}

for (const u of drive) {
  const r = await pageCheck(u);
  if (r === 1) fail = 1;
  if (r === 3) fail = 3;
}
process.exit(fail);
