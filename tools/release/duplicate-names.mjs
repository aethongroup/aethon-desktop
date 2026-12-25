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

/**
 * Carry forward what this run could not read.
 *
 * The release list is read only back to the previous generation (feed()'s stop rule in
 * derive-downloads.mjs, commit 76d77781 "read the release list only back to the previous generation,
 * and carry the rest"). The version rows handle that by carrying the row the live feed already serves.
 * This report had no such rule, and on 2026-12-13 that showed: versions.json stayed complete - 73 rows,
 * 18 of them carried - while duplicate-names.json fell from 161 differing names to 15 in one generation,
 * because it was built from the truncated list alone. Same read, one file carried, the other blind.
 *
 * The rule here is a union of copies, not a choice between two reports:
 *   - every copy this run read is in;
 *   - every copy the previous report has whose release tag this run did not read is in, and the entry
 *     is marked carriedForward, because that copy is a claim nothing re-checked this run;
 *   - a name whose copies are all inside this run's pages is re-derived and carries no mark;
 *   - a name left with fewer than two distinct contents after the union is not a duplicate and is
 *     dropped, exactly as duplicateNames() drops it.
 * The union can only add copies to a name, so a name this run or the previous one called a duplicate
 * stays one; what it cannot do is prove a copy still exists, which is why the caller publishes
 * covers_releases_since beside it and a full read runs on a fixed cadence to reconcile every carried
 * entry against reality.
 */
export function carryForwardDuplicates(current, previous, readTags) {
  const classes = ['payload', 'installer'];
  const seen = new Map();
  const slot = (cls, e) => {
    if (!e || !e.name) return null;
    let rec = seen.get(e.name);
    if (!rec) { rec = { cls, prev: null, cur: null }; seen.set(e.name, rec); }
    return rec;
  };
  for (const cls of classes) {
    for (const e of ((previous && previous.duplicate_names && previous.duplicate_names[cls]) || [])) {
      const rec = slot(cls, e);
      if (rec) rec.prev = e;
    }
  }
  for (const cls of classes) {
    for (const e of ((current && current[cls]) || [])) {
      const rec = slot(cls, e);
      if (rec) { rec.cur = e; rec.cls = cls; }
    }
  }

  const out = { payload: [], installer: [] };
  const carried = { payload: 0, installer: 0, partiallyRead: 0 };
  // Every carried name with the tags that were not read, by name. The count alone was published for
  // weeks and it was unreadable: "full read, 3 carried" looks like a hole and, measured 2026-12-21, was
  // three copies that live in DRAFT releases - which a full read is right not to read. A carry nobody
  // can name is the one that should stop a reader, so the name and its tag go in the file.
  const carriedNames = [];
  const reads = readTags instanceof Set ? readTags : new Set(readTags || []);

  for (const rec of seen.values()) {
    const copies = [];
    const seenTags = new Set();
    // take(e, allow) adds every copy of e whose tag is not already in and that `allow` accepts,
    // keeping digests and sizes index-aligned with releases; returns how many it added.
    const take = (e, allow) => {
      if (!e) return 0;
      let added = 0;
      const tags = e.releases || [];
      for (let i = 0; i < tags.length; i++) {
        const tag = tags[i];
        if (!tag || seenTags.has(tag)) continue;
        if (allow && !allow(tag)) continue;
        seenTags.add(tag);
        copies.push({
          tag,
          digest: (e.digests && e.digests[i]) || null,
          size: e.sizes && e.sizes[i] != null ? e.sizes[i] : null,
        });
        added++;
      }
      return added;
    };
    take(rec.cur, null);
    const prevAdded = take(rec.prev, (t) => !reads.has(t));

    const anyNoDigest = copies.some((c) => !c.digest);
    const basis = anyNoDigest ? 'size' : 'sha256';
    const key = (c) => (basis === 'sha256' ? c.digest : String(c.size));
    const distinct = new Set(copies.map(key));
    if (copies.length < 2 || distinct.size < 2) continue;

    const entry = {
      name: (rec.cur || rec.prev).name,
      releases: copies.map((c) => c.tag),
      digests: copies.map((c) => (basis === 'sha256' ? c.digest : null)),
      sizes: copies.map((c) => c.size),
      basis,
    };
    if (prevAdded > 0) {
      entry.carriedForward = true;
      entry.carriedTags = copies.filter((c) => !reads.has(c.tag)).map((c) => c.tag);
      carried[rec.cls] = (carried[rec.cls] || 0) + 1;
      if (rec.cur) carried.partiallyRead++;
      carriedNames.push({ name: entry.name, cls: rec.cls, tags: entry.carriedTags });
    }
    out[rec.cls].push(entry);
  }

  const weight = (a, b) => b.releases.length - a.releases.length || a.name.localeCompare(b.name);
  out.payload.sort(weight);
  out.installer.sort(weight);
  return { duplicate_names: out, carried, carried_names: carriedNames };
}

// Both files carry the same `generated` and are written together through temp names, so a reader
// never sees one without the other and never sees two stamps that disagree.
export function writeFeedPair(outDir, versionsBody, duplicateBody, servedBody) {
  const vStamp = JSON.parse(versionsBody).generated;
  const dStamp = JSON.parse(duplicateBody).generated;
  if (!vStamp || vStamp !== dStamp) {
    throw new Error('the two feed files would carry different generated stamps (' + vStamp + ' vs ' + dStamp + '), so the pair is not written');
  }
  const vTmp = join(outDir, '.versions.json.tmp');
  writeFileSync(vTmp, versionsBody);
  renameSync(vTmp, join(outDir, 'versions.json'));
  /* THE SERVED DUPLICATE REPORT IS ONLY EVER A FULL READ.
   *
   * Measured 2026-12-14: the hourly sweep generates a WINDOWED report (it stops at the previous
   * generation), and it wrote that window over the served full read at 06:58:55Z. The served file then
   * said full_read:false and covered releases only since 2026-11-28, so route-freshness could not grade
   * the duplicate question in either direction and exited 3 - every hour, for ever, because the hourly
   * run always comes last. The flag was meant to be an honesty marker and became a race.
   *
   * A windowed generation still needs its own report, so it writes one under its own name. What it must
   * not do is replace the file whose whole purpose is to be a complete count. */
  const fullRead = JSON.parse(duplicateBody).full_read !== false;
  const name = fullRead ? 'duplicate-names.json' : 'duplicate-names.window.json';
  const dTmp = join(outDir, '.duplicate-names.json.tmp');
  writeFileSync(dTmp, duplicateBody);
  renameSync(dTmp, join(outDir, name));
  /* The tree that deploys is built fresh every run, so "leave the served file alone" is not enough on its
     own: a windowed generation's tree carried no duplicate-names.json at all and the site answered 404 for
     it (measured 2026-12-14, 11:00). The last full read has to be carried INTO the tree. */
  let carriedForward = false;
  if (!fullRead && servedBody) {
    const sTmp = join(outDir, '.duplicate-names.served.tmp');
    writeFileSync(sTmp, servedBody);
    renameSync(sTmp, join(outDir, 'duplicate-names.json'));
    carriedForward = true;
  } else if (!fullRead) {
    /* Nothing to carry - the site has no report, which is the state my first fix left behind for half an
       hour. A windowed report at the served path is worse than a full read and far better than a 404: the
       surface exists, and its own full_read:false says exactly what it is, so route-freshness can refuse
       to grade it instead of falling through to a release-list read that answers 422. */
    const wTmp = join(outDir, '.duplicate-names.window-served.tmp');
    writeFileSync(wTmp, duplicateBody);
    renameSync(wTmp, join(outDir, 'duplicate-names.json'));
    carriedForward = false;
  }
  /* THE PREVIOUS FULL READ STAYS BESIDE THE CURRENT ONE, SO A MOVEMENT IS A DIFF AND NOT A GUESS.
   *
   * Measured 2026-12-25: the store lane saw an installer class count move between the 10:01:12Z generation and
   * the 00:09:38Z one and nothing could name the name that moved, because the served file is the only copy that
   * survives - site-datum tracks no duplicate-names.json, the deploy tree is built fresh every run, and the last
   * read was carried only in memory. A published number nobody can explain afterwards is the same defect as a
   * silent exit: it teaches a reader to stop trusting the file.
   *
   * So the read the site was serving before this generation is written next to the new one, byte for byte and
   * with its own generated stamp, and only when it was itself a FULL read - a windowed body is not a baseline
   * for anything, and labelling one as the previous full read would be worse than keeping nothing.
   */
  if (fullRead && servedBody) {
    let prevFull = true;
    try { prevFull = JSON.parse(servedBody).full_read !== false; } catch { prevFull = false; }
    if (prevFull) {
      const pTmp = join(outDir, '.duplicate-names.prev.tmp');
      writeFileSync(pTmp, servedBody);
      renameSync(pTmp, join(outDir, 'duplicate-names.prev.json'));
    }
  }
  return { stamp: vStamp, duplicateFile: name, fullRead, carriedForward };
}

export function summaryLine(dup, carried) {
  const worst = dup.duplicate_names.installer[0] || dup.duplicate_names.payload[0];
  return 'duplicate-names.json: ' + dup.duplicate_names.installer.length + ' installer name(s) and ' +
    dup.duplicate_names.payload.length + ' payload name(s) published more than once with different contents' +
    (worst ? ' (worst ' + worst.name + ' in ' + worst.releases.length + ' releases, ' + worst.basis + ')' : '') +
    '; ' + dup.identicalRepeated + ' name(s) published more than once with identical bytes, left out' +
    (dup.identicalExample ? ' (largest ' + dup.identicalExample.name + ' in ' + dup.identicalExample.n + ' releases)' : '') +
    '; ' + dup.assets + ' assets across ' + dup.releases + ' releases' +
    (carried && (carried.payload + carried.installer)
      ? '; ' + (carried.installer + carried.payload) + ' name(s) carried forward unread this run ('
        + carried.installer + ' installer, ' + carried.payload + ' payload, ' + carried.partiallyRead
        + ' of them also read)'
      : '');
}
