/**
 * The duplicate-name split the store lane's route-freshness check reads, and the newest build per
 * product and platform it needs beside it.
 *
 * Written to the spec at /downloads/duplicate-names-feed-spec-484bcce5.md (store lane, 2026-12-10).
 * The reason it lives in the feed: the check reads both repos' release lists every hour on GitHub's
 * anonymous budget of 60 requests, which was already spent in 13 separate hours last week, so the
 * check ran blind. This generator reads the same lists with a token to build versions.json, so it can
 * answer both questions once and the check becomes one GET.
 *
 * Two rules are load-bearing and are copied from the spec verbatim, because the check applies the
 * same rule and two rules that drift apart are worse than none:
 *
 *   class: a name is `payload` when it ends with `-web.zip` or `-manifest.json`, or when every
 *   release publishing it is a payload release (its tag contains `-payload-`). Everything else is
 *   `installer`.
 *
 *   duplicate: same name published more than once with different contents. Same name, same bytes,
 *   two tags is not a duplicate and is left out.
 *
 * Nothing here routes anything. It is a report about what was published.
 */
import { writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const PAYLOAD_NAME = /(-web\.zip|-manifest\.json)$/i;

export function assetClass(name, tags) {
  if (PAYLOAD_NAME.test(name)) return 'payload';
  if (tags && tags.length && tags.every((t) => String(t).includes('-payload-'))) return 'payload';
  return 'installer';
}

// One entry per name published more than once with different contents, with releases, digests and
// sizes index-aligned. A name any of whose copies has no digest is compared on size and says so.
export function duplicateNames(releases, reposRead) {
  const byName = new Map();
  for (const rel of releases) {
    for (const a of rel.assets || []) {
      if (!a || !a.name) continue;
      let rec = byName.get(a.name);
      if (!rec) { rec = { name: a.name, copies: [] }; byName.set(a.name, rec); }
      const digest = a.digest && /^sha256:/i.test(a.digest) ? String(a.digest).toLowerCase() : null;
      rec.copies.push({ tag: rel.tag_name, digest, size: a.size == null ? null : a.size });
    }
  }

  const out = { payload: [], installer: [] };
  let assets = 0;
  for (const rec of byName.values()) assets += rec.copies.length;
  let identical = 0;
  let identicalExample = null;
  for (const rec of byName.values()) {
    if (rec.copies.length < 2) continue;
    const tags = rec.copies.map((c) => c.tag);
    const cls = assetClass(rec.name, tags);
    const anyNoDigest = rec.copies.some((c) => !c.digest);
    const basis = anyNoDigest ? 'size' : 'sha256';
    const key = (c) => (basis === 'sha256' ? c.digest : String(c.size));
    const distinct = new Set(rec.copies.map(key));
    if (distinct.size < 2) { identical++; if (!identicalExample || rec.copies.length > identicalExample.n) identicalExample = { name: rec.name, n: rec.copies.length }; continue; }
    out[cls].push({
      name: rec.name,
      releases: rec.copies.map((c) => c.tag),
      digests: rec.copies.map((c) => (basis === 'sha256' ? c.digest : null)),
      sizes: rec.copies.map((c) => c.size),
      basis,
    });
  }
  const weight = (a, b) => b.releases.length - a.releases.length || a.name.localeCompare(b.name);
  out.payload.sort(weight);
  out.installer.sort(weight);
  return { repos_read: [...reposRead].sort(), duplicate_names: out, identicalRepeated: identical, identicalExample, assets, releases: releases.length };
}

// Both files carry the same `generated` and are written together through temp names, so a reader
// never sees one without the other and never sees two stamps that disagree.
export function writeFeedPair(outDir, versionsBody, duplicateBody) {
  const vStamp = JSON.parse(versionsBody).generated;
  const dStamp = JSON.parse(duplicateBody).generated;
  if (!vStamp || vStamp !== dStamp) {
    throw new Error('the two feed files would carry different generated stamps (' + vStamp + ' vs ' + dStamp + '), so the pair is not written');
  }
  const vTmp = join(outDir, '.versions.json.tmp');
  const dTmp = join(outDir, '.duplicate-names.json.tmp');
  writeFileSync(vTmp, versionsBody);
  writeFileSync(dTmp, duplicateBody);
  renameSync(vTmp, join(outDir, 'versions.json'));
  renameSync(dTmp, join(outDir, 'duplicate-names.json'));
  return vStamp;
}

export function summaryLine(dup) {
  const worst = dup.duplicate_names.installer[0] || dup.duplicate_names.payload[0];
  return 'duplicate-names.json: ' + dup.duplicate_names.installer.length + ' installer name(s) and ' +
    dup.duplicate_names.payload.length + ' payload name(s) published more than once with different contents' +
    (worst ? ' (worst ' + worst.name + ' in ' + worst.releases.length + ' releases, ' + worst.basis + ')' : '') +
    '; ' + dup.identicalRepeated + ' name(s) published more than once with identical bytes, left out' +
    (dup.identicalExample ? ' (largest ' + dup.identicalExample.name + ' in ' + dup.identicalExample.n + ' releases)' : '') +
    '; ' + dup.assets + ' assets across ' + dup.releases + ' releases';
}
