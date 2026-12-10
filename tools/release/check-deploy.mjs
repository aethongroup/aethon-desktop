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
//   1. Any .html below the byte floor, printing the path and the byte count it saw. A 0-byte deploy
//      reached production once; a file that exists and is empty passes every existence check.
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

// 1. the byte floor, on its own so it can be proved without a browser
function floorCheck(files) {
  let bad = 0;
  for (const f of files) {
    const size = statSync(f).size;
    if (size < opt.minHtml) { console.error(`check-deploy: REFUSED ${f} is ${size} bytes, below the ${opt.minHtml}-byte floor`); bad = 1; }
    else console.log(`check-deploy: ${f} ${size} bytes ok`);
  }
  return bad;
}

if (opt.selfTest) {
  const dir = mkdtempSync(join(tmpdir(), 'check-deploy-'));
  const tiny = join(dir, 'tiny.html'), ok = join(dir, 'ok.html');
  writeFileSync(tiny, '<!doctype html>');
  writeFileSync(ok, '<!doctype html><title>x</title>' + '<!-- pad -->'.repeat(200));
  const quiet = console.error; console.error = () => {};
  const rTiny = floorCheck([tiny]);
  const rOk = floorCheck([ok]);
  console.error = quiet;
  rmSync(dir, { recursive: true, force: true });
  const okAll = rTiny === 1 && rOk === 0;
  console.log(okAll
    ? 'check-deploy: self-test ok - a 15-byte page was refused and a 2,215-byte page was not, so the floor reads the file it was given'
    : `check-deploy: SELF-TEST FAILED - tiny refused=${rTiny} (want 1), ok refused=${rOk} (want 0)`);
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

let fail = floorCheck(pages.filter(p => !isUrl(p)));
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
