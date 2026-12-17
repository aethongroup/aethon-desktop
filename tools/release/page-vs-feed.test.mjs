/* The cases that decide whether this gate can refuse anything, planted failures first.
 *
 * The first case is the one this gate exists for, taken from the day it was written: the hub's page at
 * 1.1.11 while its feed answered 1.1.14. The second is the same shape in the other direction, because "ahead"
 * is a different bug and a gate that only knows one direction is a gate that passes half of them. The rest are
 * the controls - the case that must pass, and the reads that must not be turned into verdicts about the page.
 */
import { decide, feedVersion, compareVersions } from './page-vs-feed.mjs';

const page = (version, extra = {}) => ({ version, commit: '2bd6480da4fb9ea3453975cbfba014f1dc21da7d', generated: '2026-12-17T11:07:15Z', ...extra });
const feedOf = (version, generated = '2026-12-17T12:56:46.120Z') =>
  feedVersion({ windows: { version }, linux: { version, generated }, 'linux-deb': { version }, android: { version } });

const cases = [];
function check(name, verdict, want) {
  const ok = verdict.code === want.code && want.kind.includes(verdict.kind) && (want.says || []).every((s) => verdict.line.includes(s));
  cases.push({ name, ok, got: `[${verdict.code} ${verdict.kind}] ${verdict.line}` });
}

/* 1. PLANTED FAILURE - the case of 2026-12-17: the page four releases behind its own feed. */
check('the page is behind the feed (1.1.11 against 1.1.14)',
  decide(page('1.1.11'), feedOf('1.1.14')),
  { code: 1, kind: ['behind'], says: ['1.1.11', '1.1.14', 'behind the feed', 'older version'] });

/* 2. PLANTED FAILURE - the other direction: a page naming a version the feed does not offer yet. */
check('the page is ahead of the feed (1.1.14 against 1.1.11)',
  decide(page('1.1.14'), feedOf('1.1.11')),
  { code: 1, kind: ['ahead'], says: ['1.1.14', '1.1.11', 'ahead of the feed', 'does not offer'] });

/* 3. CONTROL - the healthy pair passes, so a red here means a disagreement and not a wall. */
check('the page names what the feed offers (1.1.14 against 1.1.14)',
  decide(page('1.1.14'), feedOf('1.1.14')),
  { code: 0, kind: ['same'], says: ['1.1.14'] });

/* 4. A page one release behind, with the numbers where a string comparison would get it backwards. */
check('1.1.9 against 1.1.10 is behind, not ahead',
  decide(page('1.1.9'), feedOf('1.1.10')),
  { code: 1, kind: ['behind'], says: ['1.1.9', '1.1.10'] });

/* 5. Reads that could not happen are not verdicts about the page. */
check('an unreadable page is COULD-NOT-RUN, not a failure and not a pass',
  decide(null, feedOf('1.1.14')),
  { code: 3, kind: ['page-unread'], says: ['COULD-NOT-RUN'] });
check('a page with no version field is COULD-NOT-RUN',
  decide({ commit: 'abc' }, feedOf('1.1.14')),
  { code: 3, kind: ['page-unread'], says: ['COULD-NOT-RUN'] });
check('a feed that answered nothing is COULD-NOT-RUN',
  decide(page('1.1.14'), feedVersion({ windows: null, linux: null, 'linux-deb': null, android: null })),
  { code: 3, kind: ['feed-unread'], says: ['COULD-NOT-RUN'] });

/* 6. A feed that offers more than one version is its own defect, said as itself. */
check('a feed offering two versions is refused as a split feed',
  decide(page('1.1.14'), feedVersion({ windows: { version: '1.1.14' }, linux: { version: '1.1.13' }, 'linux-deb': { version: '1.1.14' }, android: { version: '1.1.14' } })),
  { code: 1, kind: ['feed-split'], says: ['more than one version', '1.1.13', '1.1.14'] });

/* 7. A version this cannot parse is a could-not-measure, never a comparison that happens to come out one way. */
check('a page version that is not a number is COULD-NOT-RUN',
  decide(page('latest'), feedOf('1.1.14')),
  { code: 3, kind: ['unparseable'], says: ['COULD-NOT-RUN', 'latest'] });

/* 8. The comparator itself, at the boundary a string comparison gets wrong. */
const cmp = [['1.1.9', '1.1.10', -1], ['1.1.10', '1.1.9', 1], ['2.0.0', '2.0.0', 0], ['v1.2.3', '1.2.3', 0]];
for (const [a, b, want] of cmp) {
  const got = compareVersions(a, b);
  cases.push({ name: `compare(${a}, ${b}) is ${want}`, ok: got === want, got: String(got) });
}

let bad = 0;
for (const c of cases) {
  console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + '\n      ' + c.got);
  if (!c.ok) bad += 1;
}
if (bad) {
  console.log(`${bad} of ${cases.length} cases failed`);
  process.exit(1);
}
console.log(`page-vs-feed: ${cases.length} cases pass`);
