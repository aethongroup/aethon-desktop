#!/usr/bin/env node
/*
 * The door URL for a published release asset.
 *
 * WHY. Every install claim this fleet makes is about a file a person downloads, and a person does not download
 * from api.github.com or from a release page: the repositories are private, so the link on the site is the
 * Worker's /gh/ door - https://datum-dl.pages.dev/gh/<owner>/<repo>/<tag>/<file> - and that door is what an
 * installed app and a browser both fetch. A proof that pulls the asset with gh or with a token proves the
 * release, not the download: it can pass while the door answers 404 or serves older bytes.
 *
 * So the proofs download from the door, and this turns the release URL the plan already holds into the door
 * URL. It refuses anything it cannot read rather than guessing a path: a wrong door URL 404s, and a 404 that
 * was invented by the proof reads exactly like a door that is down.
 *
 * usage:
 *   door-url.mjs --asset-url https://github.com/o/r/releases/download/<tag>/<file>
 *   door-url.mjs --repo o/r --tag <tag> --asset <file>
 *   door-url.mjs --self-test
 */
const DOOR = 'https://datum-dl.pages.dev/gh/';

export function doorFromAssetUrl(url) {
  const clean = String(url || '').split('?')[0].split('#')[0];
  const m = clean.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/download\/([^/]+)\/(.+)$/);
  if (!m) return { error: `not a release asset URL: ${url}` };
  const [, owner, repo, tag, file] = m;
  return { door: `${DOOR}${owner}/${repo}/${encodeURIComponent(tag)}/${file}`, owner, repo, tag, file };
}

function selfTest() {
  let bad = 0;
  const ok = (cond, why) => { if (!cond) { bad++; console.log(`FAIL: ${why}`); } else console.log(`ok   ${why}`); };

  const a = doorFromAssetUrl('https://github.com/aethongroup/aethon-desktop/releases/download/lucid-desktop-v1.10.184/LUCID.Setup.1.10.184.exe');
  ok(a.door === 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/lucid-desktop-v1.10.184/LUCID.Setup.1.10.184.exe',
     'a release asset URL becomes the door path for the same repo, tag and file');

  const q = doorFromAssetUrl('https://github.com/o/r/releases/download/t-1.0.0/f.exe?token=abc');
  ok(q.door === 'https://datum-dl.pages.dev/gh/o/r/t-1.0.0/f.exe', 'a query string is dropped rather than carried into the door');

  const api = doorFromAssetUrl('https://api.github.com/repos/o/r/releases/assets/12345');
  ok(!!api.error, 'an api asset URL is refused: it names no tag and no file, so a door URL built from it would 404');

  const page = doorFromAssetUrl('https://github.com/o/r/releases/tag/t-1.0.0');
  ok(!!page.error, 'a release page is refused: it is not the asset');

  const nested = doorFromAssetUrl('https://github.com/aethongroup/majlis-desktop/releases/download/v1.1.1/Majlis-Setup-1.1.1.exe');
  ok(nested.door === 'https://datum-dl.pages.dev/gh/aethongroup/majlis-desktop/v1.1.1/Majlis-Setup-1.1.1.exe',
     'a product that publishes from another repository keeps that repository in the door path');

  if (bad) { console.log(`\n${bad} self-test case(s) failed`); process.exit(1); }
  console.log('\nself-test: every case passed');
}

const argv = process.argv.slice(2);
if (argv.includes('--self-test')) { selfTest(); process.exit(0); }

const arg = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : ''; };
const assetUrl = arg('asset-url');
const repo = arg('repo'), tag = arg('tag'), asset = arg('asset');

let out;
if (assetUrl) out = doorFromAssetUrl(assetUrl);
else if (repo && tag && asset) {
  const [owner, name] = repo.split('/');
  if (!owner || !name) out = { error: `--repo needs owner/name, not '${repo}'` };
  else out = { door: `${DOOR}${owner}/${name}/${encodeURIComponent(tag)}/${asset}` };
} else out = { error: 'nothing to resolve: pass --asset-url, or --repo, --tag and --asset' };

if (out.error) {
  console.error(`COULD-NOT-RUN: ${out.error}. No door URL was built, so nothing was downloaded and nothing is claimed.`);
  process.exit(3);
}
console.log(out.door);
