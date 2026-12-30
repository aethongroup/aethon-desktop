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
export const TREE_AHEAD_PAIRS = {
  'alhayat-room': {
    tree: 'alhayat-room/app/apk.json',
    site: 'https://alhayat-room.aethongroup.workers.dev/apk.json',
  },
};

/* THE DECISION, ON ITS OWN, so a fixture can put every shape through it with no site, no tree and no git. */
export function fieldFor(product, decl, treeDoc, siteDoc, carriedMinutes, maxAge = DEFAULT_MAX_AGE_MINUTES) {
  if (!decl) {
    return { state: 'unmeasured', reason: `no pointer pair is declared for ${product}, so the tree and the site were not compared` };
  }
  const d = decide(treeDoc, siteDoc);
  if (d.verdict === 'unmeasured') return { state: 'unmeasured', reason: d.why };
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
];

function selftest() {
  let bad = 0;
  for (const [name, product, decl, tree, site, age, want] of CASES) {
    const field = fieldFor(product, decl, tree, site, age);
    const got = field.state;
    const digests = field.state === 'same-version-different-bytes' ? (field.tree_sha256 && field.site_sha256) : true;
    if (got !== want) { console.log(`FAIL self-test: ${name} - decided ${got}, expected ${want}`); bad += 1; }
    else if (!digests) { console.log(`FAIL self-test: ${name} - the state did not carry both digests`); bad += 1; }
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
    try { treeDoc = JSON.parse(readFileSync(decl.tree, 'utf8')); } catch (_) { treeDoc = null; }
    try {
      const r = await fetch(decl.site, { headers: { 'cache-control': 'no-cache' } });
      siteDoc = r.ok ? await r.json() : null;
    } catch (_) { siteDoc = null; }
    const { commit, minutes } = carriedMinutesFor(decl.tree);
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
