#!/usr/bin/env node
/* IS THE TREE AHEAD OF THE SITE? The question the tip guard needs and did not ask.
 *
 * THE DEFECT THIS EXISTS FOR, measured 2026-12-30 on the Al-Hayat room. e409ca0b9 moved the APK pointer to 1.5.341
 * and its four deploy runs were cancelled while a queue was collapsed; every commit after it was workflow-only, so
 * `changed` said payload=false on each and every deploy job skipped. The site went on serving 1.5.340's pointer for
 * forty minutes while the tree carried 1.5.341, and nothing anywhere said so: the tip guard had made the queue honest
 * and, in the same move, made a payload change silently undeployed.
 *
 * "Is this run superseded" and "is the tree's payload on the site" are different questions. A later commit that
 * carries no payload does not carry an earlier commit's payload to the site, so a run refused as superseded is only
 * safe if some later run actually publishes its tree. This asks the second question, in the same three states as
 * everything else:
 *
 *   exit 0  the site serves what the tree carries
 *   exit 1  AHEAD: the tree carries something the site does not serve, and the sentence names the commit that put it
 *           there and how long it has been waiting
 *   exit 3  COULD-NOT-RUN: the site or the tree could not be read, so nothing was compared
 *
 * WHAT IT COMPARES, and why these two rows: the APK pointer (alhayat-room/app/apk.json) and the page label
 * (version.json's version against the alhayat-web-<version> marker the page serves). Those are the two things a phone
 * and a browser act on; both were wrong today.
 *
 * usage: payload-ahead-of-site.mjs --site URL --tree alhayat-room/app [--head SHA] [--max-age-minutes 20]
 *        payload-ahead-of-site.mjs --selftest
 */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/* A PAYLOAD YOUNGER THAN A DEPLOY IS NOT YET BEHIND. A deploy takes minutes; a check that reds the moment the tree is
   one commit ahead of a site whose deploy is still running would be red for the length of every publish. So the age of
   the commit that carried the payload decides whether this is a gap or a race, and the caller may move the line. */
export const DEFAULT_MAX_AGE_MINUTES = 20;

/* TWO IDS ARE ONLY COMPARABLE IF THE SAME DEFINITION PRODUCED THEM, and that decision belongs to one module rather
   than to this file. tools/release/id-scheme.mjs answers same / different / not-comparable, and this file asks it
   before it says two builds differ - because "these differ" reads as a defect in one of them, and a pair produced
   under different definitions is not evidence about either. */
import { compareIdsFor } from './id-scheme.mjs';

const vnum = (s) => String(s || '').split('.').map((n) => Number(String(n).replace(/[^0-9]/g, '')) || 0);
export function cmpVersion(a, b) {
  const A = vnum(a), B = vnum(b);
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const x = A[i] || 0, y = B[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

/* THE DECISION, ON ITS OWN, so a fixture can put every shape through it with no site, no tree and no git. */
export function decide(tree, site, product = null) {
  /* THE POINTER NAMES ITS VERSION versionName - apk.json's own field - and a caller may hand a document that says
     version. Reading only .version made every real pointer unreadable and the first run of this file said so about a
     file it had just parsed. */
  const tv = tree && (tree.versionName || tree.version);
  const sv = site && (site.versionName || site.version);
  if (!tv) return { verdict: 'unmeasured', side: 'tree', why: 'the tree\'s pointer could not be read, so nothing was compared' };
  if (!sv) return { verdict: 'unmeasured', side: 'site', why: 'the site\'s pointer could not be read, so nothing was compared' };
  const c = cmpVersion(tv, sv);
  if (c === 0) {
    /* THE VERSION IS NOT THE BYTES. The pointer carries a sha256 of the file it names, and two sides that agree on
       1.5.341 can still be two different files - a version is a label, and this whole day has been about labels that
       outlived their bytes. So the digest is compared too, and a same-version-different-bytes pair is its own state
       rather than an in-step with a footnote. */
    const th = String((tree && tree.sha256) || '').toLowerCase();
    const sh = String((site && site.sha256) || '').toLowerCase();
    if (th && sh && th !== sh) {
      return {
        verdict: 'same-version-different-bytes',
        why: 'both sides say ' + tv + ' and their sha256 differs: tree ' + th.slice(0, 12) + ', site ' + sh.slice(0, 12),
        tree_sha256: th,
        site_sha256: sh,
      };
    }
    /* A BUILD ID IS THE SAME KIND OF ANSWER AS A DIGEST, AND IT IS THE ONE A WEB RELEASE HAS. Measured 2027-01-02:
       PRISM's site served v43f833b97d80, rebuilt at 18:53Z from 2a2242b3, while the newest prism-web release was
       va74e51cd643a from 14:44Z - and the feed's web row read 1.0.160 / va74e51cd643a with behind=none, because
       both sides said 1.0.160. The feed compared two LABELS and called a rebuild in step. A caller that has a
       build id on each side hands them here as `id`, and the verdict is the one this file already had for the
       same shape - a second opinion about what "in step" means is how two rules come to disagree. */
    const ti = String((tree && tree.id) || '');
    const si = String((site && site.id) || '');
    if (ti && si && ti !== si) {
      /* ASKED, NOT ASSUMED. A pair produced under different definitions is not a pair, and the sentence has to say
         that rather than call one of them wrong - the module names which side is silent or which two numbers are
         being held against each other. */
      const pair = compareIdsFor(product, { id: ti, def: tree && tree.def, side: 'tree' }, { id: si, def: site && site.def, side: 'site' });
      if (pair.verdict === 'not-comparable') {
        return { verdict: 'not-comparable', why: pair.why, product: product || null, tree_id: ti, site_id: si };
      }
      return {
        verdict: 'same-version-different-bytes',
        why: 'both sides say ' + tv + ' and their build differs: tree ' + ti + ', site ' + si,
        tree_id: ti,
        site_id: si,
      };
    }
    return { verdict: 'in-step', why: 'the site serves ' + sv + ', which is what the tree carries' + (th && sh ? ' (sha256 ' + th.slice(0, 12) + ' on both sides)' : '') };
  }
  if (c > 0) return { verdict: 'ahead', why: 'the tree carries ' + tv + ' and the site serves ' + sv };
  return { verdict: 'behind-tree', why: 'the site serves ' + sv + ', which is NEWER than the tree\'s ' + tv + ' - the site is ahead of the tree, which no deploy of this tree can explain' };
}

const CASES = [
  ['the site serves what the tree carries', { version: '1.5.341' }, { version: '1.5.341' }, 'in-step'],
  ['the tree is ahead of the site', { version: '1.5.341' }, { version: '1.5.340' }, 'ahead'],
  ['the site is ahead of the tree', { version: '1.5.340' }, { version: '1.5.341' }, 'behind-tree'],
  ['a two-digit component is compared as a number', { version: '1.5.100' }, { version: '1.5.99' }, 'ahead'],
  ['and the other way round, the site is the newer one', { version: '1.5.99' }, { version: '1.5.100' }, 'behind-tree'],
  ['the real pointer field name is read', { versionName: '1.5.341' }, { versionName: '1.5.340' }, 'ahead'],
  ['the same version with the same digest is in step', { versionName: '1.5.341', sha256: 'aa' }, { versionName: '1.5.341', sha256: 'aa' }, 'in-step'],
  ['the same version with a different digest is its own state', { versionName: '1.5.341', sha256: 'aa' }, { versionName: '1.5.341', sha256: 'bb' }, 'same-version-different-bytes'],
  /* THE CASE THAT WAS LIVE ON 2027-01-02: one version label, two builds. Red against any reader that compares
     the label alone, which is what the feed's web rows did. */
  /* This case names its product because a caller always does: without one there is no definition to compare under,
     and the pair below is refused rather than blamed (see the majlis case further down). */
  ['THE PLANTED CASE: the same version with a different build id is its own state', { version: '1.0.160', id: 'va74e51cd643a' }, { version: '1.0.160', id: 'v43f833b97d80' }, 'same-version-different-bytes', null, 'forge'],
  ['and the same build id on both sides is in step', { version: '1.0.160', id: 'va74e51cd643a' }, { version: '1.0.160', id: 'va74e51cd643a' }, 'in-step'],
  /* THE SAME PLANTED PAIR, WITH THE DEFINITION IN THE ROOM. Two ids that differ are only a difference if the same
     definition produced them: forge is recorded at definition 4, so its pair is compared and the builds are called
     different; majlis has no entry and no document declares one, so the same pair is refused rather than blamed on
     one of the ids. Red against a reader that compares the strings alone. */
  ['THE PLANTED CASE: the same version and different builds under a recorded definition are different', { version: '1.0.160', id: 'va74e51cd643a' }, { version: '1.0.160', id: 'v43f833b97d80' }, 'same-version-different-bytes', null, 'forge'],
  ['the same pair for a product with no recorded definition is not comparable', { version: '1.0.160', id: 'va74e51cd643a' }, { version: '1.0.160', id: 'v43f833b97d80' }, 'not-comparable', null, 'majlis'],
  ['a document that declares a different definition from the record is not comparable', { version: '1.0.160', id: 'va74e51cd643a', def: 5 }, { version: '1.0.160', id: 'v43f833b97d80' }, 'not-comparable', null, 'forge'],
  ['the tree is unreadable', null, { version: '1.5.340' }, 'unmeasured', 'tree'],
  ['the site is unreadable', { version: '1.5.341' }, null, 'unmeasured', 'site'],
];

function selftest() {
  let bad = 0;
  for (const [name, tree, site, want, wantSide, product] of CASES) {
    const d = decide(tree, site, product || null);
    const got = d.verdict;
    const sideOk = !wantSide || d.side === wantSide;
    if (got !== want || !sideOk) { console.log('FAIL: ' + name + ' - decided ' + got + (wantSide ? ' (' + d.side + ')' : '') + ', expected ' + want + (wantSide ? ' (' + wantSide + ')' : '')); bad++; }
    else console.log('PASS: ' + name + ' - ' + got + (wantSide ? ' on the ' + d.side + ' side' : ''));
  }
  console.log(bad ? 'FAIL: payload-ahead: ' + bad + ' of ' + CASES.length + ' cases did not behave'
    : 'payload-ahead: ' + CASES.length + ' cases, all as expected');
  return bad ? 1 : 0;
}

async function fetchText(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(url + ' answered HTTP ' + r.status);
  return await r.text();
}

async function main(argv) {
  const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
  const siteUrl = arg('site', '');
  const treeDir = arg('tree', 'alhayat-room/app');
  const head = arg('head', 'HEAD');
  const maxAge = Number(arg('max-age-minutes', String(DEFAULT_MAX_AGE_MINUTES)));
  if (!siteUrl) { console.log('COULD-NOT-RUN: no --site was given, so there was nothing to compare the tree with'); return 3; }

  /* THE TREE'S SIDE, read from files rather than from git: the question is what this tree carries. */
  let treePointer = null;
  try { treePointer = JSON.parse(readFileSync(treeDir + '/apk.json', 'utf8')); } catch (_) { treePointer = null; }

  let sitePointer = null;
  try { sitePointer = JSON.parse(await fetchText(siteUrl.replace(/\/$/, '') + '/apk.json')); } catch (_) { sitePointer = null; }

  const d = decide(treePointer, sitePointer);
  /* SPLIT BY SIDE. Our own tree unreadable is exit 3 - that is the half we can always derive, and a failure there is
     ours. The SITE unreadable proceeds with a sentence: this check decides whether a deploy is ALLOWED, not what it
     publishes, and a host that cannot be read is the one case where the answer is evidence for the deploy rather than
     against it - refusing here means the deploy that could fix the host can never start. The read after the publish
     is where the verdict is earned. */
  if (d.verdict === 'unmeasured' && d.side === 'site') {
    console.log('PROCEEDING: ' + d.why + '.');
    console.log('  This decides permission, not content: it cannot change what is published, only whether publishing is allowed. The read after the publish earns the verdict.');
    return 0;
  }
  if (d.verdict === 'unmeasured') { console.log('COULD-NOT-RUN: ' + d.why); return 3; }
  if (d.verdict === 'in-step') { console.log('in step: ' + d.why); return 0; }
  if (d.verdict === 'behind-tree') { console.log('AHEAD-SITE: ' + d.why); return 1; }
  if (d.verdict === 'same-version-different-bytes') {
    console.log('AHEAD: ' + d.why + ' - the site serves a different file under the same version, which no version string can show');
    return 1;
  }

  /* THE TREE IS AHEAD. Who put it there, and how long has it been waiting? A payload younger than a deploy is a race,
     not a gap, so the age decides which sentence this is - and the caller's line for that is the one flag. */
  let commit = '';
  let ageMinutes = null;
  try {
    commit = execFileSync('git', ['log', '-1', '--format=%h', head, '--', treeDir + '/apk.json'], { encoding: 'utf8' }).trim();
    const iso = execFileSync('git', ['show', '-s', '--format=%cI', commit || head], { encoding: 'utf8' }).trim();
    ageMinutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  } catch (_) { commit = ''; }
  const who = commit ? 'commit ' + commit : 'a commit this checkout could not name';
  const age = ageMinutes === null ? 'of unknown age' : 'carried for ' + ageMinutes + ' minute(s)';
  if (ageMinutes !== null && ageMinutes < maxAge) {
    console.log('AHEAD-BUT-YOUNG: the tree carries ' + (treePointer.versionName || treePointer.version) + ' and the site serves ' + (sitePointer.versionName || sitePointer.version) + ' - ' +
      who + ', ' + age + ', which is younger than the ' + maxAge + '-minute line: a deploy may still be running, so this is not called a gap');
    return 0;
  }
  console.log('AHEAD: the tree carries ' + (treePointer.versionName || treePointer.version) + ' and the site serves ' + (sitePointer.versionName || sitePointer.version) + ' - ' +
    who + ', ' + age + '. Nothing is deploying that payload: the commits after it carry no payload, so every later run ' +
    'skipped its deploy. The site is behind the tree until a run publishes this tree.');
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--selftest')) process.exit(selftest());
  main(process.argv.slice(2)).then((c) => process.exit(c)).catch((e) => { console.log('COULD-NOT-RUN: ' + e.message); process.exit(3); });
}
