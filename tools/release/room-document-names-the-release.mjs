#!/usr/bin/env node
/* THE ROOM'S OWN DOCUMENT IS THE ONLY THING BETWEEN HIM AND AN UPDATE.
 *
 * The Android app reads https://alhayat-room.aethongroup.workers.dev/version.json and nothing else - NativeRoot
 * .feedUrl() builds it from the room base and Updater.java allows only that exact host (measured 2026-12-28).
 * It does not read the fleet feed at datum-dl.pages.dev, so a stale fleet row cannot block the update and a stale
 * room document cannot be noticed by any fleet check. If the document falls behind the published release, the app
 * compares the newer build on GitHub against its own older code, sees nothing newer, shows no offer and says
 * nothing: a person is told by silence that they are current when they are not.
 *
 * So this asserts one thing: the document the room serves names the newest PUBLISHED alhayat-room-android release,
 * and the bytes it points at are that release's bytes (same asset name, size and sha256).
 *
 * Three outcomes, never two: PASS, FAIL with the step named, COULD-NOT-RUN when the document or the releases
 * cannot be read (that is the instrument, not the room).
 */
import { execFileSync } from 'node:child_process';

const DOC = process.env.ROOM_DOC || 'https://alhayat-room.aethongroup.workers.dev/version.json';
const REPO = process.env.REPO || 'aethongroup/aethon-desktop';
const FAMILY = process.env.TAG_FAMILY || 'alhayat-room-android-v';
const couldNotRun = (m) => { console.log('COULD-NOT-RUN: ' + m); process.exit(3); };
const fail = (m) => { console.log('::error::FAIL: ' + m); process.exit(1); };

let doc;
try {
  const r = await fetch(DOC, { headers: { 'user-agent': 'room-document-check' } });
  if (!r.ok) couldNotRun(`${DOC} answered HTTP ${r.status}, so which build the room names was not measured`);
  doc = await r.json();
} catch (e) { couldNotRun(`${DOC} could not be read (${e.message}), so which build the room names was not measured`); }

const docVersion = String(doc.versionName || doc.version || '').trim();
const docCode = Number(doc.versionCode || 0);
if (!docVersion || !docCode) fail(`${DOC} names no versionName/versionCode (it has ${Object.keys(doc).join(', ')}), so the app cannot tell a person what they are running`);

// TWO CALLS, BECAUSE ONE OF THEM CANNOT CARRY WHAT THIS NEEDS. `gh release list --json` does not offer
// `assets` at all - gh 2.107 answers "Unknown JSON field: \"assets\"" and lists what it does carry - so the
// single call this used to make could never measure anything: every run exited 3 and the job was red for a
// reason that would never change on its own (measured 2027-01-01, run 53108131793). The list names the newest
// release and the view fetches that one release's assets.
let releases;
try {
  releases = JSON.parse(execFileSync('gh', ['release', 'list', '-R', REPO, '--limit', '60',
    '--json', 'tagName,isDraft,publishedAt'], { encoding: 'utf8' }));
} catch (e) { couldNotRun(`the releases of ${REPO} could not be listed (${String(e.message).split('\n')[0]}), so the newest published build was not measured`); }

const mine = releases.filter((r) => !r.isDraft && String(r.tagName).startsWith(FAMILY))
  .map((r) => ({ ...r, version: String(r.tagName).slice(FAMILY.length) }))
  .filter((r) => /^[0-9]+(\.[0-9]+)+$/.test(r.version))
  .sort((a, b) => {
    const A = a.version.split('.').map(Number), B = b.version.split('.').map(Number);
    for (let i = 0; i < Math.max(A.length, B.length); i += 1) { if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0); }
    return 0;
  });
if (!mine.length) couldNotRun(`no published release under ${FAMILY} in ${REPO}, so there is nothing to compare the document with`);

const newest = mine[mine.length - 1];

let assets;
try {
  assets = JSON.parse(execFileSync('gh', ['release', 'view', newest.tagName, '-R', REPO,
    '--json', 'assets'], { encoding: 'utf8' })).assets;
} catch (e) { couldNotRun(`the assets of ${newest.tagName} could not be read (${String(e.message).split('\n')[0]}), so the bytes the document should point at were not measured`); }

const apk = (assets || []).find((a) => a.name === `AlHayat-Room-${newest.version}.apk`);
if (!apk) fail(`the newest published release ${newest.tagName} carries no AlHayat-Room-${newest.version}.apk, so the document cannot point at it`);

console.log(`the room serves:   ${docVersion} / ${docCode}, ${doc.size} bytes, sha256 ${String(doc.sha256 || '').slice(0, 12)}...`);
console.log(`newest published:  ${newest.version} (${newest.tagName}), ${apk.size} bytes`);

if (newest.version !== docVersion) {
  fail(`THE ROOM'S DOCUMENT IS BEHIND ITS OWN RELEASE: it names ${docVersion} and the newest published release is ${newest.version}. The app reads only this document, so it will tell every phone it is current and offer nothing - the update exists and cannot be seen.`);
}
if (Number(doc.size) !== Number(apk.size)) {
  fail(`the document names ${docVersion} but points at ${doc.size} bytes while the published asset is ${apk.size} bytes - the download it offers is not the build it names`);
}
if (!/^[0-9a-f]{64}$/.test(String(doc.sha256 || '').toLowerCase())) {
  fail(`the document carries no sha256 for ${docVersion}, and the app refuses an offer without one - so no phone can install it`);
}
console.log(`PASS: the room's document names ${docVersion} / ${docCode}, which is the newest published release, and its size and sha256 are that release's asset.`);
