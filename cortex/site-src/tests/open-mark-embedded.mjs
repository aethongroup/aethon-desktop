// Fails the build when the opening screens can go blank, or when the embedded mark has drifted from
// the mark file it is supposed to be.
//
// Two faults happened once and are cheap to catch here:
//  1. a mark that is fetched, or whose background is assigned inside a load callback, so the overlay
//     is up with nothing on it - a blank dark window, worse than the platform splash it replaces;
//  2. an embed edited by hand or never regenerated after the source mark changed.
import { readFileSync, existsSync } from 'node:fs';
import { whyFailed } from '../../../tools/ci/child-failure.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TARGETS = [
  { file: 'public/cortex-open.js', name: 'THUMB', source: 'public/cortex-mark.png', create: /cssText\s*=/, use: /background:url\(' \+ THUMB \+ '\)/ },
  { file: 'public/aethon-splash.js', name: 'DEFAULT_MARK', source: 'public/icon-512.png', create: /cssText=/, use: /background:url\('\+DEFAULT_MARK\+'\)/ },
];
const fails = [];
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

for (const t of TARGETS) {
  const text = readFileSync(path.join(ROOT, t.file), 'utf8');
  const m = text.match(new RegExp(`var ${t.name}\\s*=\\s*'([^']*)'`));
  if (!m) { fails.push(`${t.file}: ${t.name} is gone`); continue; }
  const value = m[1];
  if (!value.startsWith('data:image/webp;base64,')) fails.push(`${t.file}: ${t.name} is not an inline webp data URI`);
  const bytes = Buffer.from(value.split(',')[1] || '', 'base64');
  if (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.subarray(8, 12).toString() !== 'WEBP') {
    fails.push(`${t.file}: ${t.name} does not decode to a webp`);
  }
  // the layer must be created WITH its background: the assignment has to sit in the statement that
  // builds the element, not inside a load or decode callback
  if (!t.use.test(text)) fails.push(`${t.file}: the mark is not assigned in the statement that creates the layer`);
  const cb = text.match(/onload\s*=\s*function[\s\S]{0,240}?backgroundImage\s*=/g) || [];
  if (cb.length && !/upgrade|replace/i.test(text.slice(0, text.indexOf('onload')))) {
    // an onload that sets the background is only allowed as an upgrade after a creation-time mark,
    // which the check above already proved; this keeps the intent visible in the source
    fails.push(`${t.file}: a load callback sets the mark background without saying it is an upgrade`);
  }
  const hashFile = path.join(ROOT, 'tools/open-mark.hash');
  const recorded = existsSync(hashFile) ? readFileSync(hashFile, 'utf8') : '';
  const line = recorded.split('\n').find((l) => l.endsWith('  ' + t.source));
  if (!line) fails.push(`tools/open-mark.hash has no entry for ${t.source}`);
  else if (line.split('  ')[0] !== sha(path.join(ROOT, t.source))) fails.push(`${t.source} changed since the mark was embedded`);
}

// CORTEX opens with its own screen, and this is what keeps it from silently disappearing again. From
// 2026-12-08 this file asserted the opposite, as an absence: the platform splash was the whole opening and
// the payload had to paint no mark of its own (the wrapper agent's 5.16.9 frames). The parent reversed that
// on 2026-12-09 10:43 - an opening that is written and never shown is worse than either choice - so the rule
// is now asserted as a presence, with the same reason recorded: if index.html stops loading the opening, or
// stops starting it, the build fails instead of quietly shipping an app that opens with nothing.
const htmlPath = path.join(ROOT, 'public/index.html');
if (existsSync(htmlPath)) {
  const html = readFileSync(htmlPath, 'utf8');
  if (!/cortex-open\.js/.test(html)) fails.push('public/index.html no longer loads cortex-open.js: CORTEX would open with no screen of its own');
  if (!/data-open\s*=/.test(html)) fails.push('public/index.html loads the opening without data-open: the module would never start');
  if (/data-mark\s*=/.test(html)) fails.push('public/index.html passes data-mark: the opening must draw its embedded mark, not a fetched one');
  if (/id="cortexboot"/.test(html)) fails.push('public/index.html carries the #cortexboot layer: the module owns the first frame and this would be a second layer');
  if (/cortex-mark\.png/.test(html)) fails.push('public/index.html preloads cortex-mark.png: that puts a fetch in front of the embedded first frame');
  if (!/background:#04100b/i.test(html)) fails.push('public/index.html no longer sets the flat #04100b background the opening paints on');
  // the overlay must never take the first tap: pointer-events:none for its whole life
  const co = readFileSync(path.join(ROOT, 'public/cortex-open.js'), 'utf8');
  if (!/pointer-events:none/.test(co)) fails.push('cortex-open.js: the opening no longer declares pointer-events:none, so it could eat the first tap');
}
{
  const co = readFileSync(path.join(ROOT, 'public/cortex-open.js'), 'utf8');
  const lines = co.split('\n');
  const createLine = lines.find((l) => l.includes("background:url(' + THUMB + ')"));
  if (createLine && /o\.mark|\+\s*mark\b|url\('\s*\+\s*mark/.test(createLine)) {
    fails.push('cortex-open.js: the creation statement draws a caller mark instead of the embed');
  }
  // the fetch of the upgrade file must start only after the layer already carries the embed
  const createAt = co.indexOf("background:url(' + THUMB + ')");
  const fetchAt = co.search(/full\.src\s*=\s*mark/);
  if (fetchAt >= 0 && createAt >= 0 && fetchAt < createAt) {
    fails.push('cortex-open.js: the upgrade file is fetched before the layer carries the embed');
  }
  const upgradeAt = co.indexOf("mk.style.backgroundImage = 'url(' + mark + ')'");
  if (upgradeAt >= 0 && createAt >= 0 && upgradeAt < createAt) {
    fails.push('cortex-open.js: the caller mark is drawn before the layer carries the embed');
  }
}

// The shared splash must start because the tag exists, not because the tag carries an attribute.
// Requiring data-icon meant a page that loaded it plainly got no opening screen at all.
{
  const sp = readFileSync(path.join(ROOT, 'public/aethon-splash.js'), 'utf8');
  if (/if\s*\(\s*cs\s*&&\s*cs\.getAttribute/.test(sp)) {
    fails.push('aethon-splash.js starts only when the tag carries an attribute');
  }
  if (!/if\s*\(\s*cs\s*\)/.test(sp)) {
    fails.push('aethon-splash.js does not start when its tag is present');
  }
  // one opening screen per program: a fixed default variant, rotation only when asked for
  if (!/DEFAULT_STYLE\s*=/.test(sp)) fails.push('aethon-splash.js has no fixed default variant');
  if (/var idx=\(typeof o\.style==='number'\)\?o\.style:next\(\)/.test(sp)) {
    fails.push('aethon-splash.js rotates variants by default');
  }
}

// A policy that forbids data: images makes the embedded mark unreachable: something else draws the
// mark, and the first frame waits on that something else. Checked on the page itself and on the
// response headers, because either one can carry it.
{
  const html = readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const csp = (html.match(/Content-Security-Policy"\s+content="([^"]*)"/) || [])[1] || '';
  if (csp) {
    const img = (csp.match(/img-src([^;]*)/) || [])[1];
    const def = (csp.match(/default-src([^;]*)/) || [])[1];
    const allowsData = (src) => !!src && /(^|\s)data:/.test(src);
    if (img ? !allowsData(img) : !allowsData(def)) {
      fails.push('public/index.html: the Content-Security-Policy does not allow data: images, so the embedded mark cannot render');
    }
  }
  const headers = existsSync(path.join(ROOT, 'public/_headers')) ? readFileSync(path.join(ROOT, 'public/_headers'), 'utf8') : '';
  const headerCsp = (headers.match(/Content-Security-Policy:\s*(.+)/i) || [])[1] || '';
  if (headerCsp) {
    // The same question the page above asks, and it used to be a different one: this required img-src to
    // name data: and so refused a policy that names neither img-src nor default-src. A header carrying
    // only frame-ancestors restricts nothing about images, and a data: image renders under it perfectly
    // well. Measured 2026-12-17: CORTEX's _headers is exactly that policy, the site build stopped here,
    // and the payload CORTEX's desktop lanes pack could not be made at all - a check refusing a tree that
    // was right, in the one step that decides whether a desktop build can start.
    const himg = (headerCsp.match(/img-src([^;]*)/) || [])[1];
    const hdef = (headerCsp.match(/default-src([^;]*)/) || [])[1];
    const hAllows = (src) => !!src && /(^|\s)data:/.test(src);
    if (himg ? !hAllows(himg) : (hdef ? !hAllows(hdef) : false)) {
      fails.push('public/_headers: the Content-Security-Policy does not allow data: images, so the embedded mark cannot render');
    }
  }
}

// the generator itself must agree with what is committed, so a changed mark cannot ship half-applied
try {
  execFileSync('python3', [path.join(ROOT, 'tools/make-open-mark.py'), '--check'], { stdio: 'pipe' });
} catch (e) {
  // Through the shared wrapper: stdout, stderr and the exit status, or a plain sentence when all three are
  // empty. Reading one stream is how this check spent a whole deploy run saying "failed: " and nothing else.
  fails.push('tools/make-open-mark.py --check failed - ' + whyFailed(e));
}

// The opening screen's motions move the mark's own blades, so the blade geometry is a copy of
// icon.svg's three paths. A copy drifts: a mark redrawn in the icon and not in the opening is a
// screen showing last month's product. Checked here, the same way the embedded webp is.
{
  const co = readFileSync(path.join(ROOT, 'public/cortex-open.js'), 'utf8');
  const icon = readFileSync(path.join(ROOT, 'public/icon.svg'), 'utf8');
  const iconPaths = [...icon.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)].map((m) => ({ d: m[1], fill: m[2].toLowerCase() }));
  const bm = co.match(/var BLADES = \[([\s\S]*?)\];/);
  const fm = co.match(/var FILLS = \[([^\]]*)\];/);
  if (!bm || !fm) {
    fails.push('cortex-open.js: the blade geometry or its fills are gone, so the four motions have nothing to move');
  } else {
    const ds = [...bm[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const fills = [...fm[1].matchAll(/'([^']+)'/g)].map((m) => m[1].toLowerCase());
    if (iconPaths.length !== 3) fails.push(`icon.svg carries ${iconPaths.length} filled blades, not 3: the opening cannot be checked against it`);
    if (ds.length !== 3 || fills.length !== 3) fails.push(`cortex-open.js carries ${ds.length} blades and ${fills.length} fills, not 3 of each`);
    ds.forEach((d, i) => { if (!iconPaths.some((p) => p.d === d)) fails.push(`cortex-open.js blade ${i} is not a path from icon.svg`); });
    fills.forEach((f, i) => { if (!iconPaths.some((p) => p.fill === f)) fails.push(`cortex-open.js blade ${i} is filled ${f}, which is not a blade colour in icon.svg`); });
    if (!/box\.appendChild\(svg\)/.test(co)) fails.push('cortex-open.js builds the blades but never puts them on screen');
    if (!/translate\(5 5\) scale\(0\.9\)/.test(co)) fails.push('cortex-open.js drops the group transform icon.svg draws its blades inside, which paints them 11% too large');
  }
}

if (fails.length) {
  console.error('open mark regression:');
  for (const f of fails) console.error(' - ' + f);
  process.exit(1);
}
console.log('open mark: embedded at creation, in sync with its source (' + TARGETS.length + ' screens)');
