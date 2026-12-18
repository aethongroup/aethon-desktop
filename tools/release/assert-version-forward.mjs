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
 *   exit 0 the tag is newer than, or equal to, the newest published release of its product
 *   exit 1 the tag is OLDER - name it and stop
 *   exit 2 could not measure (the release list could not be read)
 *
 * The product is the tag with its version stripped: cortex-desktop-v5.87.3 -> cortex-desktop. The comparison
 * is numeric per component, so 5.87.10 is newer than 5.87.9 rather than older as a string sort would have it.
 */
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const tag = args.find((a) => !a.startsWith('--'));
const repoIdx = args.indexOf('--repo');
const repo = repoIdx >= 0 ? args[repoIdx + 1] : 'aethongroup/aethon-desktop';
if (!tag) {
  console.error('usage: assert-version-forward.mjs <tag> [--repo OWNER/NAME]');
  process.exit(2);
}

const m = tag.match(/^(.*?)-v?(\d+(?:\.\d+)*)(?:-.*)?$/);
if (!m) {
  console.error('COULD-NOT-MEASURE: ' + tag + ' carries no version this check can read, so it cannot say whether publishing it moves the product backwards.');
  process.exit(2);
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
  list = JSON.parse(execFileSync('gh', ['release', 'list', '--repo', repo, '--limit', '300',
    '--json', 'tagName,isDraft,publishedAt'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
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
