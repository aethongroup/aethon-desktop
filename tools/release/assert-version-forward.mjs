#!/usr/bin/env node
/* A publish may not move a product backwards.
 *
 * Why this exists: on 2026-12-18 cortex-desktop v5.87.3 was published at 14:41Z, four days after v5.87.4 had
 * been published at 06:38Z on 15 December. Nothing refused it. The release went public, the family's publish
 * order became 5.87.4 then 5.87.3, and the downloads gate refused the deploy that followed - so a live feed
 * stalled for a product that had done nothing wrong. The person who published it was following an instruction
 * that said "publish the draft", and no check anywhere asked whether the draft was newer than what was out.
 *
 * A version is a position in time. Publishing an older one does not move a product forward, it tells everyone
 * who reads the feed that the product went backwards, and every consumer that compares numbers has to decide
 * what to do about a sequence that cannot happen.
 *
 * Usage: node tools/release/assert-version-forward.mjs <tag> [--repo OWNER/NAME]
 *        [--zip PATH] [--sibling-zip PATH]
 *   exit 0 the tag is newer than, or equal to, the newest published release of its product
 *   exit 1 the tag is OLDER - name it and stop
 *   exit 2 could not measure (the release list could not be read, or a build's version.json is missing)
 *
 * A BUILD ID IS NOT A VERSION. Every web family here tags by build - prism-web-vf26f658, and a hex build
 * has no number to compare - so on 2026-12-18 prism-web-vf26f658 was refused as could-not-measure and stayed
 * a draft with its zip answering 404 while the site served the same build. The property is still measurable:
 * a web build states its own version in the version.json it ships, which is the number the site and the feed
 * compare. So a tag whose suffix is not a version is judged on the version inside the artifact being
 * published against the version inside the newest published sibling - the same question, asked of the field
 * that answers it. Nothing is loosened: a missing or unreadable version.json is could-not-measure, never a
 * pass, and a tag that does carry a version keeps the tag path it has always had.
 *
 * The product is the tag with its version stripped: cortex-desktop-v5.87.3 -> cortex-desktop. The comparison
 * is numeric per component, so 5.87.10 is newer than 5.87.9 rather than older as a string sort would have it.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const tag = args.find((a) => !a.startsWith('--'));
const repoIdx = args.indexOf('--repo');
const repo = repoIdx >= 0 ? args[repoIdx + 1] : 'aethongroup/aethon-desktop';
if (!tag) {
  console.error('usage: assert-version-forward.mjs <tag> [--repo OWNER/NAME]');
  process.exit(2);
}

const m = tag.match(/^(.*?)-v?(\d+(?:\.\d+)*)(?:-.*)?$/);
const zipIdx = args.indexOf('--zip');
const siblingZipIdx = args.indexOf('--sibling-zip');
const localZip = zipIdx >= 0 ? args[zipIdx + 1] : '';
const localSiblingZip = siblingZipIdx >= 0 ? args[siblingZipIdx + 1] : '';

/* The version inside a build, read from the artifact rather than from its name. The zip is the thing that
   ships; version.json inside it is what the product will say it is once installed, and it is what the site
   and the feed compare. A file that cannot be read is could-not-measure with the reason, never a pass. */
// THE LIST WAS CAPPED AND THE CAP WAS SILENT. `gh release list --limit 300` on 2026-12-23 returned only the
// 300 newest releases of aethon-desktop, so nur-desktop-v0.1.12 - published four days earlier, public, ten
// assets - was not in it, and this check told the operator that nur-desktop-v1.0.16 was "the first published
// release of nur-desktop, so there is nothing to move backwards from". The guard whose whole job is "never
// relabel a product downward" had compared against nothing, and said so in a sentence that reads like a fact.
// Every release is read now, page by page, and a read that cannot be made is COULD-NOT-MEASURE rather than an
// empty list that the rest of this file is free to read as "there is nothing there".
function readReleases() {
  let out = '';
  try {
    out = execFileSync('gh', ['api', '--paginate', 'repos/' + repo + '/releases?per_page=100',
      '--jq', '.[] | {tagName: .tag_name, isDraft: .draft, publishedAt: .published_at}'],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' could not be read (' + String(e.message || e).split('\n')[0] + '), so this check did not run.');
    process.exit(2);
  }
  /* ONE ROW PER LINE, OR A PAGE THAT IS AN ARRAY. `gh api --paginate --jq '.[] | {...}'` prints one object per
     line, and that is what this reads - but a gh that printed a page as an array instead put an array in
     `rows`, `r.tagName` came back undefined, and the guard died with a TypeError inside a check whose whole
     job is to refuse rather than crash. A reader that can only read one shape is a reader that reports the
     wrong thing on the day the shape moves, so both are flattened here. Measured 2026-12-23: the publish
     gate's own self-test answered this call with a bare number and every case failed the same way. */
  const rows = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (e) {
      console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' came back as something that is not JSON (' +
        String(e.message || e).split('\n')[0] + '), so this check did not run.');
      process.exit(2);
    }
    if (Array.isArray(parsed)) rows.push(...parsed);
    else if (parsed && typeof parsed === 'object') rows.push(parsed);
    else {
      console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' came back as ' + JSON.stringify(parsed) +
        ', which is not a release, so this check did not run.');
      process.exit(2);
    }
  }
  if (rows.some((r) => !r || typeof r.tagName !== 'string')) {
    console.error('COULD-NOT-MEASURE: a row of the release list for ' + repo + ' carries no tagName, so the list was not read as releases and this check did not run.');
    process.exit(2);
  }
  if (!rows.length) {
    console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' came back empty, so this check did not run.');
    process.exit(2);
  }
  return rows;
}

function versionInZip(file, what) {
  let json = '';
  try {
    json = execFileSync('unzip', ['-p', file, 'version.json'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  } catch (e) {
    console.error('COULD-NOT-MEASURE: ' + what + ' (' + file + ') carries no readable version.json, so this check cannot say whether publishing it moves the product backwards.');
    process.exit(2);
  }
  let v = '';
  try { v = String(JSON.parse(json).version || '').trim(); } catch (e) { v = ''; }
  if (!/^\d+(\.\d+)*$/.test(v)) {
    console.error('COULD-NOT-MEASURE: ' + what + "'s version.json says " + JSON.stringify(v || json.slice(0, 80)) + ', which is not a version this check can compare.');
    process.exit(2);
  }
  return v;
}

function downloadZip(tagName, into) {
  const dir = into || fs.mkdtempSync(path.join(os.tmpdir(), 'vf-'));
  try {
    execFileSync('gh', ['release', 'download', tagName, '--repo', repo, '--pattern', '*.zip', '--dir', dir, '--clobber'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    console.error('COULD-NOT-MEASURE: ' + tagName + "'s zip could not be downloaded (" + String(e.message || e).split('\n')[0] + '), so its version.json was never read.');
    process.exit(2);
  }
  const zip = fs.readdirSync(dir).filter((f) => /\.zip$/i.test(f))[0];
  if (!zip) {
    console.error('COULD-NOT-MEASURE: ' + tagName + ' carries no zip, so its version.json was never read.');
    process.exit(2);
  }
  return path.join(dir, zip);
}

if (!m) {
  /* A build id: measure the artifact instead of the name. */
  const bm = tag.match(/^(.*?)-v([0-9A-Za-z][0-9A-Za-z._-]*)$/);
  if (!bm) {
    console.error('COULD-NOT-MEASURE: ' + tag + ' carries neither a version nor a build id this check can read, so it cannot say whether publishing it moves the product backwards.');
    process.exit(2);
  }
  const bProduct = bm[1];
  const mine = versionInZip(localZip || downloadZip(tag), tag);
  if (localSiblingZip) {
    const theirs = versionInZip(localSiblingZip, 'the newest published sibling');
    const c2 = cmp(mine, theirs);
    if (c2 < 0) {
      console.error('FAIL: ' + tag + "'s version.json says " + mine + ', and ' + bProduct + ' already publishes ' + theirs + '. Publishing this would move the product backwards.');
      process.exit(1);
    }
    console.log('version-forward: ' + tag + ' (version.json ' + mine + ') is at or above ' + bProduct + "'s newest published release (" + theirs + ')');
    process.exit(0);
  }
  let blist;
  try {
    blist = readReleases();
  } catch (e) {
    console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' could not be read (' + String(e.message || e).split('\n')[0] + '), so this check did not run.');
    process.exit(2);
  }
  const published = blist
    .filter((r) => !r.isDraft && r.tagName !== tag && r.tagName.startsWith(bProduct + '-v'))
    .sort((a, b) => String(a.publishedAt).localeCompare(String(b.publishedAt)));
  if (!published.length) {
    console.log('version-forward: ' + tag + ' is the first published release of ' + bProduct + ', so there is nothing to move backwards from');
    process.exit(0);
  }
  const sib = published[published.length - 1];
  const theirs = versionInZip(downloadZip(sib.tagName), sib.tagName);
  const c2 = cmp(mine, theirs);
  if (c2 < 0) {
    console.error('FAIL: ' + tag + "'s version.json says " + mine + ', and ' + bProduct + ' already publishes ' + theirs + ' (' + sib.tagName + ', ' + sib.publishedAt + '). Publishing this would move the product backwards.');
    process.exit(1);
  }
  console.log('version-forward: ' + tag + ' (version.json ' + mine + ') is at or above ' + bProduct + "'s newest published release, " + sib.tagName + ' (version.json ' + theirs + ')');
  process.exit(0);
}
const product = m[1];
const version = m[2];

function cmp(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

let list;
try {
  list = readReleases();
} catch (e) {
  console.error('COULD-NOT-MEASURE: the release list for ' + repo + ' could not be read (' + String(e.message || e).split('\n')[0] + '), so this check did not run.');
  process.exit(2);
}

const siblings = [];
for (const r of list) {
  if (r.isDraft || r.tagName === tag) continue;
  const mm = r.tagName.match(/^(.*?)-v?(\d+(?:\.\d+)*)(?:-.*)?$/);
  if (!mm || mm[1] !== product) continue;
  siblings.push({ tag: r.tagName, version: mm[2], at: r.publishedAt });
}
if (!siblings.length) {
  console.log('version-forward: ' + tag + ' is the first published release of ' + product + ', so there is nothing to move backwards from');
  process.exit(0);
}
siblings.sort((a, b) => cmp(a.version, b.version));
const newest = siblings[siblings.length - 1];
const c = cmp(version, newest.version);
if (c < 0) {
  console.error('FAIL: ' + tag + ' is version ' + version + ', and ' + product + ' already has ' + newest.tag +
    ' published (' + newest.version + ', ' + newest.at + '). Publishing this would move the product backwards.');
  console.error('      Publish a version above ' + newest.version + ' instead. Do not delete the older release to make');
  console.error('      the numbers look ordered - a published release is a fact, and this check exists so the next one is not.');
  process.exit(1);
}
console.log('version-forward: ' + tag + ' (' + version + ') is at or above ' + product + "'s newest published release, " + newest.tag);
