#!/usr/bin/env node
// Decide `repackage` for a cut that takes it, from what the repository already says - or refuse.
//
// PRISM's cut takes a payload tag, a release tag, a version, a version code and `repackage`. The first four are
// facts a deploy has; `repackage` is a claim about the payload: true means "re-cut a payload that has already been
// cut", false means "this payload is new to the APK". A dispatcher that guesses it can publish a package whose
// bytes do not match its name, which is the one outcome that must not happen, so this reads the answer from the
// record and refuses when the record cannot answer.
//
// WHAT THE RECORD IS. A cut publishes a release under <prefix><version> and its body names the payload it was
// built from. So the payload has been cut before if any release in this product's Android family names it. That
// is one question with two answers and a third for "I could not look".
//
// USAGE
//   node tools/release/cut-repackage.mjs <product> <payload-tag> [--prefix prism-android-v] [--repo owner/name]
//                                       [--dry-run] [--json]
//   node tools/release/cut-repackage.mjs --self-test
//
// EXIT 0 decided (prints repackage=true|false), 2 refused (cannot tell), 3 could not run (no token / API).
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] ?? '') : undefined; };
const has = (n) => args.includes(n);
const say = (...a) => console.log(...a);
const refuse = (m) => { console.error(`REFUSED: ${m}`); process.exit(2); };
const couldNotRun = (m) => { console.error(`COULD-NOT-RUN: ${m}`); process.exit(3); };

/* The decision, as a pure function of the releases this product has published. Kept separate so the self-test can
 * hold every branch without a network, which is the only way a rule about "cannot tell" can be proven. */
export function decide(payloadTag, releases, prefix) {
  if (!payloadTag) return { ok: false, why: 'no payload tag was given, so there is nothing to look for' };
  if (!Array.isArray(releases)) return { ok: false, why: 'the release list could not be read, so whether this payload was cut before is unknown' };
  const family = releases.filter((r) => String(r.tag_name || '').startsWith(prefix));
  const naming = family.filter((r) => String(r.body || '').includes(payloadTag));
  if (naming.length === 0) {
    // No cut names this payload. Two ways that happens: a new payload (repackage=false), or a record that does
    // not name its payload (cannot tell). The second is not rare - the body is written by a person's workflow -
    // so the answer is only false when the family's bodies actually name payloads at all.
    const anyNamesAPayload = family.some((r) => /payload/i.test(String(r.body || '')));
    if (!anyNamesAPayload) {
      return { ok: false, why: `none of the ${family.length} ${prefix}* release(s) names the payload it was built from, so this cannot tell a new payload from a re-cut of an old one` };
    }
    return { ok: true, repackage: false, why: `${naming.length === 0 ? 'no' : ''} release in the ${prefix}* family names ${payloadTag}, and the family does name its payloads, so this payload is new to the APK` };
  }
  return { ok: true, repackage: true, why: `${naming.length} release(s) in the ${prefix}* family already name ${payloadTag}, so this is a re-cut of a payload that exists` };
}

/* The family can be old. PRISM's newest Android release is prism-android-v1.0.153 and it does not appear in the
 * first hundred releases this repository has published, so a single page answered "the family is empty" for a
 * product that has one - the same shape as the regex that could not see a `v`-prefixed id. Read pages until a
 * short page ends the list, and stop at five so a long history cannot turn one check into fifty calls. */
function listReleases(repo, token) {
  const all = [];
  let pagedToEnd = false;
  // pagination-cap-ok: the read ends on a short page, and reaching this ceiling with a full last page is loud - it names the truncated history and refuses to report a total - so a longer list cannot pass as the whole list
  for (let page = 1; page <= 40; page++) {
    const out = execFileSync('curl', ['-sS', '-H', `authorization: Bearer ${token}`, '-H', 'accept: application/vnd.github+json',
      `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const j = JSON.parse(out);
    if (!Array.isArray(j)) throw new Error(j && j.message ? j.message : 'the release list was not an array');
    all.push(...j);
    if (j.length < 100) { pagedToEnd = true; return all; }
  }
  /* A FULL LAST PAGE IS NOT THE END OF THE LIST. This read pages until a page comes back short; the
     ceiling of 40 exists only so a host that always answers a full page cannot spin here forever. Reaching
     it with a full last page means the history is longer than this reader can see, and saying nothing would
     turn the oldest releases into ones that do not exist. */
  if (!pagedToEnd) throw new Error(`${repo}: 40 full pages of 100 releases and the list is still not read to the end, so the tag being cut from cannot be chosen from a truncated history`);
  return all;
}

if (has('--self-test')) {
  const P = 'prism-android-v';
  const cases = [
    ['a new payload is not a repackage', 'prism-payload-v200', [{ tag_name: 'prism-android-v1.0.9', body: 'built from prism-payload-v199' }], false],
    ['a payload a release already names is a repackage', 'prism-payload-v199', [{ tag_name: 'prism-android-v1.0.9', body: 'built from prism-payload-v199' }], true],
    ['another family naming the payload does not count', 'prism-payload-v199', [{ tag_name: 'lucid-android-v9', body: 'prism-payload-v199' }], null],
  ];
  let bad = 0;
  for (const [name, payload, rel, want] of cases) {
    const d = decide(payload, rel, P);
    if (want === null) { if (d.ok) { bad++; console.error(`FAIL: ${name} - decided ${JSON.stringify(d)}`); } else say(`PASS: ${name} (refused: ${d.why})`); continue; }
    if (!d.ok || d.repackage !== want) { bad++; console.error(`FAIL: ${name} - got ${JSON.stringify(d)} want repackage=${want}`); } else say(`PASS: ${name} (repackage=${want})`);
  }
  // A family whose bodies never name a payload cannot answer, and must not answer false.
  const d = decide('prism-payload-v300', [{ tag_name: 'prism-android-v1.0.9', body: 'PRISM 1.0.9 for Android.' }], P);
  if (d.ok) { bad++; console.error('FAIL: a family that never names its payload was answered instead of refused'); } else say('PASS: a family that never names its payload is refused, not answered false');
  const empty = decide('prism-payload-v1', [], P);
  if (empty.ok) { bad++; console.error('FAIL: an empty family was answered instead of refused'); } else say('PASS: an empty family is refused');
  const unread = decide('prism-payload-v1', null, P);
  if (unread.ok) { bad++; console.error('FAIL: an unreadable release list was answered instead of refused'); } else say('PASS: an unreadable release list is refused');
  say(bad === 0 ? 'self-test: all cases correct' : `self-test: ${bad} failure(s)`);
  process.exit(bad === 0 ? 0 : 1);
}

const product = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const payloadTag = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')) && a !== product);
if (!product) refuse('no product was named');
if (!payloadTag) refuse(`no payload tag was named for ${product}, so whether this is a re-cut is unknown`);
const prefix = flag('--prefix') || `${product}-android-v`;
const repo = flag('--repo') || process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
if (!token && !has('--dry-run')) couldNotRun('no GH_TOKEN or GITHUB_TOKEN, so the release list cannot be read');
let releases;
try { releases = listReleases(repo, token); } catch (e) { couldNotRun(`the release list could not be read (${e.message})`); }
const d = decide(payloadTag, releases, prefix);
if (!d.ok) refuse(`${d.why}. Nothing was decided, because a guessed repackage can publish a package whose bytes do not match its name.`);
say(`repackage=${d.repackage}  # ${d.why}`);
if (has('--json')) say(JSON.stringify({ product, payload: payloadTag, prefix, repackage: d.repackage, why: d.why }));
process.exit(0);
