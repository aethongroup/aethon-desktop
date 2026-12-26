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

/* The fields a client reads to decide what it has and what it may fetch. This list WAS narrower than the
   contract - it carried five facts and compared the successor for presence only - and that is why the two
   hosts could answer a retired route with different shapes for four days without this test noticing: the
   document said state/available and a successor PATH, the worker said retired/successor OBJECT and a
   sentence. main's decision, 2026-12-26 21:20: one schema for a retired row, the union of what either host
   carried, so the comparison is now field for field, successor and sentence included. */
const FACTS = ['version', 'tag', 'file', 'sha256', 'published'];
/* THE RETIRED UNION, COMPARED FIELD FOR FIELD AND ONLY ON A RETIRED ROW. A build row keeps its own fields
   and its own shape on both hosts; what had two shapes was the retired row, and these are the fields it
   carries on either side: the identity, the state in one spelling, and the successor as an object. */
const RETIRED_UNION = ['state', 'retired', 'available', 'retired_of', 'retired_message'];

async function agree(product, os, what) {
  const s = staticBody(product, os);
  const w = await workerBody(`${product}/${os}`);
  const diffs = FACTS.filter((f) => (s[f] ?? null) !== (w[f] ?? null));
  ok(diffs.length === 0, `${what}: the static body and the worker body agree on ${FACTS.join(', ')}` +
    (diffs.length ? ` - they differ on ${diffs.map((f) => `${f} (static ${JSON.stringify(s[f] ?? null)}, worker ${JSON.stringify(w[f] ?? null)})`).join(', ')}` : ''));
  if (s.state === 'retired') {
    const ru = RETIRED_UNION.filter((f) => JSON.stringify(s[f] ?? null) !== JSON.stringify(w[f] ?? null));
    ok(ru.length === 0, `${what}: the retired union agrees field for field on ${RETIRED_UNION.join(', ')}` +
      (ru.length ? ` - they differ on ${ru.map((f) => `${f} (static ${JSON.stringify(s[f] ?? null)}, worker ${JSON.stringify(w[f] ?? null)})`).join(', ')}` : ''));
  }
  const sSucc = JSON.stringify(s.successor ?? null);
  const wSucc = JSON.stringify(w.successor ?? null);
  ok(sSucc === wSucc, `${what}: both name the same successor` + (sSucc === wSucc ? '' : ` - static ${sSucc}, worker ${wSucc}`));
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

/* PLANTED: the two shapes that shipped for four days, each of which the widened comparison must call a
   failure. A guard whose failing side has never been seen to fail is not a guard. */
const plantedStringSuccessor = { ...retiredStatic, successor: `/dl/alhayat-room/linux-deb` };
const plantedNoState = { ...retiredStatic };
delete plantedNoState.state;
ok(JSON.stringify(plantedStringSuccessor.successor) !== JSON.stringify(retiredStatic.successor),
  'the successor-as-a-path shape that shipped is a different value from the object, so the comparison fails on it');
ok(FACTS.some((f) => (plantedNoState[f] ?? null) === null && (retiredStatic[f] ?? null) !== null),
  'and a row with no state is caught by the field list rather than falling through');

/* PLANTED: the same route answered without the deadline is exactly the shape that shipped, and it must be
   caught rather than read as fresh. */
const withoutDeadline = staticBody('ident', 'linux', null);
ok(withoutDeadline.staleAfter === undefined, 'a row built without the deadline carries no staleAfter (the shape that shipped)');
const caught = withoutDeadline.staleAfter === feed.staleAfter ? 'pass' : 'fail';
ok(caught === 'fail', 'and the check above calls that shape a failure rather than a fresh row');

console.log(failed ? `\n${failed} case(s) failed` : '\nthe static author and the worker author agree, and the routing still gives each route the author it was tested for');
process.exit(failed ? 1 : 0);
