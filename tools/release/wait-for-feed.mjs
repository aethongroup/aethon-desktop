#!/usr/bin/env node
/* Wait for the thing you need, not for the run that might produce it.
 *
 * A lane that cuts a release needs one fact: the download feed names that release for that platform.
 * Until 2026-12-14 the lanes asked for a feed rebuild and then sat in a loop watching the run id they
 * were given. That run is a job in a serialised deploy queue, and a newer arrival replaces a waiting
 * one - so on 2026-12-14 the EON site deploy watched run 49268179858 for 636s while that run sat
 * cancelled in the queue with zero jobs, and reported "COULD-NOT-RUN: the feed rebuild run ... was
 * still 'pending'" about work that was never going to happen. The red was true about the run and false
 * about the release.
 *
 * So the wait is on the served bytes. The feed answers /version/<product>/<os> with the tag, the
 * version and the file it serves, and that answer is the same one a person's download link resolves
 * from. This waits for that answer to name the expected tag (or version), prints what it saw each
 * time, and when the ceiling passes it exits 3 with a sentence that says what it was still waiting for
 * - a could-not-run about the feed, not about somebody else's queue.
 *
 * Usage:
 *   node tools/release/wait-for-feed.mjs --product forge --os windows --expect-tag forge-desktop-v1.0.41
 *   node tools/release/wait-for-feed.mjs --product eon --os windows --expect-version 1.12.24
 *        [--site https://datum-dl.pages.dev] [--ceiling 600] [--interval 15] [--self-test]
 *
 * Exit: 0 the feed names it; 3 it did not within the ceiling (could-not-run); 1 the arguments are wrong.
 */
const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const flag = (n) => args.includes(n);

/* One decision, taken out of the loop so it can be tested without a network. */
export function judge({ served, wantTag, wantVersion }) {
  if (!served) return { done: false, why: 'the feed answered nothing' };
  if (served._err) return { done: false, why: `the feed could not be read (${served._err})` };
  if (wantTag) {
    if (served.tag === wantTag) return { done: true, why: `the feed names ${served.tag} (${served.file})` };
    return { done: false, why: `the feed names ${served.tag || '(no tag)'}${served.version ? ' ' + served.version : ''}` };
  }
  if (wantVersion) {
    if (String(served.version) === String(wantVersion)) return { done: true, why: `the feed names ${served.version} (${served.file})` };
    return { done: false, why: `the feed names ${served.version || '(no version)'}` };
  }
  return { done: false, why: 'no expected tag or version was given' };
}

function selfTest() {
  const cases = [
    ['the tag matches', { served: { tag: 'forge-desktop-v1.0.41', version: '1.0.41', file: 'FORGE-Setup.exe' }, wantTag: 'forge-desktop-v1.0.41' }, true],
    ['the tag is behind', { served: { tag: 'forge-desktop-v1.0.40', version: '1.0.40' }, wantTag: 'forge-desktop-v1.0.41' }, false],
    ['the version matches without a tag', { served: { version: '1.12.24' }, wantVersion: '1.12.24' }, true],
    ['the version is behind', { served: { version: '1.12.23' }, wantVersion: '1.12.24' }, false],
    ['the feed answered nothing', { served: null, wantTag: 'x' }, false],
    ['the feed could not be read', { served: { _err: 'HTTP 500' }, wantTag: 'x' }, false],
    ['nothing was asked for', { served: { tag: 'a' } }, false],
  ];
  let pass = 0;
  for (const [name, input, want] of cases) {
    const got = judge(input);
    const good = got.done === want && typeof got.why === 'string' && got.why.length > 0;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${name} - ${got.why}`);
    if (good) pass += 1;
  }
  console.log(`${pass}/${cases.length}`);
  process.exit(pass === cases.length ? 0 : 1);
}

if (flag('--self-test')) selfTest();

const product = opt('--product', '');
const os = opt('--os', '');
const wantTag = opt('--expect-tag', '');
const wantVersion = opt('--expect-version', '');
const site = opt('--site', 'https://datum-dl.pages.dev').replace(/\/$/, '');
const ceiling = Number(opt('--ceiling', '600'));
const interval = Number(opt('--interval', '15'));

if (!product || !os || (!wantTag && !wantVersion)) {
  console.error('usage: wait-for-feed.mjs --product <p> --os <o> (--expect-tag <tag> | --expect-version <v>) [--site URL] [--ceiling s] [--interval s]');
  console.error('FAIL: the wait needs a product, a platform and the tag or version it is waiting for; without them there is nothing to compare and this would pass by not looking.');
  process.exit(1);
}

const url = `${site}/version/${product}/${os}`;
const started = Date.now();
const readFeed = async () => {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'aethon-wait-for-feed' } });
    if (!r.ok) return { _err: `HTTP ${r.status}` };
    return await r.json();
  } catch (e) {
    return { _err: String(e.message || e).split('\n')[0] };
  }
};

let last = { done: false, why: 'nothing was read yet' };
let waited = 0;
while (waited <= ceiling) {
  last = judge({ served: await readFeed(), wantTag, wantVersion });
  waited = Math.round((Date.now() - started) / 1000);
  if (last.done) {
    console.log(`PASS: ${url} - ${last.why}, after ${waited}s`);
    process.exit(0);
  }
  console.log(`  ${waited}s: ${last.why}`);
  if (waited >= ceiling) break;
  await new Promise((r) => setTimeout(r, interval * 1000));
}

console.error(`COULD-NOT-RUN: ${url} did not name ${wantTag || wantVersion} within ${ceiling}s - the last answer was: ${last.why}. This says nothing about the release, which may be published and correct; it says the feed a person's link resolves from does not name it yet.`);
process.exit(3);
