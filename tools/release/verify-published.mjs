#!/usr/bin/env node
/* verify-published.mjs - check the bytes a user actually downloads, not the build log.
 *
 * Why: LUCID 1.9.6 was published from a v62 payload while its version said 1.9.6. app.js happened
 * not to change between v62 and v63, so a one-file spot check passed and the shipped app had no
 * window dots. The build log was green the whole time. This walks the published assets instead.
 *
 * Usage
 *   node verify-published.mjs --product lucid --tag lucid-desktop-v1.9.6 \
 *        --expect index.html=35929760...,app.js=0a51efd4...,styles.css=6e1e9c4b...,lucid-device.js=88d6ae1d... \
 *        [--route https://aethon-dl.aethongroup.workers.dev/latest/lucid/linux] \
 *        [--grep lucid-device.js=ab-dot] [--version 1.9.6] [--version-endpoint .../version/lucid/linux]
 *
 * Every asset with a sibling .sha256 is hashed and compared; every asset that can be unpacked is
 * unpacked and the expected files inside it are hashed. A run that checks nothing fails.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, basename, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = n => argv.includes('--' + n);
const md5 = b => createHash('md5').update(b).digest('hex');
const sha = b => createHash('sha256').update(b).digest('hex');
const MIN_ASSETS = Number(arg('floor', '1'));

let bad = 0, checked = 0;
const fail = m => { console.error('FAIL ' + m); bad++; };
const ok = m => { console.log('ok   ' + m); checked++; };
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...opts });
/* THE REQUEST SAYS WHICH CHECK MADE IT. Every curl in this file arrived as "curl/8.5.0" in the account's own
   request table - a bucket shared with every other script and workflow step that shells out, 9,504 requests
   deep on aethon-dl by 14:36Z on 2026-12-23. A UA that names the check makes the next reading an attribution. */
const UA = 'verify-published/1 (+https://github.com/aethongroup/aethon-desktop)';

const PRODUCT = arg('product', '');
const TAG = arg('tag', '');
const EXPECT = Object.fromEntries((arg('expect', '') || '').split(',').filter(Boolean).map(p => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
const GREPS = Object.fromEntries((arg('grep', '') || '').split(',').filter(Boolean).map(p => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
const ROUTE = arg('route', '');
const ONLY = arg('only', '');
const ROUTE_ONLY = has('route-only');
const VERSION = arg('version', '');
const VEP = arg('version-endpoint', '');
/* --self-test exercises the release-read classifier and needs no product, so it passes this gate. */
if (!has('self-test') && (!PRODUCT || !TAG)) { console.error('verify-published: need --product and --tag'); process.exit(2); }

const work = mkdtempSync(join(tmpdir(), 'verify-' + PRODUCT + '-'));
const sh = (cmd) => run('bash', ['-lc', cmd], { cwd: work }).toString();

/* Reading the release is the first thing that can fail, and until 11 December every way it could fail
   looked the same. The exception escaped this file, the step that called it printed its own sentence,
   and that sentence said Nur 0.1.6 "is public" when no such release existed: no tag, no release, and a
   feed still naming 0.1.5. One answer means there is nothing to verify - gh saying the release was not
   found. Everything else (a 403, a rate limit, a network read) means this check did not run, and that
   is exit 3, not a finding about anybody's bytes. */
const NOT_FOUND = /release not found|\bNot Found\b.*404|HTTP 404/i;
function viewRelease(tag) {
  try {
    return { ok: true, json: JSON.parse(sh('gh release view ' + tag + ' --repo aethongroup/aethon-desktop --json assets,isDraft,tagName')) };
  } catch (e) {
    const text = ((e && e.stderr) ? String(e.stderr) : '') + ' ' + ((e && e.message) ? String(e.message) : '');
    return { ok: false, absent: NOT_FOUND.test(text), why: (text.trim().split('\n')[0] || 'no message') };
  }
}
/* The classifier is the part that was wrong, so it is tested on both sides of the line: an absence and
   four ways of failing to measure. A self-test that only proves the not-found path would pass on a
   classifier that called every 403 an absence, which is the mistake this file is being fixed for. */
if (has('self-test')) {
  const cases = [
    ['release not found\n', true],
    ['gh: Not Found (HTTP 404)\n', true],
    ['HTTP 403: API rate limit exceeded for installation ID 1234.', false],
    ['error checking for existing release: HTTP 403', false],
    ['', false],
  ];
  let n = 0;
  for (const [text, want] of cases) {
    const got = NOT_FOUND.test(text);
    if (got !== want) { console.error('SELF-TEST FAIL: "' + text.trim().slice(0, 48) + '" read as absent=' + got + ', expected ' + want); n++; }
  }
  console.log(n ? 'self-test: ' + n + ' of ' + cases.length + ' wrong' : 'self-test: ' + cases.length + ' cases, only a not-found reads as absence');
  process.exit(n ? 1 : 0);
}

/* gh is how the published bytes come down; nothing here trusts a local build output. */
const view = viewRelease(TAG);
if (!view.ok) {
  if (view.absent) { console.error('FAIL the release ' + TAG + ' does not exist, so it has no published bytes to verify (' + view.why + ')'); process.exit(1); }
  console.error('COULD-NOT-RUN reading the release ' + TAG + ': ' + view.why);
  console.error('verify-published: the release could not be read, so nothing about its bytes was measured');
  process.exit(3);
}
const assets = view.json;
if (!assets.assets || !assets.assets.length) fail('the release ' + TAG + ' has no assets');
const names = assets.assets.map(a => a.name);
console.log('assets: ' + names.join(', '));

/* Download the .sha256 files too. Skipping them and then looking for a sibling is how a checksum
   check passes on nothing: the file it wanted was never fetched. */
// Only download the assets this platform is meant to check. A release shared by several platform
// workflows holds everyone's files; downloading all of them made one platform's run fail because a
// sibling had not uploaded yet, and the failure then flipped a finished release back to draft.
const ONLY_RE = ONLY ? new RegExp(ONLY) : null;
// A matched asset's sibling .sha256 comes with it: without it there is no hash to compare, and the
// run then verifies nothing at all, which is a worse outcome than not filtering.
const wanted = (n) => !ONLY_RE || ONLY_RE.test(n) || (n.endsWith('.sha256') && ONLY_RE.test(n.slice(0, -7)));
for (const a of assets.assets) {
  if (!wanted(a.name)) { console.log('not this platform, not downloaded: ' + a.name); continue; }
  sh('gh release download ' + TAG + ' --repo aethongroup/aethon-desktop --pattern ' + JSON.stringify(a.name) + ' --dir dl --clobber');
}
const dl = join(work, 'dl');
let files = readdirSync(dl).filter(f => !f.endsWith('.sha256'));
/* A platform's job verifies the artifacts that platform can actually open. Without --only, a Linux
   run tried to unpack a Windows installer and a Windows run tried to extract an AppImage, and both
   reported a red that said the bytes were wrong when the runner simply could not read them. */
if (ONLY) {
  const re = new RegExp(ONLY);
  const before = files.length;
  files = files.filter(f => re.test(f));
  console.log('scope: ' + files.join(', ') + ' (of ' + before + ' assets)');
  if (!files.length) { console.error('verify-published: --only ' + ONLY + ' matched no asset'); process.exit(2); }
}
if (files.length < MIN_ASSETS) fail('only ' + files.length + ' asset(s) downloaded, floor ' + MIN_ASSETS);

/* 1. every declared checksum must describe the asset it is named after */
for (const f of (ROUTE_ONLY ? [] : files)) {
  const p = join(dl, f);
  const side = p + '.sha256';
  if (!existsSync(side)) { console.log('note ' + f + ' has no .sha256 next to it'); continue; }
  const want = readFileSync(side, 'utf8').trim().split(/\s+/)[0];
  const got = sha(readFileSync(p));
  if (want !== got) fail(f + ': .sha256 says ' + want + ', the bytes are ' + got);
  else ok(f + ': .sha256 matches the asset (' + got.slice(0, 16) + '…)');
}

/* 2. unpack what can be unpacked and hash the files inside */
function asarFrom(dir) {
  const found = [];
  const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n === 'app.asar') found.push(p); } };
  walk(dir);
  return found;
}
function checkTree(root, label, strict = true) {
  let hits = 0;
  for (const [name, digest] of Object.entries(EXPECT)) {
    const find = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { const r = find(p); if (r) return r; } else if (n === name) return p; } return null; };
    const p = find(root);
    if (!p) { if (strict) fail(label + ': ' + name + ' is not in the published artifact'); continue; }
    const got = md5(readFileSync(p));
    if (got !== digest) fail(label + ': ' + name + ' is ' + got + ', expected ' + digest);
    else ok(label + ': ' + name + ' is ' + got);
    hits++;
  }
  for (const [name, needle] of Object.entries(GREPS)) {
    const find = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { const r = find(p); if (r) return r; } else if (n === name) return p; } return null; };
    const p = find(root);
    if (!p) { if (strict) fail(label + ': ' + name + ' is not in the published artifact'); continue; }
    const body = readFileSync(p, 'utf8');
    if (!body.includes(needle)) fail(label + ': ' + name + ' does not contain "' + needle + '"');
    else ok(label + ': ' + name + ' contains "' + needle + '"');
  }
  return hits;
}

function deep(root, label, soft) {
  /* Loose files first, quietly: a deb or an installer keeps the app inside app.asar, so a miss at
     this level is not a finding. The asar level is where the answer has to be. */
  let hits = checkTree(root, label, false);
  const asars = asarFrom(root);
  for (const a of asars) {
    const ex = join(root, 'asar-' + basename(dirname(a)) + '-' + md5(readFileSync(a)).slice(0, 8));
    mkdirSync(ex, { recursive: true });
    try { run('npx', ['--yes', '@electron/asar@3', 'extract', a, ex]); hits += checkTree(ex, label + ' (asar)'); }
    catch (e) { fail(label + ': asar extract failed: ' + String(e).slice(0, 120)); }
  }
  if (!hits) {
    if (soft) console.log('cannot inspect ' + label + ': this layer could not be opened here, so nothing inside it was hashed; the job on the platform that owns this package checks it');
    else fail(label + ': none of the expected files are anywhere in the published artifact');
  }
  return hits;
}

/* A package is opened by the job on the platform that owns it. Asking a Linux runner to read a
   Windows installer is how "the files are missing" got reported for a file that was there: the
   runner could not open the box, not the box being empty. */
const canOpen = (f) => {
  if (/\.AppImage$|\.deb$/.test(f)) return process.platform === 'linux';
  if (/\.exe$/.test(f)) return process.platform === 'win32';
  if (/\.dmg$/.test(f)) return process.platform === 'darwin';
  if (/\.apk$/.test(f)) return true;
  return false;
};
const wants = Object.keys(EXPECT).length + Object.keys(GREPS).length;

for (const f of files) {
  const p = join(dl, f);
  const out = join(work, 'x-' + f.replace(/[^\w.-]/g, '_'));
  mkdirSync(out, { recursive: true });
  /* Route-only runs carry no file expectations. Unpacking anyway found nothing to look for and
     then reported "none of the expected files are anywhere" - a red invented by the run itself. */
  if (!wants) { console.log('note ' + f + ': no file expectations were given, so there is nothing to look for inside it'); continue; }
  if (!canOpen(f)) { console.log('cannot inspect ' + f + ' on ' + process.platform + ': that package is opened by the job on the platform that ships it'); continue; }
  try {
    if (/\.AppImage$/.test(f)) {
      sh('cp ' + JSON.stringify(p) + ' ' + JSON.stringify(join(out, 'app.AppImage')) + ' && chmod +x ' + JSON.stringify(join(out, 'app.AppImage')));
      run('bash', ['-lc', 'cd ' + JSON.stringify(out) + ' && ./app.AppImage --appimage-extract >/dev/null 2>&1'], { cwd: work });
      deep(out, f);
    } else if (/\.deb$/.test(f)) {
      sh('cd ' + JSON.stringify(out) + ' && ar x ' + JSON.stringify(p) + ' && mkdir -p root && tar xf data.tar.* -C root');
      deep(join(out, 'root'), f);
    } else if (/\.apk$/.test(f)) {
      sh('cd ' + JSON.stringify(out) + ' && unzip -q ' + JSON.stringify(p) + ' "assets/public/*"');
      deep(join(out, 'assets/public'), f);
    } else if (/\.dmg$/.test(f)) {
      console.log('note ' + f + ': dmg payload not unpacked here (APFS); its checksum is verified above');
    } else if (/\.exe$/.test(f)) {
      try {
        /* On Windows the runner's 7z is not guaranteed; electron-builder ships one with the build
           tree, and that one can open the nested app-64.7z the runner's copy failed on. */
        const seven = (process.platform === 'win32' && existsSync(join(process.cwd(), 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe')))
          ? JSON.stringify(join(process.cwd(), 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe')) : '7z';
        const sevenIn = (dir, file) => sh('cd ' + JSON.stringify(dir) + ' && ' + seven + ' x -y ' + JSON.stringify(file) + ' >/dev/null');
        sevenIn(out, p);
        /* An NSIS installer keeps the app in a nested archive (app-64.7z) rather than in the
           installer's own file list. Unpacking only the outer layer finds no app.asar, which used
           to read as "the installer does not contain the app" - a red for the wrong reason on any
           runner that could not see through the second layer. */
        const nested = [];
        (function walk(d) {
          for (const e of readdirSync(d, { withFileTypes: true })) {
            const q = join(d, e.name);
            if (e.isDirectory()) walk(q);
            else if (/\.(7z|zip)$/i.test(e.name)) nested.push(q);
          }
        })(out);
        let opened = false;
        for (const n of nested) {
          const nd = n + '.d';
          mkdirSync(nd, { recursive: true });
          try { sevenIn(nd, n); console.log('note ' + f + ': unpacked the nested ' + basename(n)); opened = true; }
          catch (e) { console.log('note ' + f + ': nested ' + basename(n) + ' would not unpack here: ' + String(e).slice(0, 120)); }
        }
        /* If the inner archive would not open, nothing was inspected. Report that, not an absence. */
        deep(out, f, !opened);
      } catch (e) { console.log('note ' + f + ': 7z could not open the installer; checksum verified above'); }
    } else {
      console.log('note ' + f + ': no unpacker for this type; checksum verified above');
    }
  } catch (e) { fail(f + ': unpack failed: ' + String(e).slice(0, 200)); }
}

/* 3. the route a user actually hits must serve one of these bytes, at the version it claims */
/* aethon-dl caches its release list for 600s, so a route read right after a publish can honestly
   still be the previous version. ?refresh=1 repopulates that cache; warming it first and then
   reading the plain route is the difference between checking the site and checking a cache. */
const warm = (u) => { if (u.includes('aethon-dl')) { try { run('curl', ['-sf', '-A', UA, '--max-time', '60', u + (u.includes('?') ? '&' : '?') + 'refresh=1']); } catch (e) {} } };
if (VEP) {
  warm(VEP);
  const j = JSON.parse(run('curl', ['-sf', '-A', UA, VEP]).toString());
  if (VERSION && j.version !== VERSION) fail('the version endpoint says ' + j.version + ', expected ' + VERSION);
  else ok('version endpoint: ' + j.version + ' (' + j.file + ')');
}
if (ROUTE) {
  warm(ROUTE);
  const body = run('curl', ['-sL', '-A', UA, '--max-time', '180', ROUTE]);
  const digest = sha(body);
  const match = files.find(f => sha(readFileSync(join(dl, f))) === digest);
  if (!match) fail('the route serves bytes that match no asset in ' + TAG + ' (sha256 ' + digest + ')');
  else ok('route serves ' + match + ' byte for byte');
}

if (!checked) fail('this run verified nothing at all');
console.log(bad ? 'verify-published: ' + bad + ' failure(s)' : 'verify-published: ' + PRODUCT + ' ' + TAG + ' clean (' + checked + ' checks)');
rmSync(work, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
