// ONE QUESTION, TWO AUTHORS, AND THEY MUST AGREE.
//
// The same /version answer is computed twice: into a static file by derive-downloads.mjs at generation time,
// and at request time by the worker. On 2026-12-23 the two were moved by decisions four hours apart and a
// retired product answered 2.6.25 on the worker host and "retired, no version" on the pages host - so a
// reader got a different answer depending on which host asked. A review did not catch it; this does.
//
// The host half is checked too, from the routing config rather than the network: on the pages host a static
// file wins where one exists, and the worker answers only where _redirects sends the route to it. A change
// that flips an author fails here even when both functions still agree.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { routeAnswer } from './route-answer.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
let failed = 0;
const ok = (cond, what) => { if (cond) console.log('ok   ' + what); else { console.log('FAIL ' + what); failed++; } };

const retiredRow = {
  state: 'retired', retired: true, retired_of: 'alhayat-room', door: '/dl/alhayat-room/linux-deb',
  version: '2.6.25', tag: 'alhayat-desktop-v2.6.25', published: '2026-12-23T07:44:29Z',
};
const retiredWithFile = { ...retiredRow, version_file: 'ALHAYAT-Setup-2.6.25.exe', version_sha256: 'aa11' };
const buildRow = {
  state: 'build', version: '2.2.89', tag: 'ident-v2.2.89', file: 'IDENT-Linux-x64-2.2.89.AppImage',
  url: 'https://github.com/aethongroup/aethon-desktop/releases/download/ident-v2.2.89/IDENT-Linux-x64-2.2.89.AppImage',
  size: 1, sha256: 'bb22', published: '2026-12-23T11:00:00Z',
};

const feed = {
  generated: '2026-12-23T10:37:42.639Z',
  staleAfter: '2026-12-23T12:07:42.639Z',
  products: {
    alhayat: { product: 'alhayat', retired_of: 'alhayat-room', platforms: { 'linux-deb': retiredRow, windows: retiredWithFile } },
    ident: { product: 'ident', platforms: { linux: buildRow } },
  },
};
globalThis.fetch = async (input) => {
  const url = typeof input === 'string' ? input : input.url;
  if (/\/versions\.json$/.test(url)) return new Response(JSON.stringify(feed), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
};

const worker = (await import('./datum-dl-worker/worker.js')).default;
const workerBody = async (p) => (await worker.fetch(new Request(`https://aethon-dl.example/version/${p}`), {}, {})).json();
const staticBody = (product, os, freshness = { staleAfter: feed.staleAfter }) =>
  routeAnswer(product, os, feed.products[product].platforms[os], null, feed.products[product], 'gen', 'test', freshness);

/* The fields a client reads to decide what it has and what it may fetch. The successor is compared for
   presence only: the static document carries the path (/dl/<successor>/<os>) and the worker expands it into
   an object with absolute urls, which is a difference in how the same fact is addressed, not in the fact. */
const FACTS = ['version', 'tag', 'file', 'sha256', 'published'];

async function agree(product, os, what) {
  const s = staticBody(product, os);
  const w = await workerBody(`${product}/${os}`);
  const diffs = FACTS.filter((f) => (s[f] ?? null) !== (w[f] ?? null));
  ok(diffs.length === 0, `${what}: the static body and the worker body agree on ${FACTS.join(', ')}` +
    (diffs.length ? ` - they differ on ${diffs.map((f) => `${f} (static ${JSON.stringify(s[f] ?? null)}, worker ${JSON.stringify(w[f] ?? null)})`).join(', ')}` : ''));
  ok(Boolean(s.successor) === Boolean(w.successor), `${what}: both name a successor`);
  return { s, w };
}

// 1-3. The retired shapes - the drift found on 2026-12-23.
const a = await agree('alhayat', 'linux-deb', 'a retired row with no file of its own');
ok(a.s.version === '2.6.25' && a.s.state === 'retired', 'a retired row still answers its own version');
ok(a.s.file === undefined && a.s.sha256 === undefined, 'a retired row with no file names none');

// 4. A retired row that still carries a file names it, on both sides.
const b = await agree('alhayat', 'windows', 'a retired row that carries a version_file');
// main's decision, 2026-12-23 15:30: a retired row's answer carries no file and no digest, on either side.
ok(b.s.file === undefined, 'the static side does not name a file for a retired row', b.s.file);
ok(b.s.sha256 === undefined, 'and does not name a digest', b.s.sha256);

// 5. A build row, untouched by any of this.
const c = await agree('ident', 'linux', 'a build row');
ok(c.s.state === 'build' && c.s.version === '2.2.89', 'a build row still answers its own build');

/* THE HOST HALF. Which author a reader gets, read from the routing config the site actually ships. */
const redirects = readFileSync(HERE + '../../downloads/_redirects', 'utf8');
const routed = (route) => redirects.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).some((l) => l.trim().startsWith(route + ' '));
ok(!routed('/version/alhayat/linux-deb') && !routed('/version/alhayat'), 'the pages host serves the static file for a retired product - no redirect takes that route to the worker');
ok(routed('/version/sentrix/*'), 'and a route the site does not generate is sent to the worker, so the redirect table is read, not assumed');

/* THE ROW HAS TO SAY HOW OLD IT IS, ON THE HOST THE APP ACTUALLY ASKS. Measured 2026-12-24: the static
   /version/<product>/<os> file carried `generated` and no staleAfter while the worker carried both, so an
   installed app reading datum-dl.pages.dev could not tell a fresh row from a stale one and any stale refusal
   built on that row could never fire. The static file now carries the deadline; these hold it there.

   It carries staleAfter and NOT stale: a verdict computed at generation time is a false statement an hour
   later, so the planted case below refuses a body that carries one. */
const freshStatic = (p, o) => staticBody(p, o);
const buildStatic = freshStatic('ident', 'linux');
const retiredStatic = freshStatic('alhayat', 'linux-deb');
ok(buildStatic.staleAfter === feed.staleAfter, 'the static build row carries the document\'s staleAfter', buildStatic.staleAfter);
ok(retiredStatic.staleAfter === feed.staleAfter, 'and so does a retired row, because an installed 2.6.25 reads that one too', retiredStatic.staleAfter);
ok(buildStatic.stale === undefined && retiredStatic.stale === undefined, 'and neither carries a verdict: stale is a comparison against the reader\'s clock, and a file written once would freeze it');
const wBuild = await workerBody('ident/linux');
ok(wBuild.staleAfter === feed.staleAfter, 'the worker answers the same staleAfter for the same document', wBuild.staleAfter);

/* PLANTED: the same route answered without the deadline is exactly the shape that shipped, and it must be
   caught rather than read as fresh. */
const withoutDeadline = staticBody('ident', 'linux', null);
ok(withoutDeadline.staleAfter === undefined, 'a row built without the deadline carries no staleAfter (the shape that shipped)');
const caught = withoutDeadline.staleAfter === feed.staleAfter ? 'pass' : 'fail';
ok(caught === 'fail', 'and the check above calls that shape a failure rather than a fresh row');

console.log(failed ? `\n${failed} case(s) failed` : '\nthe static author and the worker author agree, and the routing still gives each route the author it was tested for');
process.exit(failed ? 1 : 0);
