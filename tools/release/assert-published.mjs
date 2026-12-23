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
 * asset must answer with bytes from outside, and every payload must be covered by a digest file that
 * names it. Not every file on a release is a payload: a build identity document, a build log or an
 * updater manifest is evidence or a feed document, and is exempt by name (see isEvidence below).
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

/* THE REQUEST SAYS WHICH CHECK MADE IT. Measured 2026-12-23 from the account's own request table: every curl
   here arrived as "curl/8.5.0", a bucket 9,504 requests deep on aethon-dl in half a day, shared with every
   other script and every workflow step that shells out. A UA that names the check is what makes the next
   reading an attribution instead of a guess. */
const UA = 'assert-published/1 (+https://github.com/aethongroup/aethon-desktop)';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const all = (n) => argv.reduce((acc, v, i) => (v === '--' + n ? acc.concat(argv[i + 1]) : acc), []);
const tag = arg('tag');
const repo = arg('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const routes = all('route');
const requireList = (arg('require', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!tag && !argv.includes('--self-test')) { console.log('usage: assert-published.mjs --tag <tag> [--repo o/n] [--route url]... [--require a,b]'); process.exit(2); }

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const api = (path, withToken) => {
  const args = ['-sS', '-A', UA, '-H', 'Accept: application/vnd.github+json'];
  if (withToken && token) args.push('-H', 'Authorization: Bearer ' + token);
  args.push('https://api.github.com' + path);
  return execFileSync('curl', args, { encoding: 'utf8' });
};
// A ranged GET, not a HEAD: some hosts answer HEAD with a 200 and no body, and the question here is
// whether bytes come back. One byte is enough to prove the route is live.
const probe = (url, withToken) => {
  const args = ['-sS', '-A', UA, '-L', '-r', '0-0', '-o', '/dev/null', '-w', '%{http_code} %{size_download}'];
  if (withToken && token) args.push('-H', 'Authorization: Bearer ' + token);
  args.push(url);
  const out = execFileSync('curl', args, { encoding: 'utf8' }).trim().split(' ');
  return { code: Number(out[0]), bytes: Number(out[1]) };
};

let bad = 0;
const fail = (m) => { console.log('FAIL: ' + m); bad = 1; };
const ok = (m) => console.log('PASS: ' + m);

/* What counts as a payload, and what does not.
   A digest file makes a payload checkable. A checksum file is not itself a payload: older releases ship
   it as sha256.txt or SHA256SUMS.txt rather than as <asset>.sha256. And three shapes on a release are
   evidence or a feed document rather than something a person downloads and runs:
     build-identity-<os>.json     the identity document the release is read back from
     *.log, *.build.txt           build diagnostics kept beside the release
     latest.yml / latest-<x>.yml  electron-updater's manifest, which carries the installer's own sha512
   The default stays "a digest is required": a name matching nothing here is a payload until proven
   otherwise, so a new installer type still has to ship its digest.
   Measured 2026-12-18: lucid-desktop-v1.10.73 (three identity documents and a windows probe log) and
   eon-desktop-v1.12.29 (latest.yml and a windows build note) were both failed by the old rule while all
   fourteen and eight of their assets answered 206 from outside and every installer was covered. */
const isSum = (n) => /\.sha256$/i.test(n) || /^(sha-?256sums?|sha256)\.txt$/i.test(n);
const isEvidence = (n) => /^build-identity-[a-z0-9._-]*\.json$/i.test(n)
  || /\.log$/i.test(n) || /\.build\.txt$/i.test(n)
  || /^latest(-[a-z0-9._-]+)?\.ya?ml$/i.test(n);
const digestRequired = (n) => !isSum(n) && !isEvidence(n);
/* A checksum file is not a payload, whatever it is called. The name test above covers the shapes the
   fleet writes today (<asset>.sha256, sha256.txt, SHA256SUMS.txt), and NUR writes its digest as
   Nour.apk.txt - sha256sum's own output, saved under the artifact's name. Measured 2026-12-19: run
   50454108477 failed nur-android-v1.0.14 with "Nour.apk.txt has no digest naming it" while the APK
   beside it was covered, so the release was marked unservable for carrying a checksum. So a .txt whose
   content parses as digest lines is a digest file too, and the caller passes the names it proved. */
const digestGaps = (assets, sumText, contentSums = []) => {
  const isSumAsset = (a) => isSum(a.name) || contentSums.includes(a.name);
  const sums = assets.filter(isSumAsset);
  const payloads = assets.filter((a) => !isSumAsset(a) && !isEvidence(a.name));
  const gaps = [];
  for (const a of payloads) {
    const exact = assets.some((x) => x.name === a.name + '.sha256');
    const listed = sumText.includes(a.name);
    if (!exact && !listed) gaps.push({ name: a.name, sums: sums.map((x) => x.name) });
  }
  return { gaps, payloads, sums };
};

if (argv.includes('--self-test')) {
  /* Fixtures, no network: the rule has to fail on a payload without a digest and pass on evidence
     without one, or it is not a gate but a shape nobody can satisfy. */
  const cases = [];
  const check = (name, assets, sumText, wantGaps, contentSums) => {
    const got = digestGaps(assets, sumText, contentSums).gaps.map((g) => g.name);
    const okCase = JSON.stringify(got) === JSON.stringify(wantGaps);
    console.log((okCase ? 'PASS self-test: ' : 'SELF-TEST FAIL: ') + name
      + (okCase ? '' : ` - gaps ${JSON.stringify(got)}, expected ${JSON.stringify(wantGaps)}`));
    cases.push(okCase);
  };
  const inst = (n) => ({ name: n, size: 1000, browser_download_url: 'https://example.invalid/' + n });
  check('an installer with no digest fails',
    [inst('LUCID-1.10.73.AppImage')], '', ['LUCID-1.10.73.AppImage']);
  check('an installer with its own .sha256 sibling passes',
    [inst('LUCID-1.10.73.AppImage'), inst('LUCID-1.10.73.AppImage.sha256')], 'abc  LUCID-1.10.73.AppImage', []);
  check('an installer named inside SHA256SUMS.txt passes',
    [inst('LUCID-1.10.73.AppImage'), inst('SHA256SUMS.txt')], 'abc  LUCID-1.10.73.AppImage', []);
  check('an installer a digest file does not name still fails',
    [inst('LUCID-1.10.73.AppImage'), inst('LUCID.Setup.1.10.73.exe.sha256')], 'abc  LUCID.Setup.1.10.73.exe',
    ['LUCID-1.10.73.AppImage']);
  check('a build identity document needs no digest',
    [inst('build-identity-linux.json'), inst('build-identity-mac.json')], '', []);
  check('a windows probe log needs no digest',
    [inst('LUCID-1.10.73-windows-probe.log')], '', []);
  check('a windows build note needs no digest',
    [inst('EON-1.12.29-windows.build.txt')], '', []);
  check('the updater manifest needs no digest',
    [inst('latest.yml'), inst('latest-linux.yml')], '', []);
  check('an installer type nobody has shipped yet still needs one',
    [inst('LUCID-1.10.73.msi')], '', ['LUCID-1.10.73.msi']);
  check('a release of evidence only has no gaps',
    [inst('build-identity-win.json'), inst('latest.yml')], '', []);
  check('a digest file named <asset>.txt is not a payload',
    [inst('Nour.apk'), inst('Nour.apk.txt')], 'abc  Nour.apk', [], ['Nour.apk.txt']);
  check('a .txt that is not digest text is still a payload',
    [inst('Nour.apk'), inst('release-notes.txt')], 'abc  Nour.apk', ['release-notes.txt'], []);
  if (cases.some((c) => !c)) { console.log(`SELF-TEST FAIL: ${cases.filter((c) => !c).length} of ${cases.length} case(s)`); process.exit(1); }
  console.log(`selftest: ${cases.length}/${cases.length} case(s) behaved`);
  process.exit(0);
}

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

const fetchText = (url) => {
  try { return execFileSync('curl', ['-sSL', '-A', UA, '--max-time', '25', url], { encoding: 'utf8' }); } catch { return ''; }
};
const sums = assets.filter((a) => isSum(a.name));
let sumText = sums.map((x) => fetchText(x.browser_download_url)).join('\n');
/* The digest may be saved under the artifact's own name (Nour.apk.txt), so a .txt is read before it is
   graded: if its content is digest lines it is a checksum file, and its text joins the digests every
   payload is checked against. */
const contentSums = [];
for (const a of assets.filter((x) => !isSum(x.name) && /\.txt$/i.test(x.name) && x.size > 0)) {
  const t = fetchText(a.browser_download_url);
  if (/^\s*[0-9a-f]{64}\s+\S+/im.test(t)) { contentSums.push(a.name); sumText += '\n' + t; }
}
const graded = digestGaps(assets, sumText, contentSums);
for (const g of graded.gaps) {
  fail(g.name + ' has no digest naming it' + (g.sums.length
    ? ` (the release carries ${g.sums.length} digest file(s): ${g.sums.join(', ')}, and none names this artifact)`
    : ' (the release carries no digest file at all)')
    + ', so its download route would serve a digest nobody can check');
}
const evidence = assets.filter((a) => isEvidence(a.name));
if (evidence.length) {
  console.log(`  ${evidence.length} file(s) are evidence or feed documents, not payloads, so no digest is asked of them: ${evidence.map((x) => x.name).join(', ')}`);
}
if (graded.payloads.length && sums.length) {
  console.log(`  ${graded.payloads.length} payload(s), ${sums.length} digest file(s); each payload is checked against the digest files that name it`);
  if (sums.some((x) => x.size > 0) && !sumText.trim()) fail('the digest file(s) could not be read, so whether each payload is covered by one was not measured - COULD-NOT-MEASURE, not a pass');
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
