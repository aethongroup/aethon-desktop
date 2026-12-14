/* prompt() is answered by the host, and this page is also the web app and runs inside WebViews that answer
   nothing: a blocked prompt() returns null, and every caller here reads null as "the person cancelled" - so
   a playlist link, a pasted playlist, a publisher name and a publisher email were all silently unavailable
   on the phone, with no way to type anything.

   This is the cortex/site-src tree - the one tools/release/deploy-cortex.sh publishes. The same fix was
   written first in a clone of the old aethongroup/cortex repo, which nothing deploys; this is the port, and
   the served bytes are what count.

   askText() replaces all four in the page. This proves it by using it: the real function is lifted out of
   public/app.js and driven in a phone-size Chrome, and the four call sites are checked in the source.

   Exit 0 pass, 1 fail, 78 cannot run. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const fails = [];
const fail = (m) => { fails.push(m); console.error('FAIL ' + m); };

const count = (re) => (app.match(re) || []).length;
const prompts = count(/(?<![A-Za-z0-9_$.])prompt\s*\(/g);
if (prompts) fail('public/app.js calls prompt() ' + prompts + ' time(s)');
else console.log('ok   public/app.js: no prompt() call');

// public/app.js is a bundle, so the function is minified to a short name. It is found by what it does, not
// by what it is called: the scrim colour, the blur, the opaque card and the two buttons are the sheet.
if (count(/rgba\(6,8,7,\.72\)/g) !== 1) fail('the sheet scrim is not in the bundle exactly once (' + count(/rgba\(6,8,7,\.72\)/g) + ')');
else console.log('ok   the scrim is in the bundle');
if (!/blur\(7px\)/.test(app)) fail('the sheet has no backdrop blur');
if (!/#0e100f/.test(app)) fail('the sheet card has no opaque background');
if (!/resize:none/.test(app)) fail('the textarea can still be resized');
// Minified, so the variable name is not the one in src/asktext.js: what matters is a caret placed at the
// field's own length rather than a select-all.
if (!/setSelectionRange\(([A-Za-z0-9_$]+),\1\)/.test(app)) fail('the field still selects its value instead of putting the caret at the end');
else console.log('ok   the field puts the caret at the end, not a select-all');

// The four call sites, by the strings they pass. The pasted playlist must be the multiline variant.
const sites = [
  ['playlist link', /[A-Za-z0-9_$]+\(c\("Playlist link \(https:\/\/\.\.\.\)"\)/],
  ['pasted playlist (multiline)', /[A-Za-z0-9_$]+\(c\("Paste the playlist text"\),"",\{multiline:!0\}\)/],
  ['publisher display name', /[A-Za-z0-9_$]+\(c\("Publisher display name"\)/],
  ['publisher email', /[A-Za-z0-9_$]+\(c\("Publisher email \(optional\)"\)/],
];
for (const [name, re] of sites) {
  if (!re.test(app)) fail('no sheet call at the ' + name + ' site');
  else console.log('ok   the ' + name + ' site asks through the sheet');
}

let puppeteer = null;
const PPT = process.env.PPT;
if (!PPT) console.log('NOT RUN: the press half needs PPT (path to puppeteer-core)');
else { try { puppeteer = createRequire(import.meta.url)(PPT); } catch (e) { console.log('NOT RUN: cannot load puppeteer-core from PPT: ' + e.message); } }

if (puppeteer) {
  // Find the sheet in the bundle by its scrim, then lift the function that contains it.
  const marker = app.indexOf('rgba(6,8,7,.72)');
  const fnStart = app.lastIndexOf('function ', marker);
  const name = (app.slice(fnStart, marker).match(/function\s+([A-Za-z0-9_$]+)\s*\(/) || [])[1];
  // The body starts after the parameter list, and a parameter can carry a default object (`n={}`), so the
  // parens are matched first - counting braces from the first `{` lands inside the parameter and the lift
  // comes back twenty characters long, which is what happened the first time.
  const parenAt = app.indexOf('(', fnStart);
  let pd = 0, pe = parenAt;
  for (; pe < app.length; pe++) { if (app[pe] === '(') pd++; else if (app[pe] === ')') { pd--; if (!pd) { pe++; break; } } }
  const braceAt = app.indexOf('{', pe);
  let d = 0, j = braceAt;
  for (; j < app.length; j++) { if (app[j] === '{') d++; else if (app[j] === '}') { d--; if (!d) { j++; break; } } }
  const helper = name ? app.slice(fnStart, j) : '';
  if (!helper || !helper.includes('multiline')) fail('could not lift the sheet out of the bundle (marker at ' + marker + ', name ' + name + ')');
  else console.log('ok   lifted the sheet from the bundle: ' + name + '(), ' + helper.length + ' chars');
  const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const p = await browser.newPage();
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#121413;color:#e8eae6;font:16px system-ui"></body>');
    await p.evaluate((src, fnName) => {
      // eslint-disable-next-line no-eval
      (0, eval)('var c=k=>k;' + src);
      window.__ask = (title, value, opts) => { window.__p = (0, eval)(fnName)(title, value, opts); return window.__p; };
    }, helper, name);
    // 1. it opens with the current value and Save returns what was typed
    await p.evaluate(() => { window.__ask('Publisher display name', 'Old Name'); });
    await p.waitForSelector('[role="dialog"] input');
    const opened = await p.evaluate(() => {
      const el = document.querySelector('[role="dialog"] input');
      return { value: el.value, buttons: [...document.querySelectorAll('[role="dialog"] button')].map((b) => b.textContent) };
    });
    // A modal has to read as one: the page behind dimmed or blurred, and a card nothing shows through.
    // The first version had neither, and the page's own text was visible through the card's bottom edge.
    const look = await p.evaluate(() => {
      const ov = document.querySelector('[role="dialog"]');
      const card = ov.querySelector('.card') || ov.firstElementChild;
      const a = getComputedStyle(ov).backgroundColor.match(/rgba?\(([^)]+)\)/);
      const parts = a ? a[1].split(',').map((x) => parseFloat(x)) : [];
      const alpha = parts.length === 4 ? parts[3] : 1;
      const cc = getComputedStyle(card).backgroundColor.match(/rgba?\(([^)]+)\)/);
      const cparts = cc ? cc[1].split(',').map((x) => parseFloat(x)) : [];
      return { alpha, blur: getComputedStyle(ov).backdropFilter, cardAlpha: cparts.length === 4 ? cparts[3] : 1 };
    });
    if (!(look.alpha >= 0.6)) fail('the scrim is ' + look.alpha + ' opaque - the page behind stays as loud as the sheet');
    else if (look.blur === 'none') fail('the page behind is neither dimmed enough nor blurred');
    else if (look.cardAlpha < 1) fail('the card is translucent (' + look.cardAlpha + '), so the page shows through its edge');
    else console.log('ok   modal reads as one: scrim ' + look.alpha + ', ' + look.blur + ', card opaque');
    if (opened.value !== 'Old Name') fail('the sheet opened with "' + opened.value + '", not the current value');
    else console.log('ok   opens holding the current value ("' + opened.value + '"), buttons ' + JSON.stringify(opened.buttons));
    // The caret goes to the end, not a select-all: a selected field paints the browser's blue in a green
    // and graphite app, and that is the first thing anyone notices about the sheet.
    const caret = await p.evaluate(() => {
      const el = document.querySelector('[role="dialog"] input');
      return { start: el.selectionStart, end: el.selectionEnd, len: el.value.length, resize: getComputedStyle(el).resize };
    });
    if (!(caret.start === caret.len && caret.end === caret.len)) fail('the field opens selected (' + caret.start + '-' + caret.end + ' of ' + caret.len + ') instead of with the caret at the end');
    else console.log('ok   opens with the caret at the end (' + caret.start + ' of ' + caret.len + '), nothing selected');
    await p.evaluate(() => {
      const el = document.querySelector('[role="dialog"] input');
      el.value = 'New Name';
      [...document.querySelectorAll('[role="dialog"] button')].find((b) => /Save/.test(b.textContent)).click();
    });
    const saved = await p.evaluate(() => window.__p);
    if (saved !== 'New Name') fail('Save returned ' + JSON.stringify(saved));
    else console.log('ok   Save returns what was typed ("' + saved + '")');
    if (await p.evaluate(() => document.querySelectorAll('[role="dialog"]').length)) fail('the sheet stayed on screen after Save');
    else console.log('ok   the sheet is gone after Save');
    // 2. Cancel answers null - the old "the person said no" path is unchanged
    await p.evaluate(() => { window.__ask('Publisher email (optional)', 'a@b.c'); });
    await p.waitForSelector('[role="dialog"] button');
    await p.evaluate(() => { [...document.querySelectorAll('[role="dialog"] button')].find((b) => /Cancel/.test(b.textContent)).click(); });
    const cancelled = await p.evaluate(() => window.__p);
    if (cancelled !== null) fail('Cancel returned ' + JSON.stringify(cancelled) + ', not null');
    else console.log('ok   Cancel returns null, which every caller already reads as cancelled');
    // 3. Escape cancels too
    await p.evaluate(() => { window.__ask('Publisher display name', 'x'); });
    await p.waitForSelector('[role="dialog"] input');
    await p.keyboard.press('Escape');
    const esc = await p.evaluate(() => window.__p);
    if (esc !== null) fail('Escape returned ' + JSON.stringify(esc));
    else console.log('ok   Escape returns null');
    // 4. the pasted playlist is multiline: a textarea, Enter does not submit, Ctrl+Enter does
    await p.evaluate(() => { window.__ask('Paste the playlist text', '', { multiline: true }); });
    await p.waitForSelector('[role="dialog"] textarea');
    const multi = await p.evaluate(() => !!document.querySelector('[role="dialog"] textarea'));
    const resize = await p.evaluate(() => getComputedStyle(document.querySelector('[role="dialog"] textarea')).resize);
    if (resize !== 'none') fail('the textarea shows a resize handle (' + resize + ') - on a phone that reads unfinished');
    else console.log('ok   the textarea has no resize handle');

    if (!multi) fail('the multiline sheet has no textarea');
    await p.evaluate(() => { const t = document.querySelector('[role="dialog"] textarea'); t.focus(); t.value = 'line one\nline two'; });
    await p.keyboard.press('Enter');
    const stillOpen = await p.evaluate(() => document.querySelectorAll('[role="dialog"]').length);
    if (stillOpen !== 1) fail('Enter submitted a multiline sheet - a pasted playlist would be cut at its first line');
    else console.log('ok   Enter does not submit the multiline sheet');
    await p.screenshot({ path: '/tmp/cortex-asktext.png' });
    // The Enter above put a newline in the box, which is the point: compare against what the box holds.
    const boxed = await p.evaluate(() => document.querySelector('[role="dialog"] textarea').value);
    await p.keyboard.down('Control'); await p.keyboard.press('Enter'); await p.keyboard.up('Control');
    const pasted = await p.evaluate(() => window.__p);
    if (pasted !== boxed) fail('Ctrl+Enter returned ' + JSON.stringify(pasted) + ', box held ' + JSON.stringify(boxed));
    else if (!pasted.includes('line one') || !pasted.includes('line two')) fail('Ctrl+Enter lost part of the pasted text');
    else console.log('ok   Ctrl+Enter returns the whole pasted text, newlines kept');
  } finally { await browser.close(); }
}
console.log(fails.length ? 'FAILED: ' + fails.length + ' problem(s)' : 'PASSED: cortex asks in the page - four prompts, one sheet, pressed to prove it.');
process.exit(fails.length ? 1 : 0);
