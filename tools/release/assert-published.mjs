#!/usr/bin/env node
/* assert-published.mjs - a release a route points at must be public, and its bytes must answer.
 *
 * Why: a tag existing is not a release being published. Two different shapes of "the artifact is
 * there but nobody can get it" have shipped in one night - a stale draft that a route pointed at
 * (REDLINE), and a draft left behind by an older workflow while the live route quietly resolved to
 * a different tag (FORGE desktop v1.0.7, superseded by v1.0.16). Both look healthy from inside the
 * repo: the tag is there, the assets are there, the build log is green.
 *
 * So after every publish step: the release must not be a draft, it must have a published_at, every
 * asset must answer with bytes from outside, and every asset must carry its .sha256 sibling.
 *
 * Usage
 *   node tools/release/assert-published.mjs --tag forge-desktop-v1.0.16 \
 *        [--repo aethongroup/aethon-desktop] [--route https://.../latest/forge/windows] [--require name,...]
 *
 * Reads GITHUB_TOKEN or GH_TOKEN for the API call when it is set. The asset check is deliberately
 * made WITHOUT the token when one is present is impossible in one process, so it is made with the
 * token and then, for the routes, without: a route is what a visitor hits.
 */
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const all = (n) => argv.reduce((acc, v, i) => (v === '--' + n ? acc.concat(argv[i + 1]) : acc), []);
const tag = arg('tag');
const repo = arg('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const routes = all('route');
const requireList = (arg('require', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!tag) { console.log('usage: assert-published.mjs --tag <tag> [--repo o/n] [--route url]... [--require a,b]'); process.exit(2); }

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const api = (path, withToken) => {
  const args = ['-sS', '-H', 'Accept: application/vnd.github+json'];
  if (withToken && token) args.push('-H', 'Authorization: Bearer ' + token);
  args.push('https://api.github.com' + path);
  return execFileSync('curl', args, { encoding: 'utf8' });
};
// A ranged GET, not a HEAD: some hosts answer HEAD with a 200 and no body, and the question here is
// whether bytes come back. One byte is enough to prove the route is live.
const probe = (url, withToken) => {
  const args = ['-sS', '-L', '-r', '0-0', '-o', '/dev/null', '-w', '%{http_code} %{size_download}'];
  if (withToken && token) args.push('-H', 'Authorization: Bearer ' + token);
  args.push(url);
  const out = execFileSync('curl', args, { encoding: 'utf8' }).trim().split(' ');
  return { code: Number(out[0]), bytes: Number(out[1]) };
};

let bad = 0;
const fail = (m) => { console.log('FAIL: ' + m); bad = 1; };
const ok = (m) => console.log('PASS: ' + m);

let rel;
try {
  rel = JSON.parse(api('/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag), true));
} catch (e) {
  console.log('FAIL: no release for tag ' + tag + ' in ' + repo + ' (' + String(e.message).slice(0, 160) + ')');
  process.exit(1);
}
if (rel.message === 'Not Found') { console.log('FAIL: no release for tag ' + tag); process.exit(1); }

if (rel.draft) fail(tag + ' is still a DRAFT: the tag and its assets exist, and nobody outside the repo can download them');
else ok(tag + ' is not a draft');
if (!rel.published_at) fail(tag + ' has no published_at, so a route that sorts by date cannot place it');
else ok('published_at ' + rel.published_at);

let assets = rel.assets || [];
/* A release exists before its assets do. Publishing creates the release and then uploads, so a gate that
   asks once is asking during the upload. Measured 2026-12-16 22:13: prism-web-v626647d was published at
   22:12:48 and this script asked at 22:13:07, found no assets and went red; the zip and its
   SHA256SUMS.txt were attached seconds later and the same tag passes cleanly now. The wait is bounded and
   only applies to a release young enough to still be uploading: an old release with no assets is a
   release with no assets. */
const sleepMs = (ms) => { const sab = new SharedArrayBuffer(4); Atomics.wait(new Int32Array(sab), 0, 0, ms); };
const ageSec = rel.published_at ? Math.round((Date.now() - Date.parse(rel.published_at)) / 1000) : null;
if (!assets.length && ageSec !== null && isFinite(ageSec) && ageSec < 600) {
  console.log(`  the release was published ${ageSec}s ago and carries no assets yet; the upload follows the publish, so asking once is asking during it. Waiting up to 90s.`);
  for (let i = 0; i < 9 && !assets.length; i++) {
    sleepMs(10000);
    try {
      const again = JSON.parse(api('/repos/' + repo + '/releases/tags/' + encodeURIComponent(tag), true));
      assets = again.assets || [];
    } catch { /* the next try re-reads; a read that fails is not a verdict */ }
    if (assets.length) console.log(`  ${assets.length} asset(s) arrived after ${(i + 1) * 10}s`);
  }
}
if (!assets.length) fail(tag + ' has no assets' + (ageSec !== null && ageSec < 600 ? ' after waiting 90s for the upload that follows the publish' : ''));
const names = assets.map((a) => a.name);
for (const want of requireList) {
  if (!names.includes(want)) fail(tag + ' is missing the required asset ' + want);
}

// A checksum file is not a payload: it is the thing that makes the payload checkable, and older
// releases ship it as sha256.txt or SHA256SUMS.txt rather than as <asset>.sha256.
const isSum = (n) => /\.sha256$/i.test(n) || /^(sha-?256sums?|sha256)\.txt$/i.test(n);
const fetchText = (url) => {
  try { return execFileSync('curl', ['-sSL', '--max-time', '25', url], { encoding: 'utf8' }); } catch { return ''; }
};

/* Every payload has to be covered by a digest file that actually names it.
   Counting alone is not enough in either direction: one SHA256SUMS.txt beside three APKs is a correct
   release whose counts disagree, and three APKs beside two digests is an unservable one whose counts
   almost agree. What decides is whether the digest file names the payload - the old check accepted any
   sum file as a sibling for every asset, so a release could pass with one artifact of three covered.
   Measured 2026-12-16 on datum-tv-android-v1.0.2: one APK and no digest at all. */
const payloads = assets.filter((a) => !isSum(a.name));
const sums = assets.filter((a) => isSum(a.name));
const sumText = sums.map((x) => fetchText(x.browser_download_url)).join('\n');
for (const a of payloads) {
  const exact = names.includes(a.name + '.sha256');
  const listed = sumText.includes(a.name);
  if (!exact && !listed) {
    fail(a.name + ' has no digest naming it' + (sums.length
      ? ` (the release carries ${sums.length} digest file(s): ${sums.map((x) => x.name).join(', ')}, and none names this artifact)`
      : ' (the release carries no digest file at all)')
      + ', so its download route would serve a digest nobody can check');
  }
}
if (payloads.length && sums.length) {
  console.log(`  ${payloads.length} artifact(s), ${sums.length} digest file(s); each artifact is checked against the digest files that name it`);
  if (sums.some((x) => x.size > 0) && !sumText.trim()) fail('the digest file(s) could not be read, so whether each artifact is covered by one was not measured - COULD-NOT-MEASURE, not a pass');
}
for (const a of assets) {
  if (a.size < 1) fail(a.name + ' is uploaded with zero bytes');
  // Unauthenticated, because that is what a visitor's browser does.
  let p;
  try { p = probe(a.browser_download_url, false); } catch (e) { fail(a.name + ' could not be fetched at all: ' + String(e.message).slice(0, 120)); continue; }
  if (p.code === 200 || p.code === 206) {
    if (p.bytes < 1) fail(a.name + ' answers ' + p.code + ' with no bytes');
    else ok(a.name + ' answers ' + p.code + ' from outside, ' + a.size + ' bytes');
  } else {
    fail(a.name + ' answers ' + p.code + ' to a visitor: ' + a.browser_download_url);
  }
}

for (const r of routes) {
  let p = null;
  /* Bounded re-read: a route handed to this script is one a publish step has just moved, and the alias
     answers the previous deployment for a while after an upload. Six reads over 30s, then the verdict. */
  for (let i = 0; i < 6; i++) {
    try { p = probe(r, false); } catch (e) { p = { code: 0, bytes: -1, err: String(e.message).slice(0, 120) }; }
    if ((p.code === 200 || p.code === 206 || p.code === 302) && p.bytes >= 0) break;
    if (i === 0) console.log(`  ${r} answered ${p.code || 'nothing'} on the first read; re-reading for up to 30s, because a route a publish step just moved can still be answering the previous deployment`);
    sleepMs(5000);
  }
  if ((p.code === 200 || p.code === 206 || p.code === 302) && p.bytes >= 0) ok('route answers ' + p.code + ': ' + r);
  else fail('route answers ' + (p.code || 'nothing') + ': ' + r + (p.err ? ' (' + p.err + ')' : ''));
}

console.log(bad ? '\nFAILED: the release is not servable as published' : '\nthe release is published and its bytes answer from outside');
process.exit(bad ? 1 : 0);
