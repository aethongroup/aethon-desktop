#!/usr/bin/env node
/* Every product's platforms against each other, so a lane that ships one platform and leaves the others
 * behind is a red rather than something a person notices months later.
 *
 * Measured 2026-12-22: Al-Hayat Room cut 1.5.71 through 1.5.73 on Android while the desktop stayed on
 * 1.5.70, and nothing anywhere said so - the feed carried both numbers side by side and neither was
 * wrong on its own. A version that reaches one platform has to reach the others or be recorded as a
 * deliberate split, and silence is not a decision.
 *
 * The record is tools/release/platform-coverage.json: "same" means the platforms must agree, "split"
 * carries its reason. Same shape as unlisted-products.json - an exception is written down, not inferred.
 */
import fs from 'node:fs';

const FEED = process.env.FEED_URL || 'https://datum-dl.pages.dev/versions.json';
const spec = JSON.parse(fs.readFileSync('tools/release/platform-coverage.json', 'utf8'));

let feed;
try {
  const r = await fetch(FEED, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  feed = await r.json();
} catch (e) {
  console.error(`COULD-NOT-RUN: the feed at ${FEED} could not be read (${e.message}), so no product's platforms were compared`);
  process.exit(3);
}
const products = feed.products || {};
if (!Object.keys(products).length) {
  console.error(`COULD-NOT-RUN: the feed at ${FEED} carries no products, so there was nothing to compare`);
  process.exit(3);
}

const fails = [];
const seen = new Set();
for (const [name, rule] of Object.entries(spec.products)) {
  if (name.startsWith('_')) continue;
  const p = products[name];
  if (!p) { fails.push(`${name}: declared here and absent from the feed`); continue; }
  seen.add(name);
  const pl = p.platforms || {};
  /* linux-deb is a derived package of linux, so it is held to linux's number rather than counted as a
   * platform of its own; the web surface deploys on its own cadence and its number is the page's, not the
   * package's, so it is compared to itself. Both were found by this check's first run, which named them
   * as disagreements before the record said what they were. */
  const read = Object.entries(pl)
    .filter(([k, v]) => v && v.version && k !== 'web' && k !== 'linux-deb')
    .map(([k, v]) => [k, v.version]);
  const deb = pl['linux-deb'] && pl['linux-deb'].version;
  if (deb && pl.linux && pl.linux.version && deb !== pl.linux.version) {
    fails.push(`${name}: linux-deb ${deb} and linux ${pl.linux.version} disagree, and the deb is built from linux`);
  }
  if (!read.length) {
    /* An empty platform list is a designed state only when the feed itself says why - CORTEX-style
     * withheld entries carry `unavailable` with a code and a reason. Silence is still a failure. */
    const why = p.unavailable && Object.values(p.unavailable);
    if (rule.mode === 'withheld' && why && why.length && why.every(u => u && u.reason)) {
      console.log(`${name}: withheld by design - ${why[0].code}: ${why[0].reason}`);
      continue;
    }
    fails.push(`${name}: the feed carries no platform with a version and says nothing about why`);
    continue;
  }
  if (rule.mode === 'split') {
    const declared = rule.platforms;
    const extra = declared ? read.map(([k]) => k).filter(k => !declared.includes(k)) : [];
    if (extra.length) fails.push(`${name}: declared split without ${declared.join('/')}, and the feed now ships ${extra.join(', ')} - the record is out of date`);
    continue;
  }
  const versions = [...new Set(read.map(([, v]) => v))];
  if (versions.length > 1) {
    fails.push(`${name}: declared the same across platforms and they disagree - ${read.map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
}
for (const name of Object.keys(products)) {
  if (!spec.products[name] && !name.startsWith('_')) fails.push(`${name}: in the feed and not declared in platform-coverage.json, so nothing compares its platforms`);
}

for (const f of fails) console.error(`FAIL [coverage]: ${f}`);
if (fails.length) { console.error(`FAIL [coverage]: ${fails.length} product(s) where a platform fell behind or the record is out of date`); process.exit(1); }
console.log(`coverage: ${seen.size} product(s) compared across their platforms, and every split in the record still matches what the feed ships`);
