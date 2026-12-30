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
 *   node tools/release/datum-oauth-single-source.mjs --pin-modal <file> take the modal's pin from a local copy
 *   node tools/release/datum-oauth-single-source.mjs --root <dir>   also check another checkout (R8/R9)
 *
 * Exit code 0 means every rule held on every surface. Any other code means at least one did not, and the
 * failure is printed with the file and the string that broke it.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { eonTreeDir } from './eon-tree.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PIN_PATH = path.join(HERE, 'datum-oauth.pin.json');
/* THE MODAL IS A SECOND PINNED FILE, NOT A SECOND INSTRUMENT. The shared DATUM sign-in modal is served from
   the same host and drifts the same way, but it is not a handler: no page in this tree loads it, and the
   pages that do load it live outside this tree, so there is nothing here for a loader-tag rule to check.
   What this tree CAN hold is the bytes: a pin, compared against what the host serves. */
const MODAL_PIN_PATH = path.join(HERE, 'auth-modal.pin.json');
const TEMPLATE_PATH = path.join(HERE, 'datum-auth-page.html');

/* Every surface that signs people in, the tree it ships from, and where its registered redirect_uri
   lands. A registered redirect that has no page is the failure that threw away every code LUCID was
   sent, so the callback is a rule, not a footnote. */
const SURFACES = [
  { name: 'lucid',      dir: 'lucid-web',            origin: 'https://lucid-aethon.pages.dev', callback: { via: 'redirects', file: '_redirects', target: 'index.html' } },
  { name: 'eon',        dir: eonTreeDir(),  origin: 'https://aethon-eon.pages.dev',   callback: { via: 'file', file: 'auth/index.html' }, page: 'own' },
  /* A reconstruction of aethon-eon.pages.dev, not the tree it serves: eon-web was pulled back down from
     the host by eon-web-recover.py. It still loads the handler and the shared account control, so it stays
     a surface and is checked like one - but the served source is eon-android-src/www above, and a change
     here does not reach a person. Measured 12 Dec 2026: the live eon.css is byte-identical to the payload
     tree's and this copy still lacked the two-looks feature the host has. */
  { name: 'eon-web',   dir: 'eon-web',                origin: 'https://aethon-eon.pages.dev',  callback: { via: 'file', file: 'auth/index.html' }, page: 'own' },
  { name: 'cortex-web', dir: 'cortex/site-src/public', origin: 'https://cortex-datum.pages.dev', callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  /* The source tree ships nothing itself, but it can regenerate what does: a start leg living here
     is the same second handler one build later. A source surface is held to the handler rules and
     not to the callback rules, because it has no route. */
  { name: 'cortex-src', dir: 'cortex/site-src/src', origin: 'https://cortex-datum.pages.dev', kind: 'source' },
  { name: 'cortex-desk', dir: 'cortex/desk-src/app',   origin: 'https://cortex-datum.pages.dev', callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  { name: 'prism',      dir: 'prism/desk-src/app',   origin: 'https://prism-axd.pages.dev',    callback: { via: 'file', file: 'auth.html' }, page: 'template' },
  /* The APK's own copy of the callback page: the app has no Pages edge to rewrite /auth, so this file is
     what /auth resolves to inside LUCID, on the app's own origin where the PKCE verifier lives. It is the
     shared account UI, read before registering: it holds no logic of its own and hands the code to the
     handler, which is exactly what a surface looks like. */
  { name: 'lucid-android', dir: 'lucid-android-src/www', origin: 'https://lucid-aethon.pages.dev', callback: { via: 'file', file: 'auth/index.html' }, page: 'own' },
  /* Held to the handler rules and not to the callback rules: this tree ships the desk app, and its
     sign-in page is built in aethongroup/forge, so there is no callback file here to measure. */
  { name: 'forge-desk', dir: 'forge-desk-src/app',   origin: 'https://aethonforge.pages.dev',  kind: 'source' },
  /* REDLINE carries the shared account control and is deployed from this tree, and it was outside every
     registered surface until 2026-12-31 - so R7 named it and the one-handler check went red on main. It has no
     auth page of its own: the control is the sheet on its own page, and a sign-in from the pill does not come
     back to a route in this tree, so there is no callback to declare and none is invented here. Registering the
     directory is what the rule asks for; a callback this tree cannot show would be a claim, not a registration.
     No origin either, for the same reason: redline-monitor.pages.dev/auth is not an auth page - it answers 200
     with the site's own landing page, so reading it would grade a route this surface never claimed. */
  { name: 'redline',    dir: 'redline-site' }
  /* FORGE's desk tree holds no auth page and never has in this checkout: https://aethonforge.pages.dev/auth
     is served from aethongroup/forge public/auth.html, registered below as forge-site. Naming a directory
     here that does not hold the page made R4 blame a file for a URL that answers 200 text/html, on every
     push from 15:58 to 16:00 on 2026-12-10. A surface whose source lives in another repository belongs in
     EXTERNAL_SURFACES, and its route is checked by reading the route, not by proxy. */
];

/* Pages that load the handler but live in another repository, so walking this tree cannot see them.
   Naming them here is registration, not an exemption: R8 below fails on ANY handler load that is not
   pinned, in this tree and in every checkout passed with --root, so a page in a tree nobody named is
   still caught the moment that tree is checked. `file` is the page that must load the handler. */
const EXTERNAL_SURFACES = [
  { name: 'datumhq',    repo: 'aethongroup/datumhq',   file: 'auth/index.html',  origin: 'https://datumhq.pages.dev',    served: '/auth/' },
  { name: 'forge-site', repo: 'aethongroup/forge',     file: 'public/auth.html', origin: 'https://aethonforge.pages.dev', served: '/auth' },
  { name: 'orion-web',  repo: 'aethongroup/orion-web', file: 'auth/index.html',  origin: 'https://orion-2t5.pages.dev',   served: '/auth/' }
];

/* A file that redeems a code or builds an authorize URL is a handler, whatever it is called. These
   strings only appear in code that does that work itself. */
const HANDLER_MARKERS = [
  '/api/auth/oauth/datum/token',
  'code_verifier=',
  'code_challenge_method=S256'
];

const UNMEASURED = [];

const TEXT_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.txt', '.webmanifest']);
/* Directories that never ship, so a handler URL inside them is not a load a person's browser makes.
   `tests` and `test` were added on 2026-12-11 for a specific reason: aethongroup/forge holds
   tests/check-oauth-pin.js, a checker whose whole job is to FETCH the handler and hash it to derive the
   pin, so the URL appears in it as a constant. Read as a load it failed R8 three times the first time
   this rule was pointed at the real forge tree - a false positive that the vendored copy had been
   hiding. A test tree does not ship, so the rule says it is out of scope and prints that it did. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.cache', 'tests', 'test']);

function readPin(pinPath = PIN_PATH) {
  const raw = fs.readFileSync(pinPath, 'utf8');
  const pin = JSON.parse(raw);
  for (const k of ['url', 'sha256', 'v']) {
    if (!pin[k]) throw new Error(`pin ${pinPath} has no ${k}`);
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
/* The same load written as a value: `var SRC="https://datumhq.pages.dev/datum-oauth.v1.js"`, then
   `s.src = SRC`. FORGE's page loads the handler that way, and LOAD_RE above only saw attribute forms,
   so the tree check was green while the live page asked for the file with no query at all - which is
   the state a browser or an intermediary can answer with the copy whose check() signs people out.
   Matched here, and skipped when the match sits in a comment, because a comment naming the handler is
   not a load. */
const VAR_RE = /([A-Za-z_$][A-Za-z0-9_$.]*)\s*=\s*(["'])([^"'\n]*datum-oauth[^"'\n]*)\2/g;
function loadsIn(text) {
  const out = [...text.matchAll(LOAD_RE)].map(m => ({ url: m[1], at: m.index, form: 'attribute' }));
  for (const m of text.matchAll(VAR_RE)) {
    const lineStart = text.lastIndexOf('\n', m.index) + 1;
    const prefix = text.slice(lineStart, m.index);
    if (/^\s*(?:\/\/|\*|\/\*|<!--)/.test(prefix)) continue;
    if (/\bsrc\s*=\s*$/.test(prefix)) continue;          // already counted as an attribute above
    out.push({ url: m[3], at: m.index, form: 'value' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/* A load of the handler, wherever it is written: the canonical absolute URL, or the same-origin path
   the canonical host uses for its own copy. Anything else is some other file. */
function isHandlerLoad(url, pin) {
  const bare = url.split('?')[0];
  return bare === pin.url || bare === '/datum-oauth.v1.js' || /\/datum-oauth\.v1\.js$/.test(bare);
}

function isPinned(url, pin) {
  return url === pinUrl(pin) || url === `/datum-oauth.v1.js?v=${pin.v}`;
}

/* R8 - the rule that does not need a list. Every handler load in the tree must carry the pin, whether
   or not its page sits in a registered surface. R2 only reads the registered directories, so a page
   nobody registered used to be invisible; this walks everything and names the file and the string.
   A bare filename or an old pin is the failure mode that matters: the edge may answer either with a
   stale handler, and nothing goes red until a sign-in misbehaves. */
export function checkPinsEverywhere(root, pin, label) {
  const fail = [];
  if (!fs.existsSync(root)) return [`R8 ${label}: ${root} does not exist`];
  const self = path.resolve(fileURLToPath(import.meta.url));
  for (const file of walk(root)) {
    const rel = path.relative(root, file);
    if (path.resolve(file) === self) continue; /* this file's own fixtures are the only bare loads it may hold */
    if (/^datum-oauth.*\.js$/.test(path.basename(file).toLowerCase())) continue; /* R1's job */
    const text = fs.readFileSync(file, 'utf8');
    for (const { url } of loadsIn(text)) {
      if (!isHandlerLoad(url, pin)) continue;
      if (!isPinned(url, pin)) {
        fail.push(`R8 ${label}:${rel}: loads ${url}, which is not pinned to ?v=${pin.v} (the first eight hex of the handler's sha256); a bare name or an old pin can be answered with a stale handler`);
      }
    }
  }
  return fail;
}

/* R9 - the named check for a page that lives in another repository. Only runs when a checkout whose
   directory name matches a registered repo is passed with --root, and says so when it is not, so a
   surface that was never checked is never counted as passing. */
function checkExternalRoot(dir, pin) {
  const fail = [];
  const checked = [];
  const base = path.basename(path.resolve(dir));
  for (const e of EXTERNAL_SURFACES) {
    if (e.repo.split('/')[1] !== base) continue;
    const file = path.join(dir, e.file);
    if (!fs.existsSync(file)) { fail.push(`R9 ${e.name}: ${e.file} does not exist in this checkout`); continue; }
    const text = fs.readFileSync(file, 'utf8');
    const loads = loadsIn(text).map(m => m.url).filter(u => isHandlerLoad(u, pin));
    if (!loads.length) fail.push(`R9 ${e.name}: ${e.file} never loads the handler`);
    for (const u of loads) if (!isPinned(u, pin)) fail.push(`R9 ${e.name}: ${e.file} loads ${u}, not pinned to ?v=${pin.v}`);
    checked.push(e.name);
  }
  return { fail, checked };
}

export function checkTree(root, surfaces, pin, templatePath) {
  const fail = [];
  const canon = pinUrl(pin);
  // Read it, or say which file could not be read. A null here used to mean "no template", and the only rule
  // that noticed was R6, which runs for surfaces whose page is the template - so a missing template passed
  // the moment the surface list did not name one, and the copies it is supposed to hold were never compared.
  let template = null;
  try { template = fs.readFileSync(templatePath); }
  catch (e) { fail.push(`R6 the page template ${path.relative(root, templatePath)} could not be read (${e.code || e.message}), so no copy of it was measured`); }

  for (const s of surfaces) {
    const dir = path.join(root, s.dir);
    /* A directory that is not in this tree means this checkout cannot see where that page is built.
       That is not the page failing: the route may be served from another repository entirely, and
       calling it a failure blames a file for a URL nobody read. Record it, read the route at the end,
       and exit 3 as could-not-measure. */
    if (!fs.existsSync(dir)) { UNMEASURED.push({ name: s.name, dir: s.dir, origin: s.origin, served: s.served || '/auth' }); continue; }
    const files = walk(dir);

    for (const file of files) {
      const rel = path.relative(root, file);
      const base = path.basename(file).toLowerCase();
      const text = fs.readFileSync(file, 'utf8');

      /* R1 - no copy of the handler on a product's own origin, under any name. */
      if (/^datum-oauth.*\.js$/.test(base)) {
        fail.push(`R1 ${rel}: a copy of the handler is in this tree; the handler lives on datumhq only`);
      }

      /* R2 - every load of the handler is the canonical URL, query included. Both forms count: an
         attribute, and a value the page hands to .src later (FORGE loads it that way). */
      for (const m of loadsIn(text)) {
        if (m.url !== canon) fail.push(`R2 ${rel}: loads ${m.url} instead of ${canon}`);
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
/* Stamp every load in either form, so a page that hands the URL to .src later is pinned too. */
function stampText(text, pin) {
  /* ONE LINE AT A TIME, and that is the whole fix. `[^"']*` matches a newline, so a quoted span that
   * begins in a comment far above a real load can swallow the load's own quotes and the load is then
   * never matched - which is exactly what happened to FORGE's public/index.html on 2026-12-22: --fix
   * printed "every reference already points at ...?v=72ad38ca" and left ?v=b627e044 in place, because
   * a comment paragraph above it had been matched as one long string. A URL in a string is on one line;
   * the matcher now says so. */
  return text.replace(/(["'])([^"'\n]*datum-oauth[^"'\n]*)\1/g, (m0, q, url) => {
    const bare = url.split('?')[0];
    if (bare === pin.url || bare === '/datum-oauth.v1.js') return q + (url.indexOf('/') === 0 ? '/datum-oauth.v1.js' : pin.url) + '?v=' + pin.v + q;
    return m0;
  });
}

function stampTemplate(pin) {
  if (!fs.existsSync(TEMPLATE_PATH)) return 0;
  const text = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const next = stampText(text, pin);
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
const TEST_PATHS = [/(^|\/)tests?\//];

/* R7's fourth answer: a snapshot. site.html at the repo root is a recorded copy of the ORION shell that
   the web-parity gates download and compare against; nothing in this repository deploys it, it has no
   route, and it is not a directory, so there is no surface to register and registering the repository
   root as one would swallow every tree. It is not exempt from the handler rules: R8 still reads it and
   still fails on an unpinned load, which is the rule that matters for a page nobody deploys. The skip is
   printed, so a reader can tell it from a surface that is merely missing from the list. */
const SNAPSHOTS = [
  { file: 'site.html', why: 'a recorded snapshot of the ORION shell used by the web-parity gates, not a tree this repository deploys' }
];

/* R7's third answer: a mirror. A mirror is a copy of a tree the site already serves, packed by the release
   chain; no page is built in it and nobody signs in through it, so it is not a surface and registering it as
   one would make R2, R4, R5 and R6 grade a copy as if it were the source - and R1 would then report the
   handler copy that a payload legitimately carries. The copy is covered by the surface it mirrors, and
   the surface itself is in EXTERNAL_SURFACES: https://aethonforge.pages.dev's sign-in page is
   aethongroup/forge public/auth.html, registered there as forge-site and checked when that checkout is
   passed with --root.
   FORGE's mirror was deleted on 2026-12-11 (forge-payload-src/app, with forge-web-tree-fresh.yml that kept
   it in step). The rule is unchanged and still handles a mirror if a product declares one; forge simply
   declares none now, because the first time this rule was pointed at the real forge tree it found a bare
   handler load in it that the copy had been hiding.
   The list is NOT hand-written, and that is the whole point: it is products.json's web.dir for every product,
   which the payload lane reads to find the tree it packs and fails on when the directory is absent ("the web
   tree $WEBDIR does not exist in this checkout", release-payload.yml). A mirror cannot enter this repository
   without that entry, so this list cannot go stale the way a list somebody has to remember does.
   On 2026-12-11 this rule failed every run on forge-payload-src/app because the mirror moved there and R7 had
   no notion of a mirror; the fix is this, not adding the copy to SURFACES. */
function mirrorDirs(root) {
  const p = path.join(root, 'tools', 'release', 'products.json');
  if (!fs.existsSync(p)) return [];
  let data;
  try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return []; }
  return Object.entries(data)
    .filter(([, v]) => v && v.web && typeof v.web.dir === 'string')
    .map(([name, v]) => ({ name, dir: v.web.dir.replace(/\/+$/, '') + '/' }));
}

function checkRegistry(root, surfaces, mirrors = []) {
  const fail = [];
  const dirs = surfaces.map(s => s.dir.replace(/\/+$/, '') + '/');
  for (const file of walk(root)) {
    const rel = path.relative(root, file);
    if (REGISTRY_EXEMPT.has(rel.split(path.sep)[0])) continue;
    /* A test that asserts the markup the shared control draws is not a surface and cannot be one: it
       has no route and nobody signs in through it. It is still walked by R8, so a bare handler load in
       a test is caught; what it is exempt from is being told to register a directory it does not own. */
    if (TEST_PATHS.some(re => re.test(rel))) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (!/datum-account\.js|datumhq\.pages\.dev\/datum-oauth/.test(text)) continue;
    if (dirs.some(d => rel.startsWith(d))) continue;
    const snapshot = SNAPSHOTS.find(x => x.file === rel);
    if (snapshot) {
      console.log(`R7 SKIP ${rel}: ${snapshot.why}; its handler load is still graded by R8`);
      continue;
    }
    const mirror = mirrors.find(m => rel.startsWith(m.dir));
    if (mirror) {
      /* Out loud, per the rule that a guard may skip what it genuinely cannot apply but must say so: a
         reader of this log has to be able to tell a covered copy from an unregistered surface. */
      console.log(`R7 SKIP ${rel}: inside the mirror ${mirror.dir} (products.json ${mirror.name}.web.dir), which copies a surface registered above; the source is graded there, not here`);
      continue;
    }
    fail.push(`R7 ${rel}: uses the shared account UI but sits outside every registered surface, so this check cannot see it; add its directory to SURFACES`);
  }
  return fail;
}

function stampTree(root, surfaces, pin) {
  const canon = pinUrl(pin);
  let changed = stampTemplate(pin);
  for (const s of surfaces) {
    for (const file of walk(path.join(root, s.dir))) {
      if (/^datum-oauth.*\.js$/.test(path.basename(file).toLowerCase())) continue; /* a copy of the handler is R1's finding, not ours to rewrite */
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

/* The route a surface's page is read at, or null when it declares none. Exported so the self-test can
   assert both answers: an origin gets its route, a surface with no origin gets none rather than an invented
   /auth. A check that reads a URL it made up is answering a question nobody asked. */
export function liveRoute(s) {
  if (!s.origin) return null;
  return `${s.origin}${s.served || '/auth'}`;
}

async function liveCheck(surfaces, pin, modalPin) {
  const fail = [];
  const canon = pinUrl(pin);
  const read = [];
  const notRead = [];
  /* THE MODAL, HASHED THE SAME WAY THE HANDLER IS. A pin that is only compared on the day it is written is a note,
     not a check: this reads the served file, hashes it, and names both digests and the byte count when they differ,
     so a silent change to the sheet a person signs in through is a red build in a tree we can read. */
  if (modalPin) {
    const servedModal = await fetch(modalPin.url, { headers: { 'cache-control': 'no-cache' } });
    const modalBytes = Buffer.from(await servedModal.arrayBuffer());
    const modalSha = crypto.createHash('sha256').update(modalBytes).digest('hex');
    if (!servedModal.ok) fail.push(`live: ${modalPin.url} answered ${servedModal.status}`);
    else if (modalSha !== modalPin.sha256) fail.push(`live: datumhq serves sha256 ${modalSha} (${modalBytes.length} bytes) for ${modalPin.url} but the pin says ${modalPin.sha256}; re-pin with --pin-modal after the deploy, never before`);
    else console.log(`live: datumhq serves the pinned modal, sha256 ${modalSha.slice(0, 16)}... ${modalBytes.length} bytes`);
  }
  const served = await fetch(pin.url, { headers: { 'cache-control': 'no-cache' } });
  const bytes = Buffer.from(await served.arrayBuffer());
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  if (!served.ok) fail.push(`live: ${pin.url} answered ${served.status}`);
  else if (sha !== pin.sha256) fail.push(`live: datumhq serves sha256 ${sha} (${bytes.length} bytes) but the pin says ${pin.sha256}; re-pin with --pin, because every page is asking for ?v=${pin.v}`);
  else console.log(`live: datumhq serves the pinned handler, sha256 ${sha.slice(0, 16)}... ${bytes.length} bytes`);

  for (const s of surfaces) {
    const route = liveRoute(s);
    /* A surface with no route of its own has nothing at a URL to read. Inventing /auth for it reports a page
       it never claimed: redline's /auth answers 200 with the landing page, and that read as a broken redirect
       for a surface that declares no redirect at all. Measured 2026-12-31. */
    if (!route) { console.log(`live ${s.name}: no auth route of its own, so there is no URL to read`); notRead.push(s.name); continue; }
    read.push(s.name);
    const path = s.served || '/auth';
    const url = `${route}${path.includes('?') ? '&' : '?'}prove=${Date.now()}`;
    let code = '000', body = '';
    try {
      const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
      code = String(r.status);
      body = await r.text();
    } catch (e) { fail.push(`live ${s.name}: ${url} could not be read (${e.message})`); continue; }
    if (code !== '200') fail.push(`live ${s.name}: ${path} answered ${code}, so the registered redirect_uri has no page`);
    else if (!body.includes(canon)) fail.push(`live ${s.name}: ${path} answered 200 but does not load ${canon}`);
    else console.log(`live ${s.name}: ${path} 200 and loads the pinned handler`);

    /* A copy is a body, not a status. Two things made this rule lie on 2026-12-10: the read carried no
       cache-buster, so the edge answered a file that had already been removed from its own copy, and a
       site with a single-page fallback answers 200 index.html for every path that does not exist, which
       read as "a copy of the handler is still being served". Ask for the bytes, cache-busted, and call it
       a copy only when the bytes are a handler: the pinned file itself, or anything carrying the strings
       only a handler carries. */
    for (const stale of ['/datum-oauth.js', '/datum-oauth.v1.js']) {
      const url = `${s.origin}${stale}?cb=${Date.now()}`;
      try {
        /* Redirects are not followed: a 302 to the canonical handler is the opposite of a copy, and
           following it made LUCID's redirect read as a copy of the file it points at. */
        const r = await fetch(url, { headers: { 'cache-control': 'no-cache' }, redirect: 'manual' });
        if (r.status >= 300 && r.status < 400) {
          console.log(`live ${s.name}: ${stale} redirects to ${r.headers.get('location') || 'somewhere'}, which is not a copy`);
          continue;
        }
        const body = Buffer.from(await r.arrayBuffer());
        const sha = crypto.createHash('sha256').update(body).digest('hex');
        const text = body.toString('utf8');
        const isHandler = sha === pin.sha256 || HANDLER_MARKERS.some(m => text.includes(m));
        if (r.status === 404) continue;
        if (isHandler) fail.push(`live ${s.name}: ${stale} serves a copy of the handler on ${s.origin} (${body.length} bytes, sha256 ${sha.slice(0, 16)})`);
        else console.log(`live ${s.name}: ${stale} answers ${r.status} with ${body.length} bytes that are not a handler`);
      } catch (e) { fail.push(`live ${s.name}: ${url} could not be read (${e.message})`); }
    }
  }
  /* The pages built in other repositories are routes too, and this tree cannot see their markup, so
     the one thing it can honestly ask is whether the route answers. On 2026-12-10 this check failed a
     file in this tree for a route that answered 200 text/html - a red that blamed the wrong thing. */
  for (const e of EXTERNAL_SURFACES) {
    const url = `${e.origin}${e.served}?prove=${Date.now()}`;
    try {
      const r = await fetch(url, { headers: { 'cache-control': 'no-cache' }, redirect: 'follow' });
      if (r.ok) console.log(`live ${e.name}: ${e.served} answered ${r.status}, and its page is built in ${e.repo}`);
      else fail.push(`live ${e.name}: ${e.served} answered ${r.status} on ${e.origin}, and its page is built in ${e.repo} (${e.file})`);
    } catch (err) { fail.push(`live ${e.name}: ${url} could not be read (${err.message})`); }
  }

  return { fail, read, notRead };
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
  /* A surface whose directory is not in this checkout is could-not-measure, not a failure. Proved
     here so that the next person cannot quietly turn it back into a red that blames a file for a
     URL nobody read - which is what it did on every push for two minutes on 2026-12-10. */
  {
    const d = path.join(tmp, 'ghost');
    fs.mkdirSync(d, { recursive: true });
    const before = UNMEASURED.length;
    const ghost = [{ name: 'ghost', dir: 'ghost-src/app', origin: 'https://ghost.example', callback: { via: 'file', file: 'auth.html' }, page: 'template' }];
    const fails = checkTree(d, ghost, pin, tplPath);
    const recorded = UNMEASURED.length === before + 1 && !fails.some(f => f.includes('ghost-src/app'));
    if (recorded) { ok++; console.log('self-test could-not-measure: a missing directory is recorded, not failed'); }
    else console.log('self-test could-not-measure: FAILED - a missing directory still reads as a failure');
  }

  /* R8 - the rule that does not need a list: a page outside every surface with a bare filename, and
     the same page with a pin that does not match, both have to go red; the pinned forms have to pass. */
  const r8 = path.join(tmp, 'r8');
  fs.mkdirSync(path.join(r8, 'stray'), { recursive: true });
  const stray = path.join(r8, 'stray', 'page.html');
  const r8cases = [
    ['bare', '<script src="https://datumhq.pages.dev/datum-oauth.v1.js"></script>', false],
    ['stale', '<script src="https://datumhq.pages.dev/datum-oauth.v1.js?v=deadbeef"></script>', false],
    ['pinned', `<script src="${pinUrl(pin)}"></script>`, true],
    ['relative-pinned', `<script src="/datum-oauth.v1.js?v=${pin.v}"></script>`, true],
    ['relative-bare', '<script src="/datum-oauth.v1.js"></script>', false],
    // The form that got past this check and reached production: FORGE's page hands the URL to .src
    // later, so there is no src="..." to match. A bare value has to be refused like a bare attribute.
    ['value-bare', '<script>(function(){var SRC="https://datumhq.pages.dev/datum-oauth.v1.js";s.src=SRC})()</script>', false],
    ['value-pinned', `<script>(function(){var SRC="${pinUrl(pin)}";s.src=SRC})()</script>`, true],
    ['comment-only', '<script>/* https://datumhq.pages.dev/datum-oauth.v1.js is the one copy */</script>', true]
  ];
  let r8ok = 0;
  for (const [label, html, wantPass] of r8cases) {
    fs.writeFileSync(stray, html);
    const got = checkPinsEverywhere(r8, pin, 'fx');
    const passed = wantPass ? got.length === 0 : got.some(f => f.startsWith('R8 '));
    if (passed) { r8ok++; console.log(`self-test R8 ${label}: ${wantPass ? 'accepted' : 'refused'}`); }
    else console.log(`self-test R8 ${label}: FAILED - expected ${wantPass ? 'a pass' : 'a refusal'}, got ${got.length} finding(s)`);
  }
  /* R7 - the registry rule. It was the one rule in this file with no fixture that must fail it, which is
     how it could fail every run for a night while the self-test printed all-green. Two cases now: a page
     outside every surface is refused, and the same page inside a declared mirror is accepted and says so. */
  {
    const d = path.join(tmp, 'r7');
    const strayDir = path.join(d, 'stray');
    fs.mkdirSync(strayDir, { recursive: true });
    const page = '<script src="https://datumhq.pages.dev/datum-oauth.v1.js"></script>';
    fs.writeFileSync(path.join(strayDir, 'login.html'), page);
    const refused = checkRegistry(d, surfaces, []).some(f => f.startsWith('R7 '));
    if (refused) { ok++; console.log('self-test R7 stray: refused a page outside every surface'); }
    else console.log('self-test R7 stray: FAILED - a page outside every surface was accepted');
    fs.rmSync(strayDir, { recursive: true, force: true }); /* the stray is the previous case; the mirror case must be judged alone */
    const mir = path.join(d, 'mirror-src', 'app');
    fs.mkdirSync(mir, { recursive: true });
    fs.writeFileSync(path.join(mir, 'login.html'), page);
    const left = checkRegistry(d, surfaces, [{ name: 'fx', dir: 'mirror-src/app/' }]);
    if (left.length === 0) { ok++; console.log('self-test R7 mirror: a declared mirror is skipped, and the skip is printed'); }
    else console.log('self-test R7 mirror: FAILED - a declared mirror was still failed: ' + left.join('; '));
  }

  /* ROUTE - a surface with no origin is read nowhere, and says so, instead of being read at an invented
     /auth. On 2026-12-31 redline's /auth answered 200 with the landing page and the live step called that a
     broken redirect for a surface that declares none. Both answers are asserted here. */
  {
    const noRoute = liveRoute({ name: 'redline', dir: 'redline-site' });
    const withRoute = liveRoute({ name: 'fx', dir: 'app', origin: 'https://fx.example' });
    const withServed = liveRoute({ name: 'fx', dir: 'app', origin: 'https://fx.example', served: '/account' });
    const routeOk = noRoute === null && withRoute === 'https://fx.example/auth' && withServed === 'https://fx.example/account';
    if (routeOk) { ok++; console.log('self-test route: a surface with no auth route is read nowhere, and one with an origin gets its route'); }
    else console.log(`self-test route: FAILED - got ${JSON.stringify({ noRoute, withRoute, withServed })}`);
  }

  const clean = path.join(tmp, 'clean');
  good(clean);
  const cleanFails = checkTree(clean, surfaces, pin, tplPath);
  const cleanOk = cleanFails.length === 0;
  console.log(`self-test known-good: ${cleanOk ? 'passes' : 'FAILED - ' + cleanFails.join('; ')}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  /* +1 for the known-good tree, +1 for the could-not-measure case: a check whose third answer has
     never been produced is a check with two answers. */
  const total = cases.length + 1 + r8cases.length + 1 + 2 + 1;
  const passed = ok + (cleanOk ? 1 : 0) + r8ok;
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
const modalPin = readPin(MODAL_PIN_PATH);
/* Re-pinned only after a deploy, for the same reason the handler's pin is: a pin names what is served, never what is
   about to be served. The version query is stamped from the hash here too, so it cannot be typed wrong. */
const modalPinIdx = args.indexOf('--pin-modal');
if (modalPinIdx >= 0) {
  const file = args[modalPinIdx + 1];
  if (!file) { console.error('FAIL: --pin-modal needs the path of a local copy of the modal'); process.exit(2); }
  const bytes = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const next = {
    url: 'https://datumhq.pages.dev/auth-modal.v1.js',
    sha256: sha,
    v: sha.slice(0, 8),
    _note: 'A pin names what is served, never what is about to be served - re-pin with --pin-modal after the deploy, never before. This tree loads neither this file nor datum-account.js, so no loader-tag rule applies here; the pages that load the modal live outside this tree and nothing here can check their query stamps.'
  };
  fs.writeFileSync(MODAL_PIN_PATH, JSON.stringify(next, null, 2) + '\n');
  console.log(`pinned ${next.url} at sha256 ${sha} (${bytes.length} bytes), query ?v=${next.v}`);
  process.exit(0);
}

/* --root <dir> adds another checkout to the pin scan (R8) and, when its directory name is a registered
   repository, runs the named check for that page (R9). Repeatable. */
const extraRoots = [];
args.forEach((a, i) => { if (a === '--root' && args[i + 1]) extraRoots.push(args[i + 1]); });

if (has('--fix')) {
  stampTree(ROOT, SURFACES, pin);
  for (const r of extraRoots) {
    for (const file of walk(r)) {
      if (path.resolve(file) === path.resolve(fileURLToPath(import.meta.url))) continue;
      if (/^datum-oauth.*\.js$/.test(path.basename(file).toLowerCase())) continue;
      const text = fs.readFileSync(file, 'utf8');
      const next = stampText(text, pin);
      if (next !== text) { fs.writeFileSync(file, next); console.log(`stamped ${path.relative(r, file)}`); }
    }
  }
  process.exit(0);
}

const treeFails = checkTree(ROOT, SURFACES, pin, TEMPLATE_PATH)
  .concat(checkRegistry(ROOT, SURFACES, mirrorDirs(ROOT)))
  .concat(checkPinsEverywhere(ROOT, pin, 'aethon-desktop'));
for (const r of extraRoots) {
  treeFails.push(...checkPinsEverywhere(r, pin, path.basename(r)));
  const ext = checkExternalRoot(r, pin);
  treeFails.push(...ext.fail);
  if (ext.checked.length) console.log(`external: ${ext.checked.join(', ')} checked at ${r}`);
}
for (const f of treeFails) console.log('FAIL ' + f);
if (!treeFails.length) {
  const unchecked = EXTERNAL_SURFACES.filter(e => !extraRoots.some(r => path.basename(path.resolve(r)) === e.repo.split('/')[1]));
  console.log(`tree: ${SURFACES.length} surfaces, one handler, ${pinUrl(pin)}`);
  console.log(`pins: every handler load in this tree${extraRoots.length ? ' and in ' + extraRoots.length + ' extra checkout(s)' : ''} carries ?v=${pin.v}`);
  console.log(`not scanned, because these directories do not ship: ${[...SKIP_DIRS].join(', ')}`);
  if (unchecked.length) console.log(`external surfaces NOT checked here (pass --root with their checkout): ${unchecked.map(e => e.name).join(', ')}`);
}

if (has('--live')) {
  const { fail: liveFails, read, notRead } = await liveCheck(SURFACES, pin, modalPin);
  for (const f of liveFails) console.log('FAIL ' + f);
  /* A count that folds a surface nobody read into the number that answered is the same lie as a green over a
     tree the check never saw: say how many were read, out of how many, and name the ones left out. */
  if (!liveFails.length) {
    const out = notRead.length ? ` (${notRead.join(', ')} declares no route of its own and was not read)` : '';
    console.log(`live: ${read.length} of ${SURFACES.length} surfaces answered and none serves a copy${out}`);
  }
  process.exit(treeFails.length + liveFails.length ? 1 : 0);
}

/* Could not measure is its own answer, and it carries what was read: the route's real status. Exit 1
   is reserved for a rule that found something wrong. */
if (!treeFails.length && UNMEASURED.length) {
  for (const u of UNMEASURED) {
    let status = 'not read';
    try {
      const r = await fetch(`${u.origin}${u.served}`, { headers: { 'cache-control': 'no-cache' }, redirect: 'follow' });
      status = `${r.status} ${r.headers.get('content-type') || 'no content-type'}`;
    } catch (e) { status = `unreachable (${e.message})`; }
    console.log(`COULD NOT MEASURE ${u.name}: ${u.dir} is not in this tree, so where its page is built is not visible here; its route ${u.origin}${u.served} answered ${status}`);
  }
  process.exit(3);
}

process.exit(treeFails.length ? 1 : 0);
