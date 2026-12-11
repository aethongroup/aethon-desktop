#!/usr/bin/env node
/* asset-baseline.mjs - notice a published asset whose bytes changed under a tag that did not.
 *
 * Why: on 2026-12-10 EON-1.12.14-x64.exe was replaced on eon-desktop-v1.12.14 at 11:05Z, two hours
 * after the tag was published, by an upload from the aethongroup user account with a PAT - outside
 * CI, so nothing in the release path saw it. tools/release/publish-release-asset.sh refuses that
 * when a workflow does the publishing; it cannot refuse a bare `gh release upload --clobber`. What
 * is left is noticing: a tag that can name different bytes on two days is not an identity, and
 * every consumer of it - the feed, the download door, a .sha256 file, a person who wrote the hash
 * down - is then describing a file that no longer exists.
 *
 * The record is tools/release/asset-baseline.json: for every asset of every published release, the
 * sha256 GitHub reports for it and the size. GitHub reports the digest, so the daily check compares
 * digests and downloads nothing.
 *
 *   node tools/release/asset-baseline.mjs            # check; exits 1 on any change
 *   node tools/release/asset-baseline.mjs --write    # record the current state (after a release)
 *
 * What counts as a change, on a release that is not a draft:
 *   - an asset whose digest or size differs from the baseline   -> FAIL, the bytes moved
 *   - an asset that was not in the baseline                     -> FAIL, it appeared after publication
 *   - an asset in the baseline that is gone                      -> FAIL, it disappeared
 * A release that is not in the baseline at all is new: it is reported and does not fail, because a
 * release's first sighting is the normal case. Drafts are ignored entirely - a draft's assets are
 * meant to be replaced, which is what drafts are for.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASELINE = path.join(root, 'tools', 'release', 'asset-baseline.json');
const REPO = process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const WRITE = process.argv.includes('--write');
const MAX_PAGES = Number(process.env.ASSET_BASELINE_PAGES || 20);

const api = async (url) => {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json' }
  });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
};

const releases = [];
for (let page = 1; page <= MAX_PAGES; page++) {
  const batch = await api(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`);
  releases.push(...batch);
  if (batch.length < 100) break;
  /* A cap that stops on a full page is a baseline built from part of the releases, and it reads as
     complete: the same shape that made the feed rows on 9 Dec say "all N releases classify" while one
     sat unread. The newest 30 releases in this repo are drafts from other lanes, so the page count only
     grows. Hitting the cap is an error, not a quiet truncation. */
  if (page === MAX_PAGES) {
    throw new Error(`the release listing hit the ${MAX_PAGES}-page cap with a full page, so this baseline would be built from part of the releases (raise ASSET_BASELINE_PAGES)`);
  }
}

const live = {};
for (const rel of releases) {
  if (rel.draft) continue;
  const assets = {};
  for (const a of rel.assets) {
    /* The digest is what GitHub computed over the bytes it stores; a missing digest is a fact worth
       naming rather than a reason to skip the asset. */
    assets[a.name] = {
      sha256: (a.digest || '').replace(/^sha256:/, '') || null,
      size: a.size,
      created: a.created_at
    };
  }
  live[rel.tag_name] = { published: rel.published_at, assets };
}

if (WRITE) {
  const ordered = Object.fromEntries(Object.entries(live).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(BASELINE, JSON.stringify(ordered, null, 2) + '\n');
  const n = Object.values(ordered).reduce((k, r) => k + Object.keys(r.assets).length, 0);
  console.log(`asset baseline written: ${Object.keys(ordered).length} published release(s), ${n} asset(s) -> ${path.relative(root, BASELINE)}`);
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.log(`FAIL: no baseline at ${path.relative(root, BASELINE)} - run this with --write once, on a day the releases are known good`);
  process.exit(1);
}
const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
let bad = 0;
const fail = (m) => { console.log('FAIL ' + m); bad++; };
let checked = 0;
const newTags = [];

for (const [tag, now] of Object.entries(live)) {
  const was = base[tag];
  if (!was) { newTags.push(tag); continue; }
  for (const [name, a] of Object.entries(now.assets)) {
    checked++;
    const b = was.assets[name];
    if (!b) {
      fail(`${tag} ${name} appeared on a published release after it was recorded (size ${a.size}, sha256 ${a.sha256 || 'not reported'}, created ${a.created}) - a published release's assets are immutable; a new file is a new version and a new tag`);
      continue;
    }
    if (b.sha256 && a.sha256 && b.sha256 !== a.sha256) {
      fail(`${tag} ${name} bytes changed under the same tag: recorded ${b.sha256} (${b.size} bytes), now ${a.sha256} (${a.size} bytes)`);
    } else if (b.size !== a.size) {
      fail(`${tag} ${name} size changed under the same tag: recorded ${b.size}, now ${a.size}`);
    } else if (!b.sha256 || !a.sha256) {
      fail(`${tag} ${name} has no sha256 to compare (recorded ${b.sha256}, now ${a.sha256}) - GitHub did not report a digest for it, so this asset cannot be proved unchanged`);
    }
  }
  for (const name of Object.keys(was.assets)) {
    if (!now.assets[name]) fail(`${tag} ${name} was recorded and is no longer on the release - an asset that disappears from a published release is the same defect as one that changes`);
  }
}

if (newTags.length) {
  console.log(`note: ${newTags.length} published release(s) are newer than the baseline (${newTags.slice(0, 6).join(', ')}${newTags.length > 6 ? ', ...' : ''}) - run with --write to record them; not a failure`);
}
const missing = Object.keys(base).filter((t) => !live[t]);
if (missing.length) console.log(`note: ${missing.length} recorded release(s) are not in the API listing any more (${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ', ...' : ''})`);

if (bad) {
  console.log(`FAIL: ${bad} published asset(s) no longer match the baseline; ${checked} asset(s) compared against ${Object.keys(base).length} recorded release(s)`);
  process.exit(1);
}
console.log(`OK: ${checked} asset(s) on ${Object.keys(base).length} published release(s) still hash to what was recorded; no bytes moved under a tag that did not`);
