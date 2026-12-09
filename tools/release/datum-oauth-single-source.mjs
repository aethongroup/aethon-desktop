#!/usr/bin/env node
/* One handler, one file, one origin.
 *
 * DATUM's sign-in has exactly one handler: https://datumhq.pages.dev/datum-oauth.v1.js. Every product
 * that wants a sign-in loads that URL and nothing else. A product may ship a page that runs the
 * callback (tools/release/datum-auth-page.html, byte for byte) because a page is not a handler, but a
 * product may not ship a second handler, may not carry a copy of the handler on its own origin, and may
 * not build an authorize URL or redeem a code itself.
 *
 * This is the check, not a note. It fails, and a failing check stops the deploy that would otherwise
 * ship the fifth copy of the thing we just spent a day deleting.
 *
 *   node tools/release/datum-oauth-single-source.mjs              the tree
 *   node tools/release/datum-oauth-single-source.mjs --live       the tree, then the served origins
 *   node tools/release/datum-oauth-single-source.mjs --self-test  each rule against a fixture that must fail
 *   node tools/release/datum-oauth-single-source.mjs --fix        rewrite every reference to the pin
 *   node tools/release/datum-oauth-single-source.mjs --pin <file> take the pin from a local copy of the handler
 *
 * Exit code 0 means every rule held on every surface. Any other code means at least one did not, and the
 * failure is printed with the file and the string that broke it.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PIN_PATH = path.join(HERE, 'datum-oauth.pin.json');
const TEMPLATE_PATH = path.join(HERE, 'datum-auth-page.html');

/* Every surface that signs people in, the tree it ships from, and where its registered redirect_uri
   lands. A registered redirect that has no page is the failure that threw away every code LUCID was
   sent, so the callback is a rule, not a footnote. */
const SURFACES = [
  { name: 'lucid',      dir: 'lucid-web',            origin: 'https://lucid-aethon.pages.dev', callback: { via: 'redirects', file: '_redirects', target: 'index.html' } },
  { name: 'eon',        dir: 'eon-android-src/www',  origin: 'https://aethon-eon.pages.dev',   callback: { via: 'file', file: 'auth/index.html' }, page: 'own' },
  /* The recovered tree of the same origin (tools/release/eon-web-recover.py writes it, eon-web-verify.py
     holds it to its manifest and to the live host). It is what aethon-eon.pages.dev serves, so it loads
     the shared account UI and the handler; unregistered, R1, R2, R3 and R5 never read it and --fix never
     re-stamps it. Registering it is not an exemption: it puts the tree under every rule above. */
  { name: 'eon-web',    dir: 'eon-web',              origin: 'https://aethon-eon.pages.dev',   callback: { via: 'file', file: 'auth/index.html' }, page: 'own' },
  { name: 'cortex-web', dir: 'cortex/site-src/public', origin: 'https://cortex-datum.pages.dev', callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  /* The source tree ships nothing itself, but it can regenerate what does: a start leg living here
     is the same second handler one build later. A source surface is held to the handler rules and
     not to the callback rules, because it has no route. */
  { name: 'cortex-src', dir: 'cortex/site-src/src', origin: 'https://cortex-datum.pages.dev', kind: 'source' },
  { name: 'cortex-desk', dir: 'cortex/desk-src/app',   origin: 'https://cortex-datum.pages.dev', callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  { name: 'prism',      dir: 'prism/desk-src/app',   origin: 'https://prism-axd.pages.dev',    callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  { name: 'forge',      dir: 'forge-desk-src/app',   origin: 'https://aethonforge.pages.dev',  callback: { via: 'file', file: 'auth.html' }, page: 'template' }
];

/* A file that redeems a code or builds an authorize URL is a handler, whatever it is called. These
   strings only appear in code that does that work itself. */
const HANDLER_MARKERS = [
  '/api/auth/oauth/datum/token',
  'code_verifier=',
  'code_challenge_method=S256'
];

const TEXT_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.txt', '.webmanifest']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache']);

function readPin() {
  const raw = fs.readFileSync(PIN_PATH, 'utf8');
  const pin = JSON.parse(raw);
  for (const k of ['url', 'sha256', 'v']) {
    if (!pin[k]) throw new Error(`pin ${PIN_PATH} has no ${k}`);
  }
  const want = pin.sha256.slice(0, 8);
  if (pin.v !== want) throw new Error(`pin v is ${pin.v} but the first eight hex of its sha256 is ${want}; the query is stamped from the hash, never typed`);
  return pin;
}

function pinUrl(pin) {
  return `${pin.url}?v=${pin.v}`;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(p, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_EXT.has(ext)) out.push(p);
    }
  }
  return out;
}

/* Every place a page asks for a datum-oauth file. The match is deliberately narrow: an assignment to
   src, or a script element's src, with the value captured whole, so a comment that mentions the file
   name is not a load and a load is never mistaken for a comment. */
const LOAD_RE = /(?:src\s*=\s*"|src\s*=\s*'|\.src\s*=\s*"|\.src\s*=\s*')([^"']*datum-oauth[^"']*)/g;

export function checkTree(root, surfaces, pin, templatePath) {
  const fail = [];
  const canon = pinUrl(pin);
  // Read, or say which file could not be read. An existence check that substitutes null leaves R6 to
  // report a missing template as a mismatch it never measured; a read that throws names the file.
  let template = null;
  try { template = fs.readFileSync(templatePath); }
  catch (e) { fail.push(`R6 the template ${path.relative(root, templatePath)} could not be read: ${e.code || e.message}`); }

  for (const s of surfaces) {
    const dir = path.join(root, s.dir);
    if (!fs.existsSync(dir)) { fail.push(`${s.name}: ${s.dir} does not exist`); continue; }
    const files = walk(dir);

    for (const file of files) {
      const rel = path.relative(root, file);
      const base = path.basename(file).toLowerCase();
      const text = fs.readFileSync(file, 'utf8');

      /* R1 - no copy of the handler on a product's own origin, under any name. */
      if (/^datum-oauth.*\.js$/.test(base)) {
        fail.push(`R1 ${rel}: a copy of the handler is in this tree; the handler lives on datumhq only`);
      }

      /* R2 - every load of the handler is the canonical URL, query included. */
      for (const m of text.matchAll(LOAD_RE)) {
        if (m[1] !== canon) fail.push(`R2 ${rel}: loads ${m[1]} instead of ${canon}`);
      }

      /* R3 - a page that finishes its own callback sets the flag, and the flag comes first. */
      if (text.includes('__datumOAuthAuto')) {
        const flag = text.indexOf('__datumOAuthAuto');
        const load = text.indexOf(canon);
        if (load < 0) fail.push(`R3 ${rel}: sets __datumOAuthAuto but never loads ${canon}`);
        else if (flag > load) fail.push(`R3 ${rel}: sets __datumOAuthAuto after loading the handler, so the handler has already run without it`);
      }

      /* R5 - no product does the exchange or builds the authorize URL itself. */
      for (const marker of HANDLER_MARKERS) {
        if (text.includes(marker)) fail.push(`R5 ${rel}: carries "${marker}", so this tree still has a second handler`);
      }
    }

    /* R4 - the registered redirect_uri has a page. A source tree has no route, so it is not asked. */
    if (!s.callback) continue;
    if (s.callback.via === 'file') {
      const cb = path.join(dir, s.callback.file);
      if (!fs.existsSync(cb)) fail.push(`R4 ${s.name}: ${s.dir}/${s.callback.file} is missing, so ${s.origin}/auth answers 404 and every code sent there is lost`);
      else if (s.page === 'template') {
        /* R6 - three copies of one page cannot drift. */
        if (!template) fail.push(`R6 ${s.name}: the template ${path.relative(root, templatePath)} is missing`);
        else if (!fs.readFileSync(cb).equals(template)) fail.push(`R6 ${s.name}: ${s.dir}/${s.callback.file} is not byte-identical to ${path.relative(root, templatePath)}`);
      }
    } else {
      const rf = path.join(dir, s.callback.file);
      if (!fs.existsSync(rf)) { fail.push(`R4 ${s.name}: ${s.dir}/${s.callback.file} is missing, so /auth has no route`); continue; }
      const lines = fs.readFileSync(rf, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
      const hit = lines.find(l => /^\/auth\s+\S+\s+200$/.test(l));
      if (!hit) fail.push(`R4 ${s.name}: ${s.dir}/${s.callback.file} has no "/auth <target> 200" line, so ${s.origin}/auth does not serve a page`);
      else {
        const target = hit.split(/\s+/)[1];
        const targetFile = path.join(dir, target.replace(/^\//, '') || 'index.html');
        if (!fs.existsSync(targetFile)) fail.push(`R4 ${s.name}: /auth rewrites to ${target}, which is not in the tree`);
      }
    }
  }
  return fail;
}

/* The page template is not inside a surface directory, and it is the copy the other copies are held
   to, so it is stamped with the surfaces. A template left on an old query would make every surface
   that follows it fail R2 on the next pin. */
function stampTemplate(pin) {
  if (!fs.existsSync(TEMPLATE_PATH)) return 0;
  const text = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const next = text.replace(LOAD_RE, (m0, url) => (url.split('?')[0] === pin.url ? m0.replace(url, pinUrl(pin)) : m0));
  if (next === text) return 0;
  fs.writeFileSync(TEMPLATE_PATH, next);
  console.log('stamped ' + path.relative(ROOT, TEMPLATE_PATH));
  return 1;
}

/* R7 - the registry is complete. Any file that talks to the shared account UI has to sit inside a
   registered surface, so a new product cannot be invisible to this check by not being listed. This
   is the rule the CORTEX source tree failed: it carried a second start leg in a directory nobody
   had registered, and the check passed a tree it had not looked at. */
const REGISTRY_EXEMPT = new Set(['tools', '.github', 'node_modules', 'dist', 'build', '.git']);
/* A test is allowed to name the shared account UI: a test that asserts what the control does has to
   mention it. Production code is not, because a surface is something that ships and a test directory
   does not. The exemption is this named list of path shapes rather than a rule that quietly does not
   fire, so the next reader can see exactly what is allowed and what is not. */
const TEST_PATHS = [/(^|\/)tests?\//];

function checkRegistry(root, surfaces) {
  const fail = [];
  const dirs = surfaces.map(s => s.dir.replace(/\/+$/, '') + '/');
  for (const file of walk(root)) {
    const rel = path.relative(root, file);
    const relPosix = rel.split(path.sep).join('/');
    if (REGISTRY_EXEMPT.has(rel.split(path.sep)[0])) continue;
    if (TEST_PATHS.some(re => re.test(relPosix))) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (!/datum-account\.js|datumhq\.pages\.dev\/datum-oauth/.test(text)) continue;
    if (!dirs.some(d => rel.startsWith(d))) {
      fail.push(`R7 ${rel}: uses the shared account UI but sits outside every registered surface, so this check cannot see it; add its directory to SURFACES`);
    }
  }
  return fail;
}

function stampTree(root, surfaces, pin) {
  const canon = pinUrl(pin);
  let changed = stampTemplate(pin);
  for (const s of surfaces) {
    for (const file of walk(path.join(root, s.dir))) {
      const text = fs.readFileSync(file, 'utf8');
      const next = text.replace(LOAD_RE, (m0, url) => {
        const bare = url.split('?')[0];
        if (bare !== pin.url) return m0; /* a different origin's file is not ours to rewrite */
        return m0.replace(url, canon);
      });
      if (next !== text) { fs.writeFileSync(file, next); changed++; console.log(`stamped ${path.relative(root, file)}`); }
    }
  }
  console.log(changed ? `${changed} file(s) now point at ${canon}` : `every reference already points at ${canon}`);
  return changed;
}

async function liveCheck(surfaces, pin) {
  const fail = [];
  const canon = pinUrl(pin);
  const served = await fetch(pin.url, { headers: { 'cache-control': 'no-cache' } });
  const bytes = Buffer.from(await served.arrayBuffer());
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  if (!served.ok) fail.push(`live: ${pin.url} answered ${served.status}`);
  else if (sha !== pin.sha256) fail.push(`live: datumhq serves sha256 ${sha} (${bytes.length} bytes) but the pin says ${pin.sha256}; re-pin with --pin, because every page is asking for ?v=${pin.v}`);
  else console.log(`live: datumhq serves the pinned handler, sha256 ${sha.slice(0, 16)}... ${bytes.length} bytes`);

  for (const s of surfaces) {
    const url = `${s.origin}/auth?prove=${Date.now()}`;
    let code = '000', body = '';
    try {
      const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
      code = String(r.status);
      body = await r.text();
    } catch (e) { fail.push(`live ${s.name}: ${url} could not be read (${e.message})`); continue; }
    if (code !== '200') fail.push(`live ${s.name}: /auth answered ${code}, so the registered redirect_uri has no page`);
    else if (!body.includes(canon)) fail.push(`live ${s.name}: /auth answered 200 but does not load ${canon}`);
    else console.log(`live ${s.name}: /auth 200 and loads the pinned handler`);

    for (const stale of ['/datum-oauth.js', '/datum-oauth.v1.js']) {
      try {
        const r = await fetch(s.origin + stale, { headers: { 'cache-control': 'no-cache' } });
        if (r.status !== 404) fail.push(`live ${s.name}: ${stale} answers ${r.status} on ${s.origin}; a copy of the handler is still being served there`);
      } catch (e) { fail.push(`live ${s.name}: ${stale} could not be read (${e.message})`); }
    }
  }
  return fail;
}

/* Each rule is proved against a fixture that must fail it, and the same engine is proved against a
   fixture that must pass. A check that has only ever been run on a clean tree certifies nothing. */
function selfTest() {
  const pin = { url: 'https://datumhq.pages.dev/datum-oauth.v1.js', sha256: 'abcdef1234567890'.padEnd(64, '0'), v: 'abcdef12' };
  const canon = pinUrl(pin);
  const template = Buffer.from(`<html><body><script>window.__datumOAuthAuto = true;</script><script src="${canon}"></script></body></html>`);
  const good = (dir) => {
    fs.mkdirSync(path.join(dir, 'app'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'app', 'auth.html'), template);
    fs.writeFileSync(path.join(dir, 'app', 'index.html'), '<html><body>app</body></html>');
  };
  const surfaces = [{ name: 'fx', dir: 'app', origin: 'https://fx.example', callback: { via: 'file', file: 'auth.html' }, page: 'template' }];
  const cases = [
    ['R1', (d) => fs.writeFileSync(path.join(d, 'app', 'datum-oauth.js'), '/* copy */')],
    ['R2', (d) => fs.writeFileSync(path.join(d, 'app', 'index.html'), '<script src="/datum-oauth.v1.js"></script>')],
    ['R3', (d) => fs.writeFileSync(path.join(d, 'app', 'auth.html'), `<html><script src="${canon}"></script><script>window.__datumOAuthAuto = true;</script></html>`)],
    ['R4', (d) => fs.rmSync(path.join(d, 'app', 'auth.html'))],
    ['R5', (d) => fs.writeFileSync(path.join(d, 'app', 'auth.js'), "fetch('/api/auth/oauth/datum/token')")],
    ['R6', (d) => fs.writeFileSync(path.join(d, 'app', 'auth.html'), template.toString().replace('body', 'bod '))]
  ];
  let ok = 0;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'datum-oauth-selftest-'));
  const tplPath = path.join(tmp, 'template.html');
  fs.writeFileSync(tplPath, template);
  for (const [rule, breakIt] of cases) {
    const dir = path.join(tmp, rule);
    good(dir);
    breakIt(dir);
    const fails = checkTree(dir, surfaces, pin, tplPath);
    if (fails.some(f => f.startsWith(rule + ' '))) { ok++; console.log(`self-test ${rule}: refused its fixture`); }
    else console.log(`self-test ${rule}: FAILED - the fixture broke ${rule} and the check did not see it`);
  }
  const clean = path.join(tmp, 'clean');
  good(clean);
  const cleanFails = checkTree(clean, surfaces, pin, tplPath);
  const cleanOk = cleanFails.length === 0;
  console.log(`self-test known-good: ${cleanOk ? 'passes' : 'FAILED - ' + cleanFails.join('; ')}`);
  /* R7 - the registry rule, which had no planted case until the tree failed on it: eon-web loads the
     shared account UI from outside every registered surface. The same file inside a surface must stay
     green, so the fixture proves the rule and not the directory it happens to sit in. */
  {
    const dir = path.join(tmp, 'R7');
    good(dir);
    fs.mkdirSync(path.join(dir, 'other'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'other', 'index.html'), '<script src="https://datumhq.pages.dev/datum-account.js" defer></script>');
    const outside = checkRegistry(dir, surfaces);
    const dirIn = path.join(tmp, 'R7-inside');
    good(dirIn);
    fs.writeFileSync(path.join(dirIn, 'app', 'account.html'), '<script src="https://datumhq.pages.dev/datum-account.js" defer></script>');
    const inside = checkRegistry(dirIn, surfaces);
    if (outside.some(f => f.startsWith('R7 ')) && !inside.some(f => f.startsWith('R7 '))) {
      ok++; console.log('self-test R7: refused its fixture');
    } else {
      console.log(`self-test R7: FAILED - outside: ${outside.join('; ') || 'nothing'}; inside: ${inside.join('; ') || 'nothing'}`);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  const total = cases.length + 2;
  const passed = ok + (cleanOk ? 1 : 0);
  console.log(`${passed}/${total} self-tests passed`);
  return passed === total;
}

const args = process.argv.slice(2);
const has = (f) => args.includes(f);

if (has('--self-test')) {
  process.exit(selfTest() ? 0 : 1);
}

const pinIdx = args.indexOf('--pin');
if (pinIdx >= 0) {
  const file = args[pinIdx + 1];
  if (!file) { console.error('FAIL: --pin needs the path of a local copy of the handler'); process.exit(2); }
  const bytes = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const pin = { url: 'https://datumhq.pages.dev/datum-oauth.v1.js', sha256: sha, v: sha.slice(0, 8) };
  fs.writeFileSync(PIN_PATH, JSON.stringify(pin, null, 2) + '\n');
  console.log(`pinned ${pin.url} at sha256 ${sha} (${bytes.length} bytes), query ?v=${pin.v}`);
  const changed = stampTree(ROOT, SURFACES, pin);
  console.log(changed ? 'every surface now asks for the new file' : 'no surface needed restamping');
  process.exit(0);
}

const pin = readPin();
if (has('--fix')) { stampTree(ROOT, SURFACES, pin); process.exit(0); }

const treeFails = checkTree(ROOT, SURFACES, pin, TEMPLATE_PATH).concat(checkRegistry(ROOT, SURFACES));
for (const f of treeFails) console.log('FAIL ' + f);
if (!treeFails.length) console.log(`tree: ${SURFACES.length} surfaces, one handler, ${pinUrl(pin)}`);

if (has('--live')) {
  const liveFails = await liveCheck(SURFACES, pin);
  for (const f of liveFails) console.log('FAIL ' + f);
  if (!liveFails.length) console.log(`live: ${SURFACES.length} surfaces answered and none serves a copy`);
  process.exit(treeFails.length + liveFails.length ? 1 : 0);
}

process.exit(treeFails.length ? 1 : 0);
