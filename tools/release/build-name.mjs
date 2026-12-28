/* ONE BUILD, ONE NAME - the one comparison, in one place.
 *
 * WHY THIS IS A MODULE. A content id is a hash sliced to a width, and the widths differ per product
 * (tools/release/content-id.json: 12 for alhayat-room, prism, ident, datum-tv, datumhq and eon; 7 for lucid,
 * cortex and forge). Every reader that compares a page's stamp to a worker's cache name has to answer the same
 * question, and until 2026-12-28 each answered it with its own typed width: check-worker-stamp.mjs sliced both
 * sides to eight characters, so eon's page a76bb431204e against its worker eon-va76bb43 read as TWO NAMES FOR
 * ONE BUILD on gate 52224009530, and datum-tv's v29fc16a3ff4f against v29fc16a the same. Both pairs were one
 * build. The same night, three other readers typed a width of their own (stamp-identity.mjs sliced the worker's
 * id to eight before comparing it to the tree's, i18n_restamp.mjs refused a twelve-hex build field as "no build
 * field", cortex-site-behind.yml read a twelve-hex id as "not a build id" and degraded a measurement to NOT
 * MEASURED), and almahdy's manifest reader typed exactly seven.
 *
 * The rule: a shorter name is the same hash truncated, not a different hash, so two names agree when they agree
 * over the SHORTER one. A prefix is the most a worker naming seven hex can prove; a worker that names the full
 * width is the migration's work, not a reader's. Two runs that disagree inside the shorter length still
 * disagree, which is the case that must keep reding.
 *
 * tests/build-name-width.mjs holds the fixture and the sweep that keeps a new reader from typing a width.
 */

export const FLOOR = 7; // the shortest run this fleet has ever published as a content id

/* Strip a leading product prefix, so forge-v05e7b7a and v05e7b7a are the same name. */
export const bare = (id, product) => String(id || '').trim().replace(new RegExp('^' + product + '-'), '');

/* The hex run in a name: v05e7b7a, forge-v05e7b7a, a76bb431204e, eon-va76bb43. Whole run, never a slice. */
export const HEX = /v?([0-9a-f]{7,})/;
export const hexOf = (name) => ((String(name || '').match(HEX) || [])[1] || '');

/* Do two names describe one build? Compared over the shorter name, because the shorter one is a truncation. */
export function sameBuild(a, b) {
  const n = Math.min(String(a || '').length, String(b || '').length);
  return n >= FLOOR && String(a).slice(0, n) === String(b).slice(0, n);
}

const ID = HEX;
const VER = /\d+\.\d+\.\d+/;

/* WHAT A PRODUCT STAMPS DIFFERS, SO THE COMPARISON READS THE NAME EACH ONE USES. Some stamp a build id
 * (forge: v05e7b7a in the page, forge-v05e7b7a in the worker). Some stamp a version in the cache name and the
 * version in the page (the room: alhayat-1.5.56 and alhayat-room-web-1.5.56). So: if both sides carry a build
 * id, those must match; if neither does, the versions must; and a page and a worker that each carry a DIFFERENT
 * kind of name is a disagreement in itself, because nobody can tell from the host which build is live. */
export function compare(product, pageMeta, swCache) {
  if (!pageMeta) return { state: 'UNPROVEN', why: 'the page declares no build stamp, so there is nothing to hold the worker to' };
  if (swCache === null) return { state: 'n/a', why: 'the product ships no service worker cache name' };
  if (!swCache) return { state: 'UNPROVEN', why: 'the worker answered but carries no cache name' };
  const page = bare(pageMeta, product), worker = bare(swCache, product);
  const pid = (page.match(ID) || [])[1] || '', wid = (worker.match(ID) || [])[1] || '';
  if (pid && wid) {
    if (pid === wid) return { state: 'same', why: `page ${pageMeta} and worker ${swCache} are one build` };
    if (sameBuild(pid, wid)) {
      const n = Math.min(pid.length, wid.length);
      return { state: 'same', why: `page ${pageMeta} and worker ${swCache} are one build - the worker names the first ${n} hex of the page's ${Math.max(pid.length, wid.length)}` };
    }
    return { state: 'DISAGREE', why: `page ${pageMeta} and worker ${swCache} are two names for one build` };
  }
  if (pid || wid) {
    return { state: 'DISAGREE', why: `page ${pageMeta} names a build id and worker ${swCache} does not, so the host cannot say which build is live` };
  }
  const pv = (page.match(VER) || [''])[0], wv = (worker.match(VER) || [''])[0];
  if (!pv || !wv) return { state: 'UNPROVEN', why: `page ${pageMeta} and worker ${swCache} carry neither a build id nor a version to compare` };
  return pv === wv
    ? { state: 'same', why: `page ${pageMeta} and worker ${swCache} name one version` }
    : { state: 'DISAGREE', why: `page ${pageMeta} and worker ${swCache} name two versions` };
}
