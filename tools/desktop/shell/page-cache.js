'use strict';
/*
 * Page cache: let a package wrap a page that keeps moving, without cutting a new package.
 *
 * The problem this solves, measured rather than imagined: a package wraps the page that was live on the
 * day it was cut, and the page ships several times a day. The 1.5.76 cut wraps alhayat-room-web-1.5.144
 * while the site is serving 1.5.145, and every fix the site lane makes lands on the phone the same hour
 * and on the computer whenever somebody cuts a package again. Handing out a package pinned to a page one
 * step behind is honest; a package that could not move at all is a second product.
 *
 * The rule, in four lines:
 *   - the bundled copy stays the origin. It is what the package says it wraps, what it falls back to with
 *     no network, and what every identity report is measured against.
 *   - at startup the shell fetches the live page and compares stamps. Only a STRICTLY NEWER page is
 *     ever taken, so a page that is rolled back cannot roll a computer back with it.
 *   - the newer page is written to a cache beside the app's data and loaded on the NEXT launch. The
 *     running window is never reloaded: a room is a live connection and a reload drops it.
 *   - every fetched file has to be the file it claims to be. The site answers a missing path with the
 *     app's own index.html and a 200, so bytes that equal index.html are a refusal, not a file.
 *
 * Nothing here touches Electron. It takes a directory, a fetch function and a clock, which is what makes
 * it testable: page-cache.test.mjs runs the whole rule with no window, no network and no package.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULTS = {
  ttlHours: 6,        // at most one refresh attempt per launch window this long
  timeoutMs: 8000,    // per request
  maxFiles: 400,      // the bundle's own list is the ceiling; this stops a corrupted identity
  maxBytes: 12 * 1024 * 1024
};

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

/* A stamp is a name with numbers at the end: alhayat-room-web-1.5.145. The prefix has to match before two
   stamps can be ordered, because alhayat-web-2.7.14 and alhayat-room-web-1.5.145 are two different pages
   and 2.7.14 is not "newer" than 1.5.145 in any sense a package can use. */
function stampParts(stamp) {
  const m = /^(.*?)(\d+(?:\.\d+)*)$/.exec(String(stamp || '').trim());
  if (!m) return null;
  return { prefix: m[1], numbers: m[2].split('.').map(Number) };
}

/* -1, 0, 1 - or null when the two cannot be compared. Null is not "equal": a caller that cannot order
   two stamps must refuse the swap rather than guess, which is the same rule the deploy lineage keeps. */
function compareStamps(a, b) {
  const pa = stampParts(a);
  const pb = stampParts(b);
  if (!pa || !pb) return null;
  if (pa.prefix !== pb.prefix) return null;
  const n = Math.max(pa.numbers.length, pb.numbers.length);
  for (let i = 0; i < n; i += 1) {
    const x = pa.numbers[i] || 0;
    const y = pb.numbers[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

function isNewer(candidate, current) {
  return compareStamps(candidate, current) === 1;
}

/* The page's own identity, which is the only one the host cannot fake by serving different bytes under
   the same name: <meta name="build" content="alhayat-room-web-1.5.145">. */
function stampOfHtml(html) {
  const m = /<meta\s+name="build"\s+content="([^"]+)"/i.exec(String(html));
  return m ? m[1].trim() : '';
}

/* THE PAGE HAS TO BE TOLD WHERE ITS ROOM IS, and that is not decoration. The room page computes its server
   from where it was loaded: `location.protocol === "https:" ? location.origin + "/room/hayat" :
   "http://127.0.0.1:8100"`. On the site that is right; in a package it asks a port nothing listens on, which
   is what made the 1.5.73 desktop say "بيعيد الاتصال…" and list 0 groups while the phone listed the group.
   The fetcher rewrites it at build time (tools/release/room_base.py) and the Android bundler calls the same
   module, so a page fetched at runtime has to be rewritten the same way or a cached page is a page that
   cannot connect. This is that rule in the shell: every `const ROOM = …` carrying the hardcoded fallback is
   rewritten to read window.AH_ROOM_BASE, the base is injected once into the page, and a script that names
   the fallback in a shape this rule does not know refuses the whole refresh. The Python rule and this one
   are compared byte for byte by a test, so they cannot drift apart quietly. */
const ROOM_FALLBACK = '127.0.0.1:8100';
const ROOM_MARK = 'window.AH_ROOM_BASE';
const ROOM_DECL = /^([ \t]*)const ROOM = (.*);[ \t]*$/gm;

function rewriteRoomBase(src, base, where) {
  const text = String(src);
  if (!/^https?:\/\//.test(String(base || ''))) throw new Error('the room base ' + JSON.stringify(base) + ' is not an address');
  const hits = [];
  let m;
  ROOM_DECL.lastIndex = 0;
  while ((m = ROOM_DECL.exec(text)) !== null) {
    if (m[2].includes(ROOM_FALLBACK)) hits.push(m);
  }
  if (!hits.length) {
    if (text.includes(ROOM_FALLBACK)) {
      throw new Error((where || 'a script') + ' names the fallback room port but not in a room declaration this rule rewrites, so the page would ship computing a dead port');
    }
    return { text, inject: '' };
  }
  const out = text.replace(ROOM_DECL, (all, ind, expr) => {
    if (!expr.includes(ROOM_FALLBACK) || expr.includes(ROOM_MARK)) return all;
    return ind + 'const ROOM = (' + ROOM_MARK + ' || (' + expr + '));';
  });
  return { text: out, inject: '<script>' + ROOM_MARK + '=' + JSON.stringify(base) + ';</script>' };
}

function verifyRoomBase(src, where) {
  ROOM_DECL.lastIndex = 0;
  let m;
  while ((m = ROOM_DECL.exec(String(src))) !== null) {
    if (!m[2].includes(ROOM_MARK)) {
      throw new Error((where || 'a script') + ' still computes its room without ' + ROOM_MARK + ': ' + m[0].trim().slice(0, 90));
    }
  }
  return true;
}

/* THE PAGE SAYS WHICH BUILD IT IS, AND SO DOES EVERY FILE IT ASKS FOR. The served page already stamps
   each of its scripts with ?v=alhayat-room-web-1.5.292, and the package's own bundled page carried
   chat.js?v=2 and no stamp on anything else - so a cached directory could hold an old file under a name
   the page still asks for, with nothing to tell the two apart. The stamp is the page's own identity,
   the same <meta name="build"> the swap compares; when it is absent nothing is rewritten, because a
   guessed stamp is worse than none. */
function stampAssets(dir, stamp) {
  const s = String(stamp || '').trim();
  if (!s || !/^[A-Za-z0-9._-]+$/.test(s)) return { rewritten: 0, stamp: '' };
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index)) return { rewritten: 0, stamp: s };
  const html = fs.readFileSync(index, 'utf8');
  let n = 0;
  const out = html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"]+)(")/gi, (all, a, url, b) => {
    if (!url || /^(data:|#|mailto:|javascript:|blob:|https?:\/\/)/i.test(url)) return all;
    if (/[?&]v=/.test(url)) return all;
    n += 1;
    return a + url + (url.includes('?') ? '&' : '?') + 'v=' + s + b;
  });
  if (n) fs.writeFileSync(index, out);
  return { rewritten: n, stamp: s };
}

/* Every top-level .js the package carries, then the page. Refuses rather than returning text it did not
   change: a cached page whose room line moved is a page that opens and never connects. */
function applyRoomBase(dir, base) {
  const rewritten = [];
  let inject = '';
  const names = fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort();
  for (const name of names) {
    const file = path.join(dir, name);
    const src = fs.readFileSync(file, 'utf8');
    const got = rewriteRoomBase(src, base, name);
    if (got.text !== src) { fs.writeFileSync(file, got.text); rewritten.push(name); }
    if (got.inject && !inject) inject = got.inject;
  }
  for (const name of names) verifyRoomBase(fs.readFileSync(path.join(dir, name), 'utf8'), name);
  let injectedInto = '';
  const index = path.join(dir, 'index.html');
  if (inject && fs.existsSync(index)) {
    const page = fs.readFileSync(index, 'utf8');
    if (!page.includes(ROOM_MARK)) {
      fs.writeFileSync(index, page.replace('</head>', inject + '\n</head>'));
      injectedInto = 'index.html';
    }
  }
  return { rewritten, injectedInto };
}

/* What the live page asks for by name. The bundle's file list is the OLD page's list, so a version that
   adds a script would be refreshed into a page missing it - the fault that froze the phone when content.js
   was loaded from code and no fetch took it. The live document's own href/src are therefore read as well,
   with the fetcher's two rules kept: inline script bodies are content the page displays, not files it asks
   for, and a cross-host reference is another site's. */
/* WHAT THIS LIST CANNOT SEE, AND WHAT BREAKING IT COSTS. It is the live document's own href/src and
   nothing else: a file a script fetches later by name, and anything a stylesheet references - a font,
   an icon, a background - never appears here, so the cache never fetches it and the page it swaps in
   asks for something that is not in the directory. The bundle's own copy is the only reason fonts and
   icons survive today. So if a later version loads a file any way other than an href/src in
   index.html, this function has to learn that way first. Nothing will fail loudly: the swap will
   report success and the page will lose a file. Measured 2026-12-27 while checking whether a connected
   desktop reaches the live page's tools - the tools and vendor files were on the list, and the fonts
   were not. */
function referencesOf(html, site) {
  const text = String(html)
    .replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, '$1$2')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const out = new Set();
  const re = /(?:href|src)="([^"]+)"/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[1].trim();
    if (!raw || /^(data:|#|mailto:|javascript:|blob:)/i.test(raw)) continue;
    if ([...raw].some((c) => c === ' ' || c.charCodeAt(0) > 126)) continue;
    let u;
    try { u = new URL(raw, site + '/'); } catch (e) { continue; }
    if (!sameHost(u.origin, site)) continue;
    if (!u.pathname || u.pathname === '/') continue;
    const rel = safeRel(decodeURIComponent(u.pathname));
    if (rel && rel !== 'index.html') out.add(rel);
  }
  return [...out];
}

function dirs(userData) {
  const root = path.join(userData, 'page-cache');
  return {
    root,
    current: path.join(root, 'current'),
    staging: path.join(root, 'staging'),
    state: path.join(root, 'state.json')
  };
}

function hashFile(file) {
  try { return sha256(fs.readFileSync(file)); } catch (e) { return ''; }
}

function removeTree(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); return true; } catch (e) { return false; }
}

function bundledIdentity(bundleDir) {
  return readJson(path.join(bundleDir, 'build-identity.json'));
}

function bundledStamp(bundleDir) {
  const id = bundledIdentity(bundleDir);
  return id && id.shellStamp ? String(id.shellStamp) : '';
}

/* Which directory the window loads, decided from disk alone - no network, so it cannot delay an opening.
   Returns { dir, source: 'package' | 'cache', stamp, reason }. Every refusal is a sentence, because a
   cache that silently stops working is indistinguishable from a page that never moved. */
function chooseRenderer(opts) {
  const bundleDir = opts.bundleDir;
  const stamp = bundledStamp(bundleDir);
  const out = { dir: bundleDir, source: 'package', stamp, reason: '' };
  if (!opts.enabled) {
    out.reason = 'the page cache is not configured for this product, so the package is the page';
    return out;
  }
  const d = dirs(opts.userData);
  const id = readJson(path.join(d.current, 'build-identity.json'));
  if (!id || !id.shellStamp) {
    out.reason = 'no cached page';
    return out;
  }
  const cmp = compareStamps(id.shellStamp, stamp);
  if (cmp === null) {
    out.reason = 'the cached page is ' + id.shellStamp + ' and the package is ' + (stamp || 'unstamped') +
      ', and those two cannot be ordered, so the package is used';
    return out;
  }
  if (cmp < 0) {
    removeTree(d.current);
    out.reason = 'the cached page is ' + id.shellStamp + ', older than the package\'s ' + stamp + ', so the cache was removed';
    return out;
  }
  if (cmp === 0) {
    out.reason = 'the cached page is the package\'s own ' + stamp;
    return out;
  }
  const want = (id.page && id.page.sha256) || '';
  const got = hashFile(path.join(d.current, 'index.html'));
  if (!want || got !== want) {
    removeTree(d.current);
    out.reason = 'the cached page\'s index.html does not hash to what its identity recorded (' +
      (want ? want.slice(0, 12) : 'nothing recorded') + ' vs ' + (got ? got.slice(0, 12) : 'unreadable') +
      '), so the cache was removed';
    return out;
  }
  const listed = Array.isArray(id.files) ? id.files : [];
  const missing = listed.map((f) => f && f.path).filter((p) => p && !fs.existsSync(path.join(d.current, p)));
  if (missing.length) {
    removeTree(d.current);
    out.reason = missing.length + ' file(s) the cached page lists are missing (' +
      missing.slice(0, 3).join(', ') + '), so the cache was removed';
    return out;
  }
  return {
    dir: d.current,
    source: 'cache',
    stamp: String(id.shellStamp),
    reason: 'the cached page ' + id.shellStamp + ' is newer than the package\'s ' + stamp
  };
}

/* An origin is compared by host, not by its exact text: the fetcher records the address it fetched from
   and the caller passes the site without a trailing slash, and a string compare would call one page two
   hosts and quietly carry every file from the package. */
function sameHost(a, b) {
  const host = (u) => { try { return new URL(String(u)).host.toLowerCase(); } catch (e) { return String(u || '').toLowerCase().replace(/\/+$/, ''); } };
  return host(a) === host(b);
}

function safeRel(p) {
  const rel = String(p || '').replace(/^\/+/, '');
  if (!rel || rel.split('/').some((seg) => seg === '..' || seg === '')) return '';
  const norm = path.normalize(rel);
  if (norm.startsWith('..') || path.isAbsolute(norm)) return '';
  return norm;
}

/* The refresh. Called once per launch, after the window is up, and never awaited by the window. */
async function refresh(opts) {
  const bundleDir = opts.bundleDir;
  const userData = opts.userData;
  const site = String(opts.site || '').replace(/\/+$/, '');
  const now = opts.now || (() => Date.now());
  const log = opts.log || (() => {});
  const ttlHours = opts.ttlHours == null ? DEFAULTS.ttlHours : opts.ttlHours;
  const fetchBytes = opts.fetchBytes;
  const d = dirs(userData);
  const result = { ok: false, applied: false, stamp: '', reason: '' };

  if (!opts.enabled) { result.reason = 'the page cache is not configured for this product'; return result; }
  if (!site || typeof fetchBytes !== 'function') { result.reason = 'no site or no fetch function'; return result; }

  const state = readJson(d.state) || {};
  const started = now();
  if (state.lastAttemptAt && started - state.lastAttemptAt < ttlHours * 3600 * 1000) {
    result.reason = 'the last attempt was ' + Math.round((started - state.lastAttemptAt) / 60000) +
      ' minutes ago, inside the ' + ttlHours + 'h window';
    return result;
  }

  const writeState = (patch) => {
    try {
      fs.mkdirSync(d.root, { recursive: true });
      fs.writeFileSync(d.state, JSON.stringify(Object.assign({}, state, { lastAttemptAt: started }, patch), null, 2) + '\n');
    } catch (e) { /* a state file that cannot be written only costs a second attempt next launch */ }
  };

  let live;
  try {
    live = await fetchBytes(site + '/', { timeoutMs: DEFAULTS.timeoutMs });
  } catch (e) {
    writeState({ lastResult: 'the live page could not be read: ' + e.message });
    result.reason = 'the live page could not be read: ' + e.message;
    return result;
  }
  if (!live || live.status !== 200 || !live.body || !live.body.length) {
    const why = 'the live page answered ' + ((live && live.status) || 'nothing');
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }
  const liveHtml = live.body;
  const liveStamp = stampOfHtml(liveHtml.toString('utf8'));
  result.stamp = liveStamp;
  if (!liveStamp) {
    const why = 'the live page carries no <meta name="build">, so nothing here can say what it is';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  const inUse = chooseRenderer({ enabled: true, userData, bundleDir }).stamp;
  const cmp = compareStamps(liveStamp, inUse);
  if (cmp === null) {
    const why = 'the live page is ' + liveStamp + ' and the page in use is ' + (inUse || 'unstamped') +
      ', and those two cannot be ordered, so nothing is taken';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }
  if (cmp <= 0) {
    const why = 'the live page is ' + liveStamp + ' and the page in use is ' + inUse + ', so nothing is taken';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  /* The file list is the package's own: the fetcher wrote every path it took into build-identity.json,
     which is the same set the page asks for. A refresh therefore carries exactly what a cut would.
     A file the identity marks as coming from ANOTHER host - classroom.html is the one today - is not this
     page's to refresh: it belongs to a different product on a different address, it would 404 here, and
     taking the package's copy is the only truthful answer. The marker is `origin`; an identity written
     before it existed has none, and then every listed path is this site's, which is what it meant. */
  const bundle = bundledIdentity(bundleDir);
  const ownHost = site;
  const listed = [];
  const carried = [];
  for (const f of (bundle && Array.isArray(bundle.files) ? bundle.files : [])) {
    const rel = safeRel(f && f.path);
    if (!rel || rel === 'index.html') continue;
    if (f.origin && !sameHost(f.origin, ownHost)) carried.push(rel);
    else listed.push(rel);
  }
  /* The live page's own references, added to the package's list: a version that adds a script or a
     stylesheet would otherwise be cached as a page that asks for a file the cache does not carry. */
  for (const rel of referencesOf(liveHtml.toString('utf8'), site)) {
    if (!listed.includes(rel) && !carried.includes(rel)) listed.push(rel);
  }
  if (!listed.length) {
    const why = 'the package lists no files of its own, so there is nothing to refresh against';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }
  if (listed.length > DEFAULTS.maxFiles) {
    const why = 'the package lists ' + listed.length + ' files, past the ' + DEFAULTS.maxFiles + ' this will take';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  removeTree(d.staging);
  try { fs.mkdirSync(d.staging, { recursive: true }); } catch (e) {
    result.reason = 'the staging directory could not be made: ' + e.message;
    return result;
  }

  const indexBytes = liveHtml;
  const indexSha = sha256(indexBytes);
  const files = [{ path: 'index.html', bytes: indexBytes.length, sha256: indexSha }];
  try { fs.writeFileSync(path.join(d.staging, 'index.html'), indexBytes); } catch (e) {
    removeTree(d.staging);
    result.reason = 'the live page could not be written: ' + e.message;
    return result;
  }

  const take = async (rel) => {
    let r;
    try {
      r = await fetchBytes(site + '/' + rel, { timeoutMs: DEFAULTS.timeoutMs });
    } catch (e) {
      return { path: rel, error: 'could not be read: ' + e.message };
    }
    if (!r || r.status !== 200 || !r.body || !r.body.length) {
      return { path: rel, error: 'answered ' + ((r && r.status) || 'nothing') };
    }
    /* The fallback rule, the same one the fetcher applies: the site answers a missing path with the app's
       own index.html and a 200, so bytes that equal index.html are not the file that was asked for. */
    if (r.body.equals(indexBytes)) {
      return { path: rel, error: 'the site answered the app\'s own index.html for it (the fallback)' };
    }
    if (r.body.length > DEFAULTS.maxBytes) {
      return { path: rel, error: 'is ' + r.body.length + ' bytes, past the ' + DEFAULTS.maxBytes + ' ceiling' };
    }
    const out = path.join(d.staging, rel);
    try {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, r.body);
    } catch (e) {
      return { path: rel, error: 'could not be written: ' + e.message };
    }
    return { path: rel, bytes: r.body.length, sha256: sha256(r.body) };
  };

  const queue = listed.slice();
  const bad = [];
  const workers = [];
  const lanes = Math.min(6, queue.length);
  for (let i = 0; i < lanes; i += 1) {
    workers.push((async () => {
      for (;;) {
        const rel = queue.shift();
        if (!rel) return;
        const got = await take(rel);
        if (got.error) bad.push(got);
        else files.push(got);
      }
    })());
  }
  await Promise.all(workers);

  if (bad.length) {
    removeTree(d.staging);
    const why = bad.length + ' file(s) the package carries could not be fetched (' +
      bad.slice(0, 3).map((b) => b.path + ': ' + b.error).join('; ') + '), so the page in use stays ' + inUse;
    log(why);
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  /* The page has to be told where its room is before it can be cached, or the cache is a page that opens
     and never connects. Refused as a whole if the page's room line moved out of the rule's reach. */
  const roomBase = site + '/room/hayat';
  let roomApplied;
  try {
    roomApplied = applyRoomBase(d.staging, roomBase);
    /* stamped after the room rewrite, so the file the rewrite just wrote is the one that gets the stamp */
    const stamped = stampAssets(d.staging, stampOfHtml(fs.readFileSync(path.join(d.staging, 'index.html'), 'utf8')));
  } catch (e) {
    removeTree(d.staging);
    const why = 'the cached page could not be told where its room is (' + e.message + '), so the page in use stays ' + inUse;
    log(why);
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }
  const servedBytes = indexBytes.length;
  const servedSha = indexSha;
  const packaged = fs.readFileSync(path.join(d.staging, 'index.html'));
  const packagedSha = sha256(packaged);
  const indexEntry = files.find((f) => f.path === 'index.html');
  if (indexEntry) { indexEntry.bytes = packaged.length; indexEntry.sha256 = packagedSha; }

  /* Files the package carries that the page does not name - classroom.html is the one today - come from the
     package, because they are another product's page on another host and not this page's to refresh. */
  const fetched = new Set(files.map((f) => f.path));
  const packageFiles = (bundle && Array.isArray(bundle.files) ? bundle.files : [])
    .map((f) => safeRel(f && f.path))
    .filter(Boolean);
  for (const rel of packageFiles.concat(carried)) {
    if (!rel || fetched.has(rel)) continue;
    const from = path.join(bundleDir, rel);
    if (!fs.existsSync(from)) continue;
    try {
      fs.mkdirSync(path.dirname(path.join(d.staging, rel)), { recursive: true });
      fs.copyFileSync(from, path.join(d.staging, rel));
      files.push({ path: rel, bytes: fs.statSync(path.join(d.staging, rel)).size, sha256: hashFile(path.join(d.staging, rel)), from: 'package' });
    } catch (e) { /* a missing extra only costs a screen the package also carries */ }
  }

  const identity = {
    shellStamp: liveStamp,
    classroomStamp: (bundle && bundle.classroomStamp) || '',
    fetchedFrom: site + '/',
    refreshedAt: new Date(started).toISOString(),
    bundleStamp: inUse,
    roomBase: roomApplied && (roomApplied.rewritten.length || roomApplied.injectedInto) ? roomBase : '',
    /* Two hashes, because the page in the cache is a derived copy of the one the host served: the fetcher
       records the served page and the package carries the rewritten one, and a reader who compares the
       cache's index.html to a single number deserves the number it actually hashes to. */
    page: {
      path: 'index.html',
      bytes: packaged.length,
      sha256: packagedSha,
      servedBytes,
      servedSha256: servedSha
    },
    files: files.slice().sort((a, b) => (a.path < b.path ? -1 : 1))
  };
  try {
    fs.writeFileSync(path.join(d.staging, 'build-identity.json'), JSON.stringify(identity, null, 2) + '\n');
  } catch (e) {
    removeTree(d.staging);
    result.reason = 'the cache identity could not be written: ' + e.message;
    return result;
  }

  /* Read it back before it can be loaded. A staging tree that is wrong is deleted, not swapped in: the
     failure has to leave the package's own page in place, which is the one thing that always opens. */
  const readBack = readJson(path.join(d.staging, 'build-identity.json'));
  const readSha = hashFile(path.join(d.staging, 'index.html'));
  /* The staged page is the SERVED page after the room rewrite, so it is compared to the hash of the file
     that will be loaded - not to the hash the host served. Both are recorded, and both are checked here:
     a swap whose two numbers disagree is a cache that would lie about what it holds. */
  if (!readBack || readBack.shellStamp !== liveStamp || readSha !== packagedSha ||
      readBack.page.servedSha256 !== servedSha) {
    removeTree(d.staging);
    const why = 'the staged page did not read back as ' + liveStamp + ' (' + (readSha || 'unreadable') + ' vs ' + packagedSha + '), so it was discarded';
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  removeTree(d.current);
  try {
    fs.renameSync(d.staging, d.current);
  } catch (e) {
    removeTree(d.staging);
    const why = 'the staged page could not be moved into place: ' + e.message;
    writeState({ lastResult: why });
    result.reason = why;
    return result;
  }

  const why = 'the page ' + liveStamp + ' is cached and loads on the next launch; this window keeps ' + inUse;
  writeState({ lastResult: why, cachedStamp: liveStamp });
  log(why);
  result.ok = true;
  result.applied = true;
  result.reason = why;
  return result;
}

module.exports = {
  DEFAULTS,
  sha256,
  compareStamps,
  isNewer,
  stampOfHtml,
  stampParts,
  dirs,
  bundledStamp,
  bundledIdentity,
  referencesOf,
  sameHost,
  rewriteRoomBase,
  verifyRoomBase,
  applyRoomBase,
  stampAssets,
  chooseRenderer,
  refresh
};
