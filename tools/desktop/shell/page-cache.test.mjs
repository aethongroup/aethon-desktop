/*
 * The page cache's rule, run with no window, no network and no package.
 *
 * Every test here is a case the shell meets in the field: a page that moved, a page that went backwards,
 * a host that answered a missing file with the app's own index.html, a cache that was corrupted on disk,
 * a cache that is newer and must load, and the ordinary launch where nothing at all should happen.
 *
 *   node --test tools/desktop/shell/page-cache.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const cache = require('./page-cache.js');

const SITE = 'https://alhayat-room.example.workers.dev';

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pc-' + prefix + '-'));
}

function pageHtml(stamp, body = 'the page') {
  return '<!doctype html><html><head><meta name="build" content="' + stamp + '"><link rel="stylesheet" href="styles.css"></head>' +
    '<body>' + body + '<script src="app.js"></script></body></html>';
}

function sha(buf) {
  return cache.sha256(Buffer.from(buf));
}

/* A package: the renderer directory a cut produces, with the identity the fetcher writes beside it. */
function makeBundle(opts = {}) {
  const stamp = opts.stamp || 'alhayat-room-web-1.5.144';
  const dir = tmp('bundle');
  const files = {
    'index.html': pageHtml(stamp, 'bundled'),
    'app.js': 'console.log("bundled app");\n',
    'styles.css': 'body{background:#0F1620}\n',
    'classroom.html': '<!doctype html><title>classroom</title><meta name="build" content="alhayat-web-2.7.14">'
  };
  for (const [rel, body] of Object.entries(files)) {
    const out = path.join(dir, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, body);
  }
  const identity = {
    product: 'Al-Hayat Room',
    shellStamp: stamp,
    classroomStamp: 'alhayat-web-2.7.14',
    fetchedFrom: SITE + '/',
    page: { path: 'index.html', bytes: files['index.html'].length, sha256: sha(files['index.html']) },
    files: Object.entries(files).map(([rel, body]) => ({
      path: rel,
      bytes: Buffer.byteLength(body),
      sha256: sha(body),
      origin: rel === 'classroom.html' ? 'https://alhayat-789.pages.dev/' : SITE + '/'
    }))
  };
  fs.writeFileSync(path.join(dir, 'build-identity.json'), JSON.stringify(identity, null, 2));
  return { dir, stamp, files, identity };
}

/* A host: path -> body, plus the fallback behaviour the real one has. */
function makeHost(map) {
  const calls = [];
  const fetchBytes = async (url) => {
    calls.push(url);
    const p = new URL(url).pathname.replace(/^\//, '') || 'index.html';
    const body = map[p];
    if (body === undefined) return { status: 404, body: Buffer.from('not found') };
    return { status: 200, body: Buffer.from(body) };
  };
  return { fetchBytes, calls };
}

function liveMap(stamp, extra = {}) {
  return Object.assign({
    'index.html': pageHtml(stamp, 'live'),
    'app.js': 'console.log("live app ' + stamp + '");\n',
    'styles.css': 'body{background:#0F1620}/* ' + stamp + ' */\n'
  }, extra);
}

/* A cached page as a previous launch would have left it. */
function seedCache(userData, bundle, stamp, opts = {}) {
  const d = cache.dirs(userData);
  fs.mkdirSync(d.current, { recursive: true });
  const files = Object.assign({
    'index.html': pageHtml(stamp, 'cached'),
    'app.js': 'console.log("cached app");\n',
    'styles.css': 'body{background:#0F1620}\n'
  }, opts.files || {});
  for (const [rel, body] of Object.entries(files)) {
    if (body === null) continue;
    const out = path.join(d.current, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, body);
  }
  const identity = {
    shellStamp: stamp,
    classroomStamp: 'alhayat-web-2.7.14',
    page: { path: 'index.html', bytes: files['index.html'].length, sha256: opts.pageSha || sha(files['index.html']) },
    files: Object.entries(files).filter(([, b]) => b !== null).map(([rel, body]) => ({ path: rel, bytes: Buffer.byteLength(body), sha256: sha(body) }))
  };
  fs.writeFileSync(path.join(d.current, 'build-identity.json'), JSON.stringify(identity, null, 2));
  return d;
}

/* ---------------------------------------------------------------- the order of two stamps */

test('a stamp orders by its numbers, not by its text', () => {
  assert.equal(cache.compareStamps('alhayat-room-web-1.5.145', 'alhayat-room-web-1.5.99'), 1);
  assert.equal(cache.compareStamps('alhayat-room-web-1.5.99', 'alhayat-room-web-1.5.145'), -1);
  assert.equal(cache.compareStamps('alhayat-room-web-1.5.145', 'alhayat-room-web-1.5.145'), 0);
  assert.equal(cache.compareStamps('alhayat-room-web-1.5.9', 'alhayat-room-web-1.5.10'), -1);
});

test('two different pages cannot be ordered, and that is not equality', () => {
  assert.equal(cache.compareStamps('alhayat-web-2.7.14', 'alhayat-room-web-1.5.145'), null);
  assert.equal(cache.compareStamps('alhayat-room-web-1.5.145', 'no numbers here'), null);
  assert.equal(cache.isNewer('alhayat-web-2.7.14', 'alhayat-room-web-1.5.144'), false);
});

test('the stamp is read from the page, not from the file name', () => {
  assert.equal(cache.stampOfHtml('<meta name="build" content="alhayat-room-web-1.5.145">'), 'alhayat-room-web-1.5.145');
  assert.equal(cache.stampOfHtml('<meta name="build" content="alhayat-room-web-1.5.145"/>'), 'alhayat-room-web-1.5.145');
  assert.equal(cache.stampOfHtml('<html>no stamp</html>'), '');
});

/* ---------------------------------------------------------------- which directory the window loads */

test('a product with no page cache configured loads the package and touches nothing', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const got = cache.chooseRenderer({ enabled: false, userData, bundleDir: bundle.dir });
  assert.equal(got.dir, bundle.dir);
  assert.equal(got.source, 'package');
  assert.equal(got.stamp, bundle.stamp);
  assert.equal(fs.existsSync(cache.dirs(userData).current), false);
});

test('no cached page: the package loads', () => {
  const bundle = makeBundle();
  const got = cache.chooseRenderer({ enabled: true, userData: tmp('ud'), bundleDir: bundle.dir });
  assert.equal(got.source, 'package');
  assert.match(got.reason, /no cached page/);
});

test('a cached page newer than the package loads from the cache', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  seedCache(userData, bundle, 'alhayat-room-web-1.5.145');
  const got = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(got.source, 'cache');
  assert.equal(got.stamp, 'alhayat-room-web-1.5.145');
  assert.equal(got.dir, cache.dirs(userData).current);
  assert.match(got.reason, /newer than the package/);
});

test('a cached page at the package\'s own stamp is not used', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  seedCache(userData, bundle, bundle.stamp);
  const got = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(got.source, 'package');
  assert.match(got.reason, /the package's own/);
});

test('a cached page older than the package is removed, so a package can move past a cache', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const d = seedCache(userData, bundle, 'alhayat-room-web-1.5.120');
  const got = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(got.source, 'package');
  assert.equal(fs.existsSync(d.current), false);
  assert.match(got.reason, /older than the package/);
});

test('a cached page whose index.html does not hash to its identity is not loaded, and is removed', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const d = seedCache(userData, bundle, 'alhayat-room-web-1.5.145');
  fs.writeFileSync(path.join(d.current, 'index.html'), pageHtml('alhayat-room-web-1.5.145', 'tampered'));
  const got = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(got.source, 'package');
  assert.equal(fs.existsSync(d.current), false);
  assert.match(got.reason, /does not hash/);
});

test('a cached page missing a file it lists is not loaded, and is removed', () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const d = seedCache(userData, bundle, 'alhayat-room-web-1.5.145');
  fs.rmSync(path.join(d.current, 'app.js'));
  const got = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(got.source, 'package');
  assert.equal(fs.existsSync(d.current), false);
  assert.match(got.reason, /missing/);
});

/* ---------------------------------------------------------------- the refresh */

test('a newer live page is fetched, staged and swapped in, and loads on the next launch', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const host = makeHost(liveMap('alhayat-room-web-1.5.145'));
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE,
    fetchBytes: host.fetchBytes, now: () => 1_000_000_000_000
  });
  assert.equal(got.ok, true);
  assert.equal(got.applied, true);
  assert.equal(got.stamp, 'alhayat-room-web-1.5.145');
  const d = cache.dirs(userData);
  assert.equal(fs.existsSync(d.staging), false);
  const identity = JSON.parse(fs.readFileSync(path.join(d.current, 'build-identity.json'), 'utf8'));
  assert.equal(identity.shellStamp, 'alhayat-room-web-1.5.145');
  assert.equal(identity.bundleStamp, bundle.stamp);
  assert.equal(identity.page.sha256, sha(pageHtml('alhayat-room-web-1.5.145', 'live')));
  /* the classroom page is another product's page on another host: it comes from the package */
  assert.equal(fs.readFileSync(path.join(d.current, 'classroom.html'), 'utf8'), bundle.files['classroom.html']);
  assert.equal(fs.readFileSync(path.join(d.current, 'app.js'), 'utf8'), 'console.log("live app alhayat-room-web-1.5.145");\n');
  const next = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(next.source, 'cache');
  assert.equal(next.stamp, 'alhayat-room-web-1.5.145');
});

test('a live page at the package\'s own stamp is not taken and nothing is written', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const host = makeHost(liveMap(bundle.stamp));
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.ok, false);
  assert.equal(got.applied, false);
  assert.match(got.reason, /nothing is taken/);
  assert.equal(fs.existsSync(cache.dirs(userData).current), false);
  assert.equal(host.calls.length, 1, 'only the page itself is read when the stamp did not move');
});

test('a live page older than the page in use is refused, so a rollback cannot roll a computer back', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  seedCache(userData, bundle, 'alhayat-room-web-1.5.145');
  const host = makeHost(liveMap('alhayat-room-web-1.5.140'));
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /nothing is taken/);
  const next = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(next.stamp, 'alhayat-room-web-1.5.145', 'the newer cached page is still the one in use');
});

test('a live page with no stamp is refused', async () => {
  const bundle = makeBundle();
  const host = makeHost({ 'index.html': '<html>no stamp here</html>' });
  const got = await cache.refresh({
    enabled: true, userData: tmp('ud'), bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /no <meta name="build">/);
});

test('a file the host answers with the app\'s own index.html is a refusal, not a file', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  live['app.js'] = live['index.html']; // the single-page fallback, exactly as the host serves it
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /fallback/);
  assert.equal(fs.existsSync(cache.dirs(userData).current), false);
  assert.equal(fs.existsSync(cache.dirs(userData).staging), false);
});

test('a file that 404s discards the whole staged page and leaves the page in use alone', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  seedCache(userData, bundle, 'alhayat-room-web-1.5.145');
  const live = liveMap('alhayat-room-web-1.5.146');
  delete live['styles.css'];
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /could not be fetched/);
  assert.equal(fs.existsSync(cache.dirs(userData).staging), false);
  const next = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(next.stamp, 'alhayat-room-web-1.5.145', 'the page in use is untouched by a failed refresh');
});

test('the live page itself failing to read is a sentence, not a crash', async () => {
  const bundle = makeBundle();
  const got = await cache.refresh({
    enabled: true, userData: tmp('ud'), bundleDir: bundle.dir, site: SITE,
    fetchBytes: async () => { throw new Error('getaddrinfo ENOTFOUND'); }, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /could not be read/);
});

test('one attempt per window: a second launch inside the window does not fetch', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const host = makeHost(liveMap('alhayat-room-web-1.5.145'));
  const first = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1_000_000
  });
  assert.equal(first.ok, true);
  const after = host.calls.length;
  const second = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1_000_000 + 60_000
  });
  assert.equal(second.applied, false);
  assert.match(second.reason, /inside the 6h window/);
  assert.equal(host.calls.length, after, 'no request was made inside the window');
});

test('a page cache that is not configured makes no request at all', async () => {
  const bundle = makeBundle();
  const host = makeHost(liveMap('alhayat-room-web-1.5.145'));
  const got = await cache.refresh({
    enabled: false, userData: tmp('ud'), bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.equal(host.calls.length, 0);
});

test('a path in the identity cannot escape the staging directory', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const identity = JSON.parse(fs.readFileSync(path.join(bundle.dir, 'build-identity.json'), 'utf8'));
  identity.files.push({ path: '../../escape.js', bytes: 1, sha256: 'x' });
  fs.writeFileSync(path.join(bundle.dir, 'build-identity.json'), JSON.stringify(identity));
  const host = makeHost(liveMap('alhayat-room-web-1.5.145'));
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, true);
  assert.equal(fs.existsSync(path.join(userData, 'escape.js')), false);
  assert.equal(fs.existsSync(path.join(userData, 'page-cache', 'escape.js')), false);
  assert.ok(!host.calls.some((u) => u.includes('..')), 'no request was made for a path that climbs out');
});

test('a file the live page adds that the package never carried is fetched too', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  /* the new page loads a script the old one did not, and the package's own list has never heard of it */
  live['index.html'] = pageHtml('alhayat-room-web-1.5.145', 'live').replace(
    '<script src="app.js"></script>',
    '<script src="app.js"></script><script src="chat.js"></script>'
  );
  live['chat.js'] = 'console.log("chat, new in 1.5.145");\n';
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, true, got.reason);
  const d = cache.dirs(userData);
  assert.equal(fs.readFileSync(path.join(d.current, 'chat.js'), 'utf8'), 'console.log("chat, new in 1.5.145");\n');
  const identity = JSON.parse(fs.readFileSync(path.join(d.current, 'build-identity.json'), 'utf8'));
  assert.ok(identity.files.some((f) => f.path === 'chat.js'));
});

test('the live page\'s references are read from its attributes, not from its inline script text', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  live['index.html'] = pageHtml('alhayat-room-web-1.5.145', 'live').replace(
    '</body>',
    '<script>var sample = \'<img src="logo.png">\';</script></body>'
  );
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, true, got.reason);
  assert.ok(!host.calls.some((u) => u.endsWith('logo.png')), 'a sample in script text is not a file the page asks for');
});

test('a cross-host reference in the live page is not fetched from this site', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  live['index.html'] = pageHtml('alhayat-room-web-1.5.145', 'live').replace(
    '</head>', '<link rel="stylesheet" href="https://fonts.example.com/x.css"></head>'
  );
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, true, got.reason);
  assert.ok(!host.calls.some((u) => u.includes('fonts.example.com')));
});

/* ---------------------------------------------------------------- the room base */

const ROOM_APP_JS = 'const ROOM = LS.get("ah.room", location.protocol === "https:" ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");\nfoo();\n';
const ROOM_CHAT_JS = '  const ROOM = LSGET("ah.room", null) || (location.protocol === "https:" ? location.origin + "/room/hayat" : "http://127.0.0.1:8100");\nbar();\n';

test('a cached page is told where its room is, the way the fetcher tells the packaged one', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  live['app.js'] = ROOM_APP_JS;
  live['chat.js'] = ROOM_CHAT_JS;
  live['index.html'] = pageHtml('alhayat-room-web-1.5.145', 'live')
    .replace('<script src="app.js"></script>', '<script src="app.js"></script><script src="chat.js"></script>');
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, true, got.reason);
  const d = cache.dirs(userData);
  const app = fs.readFileSync(path.join(d.current, 'app.js'), 'utf8');
  const chat = fs.readFileSync(path.join(d.current, 'chat.js'), 'utf8');
  assert.match(app, /const ROOM = \(window\.AH_ROOM_BASE \|\| \(/);
  assert.match(chat, /const ROOM = \(window\.AH_ROOM_BASE \|\| \(/);
  const page = fs.readFileSync(path.join(d.current, 'index.html'), 'utf8');
  assert.ok(page.includes('<script>window.AH_ROOM_BASE=' + JSON.stringify(SITE + '/room/hayat') + ';</script>'));
  const identity = JSON.parse(fs.readFileSync(path.join(d.current, 'build-identity.json'), 'utf8'));
  assert.equal(identity.roomBase, SITE + '/room/hayat');
  /* the cache's index.html is a derived copy: its own hash, and the served page's recorded beside it */
  assert.equal(identity.page.sha256, sha(page));
  assert.notEqual(identity.page.sha256, identity.page.servedSha256);
  assert.equal(identity.page.servedSha256, sha(pageHtml('alhayat-room-web-1.5.145', 'live')
    .replace('<script src="app.js"></script>', '<script src="app.js"></script><script src="chat.js"></script>')));
  const next = cache.chooseRenderer({ enabled: true, userData, bundleDir: bundle.dir });
  assert.equal(next.source, 'cache', next.reason);
});

test('a page whose room line moved out of the rule\'s reach refuses the whole refresh', async () => {
  const bundle = makeBundle();
  const userData = tmp('ud');
  const live = liveMap('alhayat-room-web-1.5.145');
  /* the fallback is still named, but not in a declaration this rule rewrites: silence here is how a package
     ships that opens and never connects, so the refresh has to refuse rather than cache it */
  live['app.js'] = 'const SERVER = "http://127.0.0.1:8100";\n';
  const host = makeHost(live);
  const got = await cache.refresh({
    enabled: true, userData, bundleDir: bundle.dir, site: SITE, fetchBytes: host.fetchBytes, now: () => 1
  });
  assert.equal(got.applied, false);
  assert.match(got.reason, /could not be told where its room is/);
  assert.equal(fs.existsSync(cache.dirs(userData).current), false);
  assert.equal(fs.existsSync(cache.dirs(userData).staging), false);
});

test('the shell\'s room rule and tools/release/room_base.py produce the same bytes', (t) => {
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
  const fixture = {
    'index.html': pageHtml('alhayat-room-web-1.5.145', 'live')
      .replace('<script src="app.js"></script>', '<script src="app.js"></script><script src="chat.js"></script>'),
    'app.js': ROOM_APP_JS,
    'chat.js': ROOM_CHAT_JS,
    'plain.js': 'console.log("no room here");\n'
  };
  const base = SITE + '/room/hayat';
  const pyDir = tmp('py');
  const jsDir = tmp('js');
  for (const [rel, body] of Object.entries(fixture)) {
    fs.writeFileSync(path.join(pyDir, rel), body);
    fs.writeFileSync(path.join(jsDir, rel), body);
  }
  const script = [
    'import sys',
    'sys.path.insert(0, ' + JSON.stringify(path.join(repo, 'tools', 'release')) + ')',
    'import room_base',
    'print(room_base.apply_to_dir(' + JSON.stringify(pyDir) + ', ' + JSON.stringify(base) + '))'
  ].join('\n');
  const run = spawnSync('python3', ['-c', script], { encoding: 'utf8' });
  if (run.status !== 0) {
    t.skip('python3 is not available here: ' + (run.stderr || '').trim().split('\n')[0]);
    return;
  }
  cache.applyRoomBase(jsDir, base);
  for (const rel of Object.keys(fixture)) {
    assert.equal(fs.readFileSync(path.join(jsDir, rel), 'utf8'), fs.readFileSync(path.join(pyDir, rel), 'utf8'),
      rel + ' differs between the shell rule and room_base.py');
  }
});
