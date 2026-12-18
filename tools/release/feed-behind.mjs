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
/* Every field this comparison excludes, and WHY, one line each. There are two reasons and they are not the
   same reason:
     - clock: the field records when a generation ran or when a measurement was taken, so two generations of
       the same feed differ by construction and the comparison would red forever.
     - flag: the field's value depends on which command produced the document. The freshness job generates
       with "--no-check-links --check-sample 1" and the live feed is generated with
       "--check-links --edge-from-worker", so one side asks the edge for a route and the other does not. Any
       field whose value depends on that can differ forever without either document being wrong.
   Measured 2026-12-17: forge/windows carried the same disagreement note on both sides, carried_count 269 on
   the live feed and 270 on a generation two minutes later, and the freshness job reddened on that difference
   twice. The note itself stays in the comparison - a note that appears or disappears is a real difference -
   only the fields that record how many times it has been carried, and when, are excluded. */
const EXCLUDED = {
  generated: 'clock',
  staleAfter: 'clock',
  // The freshness block: `claim` and `time_backstop` are the generation's own clock wearing words, so they differ
  // on every run for the same reason staleAfter does. `measured` is NOT excluded - it is the newest release the
  // document was built from, which is a fact about the release list, and two generations that saw different
  // releases must differ there.
  claim: 'clock',
  time_backstop: 'clock',
  checkedAt: 'clock',
  checkedSha256: 'clock',
  carried_at: 'clock',
  carried_count: 'flag',
  carried_reason: 'flag',
  // A regression block records when the detector last saw the regression, not what the release is: its
  // `detected` is the generation's own clock, written fresh by every generation, so two documents that
  // agree on the version, the tag and the published date still differ there. Measured 2026-12-18: the
  // freshness job reddened on products.cortex.platforms.linux.regression.detected, live 21:51:29 against
  // a release feed generated at 22:03:24 (runs 50397737207 and 50393088402), and the row it names - same
  // version 5.87.3, same tag, same published date - was the same release both times. The rest of the
  // block stays in the comparison: a different version, tag or published date under `regression` is a
  // real difference and the self-test proves it still reds.
  detected: 'clock',
};
const STRIP = new Set(Object.keys(EXCLUDED));

/* The counter is also embedded in the note's own sentence - "carried forward 9 generation(s)" against
   "carried forward 10 generation(s)" - so excluding the carried_count field was not enough. On 2026-12-17
   the freshness job reddened on exactly that: two documents that agreed on every fact and differed only in
   how many generations the same note had survived (run 50173127025, eon/web). The count is bookkeeping
   about this comparison, not a fact about a build, so it is normalised inside any string that carries it.
   Nothing else in the text is touched: a note that names different tags, or that appears at all, still
   differs, and the self-test proves both directions. */
const scrubText = (v) => (typeof v === 'string'
  ? v.replace(/carried forward \d+ generation\(s\)/g, 'carried forward N generation(s)')
  : v);
const strip = (v) => {
  if (Array.isArray(v)) return v.map(strip);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v)) if (!STRIP.has(k)) out[k] = strip(v[k]);
    return out;
  }
  return scrubText(v);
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

/* IS THE LIVE FEED BEHIND A RELEASE, not merely behind a generation?
 *
 * The content comparison above answers "does the live feed say the same thing as the release feed", and a feed can
 * pass it and still be behind: two generations built from the same release list agree, and the release list can
 * have moved on between them only if the newer generation saw a newer release. That is exactly what `freshness`
 * records - the newest release each document was built from - so the question is answerable directly instead of
 * inferred from a timer.
 *
 * Three answers, and the third is not a pass:
 *   behind  - the release feed names a release published after the one the live feed names;
 *   current - the live feed names the same newest release, or a newer one (a rolled-back list is not staleness);
 *   unknown - one of the documents does not say what it was built from, which is every document written before
 *             this block existed. Unknown is reported as unknown and never as current, because a document that
 *             cannot say what it measured has not measured it.
 */
export function freshnessBehind(live, want) {
  const l = live && live.freshness && live.freshness.measured;
  const w = want && want.freshness && want.freshness.measured;
  if (!l) return { state: 'unknown', why: 'the live feed carries no freshness block, so the newest release it was built from is not recorded anywhere and whether it is behind a release cannot be told from the document' };
  if (!w) return { state: 'unknown', why: 'the release feed this run generated carries no freshness block, so there is nothing to compare the live feed against' };
  const lt = Date.parse(l.published || '');
  const wt = Date.parse(w.published || '');
  if (!Number.isFinite(lt) || !Number.isFinite(wt)) {
    return { state: 'unknown', why: `one of the two documents names a release with no readable published stamp (live ${JSON.stringify(l.published)}, release ${JSON.stringify(w.published)})` };
  }
  if (wt > lt) {
    return { state: 'behind', why: `the release feed's newest release is ${w.tag} published ${w.published}, and the live feed's newest is ${l.tag} published ${l.published} - a release has landed since the live feed was built` };
  }
  return { state: 'current', why: `the live feed's newest release is ${l.tag} published ${l.published}, at or after the release feed's ${w.tag} published ${w.published}` };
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

  /* The case that made this job red on 2026-12-17: the same carried note on both sides, one generation
     apart. The counter and its timestamps are excluded; the note is not. */
  const note = { worker_tag: 'forge-desktop-v1.0.39', feed_tag: 'forge-desktop-v1.0.40', first_seen: '2026-12-13T14:35:33.000Z', seen_count: 1, note: 'The router answers ... and the release list resolves ...' };
  r = behind(doc({ disagreement: { ...note, carried_forward: true, carried_count: 270, carried_at: '2026-12-17T01:50:01Z', carried_reason: 'Not measured now.' } }),
             doc({ disagreement: { ...note, carried_forward: true, carried_count: 269, carried_at: '2026-12-17T01:27:07Z', carried_reason: 'Not measured now, and the route was NOT ASKED this generation.' } }));
  ok(r.behind === false, 'the same carried note one generation apart is not a difference - the counter and its stamps are excluded');
  /* And the proof that the exclusion did not silence the check: a note that really appears, or really
     disappears, still reddens. */
  r = behind(doc({ disagreement: note }), doc());
  ok(r.behind === true, 'a disagreement note that appears on the live side is still behind');
  ok(/disagreement/.test(r.why), 'and it names the field it found');
  r = behind(doc(), doc({ disagreement: note }));
  ok(r.behind === true, 'a disagreement note that disappeared from the live side is still behind');

  /* The case that made this job red on 2026-12-17 (run 50173127025): the same carried note, differing only
     in how many generations it had been carried - the count sits inside the note's sentence, not only in
     carried_count, so it survived the field exclusion. */
  const carried = (n) => ({ carried_forward: true, carried_count: n,
    note: 'Not measured since 2026-12-17T18:14:03.248Z: the router answered eon-web-vff415f86-s2acb5bf for /latest/eon/web and the release list resolved eon-web-v630b1123-s2acb5bf when this was last measured. Not measured now, and the route was NOT ASKED this generation: the feed carried no /latest/eon/web line for it, so nothing read the edge and nothing can say the edge was silent. The comparison was measured at 2026-12-17T18:14:03.248Z and carried forward ' + n + ' generation(s).' });
  r = behind(doc({ disagreement: carried(10) }), doc({ disagreement: carried(9) }));
  ok(r.behind === false, 'the same note carried one more generation is not a difference - the counter inside the sentence is normalised');
  /* The proof that normalising the counter did not silence the check: the same note, with a genuinely
     different tag underneath it, still reddens. */
  r = behind(doc({ disagreement: carried(10), tag: 't0' }), doc({ disagreement: carried(9), tag: 't1' }));
  ok(r.behind === true, 'a real difference under a carried note is still behind');
  ok(/tag names "t0", and the release feed names "t1"/.test(r.why), 'and it names the tag, not the counter');

  // Key order is not content either.
  const reordered = JSON.stringify({ products: JSON.parse(doc()).products, generated: '2026-12-12T06:47:11Z' });
  r = behind(reordered, doc());
  ok(r.behind === false, 'key order alone is not a difference');

  // The regression block's clock is not content; the rest of that block still is.
  const reg = (o) => JSON.stringify({ products: { lucid: { platforms: { web: { version: '1.10.19', tag: 't1', regression: { version: '1.10.18', tag: 'r0', published: '2026-12-18T14:41:00Z', ...o } } } } } });
  r = behind(reg({ detected: '2026-12-18T21:51:29.479Z' }), reg({ detected: '2026-12-18T22:03:24.830Z' }));
  ok(r.behind === false, 'two generations that differ only in when the regression was detected are not behind');
  r = behind(reg({ detected: 'x', tag: 'r1' }), reg({ detected: 'y', tag: 'r0' }));
  ok(r.behind === true, 'but a regression block that names a different tag is behind');
  ok(/regression\.tag names "r1"/.test(r.why), 'and it names the regression row that differs');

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

  /* The release half, which is the question the timer could not answer. A live feed can match the release feed
     exactly - both built from the same list - and still be behind, because the list moved between them. The
     fixtures below are documents, not a mocked router: the fake release is a row in the freshness block. */
  const withFresh = (measured) => JSON.parse(doc());
  const liveDoc = { products: JSON.parse(doc()).products, freshness: { measured: { tag: 'ident-v2.2.68', published: '2026-12-18T09:34:35Z', product: 'ident', os: 'windows' }, claim: 'built from ...', time_backstop: '2026-12-18T12:00:00Z' } };
  const wantDoc = { products: JSON.parse(doc()).products, freshness: { measured: { tag: 'ident-v2.2.69', published: '2026-12-18T11:08:43Z', product: 'ident', os: 'windows' }, claim: 'built from ...', time_backstop: '2026-12-18T12:30:00Z' } };
  let f = freshnessBehind(liveDoc, wantDoc);
  ok(f.state === 'behind', 'a release published after the one the live feed names makes it behind');
  ok(f.why.includes('ident-v2.2.69') && f.why.includes('ident-v2.2.68'), 'and it names both releases');
  f = freshnessBehind(wantDoc, wantDoc);
  ok(f.state === 'current', 'the same newest release on both sides is current');
  f = freshnessBehind({ products: JSON.parse(doc()).products }, wantDoc);
  ok(f.state === 'unknown', 'a live feed with no freshness block is unknown, not current');
  ok(/no freshness block/.test(f.why), 'and it says the document never recorded what it was built from');
  f = freshnessBehind(wantDoc, { products: JSON.parse(doc()).products });
  ok(f.state === 'unknown', 'a release feed with no freshness block is unknown too');
  f = freshnessBehind({ freshness: { measured: { tag: 'a', published: 'not-a-date' } } }, wantDoc);
  ok(f.state === 'unknown', 'a stamp that cannot be read is unknown rather than a guess');
  /* A rolled-back release list is not staleness: the live feed naming a newer release than this run's list is
     current, and the self-test holds that direction so nobody "fixes" it into a red. */
  f = freshnessBehind(wantDoc, liveDoc);
  ok(f.state === 'current', 'a live feed newer than this run\'s release list is current, not behind');
  /* And the two clock-bearing fields must not make two identical generations differ. */
  const liveNoisy = { products: JSON.parse(doc()).products, freshness: { ...wantDoc.freshness, claim: 'built from the release list as of 2026-12-18T11:09:32Z', time_backstop: '2026-12-18T12:39:32Z' } };
  r = behind(JSON.stringify(liveNoisy), JSON.stringify(wantDoc));
  ok(r.behind === false, 'two documents differing only in the freshness clock fields are not a difference');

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
/* The release-side answer, printed beside the content answer and never folded into it: a feed can match the
   release feed exactly and still be behind a release that landed between the two generations. */
try {
  const fr = freshnessBehind(JSON.parse(liveText), JSON.parse(wantText));
  console.log(`freshness=${fr.state}: ${fr.why}`);
  if (ghOut) appendFileSync(ghOut, `freshness=${fr.state}\n`);
} catch (e) {
  console.log(`freshness=unknown: one of the two documents could not be parsed (${e.message}), so whether the live feed is behind a release was not measured`);
  if (ghOut) appendFileSync(ghOut, 'freshness=unknown\n');
}
