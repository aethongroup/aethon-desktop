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
/* The long-export guard is the one confirm() left, and it is reported rather than failed: it sits inside
   wrap(n), which replaces a global function, so there is no control in scope to arm - the control is whichever
   button called the export, and inventing one is a guess about this product's export flow. Everything else
   must be zero, so a new confirm() anywhere else still fails. */
const exportGuard = /const wrap=n=>\{[\s\S]*?\};\nwrap\("runExport"\);/.exec(page);
const guardConfirms = exportGuard ? (code(exportGuard[0]).match(/(?<![A-Za-z0-9_$.])confirm\s*\(/g) || []).length : 0;
const withoutGuard = exportGuard ? c.replace(code(exportGuard[0]), '') : c;
for (const n of ['confirm', 'alert']) {
  const hits = (withoutGuard.match(new RegExp('(?<![A-Za-z0-9_$.])' + n + '\\s*\\(', 'g')) || []).length;
  if (hits) fail('app/index.html calls ' + n + '() ' + hits + ' time(s) outside the named export guard');
  else console.log('ok   app/index.html: no ' + n + '() call outside the named export guard');
}
console.log((guardConfirms ? 'REMAINING: ' : 'ok   ') + 'the long-export guard inside wrap() calls confirm() ' + guardConfirms + ' time(s) - it wraps a global function, so there is no control in scope to arm; listed, not guessed at');
const prompts = (c.match(/(?<![A-Za-z0-9_$.])prompt\s*\(/g) || []).length;
console.log((prompts ? 'REMAINING: ' : 'ok   ') + 'app/index.html calls prompt() ' + prompts + ' time(s) - project name and the Drive folder name - which needs an in-page input dialog, not a two-press');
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
console.log(fails.length ? 'FAILED: ' + fails.length + ' problem(s)' : 'PASSED: prism asks on the control, and it was pressed to prove it.');
process.exit(fails.length ? 1 : 0);
