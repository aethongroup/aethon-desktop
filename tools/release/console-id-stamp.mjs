#!/usr/bin/env node
/* The console's build id, derived from the page it serves - and the check that refuses a page that moved
 * without one.
 *
 * The id the host answers with lives in the page's own <meta name="build">, and the console's service
 * worker names its cache after it ("sentrix-shell-" plus that value with non-alphanumerics turned into
 * "-"). Until 15 Dec 2026 it was a literal typed into ident-console/src/063-console_default.mjs and copied
 * into the record, reading ident-console/e79cb6a/c466cf19116a: a three-segment shape whose parts cannot be
 * reproduced from this tree at all (e79cb6a is not a commit here, and c466cf19116a is not the page's
 * digest). So a page could change and keep its id, which kept the cache name and left a returning browser
 * holding the shell it already had - the same hole Al-Hayat's service worker had, from the other side.
 *
 * THE SHAPE CHANGES ONCE, HERE. The id becomes ident-console/<digest12>: two segments, no commit. The first
 * page stamped by this tool therefore rotates the cache name from sentrix-shell-ident-console-e79cb6a-
 * c466cf19116a to sentrix-shell-ident-console-<digest12>. That jump is expected, it is the point, and it
 * happens exactly once.
 *
 * What the digest is taken over, and why not the page as served: an id written into the page cannot hash
 * the page that contains it - it would depend on itself, and stamping would never settle. So the digest is
 * taken with the id field blanked (<meta name="build" content="">), which is the same rule
 * tools/release/build-id.py applies to every web tree in this repository ("the id-bearing fields
 * normalised out, because the stamp writes the id into those fields and an id that hashed itself would
 * depend on itself"). The page's own sha256 - the number the record and the deploy compare - is printed
 * beside it, and is a different number on purpose.
 *
 * The page is read out of the built bundle by tools/release/console-page-digest.mjs, which is the only
 * reader of the console_default literal; this file does not have a second copy of that rule.
 *
 *   node ident-console/build.mjs
 *   node tools/release/console-id-stamp.mjs            write the id into the page source and the record
 *   node tools/release/console-id-stamp.mjs --check    refuse a page whose id is not its own digest
 *   node tools/release/console-id-stamp.mjs --self-test
 *
 * Exit: 0 the id is (or was made) the page's own; 1 it is not (--check); 3 nothing was measured.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pageOf, literalOf, resolve } from './console-page-digest.mjs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : dflt; };
const BUNDLE = arg('--bundle', 'ident-console/dist/worker.mjs');
const PAGE = arg('--page', 'ident-console/src/063-console_default.mjs');
const RECORD = arg('--record', 'ident-console/provenance.json');
const CHECK = process.argv.includes('--check');

const META = /<meta name="build" content="([^"]*)">/;

/* The digest is taken over the PAGE, not over the source literal that produces it: the literal holds
 * \uXXXX escapes and the worker resolves them on the way out, so hashing the literal would name a string
 * nobody is ever served. tools/release/console-page-digest.mjs resolves it the same way the worker does,
 * and the resolved text is what gets its id field blanked and hashed. Measured on the first stamping this
 * file did (ident-console/f485746b106f): the host served a7a42320 and the blanked SERVED page hashed
 * d2422a10, which is how the difference between the literal and the page showed up. */
export function idFor(pageText) {
  const blanked = pageText.replace(META, '<meta name="build" content="">');
  return 'ident-console/' + crypto.createHash('sha256').update(Buffer.from(blanked, 'utf8')).digest('hex').slice(0, 12);
}

export function idOfBuiltPage(bundleSource) {
  const lit = literalOf(bundleSource);
  if (!lit.ok) return { ok: false, why: lit.why };
  const page = resolve(lit.literal);
  return { ok: true, id: idFor(page), page };
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const page = '<!doctype html><meta name="build" content="ident-console/old/thing"><p>hello</p>';
  const a = idFor(page);
  const b = idFor(page.replace(META, `<meta name="build" content="${a}">`));
  const ok = a === b && /^ident-console\/[0-9a-f]{12}$/.test(a);
  console.log(ok ? `selftest ok: stamping is a fixed point (${a}) and the id has the two-segment shape`
                 : 'selftest FAILED: stamping moved the id, so it would never settle');
  process.exit(ok ? 0 : 1);
}

if (!fs.existsSync(BUNDLE)) {
  console.log(`COULD-NOT-MEASURE: no built bundle at ${BUNDLE}, so the page this tree serves was not read. Run ident-console/build.mjs first.`);
  process.exit(3);
}
const built = pageOf(fs.readFileSync(BUNDLE, 'utf8'));
if (!built.ok) {
  console.log(`COULD-NOT-MEASURE: the console_default literal could not be read out of ${BUNDLE}: ${built.why}`);
  process.exit(3);
}
const pageText = fs.readFileSync(PAGE, 'utf8');
const m = META.exec(pageText);
if (!m) {
  console.log(`COULD-NOT-MEASURE: ${PAGE} carries no <meta name="build">, so there is no id to compare`);
  process.exit(3);
}
const carried = m[1];
const builtPage = idOfBuiltPage(fs.readFileSync(BUNDLE, 'utf8'));
if (!builtPage.ok) {
  console.log(`COULD-NOT-MEASURE: the page could not be resolved out of ${BUNDLE}: ${builtPage.why}`);
  process.exit(3);
}
const want = builtPage.id;
/* The page the tree will serve is the resolved page with THIS id in it, not the one it was built with: the id
   is part of the bytes, so hashing the page as built names a page nobody will be served once the stamp lands.
   The id itself is blanked before hashing, which is why it is a fixed point and this does not chase itself. */
const finalPage = builtPage.page.replace(META, `<meta name="build" content="${want}">`);
const pageSha = crypto.createHash('sha256').update(Buffer.from(finalPage, 'utf8')).digest('hex');
const pageBytes = Buffer.byteLength(finalPage, 'utf8');

if (CHECK) {
  if (carried !== want) {
    console.log(`FAIL: the page this tree builds carries ${carried}, but its own digest is ${want}.`);
    console.log(`      The page is ${pageBytes} bytes, sha256 ${pageSha}.`);
    console.log(`      A page that changes without a restamp keeps its id, and the console's service worker names its cache after that id - so a returning browser keeps the shell it already had. Run: node tools/release/console-id-stamp.mjs`);
    process.exit(1);
  }
  /* The id check above reads the page source. It cannot see the record, and on 16 December that mattered: a
     commit carried a record naming 398,660 bytes / 4b2dad30 while the same tree built 399,633 / 92c48662, and
     every check stayed green because none of them read the record. The deploy compares the record, so a stale
     record was a failure waiting for the slowest possible place to surface.
     What is compared here is the DECLARED page - what this tree builds, written by this tool - not the deployed
     page, which is a different fact (the deploy writes it after it serves the bytes). Conflating the two would
     fail every release whose record still names yesterday's deployment, which is the normal state at commit
     time. The deployed number is printed beside it so a reader can see both. */
  if (!fs.existsSync(RECORD)) {
    console.log(`FAIL: ${RECORD} is missing, so the record this deploy compares was not read at all`);
    process.exit(1);
  }
  const rec = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
  const page = rec.worker && rec.worker.page ? rec.worker.page : {};
  const declaredBytes = page.declared_bytes;
  const declaredSha = page.declared_sha256;
  if (declaredBytes === undefined || declaredSha === undefined) {
    console.log(`FAIL: ${RECORD} declares no page for this tree (page.declared_bytes / page.declared_sha256).`);
    console.log(`      This tree builds ${pageBytes} bytes, sha256 ${pageSha}. Run this tool without --check to declare it.`);
    process.exit(1);
  }
  if (declaredBytes !== pageBytes || declaredSha !== pageSha) {
    console.log(`FAIL: the record declares a page this tree does not build.`);
    console.log(`      record: ${declaredBytes} bytes, sha256 ${declaredSha}`);
    console.log(`      tree:   ${pageBytes} bytes, sha256 ${pageSha}`);
    console.log(`      Run this tool without --check on this tree, and commit the record with the page it names.`);
    process.exit(1);
  }
  /* A record can hold two deployed answers to one question, and then the day someone compares them is the day
     nobody can tell which is true. Measured 16 Dec: worker.page carried a 9 Dec fetch (270826 bytes / 829a1317)
     beside the deploy's own readback in .page (401955 / 20a8aca7), and the argument over which number was right
     was really an argument over which file each one described. One record, one served pair: .page is written by
     the deploy after the host answers, so a second pair beside it is either stale or a different artifact. */
  const fresh = rec.page || {};
  if (page.sha256 && fresh.served_sha256 && page.sha256 !== fresh.served_sha256) {
    console.log(`FAIL: ${RECORD} holds two deployed page readbacks that disagree.`);
    console.log(`      worker.page.sha256 ${page.sha256} (fetched ${page.fetched_at || 'at an unrecorded time'})`);
    console.log(`      .page.served_sha256 ${fresh.served_sha256} (fetched ${fresh.fetched_at || 'at an unrecorded time'})`);
    console.log(`      Only one can be the page the host serves. Keep .page, which the deploy writes after the host answers, and drop the other.`);
    process.exit(1);
  }

  const deployed = page.sha256 ? ` (deployed: ${page.sha256})` : '';
  console.log(`id ok: ${carried} is the digest of the page this tree builds (${pageBytes} bytes, sha256 ${pageSha}${deployed})`);
  process.exit(0);
}

if (carried === want) {
  console.log(`unchanged: ${carried} is already the digest of the page this tree builds`);
} else {
  fs.writeFileSync(PAGE, pageText.replace(META, `<meta name="build" content="${want}">`));
  console.log(`stamped: ${PAGE} now carries ${want} (was ${carried})`);
}

if (fs.existsSync(RECORD)) {
  const rec = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
  if (rec.worker && rec.worker.page) {
    let changed = false;
    if (rec.worker.page.build !== want) { rec.worker.page.build = want; changed = true; }
    /* The declared page is what this tree builds; the record's page.sha256 stays the deployed readback, which
       the deploy writes after it serves the bytes. Two facts, two fields, so --check can compare one of them
       without lying about the other. */
    /* A deployed readback belongs in .page, which the deploy writes after the host answers. This tool used to
       leave an older one behind at worker.page.sha256/bytes/fetched_at - on 16 Dec a 9 Dec anonymous fetch
       (270826 / 829a1317) sat beside the deploy's own 401955 / 20a8aca7 and the two disagreed, so --check
       refused and no reader could tell which number described what. This tool cannot take a readback from the
       live page, so it must not keep one: anything it did not fetch itself is dropped here, by name. */
    for (const stale of ['sha256', 'bytes', 'fetched_at']) {
      if (stale in rec.worker.page) {
        delete rec.worker.page[stale];
        changed = true;
        console.log(`dropped worker.page.${stale}: this tool cannot read the live page, and the deployed readback lives in .page`);
      }
    }
    if (rec.worker.page.declared_bytes !== pageBytes || rec.worker.page.declared_sha256 !== pageSha) {
      rec.worker.page.declared_bytes = pageBytes; rec.worker.page.declared_sha256 = pageSha; changed = true;
    }
    if (changed) {
      fs.writeFileSync(RECORD, JSON.stringify(rec, null, 1) + '\n');
      console.log(`recorded: ${RECORD} worker.page.build is ${want}, declared page ${pageBytes} bytes / ${pageSha}`);
    }
  }
}
console.log(`page ${pageBytes} bytes, sha256 ${pageSha} (the number the record and the deploy compare)`);
