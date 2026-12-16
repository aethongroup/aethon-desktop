#!/usr/bin/env node
/* Does an app FORGE exports actually reach someone who installed it after it is updated?
 *
 * The defect: appFiles() wrote a fixed service-worker cache name, var C='app-v1', for every app it
 * generated, and the worker had no activate sweep. A published update therefore never invalidated: the
 * person kept running the old version, and nothing anywhere reported a failure. The v6 site builder in
 * the same file already named its cache from the build's content, so one file held both answers.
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
const ROOT = '/home/sandbox/desk-work/forge-desk-src/app';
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

(async () => {
  const { s, port } = await serve();
  const base = 'http://127.0.0.1:' + port + '/';
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let bad = 0;
  const ck = (ok, m) => { if (!ok) { bad++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
  try {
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
