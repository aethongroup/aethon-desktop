#!/usr/bin/env node
/* Does an app FORGE exports actually reach someone who installed it after it is updated?
 *
 * The finding this file came from was retracted, and the retraction is the reason for its shape. A sweep
 * read var C='app-v1' off the source at appFiles() and reported it as live because appFiles is called from
 * the export path. It never measured one. Nothing reachable in this tree produced that name: appFiles is
 * reassigned twice (at the raw-project override and again for the APPD templates) and every template a
 * person can build today goes through an override that already names its cache from a content hash.
 *
 * So the fixed name was a latent hazard, not a live defect, and the only input that reaches the old
 * builder is a template added to the APPS literal without being added to APPD. That is exactly the kind of
 * thing that comes back: someone adds a seventh template, the export starts writing a cache name that
 * never changes, an update silently never reaches anyone, and no test notices. Hence two guards below -
 * one static (no literal cache name may exist in the builder at all) and one behavioural (an update
 * really does invalidate, proved by running the generated worker).
 *
 * Anyone who sees app-v1 in this file should not repeat the sweep's mistake: check whether an input can
 * reach the branch before calling it live, and let the static guard tell you if it is reachable at all.
 *
 * The proof is behavioural, not a string check:
 *   1. build the same app twice with a change between them, through the app itself, and read the two
 *      exported sw.js files
 *   2. run each worker's own install and activate handlers in a stub CacheStorage, and check that the
 *      second worker installs into its own cache and its activate deletes the first worker's cache
 *
 * Exit codes: 0 as specified, 1 a case wrong, 3 could not measure.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
/* The tree is an argument, not a weld: it defaulted to one agent's checkout, so the guard could only ever run on
   that machine and a CI run read as NOT RUN. A check that cannot be pointed at the tree it is checking is a check
   nobody else can run. */
const ROOT = process.env.FORGE_APP_ROOT || '/home/sandbox/desk-work/forge-desk-src/app';
let puppeteer;
try { puppeteer = require(process.env.PPT || '/tmp/forge/t/node_modules/puppeteer-core'); }
catch (e) { console.log('NOT RUN: puppeteer-core not found'); process.exit(3); }
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
if (!fs.existsSync(CHROME)) { console.log('NOT RUN: no Chrome at ' + CHROME); process.exit(3); }
if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.log('NOT RUN: no app at ' + ROOT); process.exit(3); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const u = q.url.split('?')[0];
      if (u === '/api/ai-status') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"ok":true,"backends":3}'); }
      let f = path.join(ROOT, decodeURIComponent(u));
      if (f.endsWith('/')) f += 'index.html';
      fs.readFile(f, (e, b) => {
        if (e) { r.writeHead(404); return r.end('no'); }
        r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        r.end(b);
      });
    });
    s.listen(0, '127.0.0.1', () => res({ s, port: s.address().port }));
  });
}

/* Run a generated service worker's handlers against a stub CacheStorage. This is the part a string check
   cannot do: it proves the worker would actually delete the previous build's cache. */
function runWorker(swText, existingKeys) {
  const opened = [], added = [], deleted = [];
  const store = new Map(existingKeys.map(k => [k, new Set()]));
  const caches = {
    open: async name => { opened.push(name); if (!store.has(name)) store.set(name, new Set()); return { addAll: async list => { added.push(...list.map(x => name + ' ' + x)); } }; },
    keys: async () => [...store.keys()],
    delete: async name => { deleted.push(name); return store.delete(name); },
    match: async () => undefined,
  };
  const handlers = {};
  const self = { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting: () => { }, clients: { claim: async () => { } } };
  new Function('self', 'caches', 'fetch', swText)(self, caches, async () => { throw new Error('offline'); });
  const wait = [];
  if (handlers.install) handlers.install({ waitUntil: p => wait.push(p) });
  if (handlers.activate) handlers.activate({ waitUntil: p => wait.push(p) });
  return Promise.all(wait).then(() => ({ opened, added, deleted, handlers: Object.keys(handlers) }));
}

/* Static guard: no service-worker cache name in the builder may be a literal. A literal is the whole
   defect - a name that never changes means an update never invalidates - and it is the one thing that
   survives a template being added to APPS without being added to APPD. */
function literalCacheNames(file) {
  const src = fs.readFileSync(file, 'utf8');
  // Only assignments that name a cache: the value must open with app- or forge-. A bare C= elsewhere in
  // this file (there are several) is not a cache name and must not be flagged.
  const decl = /(?:var|const|let)\s+C\s*=\s*(['"])(?:app-|forge-)/g;
  const bad = [];
  let m;
  while ((m = decl.exec(src))) {
    const rest = src.slice(m.index + m[0].length - 6, m.index + m[0].length + 42);
    // ANY identifier, not the name `ver`. The builder names the variable in each place it writes the
    // worker, and on 2026-12-24 run 51514766090 went red because one of those places calls it `swVer`
    // while this matcher only knew `ver`: the name tracked the build exactly as intended and the guard
    // said it did not. The question is whether the literal is CONCATENATED with something, not what that
    // something is called - so a bare 'app-v1' still fails and 'app-' + anything passes.
    if (!/\+\s*[A-Za-z_$][\w$]*\s*\+/.test(rest)) bad.push(rest.slice(0, 44));
  }
  return bad;
}

(async () => {
  const { s, port } = await serve();
  const base = 'http://127.0.0.1:' + port + '/';
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let bad = 0;
  const ck = (ok, m) => { if (!ok) { bad++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  try {
    const lits = literalCacheNames(path.join(ROOT, 'index.html'));
    ck(lits.length === 0, 'no literal service-worker cache name in the builder' + (lits.length ? ' - found ' + JSON.stringify(lits) : ''));
    const cx = await b.createBrowserContext();
    const p = await cx.newPage();
    await p.setViewport({ width: 390, height: 844 });
    await p.goto(base, { waitUntil: 'load' });
    await new Promise(r => setTimeout(r, 1300));
    const swOf = () => p.evaluate(() => {
      const f = siteFiles(window.site);
      const sw = f.filter(x => x.path === 'sw.js')[0];
      return sw ? sw.content : '';
    });
    await p.click('#cxin'); await p.type('#cxin', 'Make an attendance app called Crew'); await p.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 2600));
    const built = await p.evaluate(() => !!(window.site && window.site.kind === 'app'));
    if (!built) { ck(false, 'an app was built at all'); throw new Error('no app'); }
    const swA = await swOf();
    await p.click('#cxin'); await p.type('#cxin', 'change the title to Shift'); await p.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 2600));
    const swB = await swOf();
    const nameOf = t => { const m = /var C='([^']+)'/.exec(t || ''); return m ? m[1] : null; };
    const a = nameOf(swA), bb = nameOf(swB);
    ck(!!a && !!bb, 'both builds export a named cache (' + a + ', ' + bb + ')');
    ck(a !== bb, 'a change to the app changes the cache name (' + a + ' -> ' + bb + ')');
    ck(!!a && !/^app-v\d+$/.test(a), 'the name is not a fixed app-vN (' + a + ')');
    const wA = await runWorker(swA, []);
    const wB = await runWorker(swB, [a, bb, 'unrelated-app']);
    ck(wA.opened.indexOf(a) >= 0, 'the first build installs into its own cache');
    ck(wB.opened.indexOf(bb) >= 0, 'the second build installs into its own cache');
    ck(wB.deleted.indexOf(a) >= 0, 'the second build\'s activate deletes the first build\'s cache');
    ck(wB.deleted.indexOf(bb) < 0, 'the second build keeps its own cache');
    ck(wB.deleted.indexOf('unrelated-app') >= 0, 'it also sweeps caches that are not its own');
    ck(wB.added.filter(x => / index\.html$/.test(x)).length > 0, 'the new worker precaches index.html before it takes over');
    await cx.close();
  } finally { await b.close(); s.close(); }
  console.log(bad ? ('FAILED ' + bad) : 'OK all checks');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e && e.message === 'no app' ? 'FAILED: no app built' : 'NOT RUN: ' + (e && e.message || e)); process.exit(e && e.message === 'no app' ? 1 : 3); });
