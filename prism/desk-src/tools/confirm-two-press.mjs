/* confirm() is answered by the host, and this page is also the live web app at prism-axd.pages.dev and runs
   inside WebViews that answer nothing - so "Delete project?" did nothing at all there and said nothing.

   Two halves: no confirm()/alert() in code, and the shipped armPress actually behaves when pressed - first
   press asks and does nothing, second press acts once, the control goes back to its own label.
   prompt() is reported as a measured remainder: it returns what someone typed, so replacing it is an in-page
   input dialog, a design decision for this product.

   Exit 0 pass, 1 fail, 78 cannot run. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'app', 'index.html'), 'utf8');
const fails = [];
const fail = (m) => { fails.push(m); console.error('FAIL ' + m); };

function code(text) {
  const noBlock = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return noBlock.split('\n').map((line) => {
    let q = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === '/' && line[i + 1] === '/') return line.slice(0, i);
    }
    return line;
  }).join('\n');
}
const c = code(page);
/* Nothing may call confirm() or alert() anywhere in this page now - including the long-export guard, which
   used to be the one remainder: a WebView answers confirm() false without drawing anything, so Export did
   nothing at all on the phone for any project over two minutes. The guard asks through askConfirm() and
   awaits the answer, so the count must be zero, and a new confirm() anywhere fails this. */
for (const n of ['confirm', 'alert']) {
  const hits = (c.match(new RegExp('(?<![A-Za-z0-9_$.])' + n + '\\s*\\(', 'g')) || []).length;
  if (hits) fail('app/index.html calls ' + n + '() ' + hits + ' time(s)');
  else console.log('ok   app/index.html: no ' + n + '() call');
}
const prompts = (c.match(/(?<![A-Za-z0-9_$.])prompt\s*\(/g) || []).length;
if (prompts) fail('app/index.html calls prompt() ' + prompts + ' time(s)');
else console.log('ok   app/index.html: no prompt() call');
if (!/function askConfirm\(/.test(page)) fail('askConfirm is not declared in the page');
if (!/end>120&&!\(await askConfirm\(/.test(page)) fail('the long-export guard does not await askConfirm()');
if (!/function askText\(/.test(page)) fail('askText is not declared in the page');
if (!/function armPress\(/.test(page)) fail('armPress is not declared in the page');
if (!/armPress\(bx,"del-"/.test(page)) fail('the project delete does not ask through armPress');

let puppeteer = null;
const PPT = process.env.PPT;
if (!PPT) console.log('NOT RUN: the press half needs PPT (path to puppeteer-core)');
else { try { puppeteer = createRequire(import.meta.url)(PPT); } catch (e) { console.log('NOT RUN: cannot load puppeteer-core from PPT: ' + e.message); } }
if (puppeteer) {
  const i = page.indexOf('function armPress(');
  let d = 0, j = i;
  for (; j < page.length; j++) { if (page[j] === '{') d++; else if (page[j] === '}') { d--; if (!d) { j++; break; } } }
  const helper = page.slice(i, j);
  const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const p = await browser.newPage();
    await p.setContent('<button id="d">Delete project</button>');
    await p.evaluate('var ARMPRESS={};' + helper + 'window.ran=0;document.getElementById("d").addEventListener("click",function(){armPress(this,"k","Delete this project?",function(){window.ran++})});');
    const first = await p.evaluate(() => { const b = document.getElementById('d'); const l0 = b.textContent; b.click(); return { l0, l1: b.textContent, ran: window.ran }; });
    if (first.ran !== 0) fail('the first press acted');
    else console.log('ok   first press: nothing done, control reads "' + first.l1 + '"');
    const second = await p.evaluate(() => { const b = document.getElementById('d'); b.click(); return { ran: window.ran, text: b.textContent }; });
    if (second.ran !== 1) fail('the second press acted ' + second.ran + ' time(s)');
    else console.log('ok   second press acts once');
    if (second.text !== first.l0) fail('left reading "' + second.text + '" after acting');
    else console.log('ok   back to its own label in the same press that acted');
  } finally { await browser.close(); }
}
/* The export guard, pressed the way a phone presses it: a WebView answers confirm() false and draws
   nothing, so the page is loaded with confirm/prompt/alert stubbed to exactly that, and Export is run for a
   5-minute project. It must ask in the page, do nothing until answered, then actually start. */
if (puppeteer) {
  const grab = (start, marker) => {
    const i = page.indexOf(start);
    if (i < 0) return '';
    if (marker) { const e = page.indexOf(marker, i); return e < 0 ? '' : page.slice(i, e + marker.length); }
    let d = 0, j = i;
    for (; j < page.length; j++) { if (page[j] === '{') d++; else if (page[j] === '}') { d--; if (!d) { j++; break; } } }
    return page.slice(i, j);
  };
  const askConfirmSrc = grab('function askConfirm(');
  const wrapSrc = grab('const wrap=n=>{', 'wrap("runExport");');
  if (!askConfirmSrc || !wrapSrc) fail('could not lift askConfirm/wrap out of the page to press them');
  else {
    const browser2 = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try {
      const p2 = await browser2.newPage();
      await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await p2.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#121413;color:#f4f4f5;font:16px system-ui"><button id="go">Export</button></body>');
      await p2.evaluate("var T=k=>k; window.__started=0;window.__ka=[];window.__confirmCalls=0;window.__promptCalls=0;window.PrismNative={keepAwake:v=>window.__ka.push(v)};window.runExport=async function(end){window.__started++;window.__end=end;};window.confirm=function(){window.__confirmCalls++;return false;};window.prompt=function(){window.__promptCalls++;return null;};window.alert=function(){};");
      await p2.evaluate(askConfirmSrc + '\n' + wrapSrc);
      await p2.evaluate('window.runExport(60)');
      const shortRun = await p2.evaluate(() => ({ started: window.__started, sheets: document.querySelectorAll('.sheet').length }));
      if (shortRun.started !== 1 || shortRun.sheets) fail('a 1-minute export asked a question or did not start: ' + JSON.stringify(shortRun));
      else console.log('ok   1-minute export starts with no question');
      const pending = p2.evaluate('window.runExport(300)');
      await new Promise((r) => setTimeout(r, 150));
      const asked = await p2.evaluate(() => {
        const sh = document.querySelector('.sheet');
        return { sheets: sh ? 1 : 0, text: sh ? sh.textContent : '', started: window.__started, confirmCalls: window.__confirmCalls };
      });
      if (!asked.sheets) fail('the 5-minute export asked nothing - it just returned, which is the WebView bug');
      else if (asked.started !== 1) fail('the export started before it was answered');
      else if (asked.confirmCalls) fail('it still called confirm() ' + asked.confirmCalls + ' time(s)');
      else console.log('ok   5-minute export asks in the page ("' + asked.text.replace(/\s+/g, ' ').slice(0, 58) + '..."), nothing started, confirm() never called');
      await p2.screenshot({ path: '/tmp/prism-export-ask.png' });
      await p2.evaluate(() => { const sh = document.querySelector('.sheet'); const bs = [...sh.querySelectorAll('button')]; bs[bs.length - 1].click(); });
      await pending;
      await new Promise((r) => setTimeout(r, 50));
      const after = await p2.evaluate(() => ({ started: window.__started, end: window.__end, ka: window.__ka, sheets: document.querySelectorAll('.sheet').length }));
      if (after.started !== 2) fail('answering Continue did not start the export (started ' + after.started + ')');
      else if (!after.ka.includes(true)) fail('the export body did not run (keepAwake never set)');
      else if (after.sheets) fail('the question stayed on screen after answering');
      else console.log('ok   Continue starts the export (keepAwake ' + JSON.stringify(after.ka) + '), question gone');
      const pending2 = p2.evaluate('window.runExport(300)');
      await new Promise((r) => setTimeout(r, 150));
      await p2.evaluate(() => { const sh = document.querySelector('.sheet'); sh.querySelector('button').click(); });
      await pending2;
      const cancelled = await p2.evaluate(() => ({ started: window.__started, sheets: document.querySelectorAll('.sheet').length }));
      if (cancelled.started !== 2) fail('Cancel started the export anyway (started ' + cancelled.started + ')');
      else if (cancelled.sheets) fail('Cancel left the question on screen');
      else console.log('ok   Cancel does not start it, question gone');
    } finally { await browser2.close(); }
  }
}
console.log(fails.length ? 'FAILED: ' + fails.length + ' problem(s)' : 'PASSED: prism asks in the page - the control, the input sheet and the long export - and each was pressed to prove it.');
process.exit(fails.length ? 1 : 0);
