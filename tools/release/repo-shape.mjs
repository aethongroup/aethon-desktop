/* WHAT REPOSITORY A PRODUCT'S PACKAGES COME FROM, IN ONE PLACE.
 *
 * A product's repo may be one string, which is what every entry was until MAJLIS, or an object keyed by
 * platform with a `default`. MAJLIS is the case that forced it: its desktop packages publish from
 * aethongroup/majlis-desktop under a bare v-prefix and its Android APK is cut and published by
 * aethon-desktop. derive-downloads.mjs learned this on run 52980317720, where the object reached
 * readReleaseList as "[object Object]" and the generation stopped before the worker was deployed.
 *
 * It was learned a second time, from the other side, on 2026-12-31: the record was regenerated carrying the
 * split shape and feed-newest-assert.mjs - which still read one repository per product - refused the whole
 * tree with the same sentence (run 4745, deploy step 16, "invalid recorded repository: [object Object]"), so
 * a green generation never published and the feed sat frozen for hours. Two readers, one shape, one
 * resolution: this file. A second copy of "what is this product's repo" is how the next drift happens.
 *
 * THE RESOLUTION IS PER ROW, NOT PER PRODUCT. For a split product the desktop list and the Android list are
 * different lists, and a row judged against the wrong one is either passed by a release that cannot serve it
 * or reported behind a release that is not its own - and it does that silently, which is why the caller has
 * to ask with the platform in hand.
 */

export function repoOf(product, os, table, dflt) {
  const p = (table || {})[product];
  const r = p && p.repo;
  if (r && typeof r === 'object') {
    if (os && r[os]) return r[os];
    return r['default'] || dflt;
  }
  return r || dflt;
}

/* Every repository a product's packages can be read from, so the release list is fetched for all of them. */
export function repoList(product, table, dflt) {
  const p = (table || {})[product];
  const r = p && p.repo;
  if (!r) return [dflt];
  if (typeof r === 'object') {
    const all = new Set([r['default'] || dflt]);
    for (const v of Object.values(r)) if (typeof v === 'string' && v) all.add(v);
    return [...all];
  }
  return [r];
}
