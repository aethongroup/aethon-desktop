// Every stylesheet the site serves, and the inline style blocks in index.html, scanned for a :has()
// selector in a rule. A WebView older than Chrome 105 refuses to parse one and the stylesheet drops
// the whole rule, so a :has() rule is not a rule that renders differently on those devices - it is a
// rule that does not exist there. LUCID's six were converted to attributes written by index.html's
// sync script on 2026-12-15; a seventh survived in the inline style block, because the fleet read
// counted the two stylesheets and nobody counted the page. This is the check that counts the page.
//
// A comment that explains :has() is not a rule. The scanner strips comments and proves on a planted
// pair that it can tell them apart, so a clean result is the scanner looking and finding nothing, not
// the scanner being unable to look.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', 'lucid-web');

// Blank the comments without moving any line: a report that names the wrong line sends the next person
// to the wrong rule.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

function scan(text) {
  const clean = stripComments(text);
  const out = [];
  clean.split('\n').forEach((line, i) => { if (/:has\(/.test(line)) out.push({ line: i + 1, text: line.trim() }); });
  return out;
}

// ---- the planted pair: a rule is seen, a comment is not ----
let broken = 0;
const plantRule = 'body:has(#otacard.up) .messages{padding-bottom:84px}';
const plantComment = '/* body:has(#otacard.up) .messages{padding-bottom:84px} */\n.messages{padding-bottom:0}';
const seeRule = scan(plantRule).length;
const seeComment = scan(plantComment).length;
if (seeRule !== 1) { console.log(`FAIL: the scanner cannot see a :has() rule (planted one, found ${seeRule})`); broken++; }
if (seeComment !== 0) { console.log(`FAIL: the scanner flags a :has() inside a comment (planted one, found ${seeComment})`); broken++; }
if (broken) { console.log('FAIL: the scanner cannot tell a rule from a comment, so its result means nothing'); process.exit(1); }

// ---- the real scan ----
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.css')) files.push(p);
  }
})(WEB);
const page = join(WEB, 'index.html');
const html = fs.readFileSync(page, 'utf8');

let hits = 0;
for (const f of files) {
  for (const h of scan(fs.readFileSync(f, 'utf8'))) {
    console.log(`FAIL: ${f.replace(WEB + '/', 'lucid-web/')}:${h.line} has a :has() rule: ${h.text}`);
    hits++;
  }
}
// The inline style blocks, and any style="" attribute: the page carries rules too.
const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
for (const b of styleBlocks) {
  const before = html.slice(0, b.index).split('\n').length;
  for (const h of scan(b[1])) {
    console.log(`FAIL: lucid-web/index.html:${before + h.line - 1} has a :has() rule in an inline style block: ${h.text}`);
    hits++;
  }
}
html.split('\n').forEach((line, i) => {
  if (/style="[^"]*:has\(/.test(line)) { console.log(`FAIL: lucid-web/index.html:${i + 1} has a :has() in a style attribute: ${line.trim().slice(0, 160)}`); hits++; }
});

const scanned = files.length + styleBlocks.length;
if (hits) { console.log(`FAIL: ${hits} :has() rule(s) an old WebView would drop, across ${scanned} stylesheet(s) and inline block(s)`); process.exit(1); }
if (scanned < 8) { console.log(`FAIL: only ${scanned} stylesheet(s) found; the scan did not reach the site's styles`); process.exit(1); }
console.log(`PASS: no :has() rule in ${files.length} stylesheet(s) or ${styleBlocks.length} inline style block(s), and the scanner proves it can see one`);
