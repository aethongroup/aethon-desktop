/* Is the feed this run generated still the newest truth by the time it is about to deploy?

   On 2026-12-14 a run generated its feed at 23:46:53Z, ident-android-v2.2.51 was published at
   23:48:03Z, and the site deploy ran at 23:57:26Z on the tree it had generated eleven minutes
   earlier. The built-not-served gate stopped it - correctly, because the surface would have named
   2.2.49 while 2.2.51 was downloadable - and the run went red for a race that only exists because a
   long run generates first and deploys last.

   The rule this file holds: a generation may only be deployed while no downloadable release has been
   published since it was generated. Anything newer means regenerate through the same path, so the
   deployed tree still carries its receipt. Nothing here moves a pin and nothing here skips the gate;
   this runs BEFORE the gate, so the gate has nothing stale to catch.

   Pure by design, so the case that only appears by accident can be planted: shouldRegenerate takes
   the feed's generated moment and the releases as they are now, and the self-test proves both
   directions. */

const PLATFORM_ASSET = /\.(exe|dmg|AppImage|deb|apk|zip|msi)$/i;

/** Releases that carry a downloadable asset and were published after the feed was generated. */
export function newerThanFeed(releases, generated) {
  const at = Date.parse(generated);
  if (!Number.isFinite(at)) return { measurable: false, newer: [], why: `the feed carries no readable generated moment (${generated})` };
  const newer = [];
  for (const r of releases || []) {
    if (!r || r.draft) continue;
    const hasAsset = (r.assets || []).some((a) => PLATFORM_ASSET.test(String(a.name || '')));
    if (!hasAsset) continue;
    const t = Date.parse(r.published_at || '');
    if (!Number.isFinite(t)) continue;
    if (t > at) newer.push({ tag: r.tag_name, published_at: r.published_at });
  }
  return { measurable: true, newer, why: '' };
}

export function shouldRegenerate(releases, generated) {
  const v = newerThanFeed(releases, generated);
  if (!v.measurable) return { regenerate: false, measurable: false, why: v.why, newer: [] };
  return { regenerate: v.newer.length > 0, measurable: true, newer: v.newer, why: v.newer.length ? `${v.newer.length} release(s) published after the feed was generated` : 'nothing downloadable was published after the feed was generated' };
}

function selfTest() {
  const generated = '2026-12-14T23:46:53.776Z';
  const failures = [];
  const rel = (tag, at, names, extra = {}) => ({ tag_name: tag, published_at: at, assets: names.map((n) => ({ name: n })), ...extra });
  // planted: a publish lands after the generation, so the tree in hand is stale and must be regenerated.
  const late = shouldRegenerate([rel('ident-android-v2.2.51', '2026-12-14T23:48:03Z', ['IDENT-Android-2.2.51.apk'])], generated);
  if (!late.regenerate) failures.push('a release published after the generation did not ask for a regeneration');
  if (late.newer.length !== 1 || late.newer[0].tag !== 'ident-android-v2.2.51') failures.push('the newer release was not named: ' + JSON.stringify(late.newer));
  // and the other direction: nothing newer, so the tree deploys unchanged and is not generated twice.
  const quiet = shouldRegenerate([rel('ident-android-v2.2.49', '2026-12-14T20:00:00Z', ['IDENT-Android-2.2.49.apk'])], generated);
  if (quiet.regenerate) failures.push('a release older than the generation asked for a regeneration');
  // a draft, or a release with no downloadable asset, is not a reason to regenerate.
  const draft = shouldRegenerate([rel('x-v9', '2026-12-15T00:30:00Z', ['X.apk'], { draft: true })], generated);
  if (draft.regenerate) failures.push('a draft asked for a regeneration');
  const notes = shouldRegenerate([rel('x-v9', '2026-12-15T00:30:00Z', ['notes.md', 'src.tar.gz'])], generated);
  if (notes.regenerate) failures.push('a release with no downloadable asset asked for a regeneration');
  // a feed with no readable stamp is COULD-NOT-MEASURE, not "fresh" and not "stale".
  const blind = shouldRegenerate([rel('x-v9', '2026-12-15T00:30:00Z', ['X.apk'])], 'not-a-date');
  if (blind.measurable || blind.regenerate) failures.push('an unreadable generated moment was treated as a verdict');
  if (failures.length) {
    for (const f of failures) console.error('self-test FAIL: ' + f);
    process.exit(1);
  }
  console.log('self-test: a release published after the generation regenerates and is named; one published before it does not; a draft and a release with nothing downloadable do not; and a feed with no readable stamp is COULD-NOT-MEASURE rather than a verdict either way');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--self-test')) selfTest();
  else console.log('usage: node tools/release/feed-freshness.mjs --self-test (the workflow imports the functions)');
}
