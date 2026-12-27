#!/usr/bin/env node
/* mainjs-guard.mjs - the main.js that ships must be the main.js in the repo, and it must be able
 * to update itself.
 *
 * Why this exists: PRISM's packaging folder re-synced app/ from the web build on every release and
 * never touched main.js, so an older file with no updater shipped as if it were current, while the
 * version live before it did have one. Nothing compared the two files. Hash equality alone would
 * not catch the other half either: two identical files with no updater hash-equal fine.
 *
 * Usage
 *   node mainjs-guard.mjs --product prism --payload-main F --repo-main F
 *   node mainjs-guard.mjs --product lucid --payload-main F
 *   node mainjs-guard.mjs --plant
 *
 * A product with no updater at all must be recorded in updaters.json as no-updater with a reason,
 * and it passes only if the packaged bytes match what the registry says they are. The gap stays
 * visible instead of becoming a silent opt-out.
 */
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const has = n => argv.includes('--' + n);
const md5 = b => createHash('md5').update(b).digest('hex');
/* A Windows runner checks text files out with CRLF, so the bytes on disk are not the bytes in the
   repo even when the file is the same file. Comparing content means comparing the same content, so
   line endings are normalised first and both raw digests are printed. Anything else that differs
   still fails. */
const norm = b => Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
const MIN_BYTES = 2000;

let bad = 0;
const fail = m => { console.error('FAIL ' + m); bad++; };
const ok = m => console.log('ok   ' + m);

function read(p, label) {
  if (!existsSync(p)) { fail(label + ' does not exist: ' + p); return null; }
  const b = readFileSync(p);
  if (b.length < MIN_BYTES) fail(label + ' is only ' + b.length + ' bytes, under the ' + MIN_BYTES + ' floor');
  return b;
}

/* The three things an Electron app needs before it can update itself: a feed address, a read of
   that address, and a handler a renderer can call. A constant nobody reads is not an updater. */
function updater(b) {
  const s = b.toString('utf8');
  /* The feed is the address a version check actually asks. Find the identifier used in a call that
     mentions /version, then resolve that identifier to its own value - even when it is written as a
     fallback expression, which is how LUCID writes it:
       const UPD_BASE = (!UPD_PACKAGED && process.env.LUCID_UPDATE_BASE) || 'https://datum-dl...';
     Reading only `NAME = 'https://...'` missed that declaration entirely and reported the site base
     (aethongroup) as the update feed, which is a guard passing for the wrong reason. */
  const feed = () => {
    const callRe = /(?:net\.fetch|fetch|getText|request|download)\s*\(([^;]{0,160})/g;
    let c, id = null;
    while ((c = callRe.exec(s))) {
      if (!/\/version/i.test(c[1])) continue;
      const ids = c[1].match(/[A-Za-z_$][\w$]*/g) || [];
      const own = ids.find((x) => new RegExp('(?:const|let|var)\\s+' + x + '\\s*=').test(s));
      if (own) { id = own; break; }
    }
    if (id) {
      const decl = new RegExp('(?:const|let|var)\\s+' + id + '\\s*=([^;]*);').exec(s);
      const lits = (decl ? decl[1].match(/['"](https?:\/\/[^'"\s]+)['"]/g) : null) || [];
      const url = lits.length ? lits[lits.length - 1].slice(1, -1) : null;
      const uses = s.split(new RegExp('\\b' + id + '\\b', 'g')).length - 1 - 1;
      if (url && uses > 0) return { url, name: id, references: uses, fetched: true };
    }
    /* No version call to follow: fall back to any URL declaration something reads, and say so. */
    const decl = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*['"](https?:\/\/[^'"\s]+)['"]/g;
    let m;
    while ((m = decl.exec(s))) {
      const n = m[1];
      const uses = s.split(new RegExp('\\b' + n + '\\b', 'g')).length - 1 - 1;
      if (uses > 0) return { url: m[2], name: n, references: uses, fetched: false };
    }
    const lit = /['"](https?:\/\/[^'"\s]+)['"]/.exec(s);
    if (lit) return { url: lit[1], name: null, references: s.split(lit[1]).length - 2, fetched: false };
    return { url: null, name: null, references: 0, fetched: false };
  };
  const f = feed();
  /* Channels are namespaced per app: lucid:update:check, prism:update:check. The step after the
     prefix is what has to exist, and "download" is the apply step under another name. */
  const chan = (step) => new RegExp('ipcMain\\.handle\\(\\s*[\'"](?:[A-Za-z0-9_-]+:)?' + step + '[\'"]').test(s);
  return {
    url: f.url, name: f.name, references: f.references, fetched: f.fetched,
    handler: chan('update:check'),
    apply: chan('update:apply') || chan('update:download'),
    versioned: /app\.getVersion\(\)/.test(s)
  };
}
const live = u => !!(u.url && u.references > 0 && u.handler && u.apply && u.versioned);

if (has('plant')) {
  const dir = mkdtempSync(join(tmpdir(), 'mainjs-plant-'));
  const w = (n, s) => { const p = join(dir, n); writeFileSync(p, s); return p; };
  const pad = '/* ' + 'x'.repeat(2200) + ' */\n';
  const good = pad + "const UPDATE_BASE='https://datum-dl.example';\nconst check=()=>fetch(UPDATE_BASE+'/version');\nipcMain.handle('update:check',()=>check());\nipcMain.handle('update:apply',()=>1);\napp.getVersion();\n";
  const noUpdater = pad + '// nothing here reads anything\n';
  const deadConst = pad + "const UPDATE_BASE='https://datum-dl.example';\n// declared, never read\n";
  const otherFile = good + '// one comment different\n';
  const prefixed = pad + "const UPD_BASE='https://datum-dl.example';\nconst check=()=>net.fetch(UPD_BASE+'/version/lucid/linux');\nipcMain.handle('lucid:update:check',()=>check());\nipcMain.handle('lucid:update:download',()=>1);\napp.getVersion();\n";
  const siteFirst = pad + "const BASE='https://site.example';\nconst UPD_BASE='https://datum-dl.example';\nconst go=()=>fetch(UPD_BASE+'/version/lucid/win');\nipcMain.handle('update:check',()=>go());\nipcMain.handle('update:apply',()=>1);\napp.getVersion();\n";
  const g = w('good.js', good), n = w('no.js', noUpdater), d = w('dead.js', deadConst), o = w('other.js', otherFile);
  const pf = w('prefixed.js', prefixed), sf = w('sitefirst.js', siteFirst);
  const fallbackFeed = pad + "const UPD_PACKAGED = app.isPackaged === true;\nconst UPD_BASE = (!UPD_PACKAGED && process.env.X) || 'https://datum-dl.example';\nconst check=()=>net.fetch(UPD_BASE+'/version/lucid/linux');\nipcMain.handle('lucid:update:check',()=>check());\nipcMain.handle('lucid:update:download',()=>1);\napp.getVersion();\n";
  const ff = w('fallback.js', fallbackFeed);
  const run = (a, b) => {
    const A = readFileSync(a), B = readFileSync(b);
    const u = updater(B);
    return { same: md5(A) === md5(B), live: live(u), feed: u.url, channel: u.name };
  };
  const cases = [
    ['identical and live passes', run(g, g), true],
    ['a file with no updater fails even when identical', run(n, n), false],
    ['a constant nothing reads fails', run(d, d), false],
    ['a payload that differs from the repo fails', run(o, g), false],
    ['a namespaced channel is still an updater', run(pf, pf), true],
    ['the feed reported is the one that is fetched, not the first const', run(sf, sf), true],
    ['a feed written as a fallback expression is the feed, not the site base', run(ff, ff), true, 'datum-dl.example']
  ];
  let blind = 0;
  for (const [name, r, want, feedWant] of cases) {
    const got = r.same && r.live;
    const pass = got === want && (!feedWant || String(r.feed).includes(feedWant));
    console.log((pass ? 'PLANT PASS ' : 'PLANT FAIL ') + name + ' -> ' + JSON.stringify(r));
    if (!pass) blind++;
  }
  rmSync(dir, { recursive: true, force: true });
  process.exit(blind ? 1 : 0);
}

const PRODUCT = arg('product', '');
const PAYLOAD = arg('payload-main', '');
const REPO = arg('repo-main', '');
const REG = arg('registry', join(dirname(fileURLToPath(import.meta.url)), 'updaters.json'));
if (!PRODUCT || !PAYLOAD) { console.error('mainjs-guard: need --product and --payload-main'); process.exit(2); }

const payload = read(PAYLOAD, 'packaged main.js');
if (!payload) process.exit(1);
const pUp = updater(payload);

if (REPO) {
  const repo = read(REPO, 'repo main.js');
  if (repo) {
    const same = md5(payload) === md5(repo);
    const sameContent = md5(norm(payload)) === md5(norm(repo));
    if (!same && !sameContent) fail('the packaged main.js is not the repo main.js - content, not line endings:'
      + ' payload ' + md5(payload) + ' raw / ' + md5(norm(payload)) + ' normalised, ' + payload.length + ' bytes;'
      + ' repo ' + md5(repo) + ' raw / ' + md5(norm(repo)) + ' normalised, ' + repo.length + ' bytes');
    else if (!same) ok('packaged main.js matches the repo copy apart from line endings (payload ' + md5(payload) + ' raw, ' + md5(norm(payload)) + ' normalised; repo ' + md5(repo) + ' raw)');
    else ok('packaged main.js is byte-identical to the repo copy (' + md5(payload) + ')');
  }
}

if (live(pUp)) {
  ok('update path is live: ' + pUp.name + ' = ' + pUp.url + ', read ' + pUp.references + ' time(s) besides its declaration, update:check and update:apply both handled');
} else {
  let reg = {};
  if (existsSync(REG)) reg = JSON.parse(readFileSync(REG, 'utf8'));
  else fail('the updater registry was not read: ' + REG + ' does not exist, so any "no registry entry" below would be a guess, not a reading');
  const entry = reg[PRODUCT];
  if (!entry) fail('no working update path and no registry entry: ' + PRODUCT + ' cannot update itself and nobody wrote that down');
  else if (entry.status !== 'no-updater') fail('registry says ' + entry.status + ' for ' + PRODUCT + ' but this payload has no live updater');
  else {
    console.log('WARN ' + PRODUCT + ' cannot update itself, recorded: ' + entry.reason);
    if (entry.payload_md5 && entry.payload_md5 !== md5(payload)) fail('recorded payload md5 ' + entry.payload_md5 + ' but this payload is ' + md5(payload));
    else if (entry.payload_md5) ok('packaged bytes match the recorded no-updater payload (' + md5(payload) + ')');
  }
}

console.log(bad ? 'mainjs-guard: ' + bad + ' failure(s)' : 'mainjs-guard: ' + PRODUCT + ' clean');
process.exit(bad ? 1 : 0);
