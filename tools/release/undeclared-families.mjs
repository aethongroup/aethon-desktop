#!/usr/bin/env node
/* Which release families exist and are not declared, and which are declared and do not exist.
 *
 * Measured 2026-12-28: MAKTAB 1.0.1 was published at 11:33:28Z. The generation that finished at ~11:59Z listed
 * maktab-library/windows, linux, linux-deb, mac and mac-intel and never asked about android - because
 * tools/release/products.json's release_platforms carried maktab-library-desktop and no maktab-android family.
 * A family that is not declared there is a platform the generator never asks about, so a published APK left the
 * page saying the product had no Android package, and nothing anywhere said "I did not ask".
 *
 * This is that sentence. It compares the tag families in the release list against the families declared in
 * release_platforms and prints, once per run:
 *   - every family that has releases and is not declared (a warning: a new family is a legitimate thing to add,
 *     and the line is what turns the next one into a two-minute fix);
 *   - every declared family with no release in the list (one line each).
 * Neither is a failure. A run that cannot read its inputs is exit 3, because an inability to look is not a clean
 * bill of health.
 *
 * Usage:
 *   node tools/release/undeclared-families.mjs --tags-file /tmp/tags.json
 *   node tools/release/undeclared-families.mjs --repo aethongroup/aethon-desktop      (uses GH_TOKEN)
 *   node tools/release/undeclared-families.mjs --self-test
 *
 * --tags-file takes a JSON array of tag names, or of objects with .tag_name (the shape the releases API returns).
 * Exit: 0 compared (warnings may have printed), 2 usage, 3 an input could not be read.
 */
import fs from 'node:fs';
import process from 'node:process';

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

export function familyOf(tag) {
  const i = tag.indexOf('-v');
  return i > 0 ? tag.slice(0, i) : null;
}

export function compare(families, declared) {
  const seen = new Set(families);
  const dec = new Set(declared);
  const undeclared = [...seen].filter((f) => !dec.has(f)).sort();
  const unreleased = [...dec].filter((f) => !seen.has(f)).sort();
  return { undeclared, unreleased };
}

const FIXTURE = {
  tags: ['alhayat-room-android-v1.5.329', 'maktab-android-v1.0.1', 'maktab-library-desktop-v1.0.1', 'prism-v1.0.158', 'nonsense'],
  declared: ['alhayat-room-android', 'maktab-library-desktop', 'prism', 'stash-android'],
};

function selfTest() {
  const { undeclared, unreleased } = compare(FIXTURE.tags.map(familyOf).filter(Boolean), FIXTURE.declared);
  let bad = 0;
  const expectUndeclared = ['maktab-android'];
  const expectUnreleased = ['stash-android'];
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  if (same(undeclared, expectUndeclared)) console.log(`ok   undeclared: ${undeclared.join(', ')}`);
  else { console.log(`FAIL undeclared was ${JSON.stringify(undeclared)}, wanted ${JSON.stringify(expectUndeclared)}`); bad += 1; }
  if (same(unreleased, expectUnreleased)) console.log(`ok   declared with no release: ${unreleased.join(', ')}`);
  else { console.log(`FAIL unreleased was ${JSON.stringify(unreleased)}, wanted ${JSON.stringify(expectUnreleased)}`); bad += 1; }
  if (familyOf('nonsense') === null) console.log('ok   a tag with no -v in it yields no family rather than a guess');
  else { console.log('FAIL a tag with no -v produced a family'); bad += 1; }
  if (familyOf('prism-v1.0.158') === 'prism') console.log('ok   a family that is the whole product name still reads');
  else { console.log('FAIL prism-v1.0.158 did not read as prism'); bad += 1; }
  if (bad) { console.log(`self-test: FAILED on ${bad} case(s)`); return 1; }
  console.log('self-test: all cases behaved - an undeclared family is named, a declared family with no release is named, and a tag without -v is not guessed');
  return 0;
}

async function loadTags() {
  const file = arg('tags-file', '');
  if (file) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(raw)) throw new Error(`${file} is not a JSON array`);
    return raw.map((r) => (typeof r === 'string' ? r : r.tag_name)).filter(Boolean);
  }
  const repo = arg('repo', '');
  if (!repo) throw new Error('no --tags-file and no --repo, so there is no release list to compare');
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
  const out = [];
  for (let page = 1; page <= 10; page += 1) {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`the releases API answered HTTP ${res.status}`);
    const body = await res.json();
    if (!Array.isArray(body) || !body.length) break;
    /* ONLY PUBLISHED RELEASES. A draft tag is not a family yet - lucid-desktop-mac-v1.10.49 has been a draft
     * since long before today and warning about it every generation is the crying-wolf this check was told not
     * to do. A draft that publishes will warn on the run after it publishes, which is soon enough. */
    out.push(...body.filter((r) => r.draft !== true).map((r) => r.tag_name).filter(Boolean));
    if (body.length < 100) break;
  }
  return out;
}

if (process.argv.includes('--self-test')) process.exit(selfTest());

let tags;
try {
  tags = await loadTags();
} catch (e) {
  console.error(`COULD-NOT-RUN: ${e.message}, so nothing is claimed about which families are declared`);
  process.exit(3);
}
let products;
try {
  products = JSON.parse(fs.readFileSync('tools/release/products.json', 'utf8'));
} catch (e) {
  console.error(`COULD-NOT-RUN: tools/release/products.json could not be read (${e.message})`);
  process.exit(3);
}
const declared = Object.keys(products.release_platforms || {}).filter((k) => !k.startsWith('_'));
const families = tags.map(familyOf).filter(Boolean);
const { undeclared, unreleased } = compare(families, declared);
console.log(`families: ${new Set(families).size} with releases, ${declared.length} declared in release_platforms`);
/* A platform-shaped family is the one that matters: <product>-android, -desktop, -mac, -web, -android-store. The
 * rest (…-payload, …-web, …-audio-extra-…) are artifacts a release carries, not platforms a feed asks about, so
 * they are counted in one line rather than fifteen warnings that train a reader to skip the block. */
const PLATFORM_SUFFIX = /-(android-store|android|desktop|mac)$/;
/* A -web FAMILY IS NOT A PLATFORM FAMILY, AND SAYING IT IS MADE THIS WARN FOUR TIMES OUT OF FOUR ON ITS FIRST
 * RUN. eon-web, ident-web and lucid-web all exist as tag families (5, 14 and 67 published releases) and the
 * feed already serves eon, ident and lucid on the web platform - that row comes from the site deploy, not from a
 * release family, so release_platforms was never the place for it. They are counted here instead of warned. */
const webFamilies = undeclared.filter((f) => /-web$/.test(f));
const platformish = undeclared.filter((f) => PLATFORM_SUFFIX.test(f));
const others = undeclared.filter((f) => !PLATFORM_SUFFIX.test(f) && !/-web$/.test(f));
for (const f of platformish) console.log(`::warning title=Undeclared release family::${f} has releases and is not declared in tools/release/products.json release_platforms, so no generation asks the feed about it. A published package in this family leaves the page saying the product has nothing for that platform.`);
if (platformish.length) console.log(`undeclared platform families (${platformish.length}): ${platformish.join(', ')}`);
else console.log('undeclared platform families: none - every platform family with releases is declared');
if (webFamilies.length) console.log(`undeclared web families (${webFamilies.length}, served by the site deploy rather than a release family - not a gap): ${webFamilies.join(', ')}`);
if (others.length) console.log(`undeclared non-platform families (${others.length}, artifacts rather than platforms): ${others.join(', ')}`);
if (unreleased.length) console.log(`declared with no release (${unreleased.length}): ${unreleased.join(', ')}`);
else console.log('declared with no release: none');
process.exit(0);
