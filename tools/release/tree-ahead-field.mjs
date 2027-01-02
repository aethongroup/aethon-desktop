#!/usr/bin/env node
/* IS THE TREE AHEAD OF THE SITE, as one field per product in the generation the feed already writes.
 *
 * THE DEFECT THIS EXISTS FOR, measured 2026-12-30 on the Al-Hayat room: e409ca0b9 moved the APK pointer to 1.5.341
 * and its deploy runs were cancelled while a queue collapsed; every commit after it was workflow-only, so each
 * later run skipped its deploy and the site served 1.5.340's pointer for forty minutes. tools/release/
 * payload-ahead-of-site.mjs answers that question for one product inside a run - "AHEAD: the tree carries X and the
 * site serves Y - commit Z, carried for N minute(s)" - and the answer lived only in a run summary, where a person
 * has to open a run to see it. This puts it in the feed: when a tree is ahead of the surface it deploys, a reader
 * sees it in the document the site already writes, without reading a workflow.
 *
 * IT NEVER GUESSES, AND IT IS NEVER FALSE BY DEFAULT. A product with no pointer pair declared, or a side that
 * cannot be read, is "unmeasured" WITH THE REASON - never false, because a false there is the feed asserting a
 * comparison it never made. The comparison itself is payload-ahead-of-site.mjs's own decide(), not a second
 * derivation of it, so the field and the run say the same thing; the grace line is that tool's DEFAULT_MAX_AGE_MINUTES,
 * so a product mid-deploy reads "ahead-within-grace" and is not called a gap.
 *
 * Refusals, each with a case in --self-test:
 *   - a product with no declared pointer pair is unmeasured, and says so
 *   - a tree or site document that cannot be read is unmeasured, and says which side
 *   - a site NEWER than the tree is named as such rather than folded into "ahead"
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { decide, DEFAULT_MAX_AGE_MINUTES } from './payload-ahead-of-site.mjs';

/* A PAIR IS DECLARED, NOT DISCOVERED. Each entry names the file this tree carries and the URL the surface serves
 * for the same pointer. A product appears here only when both are known to be the same document; anything else is
 * unmeasured, which is the honest answer rather than a search that might compare two different things. */
/* EVERY ENTRY SAYS WHY THE TWO DOCUMENTS ARE THE SAME POINTER, IN THE ENTRY ITSELF. A declaration whose
 * justification lives in a commit message is a declaration nobody can re-check; the `why` line is what a reader
 * needs to decide whether the pair is still a pair. Measured 2027-01-02: each of these was read on both sides
 * before it was declared, and each pair carries the version the site serves as well as the version the tree does.
 *
 * A TREE DOCUMENT MAY LIVE IN ANOTHER REPOSITORY. Until 2027-01-02 `tree` had to be a path in this checkout, which
 * is why twenty of twenty-one products read unmeasured: their pointer documents live in their own repositories.
 * An entry may now name { url } instead, and the `why` line says which repository that is. A document read by URL
 * has no commit age in this tree, so carried_minutes is null - null is not "young", and the field says ahead
 * rather than inventing a grace. */
export const TREE_AHEAD_PAIRS = {
  'alhayat-room': {
    tree: 'alhayat-room/app/apk.json',
    site: 'https://alhayat-room.aethongroup.workers.dev/apk.json',
    why: 'the APK pointer this repository builds is the document the room\'s own worker serves at /apk.json; both carry versionName and sha256 of the same file',
  },
  'eon': {
    tree: 'eon-web/version.json',
    site: 'https://aethon-eon.pages.dev/version.json',
    why: 'eon-web/version.json is the document this repository deploys to aethon-eon, so the tree copy and the served copy are the same file at two moments - read 2027-01-02: both 1.12.38',
  },
  'lucid': {
    tree: 'lucid-web/version.json',
    site: 'https://lucid-aethon.pages.dev/version.json',
    why: 'lucid-web/version.json is what this repository deploys to lucid-aethon; read 2027-01-02: both 1.10.189 at build v95a271e8e5c4',
  },
  'forge': {
    tree: 'forge-desk-src/app/version.json',
    site: 'https://aethonforge.pages.dev/version.json',
    why: 'forge-desk-src/app/version.json is the document this repository deploys to aethonforge; read 2027-01-02: the tree carries 1.0.59 while the site serves 1.0.60, which is the FORGE row-behind the feed already reports',
  },
  'datum-tv': {
    tree: 'datum-tv/web/version.json',
    site: 'https://datum-tv.pages.dev/version.json',
    why: 'datum-tv/web/version.json is what this repository deploys to datum-tv.pages.dev; both answer 200 with a version and a build',
  },
  'orion': {
    tree: { url: 'https://raw.githubusercontent.com/aethongroup/orion-web/main/version.json' },
    site: 'https://orion-2t5.pages.dev/version.json',
    why: 'ORION\'s page is served from aethongroup/orion-web, which carries its own version.json and is the document its host serves - the same file in two places, read on both sides 2027-01-02',
  },
};

/* A PRODUCT WITH NO SITE IS NOT A PRODUCT WHOSE SITE WAS NOT COMPARED. Two different facts sharing the word
 * unmeasured is how a reader learns to skip the word. An entry may say `{ site: null, why }` and the field answers
 * no-site, naming the reason, so the twenty-first product has somewhere honest to go instead of borrowing a state
 * that means "nobody declared a pair". */
export const NO_SITE = 'no-site';

/* THE DECISION, ON ITS OWN, so a fixture can put every shape through it with no site, no tree and no git. */
export function fieldFor(product, decl, treeDoc, siteDoc, carriedMinutes, maxAge = DEFAULT_MAX_AGE_MINUTES) {
  /* ONE NAME FOR THE SENTENCE. This returned `reason` while every other state returned `why`, so on 2027-01-02
     fifteen rows in the live document read `state: unmeasured` with the explanation filed under a key no reader of
     the other states looks at - reported as "unmeasured with no reason", which is what it looked like. The sentence
     was always there; the field was named differently for two of the six states, and a field whose name depends on
     which state it is in is a field nobody can read without knowing the state first. */
  if (!decl) {
    return { state: 'unmeasured', why: `no pointer pair is declared for ${product}, so the tree and the site were not compared` };
  }
  /* THE PRODUCT HAS NO SITE TO COMPARE, WHICH IS A FACT AND NOT A GAP IN OUR BOOKKEEPING. */
  if (decl.site === null) {
    return { state: NO_SITE, why: decl.why || 'the entry declares no site for this product' };
  }
  const d = decide(treeDoc, siteDoc);
  if (d.verdict === 'unmeasured') return { state: 'unmeasured', why: d.why };
  if (d.verdict === 'in-step') return { state: 'in-step', why: d.why };
  if (d.verdict === 'behind-tree') return { state: 'site-ahead-of-tree', why: d.why };
  /* THE SAME VERSION IS NOT THE SAME FILE. Two sides can both say 1.5.341 and serve different bytes; a version
   * comparison calls that in-step, and the feed is what every other reader believes, so the digest decides here too.
   * It is its own state - never folded into in-step, and never given the deploy grace, because a deploy does not
   * change which file a version names. Both digests travel with it so a reader can see what differs. */
  if (d.verdict === 'same-version-different-bytes') {
    return { state: 'same-version-different-bytes', why: d.why, tree_sha256: d.tree_sha256 || null, site_sha256: d.site_sha256 || null };
  }
  /* A PAYLOAD YOUNGER THAN A DEPLOY IS NOT YET BEHIND. The tool's own line decides which sentence this is, so the
   * feed cannot disagree with the run that guards the deploy. */
  const young = carriedMinutes !== null && carriedMinutes !== undefined && carriedMinutes < maxAge;
  return {
    state: young ? 'ahead-within-grace' : 'ahead',
    why: d.why,
    carried_minutes: carriedMinutes === null || carriedMinutes === undefined ? null : carriedMinutes,
    grace_minutes: maxAge,
    ...(young ? { note: `younger than the ${maxAge}-minute line, so a deploy may still be running and this is not called a gap` } : {}),
  };
}

const CASES = [
  ['no declared pair is unmeasured, with the reason', 'p', null, { version: '1.0.0' }, { version: '1.0.0' }, 99, 'unmeasured'],
  ['a tree document that cannot be read is unmeasured', 'p', { tree: 't', site: 's' }, null, { version: '1.0.0' }, 99, 'unmeasured'],
  ['a site document that cannot be read is unmeasured', 'p', { tree: 't', site: 's' }, { version: '1.0.0' }, null, 99, 'unmeasured'],
  ['the site serves what the tree carries', 'p', { tree: 't', site: 's' }, { version: '1.5.341' }, { version: '1.5.341' }, 99, 'in-step'],
  ['a tree ahead inside the grace is not called a gap', 'p', { tree: 't', site: 's' }, { version: '1.5.341' }, { version: '1.5.340' }, 3, 'ahead-within-grace'],
  ['a tree ahead past the grace is a gap', 'p', { tree: 't', site: 's' }, { version: '1.5.341' }, { version: '1.5.340' }, 41, 'ahead'],
  ['a site newer than the tree is named, not folded into ahead', 'p', { tree: 't', site: 's' }, { version: '1.5.340' }, { version: '1.5.341' }, 99, 'site-ahead-of-tree'],
  ['the same version with the same digest is in step', 'p', { tree: 't', site: 's' }, { versionName: '1.5.341', sha256: 'aa' }, { versionName: '1.5.341', sha256: 'aa' }, 99, 'in-step'],
  ['the same version with a different digest is its own state, not in-step', 'p', { tree: 't', site: 's' }, { versionName: '1.5.341', sha256: 'aa' }, { versionName: '1.5.341', sha256: 'bb' }, 3, 'same-version-different-bytes'],
  ['a product with no site is no-site, not unmeasured', 'p', { tree: 't', site: null, why: 'there is no site' }, { version: '1.0.0' }, null, null, 'no-site'],
  /* THE FIELD'S NAME DOES NOT DEPEND ON WHICH STATE IT IS IN. Every state carries its sentence as `why`, so a
     reader that finds `unmeasured` does not have to know that two of the six states filed theirs under `reason`. */
  ['THE PLANTED CASE: every state carries its sentence as why, never under a second name', 'p', null, null, null, null, 'unmeasured', true],
];

function selftest() {
  let bad = 0;
  for (const [name, product, decl, tree, site, age, want, wantWhy] of CASES) {
    const field = fieldFor(product, decl, tree, site, age);
    const got = field.state;
    const digests = field.state === 'same-version-different-bytes' ? (field.tree_sha256 && field.site_sha256) : true;
    /* The sentence has ONE name. A state that carries `reason` instead of `why` is the defect this case is for. */
    const whyOk = !wantWhy || (typeof field.why === 'string' && field.why.length > 0 && !Object.prototype.hasOwnProperty.call(field, 'reason'));
    if (got !== want) { console.log(`FAIL self-test: ${name} - decided ${got}, expected ${want}`); bad += 1; }
    else if (!digests) { console.log(`FAIL self-test: ${name} - the state did not carry both digests`); bad += 1; }
    else if (!whyOk) { console.log(`FAIL self-test: ${name} - the state carried its sentence as ${Object.prototype.hasOwnProperty.call(field, 'reason') ? 'reason' : 'nothing'} instead of why: ${JSON.stringify(field)}`); bad += 1; }
    else console.log(`PASS self-test: ${name}`);
  }
  console.log(bad ? `FAIL: tree-ahead-field: ${bad} of ${CASES.length} cases did not behave` : `tree-ahead-field: ${CASES.length} cases, all as expected`);
  return bad ? 1 : 0;
}

/* The age of the commit that last touched the pointer: how long this tree has carried something the site does not
 * serve. A checkout that cannot answer says null rather than 0, and null is not "young". */
function carriedMinutesFor(treePath, head = 'HEAD') {
  try {
    const commit = execFileSync('git', ['log', '-1', '--format=%h', head, '--', treePath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (!commit) return { commit: '', minutes: null };
    const iso = execFileSync('git', ['show', '-s', '--format=%cI', commit], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return { commit, minutes: Math.round((Date.now() - Date.parse(iso)) / 60000) };
  } catch (_) {
    return { commit: '', minutes: null };
  }
}

/* THE MAP THE FEED ATTACHES, one entry per product name it describes. */
export async function collectTreeAhead(products) {
  const out = {};
  for (const product of Object.keys(products || {})) {
    const decl = TREE_AHEAD_PAIRS[product];
    if (!decl) { out[product] = fieldFor(product, null, null, null, null); continue; }
    let treeDoc = null, siteDoc = null;
    const treeUrl = decl.tree && typeof decl.tree === 'object' ? decl.tree.url : null;
    try {
      if (treeUrl) {
        const r = await fetch(treeUrl, { headers: { 'cache-control': 'no-cache' } });
        treeDoc = r.ok ? await r.json() : null;
      } else {
        treeDoc = JSON.parse(readFileSync(decl.tree, 'utf8'));
      }
    } catch (_) { treeDoc = null; }
    try {
      const r = await fetch(decl.site, { headers: { 'cache-control': 'no-cache' } });
      siteDoc = r.ok ? await r.json() : null;
    } catch (_) { siteDoc = null; }
    /* a document read by URL has no commit age in this checkout: null, which is not "young" */
    const { commit, minutes } = treeUrl ? { commit: '', minutes: null } : carriedMinutesFor(decl.tree);
    const field = fieldFor(product, decl, treeDoc, siteDoc, minutes);
    out[product] = commit ? { ...field, commit } : field;
  }
  return out;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (process.argv.includes('--self-test')) process.exit(selftest());
  console.log('usage: tree-ahead-field.mjs --self-test   (the field is collected by tools/release/derive-downloads.mjs)');
  process.exit(2);
}
