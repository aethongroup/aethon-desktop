#!/usr/bin/env node
/* Is the live feed behind the release feed? One decider, and a self-test that makes it say both
 * answers on planted documents.
 *
 * This used to be inline bash in feed-freshness.yml, and it was the one step in that job nobody had
 * ever seen go red: 24 consecutive runs, 24 successes. A step nobody has seen fail is a step nobody
 * knows works - and the same job spent an hour producing eight reds that all meant "correct build",
 * which is the same failure from the other side. So the verdict moved here, where a fixture can drive
 * it in every direction without a network.
 *
 * What is compared, and what is deliberately not:
 *
 *   `generated` is a timestamp, not content. Comparing it would say "different" on every run and turn
 *   this into an unconditional deploy every quarter hour.
 *
 *   `checkedAt` and `checkedSha256` are the record of one link check, not part of the build list: this
 *   probe cannot write them without paying for --check-links, so comparing them would say "different"
 *   on every run and dispatch the publisher every quarter hour.
 *
 *   A row that states a sha256 and carries no checkedAt is a row whose link check was lost, not a row
 *   that was never checked: on 2026-12-10 every one of the 63 rows had both, then none did. That is
 *   asked separately, and it is a reason to ask the publisher to run.
 *
 * Usage:
 *   node tools/release/feed-behind.mjs --live live.json --want downloads/versions.json [--github-output FILE]
 *   node tools/release/feed-behind.mjs --self-test
 *
 * Exit 0 when the question was answered (behind true or false), 3 when it could not be asked at all
 * (a document that is not there). An unreadable live document is behind=true, not a refusal: the safe
 * direction is to ask the publisher, which decides for itself whether to publish.
 */
import { readFileSync, appendFileSync, existsSync } from 'node:fs';

const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
};

/* Sorted keys, recursively, so two documents that say the same thing compare equal whatever order
   their keys were written in. */
const stable = (v) => {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
};

/* `staleAfter` is generated + STALE_AFTER_MINUTES, so it is the same timestamp as `generated` wearing a
   different hat, and it has to be stripped for the same reason. It was not, and on 2026-12-13 that made the
   freshness job red for a feed that was not behind at all: run 49060802161 compared the feed it had just
   published (staleAfter 04:48:29.650Z) against the live copy (staleAfter 04:49:20.880Z), found the only
   difference in the document was that field, and reported "the live feed is still behind the release feed"
   about a live feed that was 51 seconds NEWER. A comparison that reds on the clock is a comparison that can
   never be green twice in a row. */
const STRIP = new Set(['generated', 'staleAfter', 'checkedAt', 'checkedSha256']);
const strip = (v) => {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v)) if (!STRIP.has(k)) out[k] = strip(v[k]);
    return out;
  }
  return v;
};

/* The first place two stripped documents disagree, named by its path, so a red says WHICH row is
   stale instead of "the feeds differ". Both sides are walked, so a key on one side only is named too -
   that is the shape of a product that appeared or disappeared, and it is the difference most worth
   naming, because a reader cannot find it by comparing versions by eye. */
const firstDifference = (want, live, path = '') => {
  const kind = (v) => (Array.isArray(v) ? 'array' : v && typeof v === 'object' ? 'object' : 'leaf');
  if (kind(want) !== kind(live)) return { path: path || '(root)', want, live };
  if (kind(want) === 'leaf') return stable(want) === stable(live) ? null : { path: path || '(root)', want, live };
  if (kind(want) === 'array') {
    if (want.length !== live.length) return { path: `${path} (length)`, want: want.length, live: live.length };
    for (let i = 0; i < want.length; i++) {
      const d = firstDifference(want[i], live[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  for (const k of [...new Set([...Object.keys(want), ...Object.keys(live)])]) {
    const here = path ? `${path}.${k}` : k;
    if (!(k in want)) return { path: here, want: '(absent)', live: live[k] };
    if (!(k in live)) return { path: here, want: want[k], live: '(absent)' };
    const d = firstDifference(want[k], live[k], here);
    if (d) return d;
  }
  return null;
};

const uncheckedRows = (doc) => {
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v && typeof v === 'object') {
      if ('sha256' in v && !('checkedAt' in v)) n++;
      for (const k of Object.keys(v)) walk(v[k]);
    }
  };
  walk(doc);
  return n;
};

/* The verdict, as a function, so the self-test drives the same code the job runs. */
export function behind(liveText, wantText) {
  let live = null;
  let want = null;
  try { live = JSON.parse(liveText); } catch (e) { live = null; }
  try { want = JSON.parse(wantText); } catch (e) { want = null; }
  if (want === null) return { behind: null, why: 'the generated feed on this run is not JSON, so there is nothing to compare the live feed against' };
  if (live === null) return { behind: true, why: 'the live feed could not be read as JSON, so whether it names every published build is unknown; the publisher decides what to do' };
  const lost = uncheckedRows(live);
  if (lost !== 0) {
    return { behind: true, why: `the live feed has ${lost} row(s) that state a sha256 and carry no checkedAt: their link check is missing` };
  }
  if (stable(strip(want)) === stable(strip(live))) {
    return { behind: false, why: 'the live feed already names every published build' };
  }
  const d = firstDifference(strip(want), strip(live));
  const where = d ? `: ${d.path} names ${JSON.stringify(d.live)}, and the release feed names ${JSON.stringify(d.want)}` : '';
  return { behind: true, why: `the live feed does not match the release feed${where}` };
}

function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const doc = (extra = {}) => JSON.stringify({
    generated: '2026-12-12T06:47:11Z',
    products: { lucid: { platforms: { web: { version: '1.10.19', tag: 't1', file: 'a.zip', sha256: 'aa', checkedAt: '2026-12-12T06:00:00Z', checkedSha256: 'aa', ...extra } } } },
  });

  let r = behind(doc(), doc());
  ok(r.behind === false, 'two documents that say the same thing are not behind');
  ok(/already names every published build/.test(r.why), 'and it says so');

  // The three fields that are not content, one at a time, in both places.
  const liveOnly = (o) => JSON.stringify({ ...JSON.parse(doc()), ...o });
  r = behind(liveOnly({ generated: '2020-01-01T00:00:00Z' }), doc());
  ok(r.behind === false, 'a different `generated` stamp alone is not a difference');
  r = behind(doc({ checkedAt: '2020-01-01T00:00:00Z', checkedSha256: 'bb' }), doc());
  ok(r.behind === false, 'a different link-check record alone is not a difference');
  /* The case that made this job red on 2026-12-13: same content, a later generation's staleAfter. */
  r = behind(doc({ staleAfter: '2026-12-13T04:49:20.880Z' }), doc());
  ok(r.behind === false, 'a different staleAfter alone is not a difference');

  // Key order is not content either.
  const reordered = JSON.stringify({ products: JSON.parse(doc()).products, generated: '2026-12-12T06:47:11Z' });
  r = behind(reordered, doc());
  ok(r.behind === false, 'key order alone is not a difference');

  // A real difference in a build row must be caught, in each direction.
  r = behind(doc({ version: '1.10.18' }), doc());
  ok(r.behind === true, 'an older version in the live feed is behind');
  ok(/does not match the release feed/.test(r.why), 'and it says which comparison failed');
  r = behind(doc({ tag: 't0' }), doc());
  ok(r.behind === true, 'a different tag in the live feed is behind');
  ok(/products\.lucid\.platforms\.web\.tag names "t0", and the release feed names "t1"/.test(r.why), 'and it names the row, the live tag and the generated tag');

  // A row present on one side only.
  r = behind(JSON.stringify({ generated: 'x', products: {} }), doc());
  ok(r.behind === true, 'a live feed missing the product entirely is behind');
  ok(/products\.lucid names "\(absent\)"/.test(r.why), 'and it names the product that is missing rather than saying the documents differ');

  // The 2026-12-10 shape: sha256 kept, checkedAt lost.
  const lostCheck = JSON.stringify({ generated: 'x', products: { lucid: { platforms: { web: { version: '1.10.19', tag: 't1', file: 'a.zip', sha256: 'aa' } } } } });
  r = behind(lostCheck, lostCheck);
  ok(r.behind === true, 'a row with a sha256 and no checkedAt is behind even when both documents agree');
  ok(/link check is missing/.test(r.why), 'and it names the lost link check rather than a mismatch');

  // The refusals, each one loud and distinguishable.
  r = behind('not json at all', doc());
  ok(r.behind === true, 'an unreadable live document asks for a publish rather than claiming either answer');
  r = behind(doc(), 'not json at all');
  ok(r.behind === null, 'an unreadable generated feed is not a verdict at all');
  ok(/nothing to compare/.test(r.why), 'and says why');

  console.log(`\nself-test: ${n} checks passed, and both answers are reachable from a fixture`);
}

if (process.argv.includes('--self-test')) { selfTest(); process.exit(0); }

const livePath = arg('live', '');
const wantPath = arg('want', '');
const ghOut = arg('github-output', '');

if (!livePath || !wantPath) {
  console.error('FAIL: --live and --want are both required (or --self-test)');
  process.exit(3);
}
if (!existsSync(wantPath)) {
  console.error(`FAIL: ${wantPath} does not exist, so this run has no generated feed to compare the live one against`);
  process.exit(3);
}
const wantText = readFileSync(wantPath, 'utf8');
const liveText = existsSync(livePath) ? readFileSync(livePath, 'utf8') : '';

const r = behind(liveText, wantText);
if (r.behind === null) {
  console.error('FAIL: ' + r.why);
  process.exit(3);
}
console.log(r.why);
console.log(`behind=${r.behind}`);
if (ghOut) appendFileSync(ghOut, `behind=${r.behind}\n`);
