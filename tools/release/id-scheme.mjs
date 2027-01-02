#!/usr/bin/env node
/* TWO IDS ARE ONLY COMPARABLE IF THEY WERE PRODUCED THE SAME WAY.
 *
 * Measured 2027-01-01: CORTEX's site carried a content id where a timestamp had been, and the feed could only
 * say it could not read the id. That is not a failure of reading - it is a comparison that was never possible,
 * reported in the only vocabulary the reader had. An id is a hash of a tree under a definition, and a definition
 * changes: tools/release/version-has-release.sh records that under id_def 3 a version bump changes the id, which
 * means ids stamped under 2 and ids derived under 3 answer different questions. Comparing them anyway produces
 * one of two wrong sentences - "these differ" (which reads as a defect in one of them) or "these agree" (which
 * is a coincidence of two different functions).
 *
 * So the answer has THREE outcomes, and this file is the only place that decides which:
 *   same            both ids, both comparable, the same string
 *   different       both ids, both comparable, different strings
 *   not-comparable  the schemes differ, or one side does not say which scheme produced its id
 * not-comparable is a finding, not an error and not a pass: it names the side that is silent. The rule that a
 * document declares its own scheme is what makes this possible; tree-drift.mjs has enforced it for the tree-vs-
 * live comparison since 2026-12-11 (it exits 3 rather than calling a cross-definition pair drift), and this file
 * is that rule in the shape the other comparisons can call.
 *
 * The floor: a definition below 3 predates the rule that a version bump changes the id, so a document stamped
 * under it is comparable only with another document stamped under the same number. The number itself is never
 * interpreted beyond equality - what a scheme MEANS is its writer's business, and this file does not need to
 * know it to say whether two ids can be held against each other.
 */
export const SCHEME_RULE_FROM = 3;

/* THE DEFINITION BELONGS TO THE PRODUCT, NOT TO ONE DOCUMENT. A site's document, the row in the feed and the tag a
 * release is named by all carry an id made by the same producer; asking each of them to declare the definition
 * would mean typing one fact into three places, which is how the three comparisons this file exists for came to
 * disagree. The record is tools/release/product-identity.json - the same file tools/release/product_identity.py
 * reads, so there is one record and two readers rather than two identity modules. A DOCUMENT'S OWN DECLARATION
 * WINS when it makes one; the record is the default for the documents that cannot. A product with no entry has NO
 * definition - not definition zero - and the comparison says so and names the product. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECORD = join(dirname(fileURLToPath(import.meta.url)), 'product-identity.json');

export function identityRecord() {
  try { return JSON.parse(readFileSync(RECORD, 'utf8')); } catch { return { products: {} }; }
}

export function idDefFor(product, declared = null) {
  if (declared !== null && declared !== undefined && String(declared) !== '') {
    const n = Number(declared);
    return Number.isFinite(n) ? { def: n, source: 'declared by the document itself' } : { def: null, source: '' };
  }
  const entry = (identityRecord().products || {})[String(product || '')] || {};
  const n = entry.id_def === undefined ? NaN : Number(entry.id_def);
  return Number.isFinite(n) ? { def: n, source: String(entry.source || 'tools/release/product-identity.json') } : { def: null, source: '' };
}

/* THE PAIR, WITH THE RECORD AS THE DEFAULT. Callers hand the product and, when a side declares one, its own
 * definition; everything else is filled from the record so that a tag, a site and a package for one product are
 * comparable without anybody typing a scheme into three files. */
export function compareIdsFor(product, a, b) {
  const ad = idDefFor(product, a && a.def);
  const bd = idDefFor(product, b && b.def);
  /* A PRODUCT WITH NO ENTRY AND NO DECLARATION IS A FACT ABOUT THE RECORD, AND THE SENTENCE SAYS SO. It would
     otherwise read as a complaint about whichever document happened to be first, which is the wrong place to look:
     the missing thing is the product's entry, and naming it is what tells a reader where to write it. */
  if (ad.def === null && bd.def === null) {
    const id = (a && a.id) || (b && b.id) || 'the id';
    return {
      verdict: 'not-comparable',
      why: `no id definition is recorded for ${product || 'this product'} in tools/release/product-identity.json and neither document declares one, so ${id} cannot be held against anything`,
      product: product || null,
    };
  }
  return compareIds({ ...a, def: ad.def, defSource: ad.source }, { ...b, def: bd.def, defSource: bd.source });
}

const defOf = (side) => {
  const v = side && side.def;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function compareIds(a, b) {
  const ai = a && a.id ? String(a.id) : null;
  const bi = b && b.id ? String(b.id) : null;
  if (!ai || !bi) {
    return { verdict: 'not-comparable', why: `no id on the ${!ai ? (a && a.side) || 'first' : (b && b.side) || 'second'} side, so there is nothing to compare` };
  }
  const ad = defOf(a), bd = defOf(b);
  /* ONE SIDE SILENT IS A FINDING ABOUT THAT DOCUMENT, NOT A PASS. The floor matters: a definition below 3 was
     stamped before the id was required to change with a version bump, so a silent document on the other side of
     a pre-3 stamp is not evidence of anything and the pair is still refused - refusal is the safe direction, and
     the sentence says which document has to start declaring. */
  if (ad === null || bd === null) {
    const silent = ad === null ? ((a && a.side) || 'first') : ((b && b.side) || 'second');
    const other = ad === null ? bd : ad;
    return {
      verdict: 'not-comparable',
      why: `the ${silent} document does not say which id definition produced ${ad === null ? ai : bi}, so it cannot be compared with a definition-${other === null ? 'unknown' : other} id`,
      silent_side: silent,
    };
  }
  if (ad !== bd) {
    return {
      verdict: 'not-comparable',
      why: `the two ids were produced under different definitions (${ad} and ${bd}), so they answer different questions - ${ai} and ${bi} are not evidence about each other`,
      defs: [ad, bd],
    };
  }
  return ai === bi
    ? { verdict: 'same', why: `both ids are ${ai} under definition ${ad}`, def: ad }
    : { verdict: 'different', why: `both ids are definition ${ad} and they differ: ${ai} and ${bi}`, def: ad };
}

const CASES = [
  ['two ids under one definition that agree', { id: 'vabc123', def: 5, side: 'tree' }, { id: 'vabc123', def: 5, side: 'site' }, 'same'],
  ['two ids under one definition that differ', { id: 'vabc123', def: 5, side: 'tree' }, { id: 'vdef456', def: 5, side: 'site' }, 'different'],
  /* THE CORTEX CASE: the same string, two schemes. A comparison that only looked at the strings would call this
     agreement, and one that only looked at the strings' difference would call it a defect. Neither is right. */
  ['THE PLANTED CASE: the same id string under two different definitions is not comparable', { id: 'vabc123', def: 5, side: 'tree' }, { id: 'vabc123', def: 4, side: 'site' }, 'not-comparable'],
  ['different ids under different definitions are not comparable either', { id: 'vabc123', def: 3, side: 'tree' }, { id: 'vdef456', def: 4, side: 'site' }, 'not-comparable'],
  ['a document that declares no definition is not comparable, and it is the one named', { id: 'vabc123', side: 'tree' }, { id: 'vabc123', def: 5, side: 'site' }, 'not-comparable'],
  ['and the other way round, the site is the one named', { id: 'vabc123', def: 5, side: 'tree' }, { id: 'vabc123', side: 'site' }, 'not-comparable'],
  ['an id missing on one side is not comparable', { id: 'vabc123', def: 5, side: 'tree' }, { side: 'site' }, 'not-comparable'],
  ['a definition below the rule floor is still comparable with its own number', { id: 'vabc123', def: 2, side: 'tree' }, { id: 'vabc123', def: 2, side: 'site' }, 'same'],
  /* THE RECORD IS THE DEFAULT, AND A PRODUCT WITH NO ENTRY IS NOT DEFINITION ZERO. The record was filled on
     2027-01-02 from tools/release/build-id.py --resolved-def, so these cases name products by what the record now
     says about them: forge is recorded at 4, and majlis has no entry at all because products.json declares no web
     build for it - which is a finding about that product, not definition zero. */
  ['the product record supplies the definition when neither document declares one (forge)', { id: 'vabc123', side: 'tree' }, { id: 'vabc123', side: 'site' }, 'same', 'forge'],
  ['a product with no entry in the record is not comparable, and it is named', { id: 'vabc123', side: 'tree' }, { id: 'vabc123', side: 'site' }, 'not-comparable', 'majlis'],
  /* A DOCUMENT'S OWN DECLARATION WINS, and when it disagrees with the record the pair is refused rather than
     silently re-labelled: forge's desk copy declares 5 while the product derives 4, and that is exactly the pair
     that must not be called a defect in either id. */
  ['a document that declares its own definition beats the record', { id: 'vabc123', def: 5, side: 'tree' }, { id: 'vabc123', side: 'site' }, 'not-comparable', 'forge'],
  ['and a declaration that agrees with the record is comparable', { id: 'vabc123', def: 4, side: 'tree' }, { id: 'vabc123', side: 'site' }, 'same', 'forge'],
];

function selftest() {
  let bad = 0;
  for (const [name, a, b, want, product] of CASES) {
    const got = product ? compareIdsFor(product, a, b).verdict : compareIds(a, b).verdict;
    if (got !== want) { console.log(`FAIL self-test: ${name} - decided ${got}, expected ${want}`); bad += 1; }
    else console.log(`PASS self-test: ${name}`);
  }
  console.log(bad ? `FAIL: id-scheme: ${bad} of ${CASES.length} cases did not behave` : `id-scheme: ${CASES.length} cases, all as expected`);
  return bad ? 1 : 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (process.argv.includes('--self-test')) process.exit(selftest());
  console.log('usage: id-scheme.mjs --self-test   (compareIds() is called by the comparisons that hold two ids against each other)');
  process.exit(2);
}
