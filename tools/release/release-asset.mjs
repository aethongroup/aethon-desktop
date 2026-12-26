#!/usr/bin/env node
/* One release's APK asset, read out of a releases JSON file instead of out of gh.
 *
 * The two behind scripts (apk-behind-fleet.sh, desk-behind-fleet.sh) each needed a GitHub token to run at all,
 * so neither could be run by a lane whose sandbox has no gh - and a check that only runs in one place stops
 * running the day that place changes. tools/release/release-body-commit.mjs already takes its inputs as files
 * (--releases, --tags); this is the same two inputs for the asset lookup, so the whole check can run from
 * public data.
 *
 * usage:
 *   node tools/release/release-asset.mjs --releases <api json> --tag <tag> [--json]
 *   node tools/release/release-asset.mjs --releases <api json> --tag <tag> --assets
 *
 * prints, on one line, tab-separated: <browser_download_url>\t<asset id>
 *   - either field may be empty. A draft release has an asset id and no browser URL; a release with no .apk
 *     asset has neither. Both are answers, not failures, so both exit 0 with the empty field.
 *   - a tag that is not in the file prints an empty pair and exits 0: "this file does not hold that release"
 *     is a fact about the file the caller passed, and the caller decides what that means.
 *   - --assets prints one "<name>\t<url>" line per asset of that release instead, which is what the desktop
 *     check needs: it reads every build-identity document a release publishes, not only the APK.
 *
 * exit: 0 answered (possibly empty), 2 usage, 3 the file could not be read.
 */
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (name) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : '';
};
const asJson = argv.includes('--json');
const listAssets = argv.includes('--assets');

const file = arg('releases');
const tag = arg('tag');
if (!file || !tag) {
  console.error('usage: release-asset.mjs --releases <api json> --tag <tag> [--json]');
  process.exit(2);
}

let releases;
try {
  releases = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.log(`COULD-NOT-RUN: --releases ${file} could not be read as JSON (${e.message}), so no asset was looked up`);
  process.exit(3);
}
if (!Array.isArray(releases)) {
  console.log(`COULD-NOT-RUN: --releases ${file} is not a JSON array of releases, so no asset was looked up`);
  process.exit(3);
}

const rel = releases.find((r) => r && r.tag_name === tag) || null;
const asset = rel
  ? (rel.assets || []).find((a) => String(a && a.name || '').endsWith('.apk')) || null
  : null;

if (listAssets) {
  // EVERY ASSET, NAME AND URL. A draft's URL is empty here for the same reason as above.
  for (const a of (rel ? rel.assets || [] : [])) {
    console.log(`${a && a.name ? a.name : ''}\t${a && a.browser_download_url ? a.browser_download_url : ''}`);
  }
  process.exit(0);
}

if (asJson) {
  console.log(JSON.stringify({
    tag,
    found: !!rel,
    draft: rel ? !!rel.draft : null,
    asset_id: asset ? asset.id : null,
    url: asset ? asset.browser_download_url || null : null,
  }));
} else {
  console.log(`${asset ? asset.browser_download_url || '' : ''}\t${asset ? asset.id || '' : ''}`);
}
process.exit(0);
