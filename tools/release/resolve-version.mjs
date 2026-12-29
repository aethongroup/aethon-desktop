#!/usr/bin/env node
/* What tag a product publishes under, from one code path.

    node tools/release/resolve-version.mjs --product eon --family eon-desktop --version 1.12.20
      -> tag=eon-desktop-v1.12.20 version=1.12.20 source=input

    node tools/release/resolve-version.mjs --product ferry --family ferry-android --file ferry/VERSION-ORDER
      -> tag=ferry-android-v0.1.0 version=0.1.0 source=VERSION-ORDER

    node tools/release/resolve-version.mjs --self-test

Two jobs, kept apart on purpose. A version answers "is this newer" and has to be ordered, so a
product that declares a VERSION-ORDER file publishes under it and nobody types it. A build id
answers "is this the same bytes" and stays a content hash, in the asset name and in the app.

A product with no VERSION-ORDER file resolves exactly as it did before: the version its caller
passed, unchanged. That is the default, and the default is what keeps every other product's tags
byte-identical.
*/
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ARGV = process.argv.slice(2);

function arg(name, dflt = '') {
  const i = ARGV.indexOf('--' + name);
  return i >= 0 && i + 1 < ARGV.length ? ARGV[i + 1] : dflt;
}

/* THE FALLBACK IS TIME-BOXED BY THE PAGE'S OWN STAMP, NOT TRUSTED TO STAY UNUSED.
 *
 * version.json carries a stamp that moves by one on every deploy (orion-web-v883 and up), and the deploy
 * from a tree carrying this resolver is the one that first writes the product block. Before that stamp a
 * page legitimately has no block and the web version is the only number there is; from it onwards, a page
 * without a block is a page that lost it - a bad merge, a hand edit, a deploy from an older branch - and
 * reading the web number there would put the drift back with nothing refusing it. So the floor is a stamp,
 * not a date, because a stamp is ordered by the same thing the page is ordered by and cannot be edited by
 * a clock. The window is exactly one deploy wide and closes on its own. */
const PRODUCT_BLOCK_FLOOR_STAMP = 884;

function productBlockState({ hasBlock, stamp, floor = PRODUCT_BLOCK_FLOOR_STAMP }) {
  if (hasBlock) return { ok: true, transition: false };
  const m = /(\d+)\s*$/.exec(String(stamp || '').trim());
  const n = m ? Number(m[1]) : NaN;
  if (!Number.isFinite(n)) {
    return {
      ok: false,
      why: `the page carries no product block and no readable stamp (${stamp ? "'" + stamp + "'" : 'none'}), so whether this is the one deploy before the split or a page that lost the block cannot be told - and a page that cannot say which is not one to number a cut from`,
    };
  }
  if (n >= floor) {
    return {
      ok: false,
      why: `the page (stamp ${stamp}) carries no product block, and the block is written from stamp orion-web-v${floor} onwards: this page has lost it, so reading its web version as the product's would put the drift back`,
    };
  }
  return { ok: true, transition: true };
}

/* resolve() returns {ok, tag, version, versionCode, source} or {ok: false, why}. It never exits, so a
 * case can ask it what it does instead of spawning a process to find out. */
const bumpPatch = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
  if (!m) return '';
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
};

function resolve({ product, family, file = '', given = '', declared = '', declaredSource = '' }) {
  if (!product || !family) return { ok: false, why: 'a product and a tag family are both required' };

  let version = given;
  let source = 'input';

  if (file) {
    if (!existsSync(file)) {
      return { ok: false, why: `${product} declares ${file} but it is not there` };
    }
    const declared = readFileSync(file, 'utf8').trim();
    /* A CALLER THAT PASSES A VERSION THE TREE DOES NOT CARRY IS REFUSED, NOT OVERRIDDEN. The file used to
     * win in silence, so a dispatch could say 0.5.2 while the product was at 0.6.32 and the only evidence
     * was the tag it eventually produced. A version that is quietly replaced is one the dispatcher believes
     * and the release does not, and the two numbers are both facts that belong in the refusal. */
    if (given && declared && given !== declared) {
      return {
        ok: false,
        why: `${product} is at ${declared} in ${file} and the caller passed ${given}: the tree and the dispatch disagree, and neither is silently preferred`,
      };
    }
    version = declared;
    source = file;
  }

  if (declared) {
    /* THE VERSION A SERVED PAGE CARRIES IS THE ONE PLACE IT IS WRITTEN DOWN when the product is a page.
     * A hand-kept VERSION-ORDER beside a product whose page moves on its own is a number somebody can
     * type wrong, and on 26 Dec 2026 orion's page had reached 0.6.42 while the file still said 0.6.32 -
     * the desktop was level with the file and four versions behind the page it packages. A caller that
     * passes a version the page does not carry is refused here for the same reason a caller that
     * disagrees with a file is: neither number is silently preferred. */
    /* THE CUT PUBLISHES THE NUMBER AFTER THE PRODUCT'S, AND ONLY THE NUMBER AFTER IT. The page carries the
     * newest published installer's version; a cut that republished it would ship the same number twice, and a
     * cut that wrote the page would be a second writer of a file the resolver owns. So the cut reads the
     * product version, adds one, and hands that here - and this refuses anything else, including one patch
     * further, so a number cannot drift by arithmetic nobody checked. */
    if (given && given !== declared) {
      const next = bumpPatch(declared);
      if (given !== next) {
        return {
          ok: false,
          why: `${product}'s page carries the product version ${declared} (${declaredSource}) and the caller passed ${given}: a cut publishes ${next || 'the number after it'} and nothing else, so neither number is silently preferred`,
        };
      }
      version = given;
      source = `${declaredSource} (product ${declared}) plus one: the cut's own number`;
    } else {
      version = declared;
      source = declaredSource;
    }
  }

  if (!version) {
    return { ok: false, why: `${product} has no version: no version given and no VERSION-ORDER declared` };
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    return {
      ok: false,
      why: `${product}'s version '${version}' is not ordered (major.minor.patch), so nothing can say which build is newer`,
    };
  }
  const [major, minor, patch] = version.split('.').map(Number);
  if (minor > 999 || patch > 999) {
    return {
      ok: false,
      why: `${product}'s version ${version} cannot become a versionCode: minor and patch must stay under 1000 or the installer's number would wrap and an older build could install over a newer one`,
    };
  }
  return {
    ok: true,
    tag: `${family}-v${version}`,
    version,
    versionCode: major * 1000000 + minor * 1000 + patch,
    source,
  };
}

function selfTest() {
  let ran = 0;
  let failed = 0;
  const case_ = (name, ok) => {
    ran += 1;
    if (ok) {
      console.log(`PASS self-test: ${name}`);
    } else {
      failed += 1;
      console.log(`SELF-TEST FAIL: ${name}`);
    }
  };

  // A product with no file resolves exactly as it did before this existed: the default that keeps
  // every other product's tags byte-identical, and the case that would break first.
  const eon = resolve({ product: 'eon', family: 'eon-desktop', given: '1.12.20' });
  case_('a product with no VERSION-ORDER keeps the tag its caller passed',
    eon.ok && eon.tag === 'eon-desktop-v1.12.20' && eon.version === '1.12.20');

  const lucid = resolve({ product: 'lucid', family: 'lucid-desktop', given: '1.10.21' });
  case_('a second product with no file is unchanged too',
    lucid.ok && lucid.tag === 'lucid-desktop-v1.10.21');

  // The refusal this file exists for: a content hash where a version belongs. "a" sorts above "3",
  // so a hash-ordered release tells a person they are up to date when they are not.
  const hash = resolve({ product: 'ferry', family: 'ferry-android', given: 'v2e0466f' });
  case_('a hash where a version belongs is refused',
    !hash.ok && /not ordered/.test(hash.why));

  const wrap = resolve({ product: 'x', family: 'x', given: '1.0.1000' });
  case_('a version whose patch would wrap the versionCode is refused',
    !wrap.ok && /cannot become a versionCode/.test(wrap.why));

  const none = resolve({ product: 'x', family: 'x' });
  case_('a product with neither a version nor a file is refused',
    !none.ok && /no version/.test(none.why));

  // The refusal this change exists for: a caller version that disagrees with the tree.
  const dir = mkdtempSync(join(tmpdir(), 'resolve-version-'));
  const vfile = join(dir, 'VERSION-ORDER');
  writeFileSync(vfile, '0.6.32\n');
  const agree = resolve({ product: 'orion', family: 'orion-desktop', file: vfile, given: '0.6.32' });
  case_('a caller that passes the version the tree carries resolves to it',
    agree.ok && agree.version === '0.6.32' && agree.tag === 'orion-desktop-v0.6.32');
  const silent = resolve({ product: 'orion', family: 'orion-desktop', file: vfile, given: '' });
  case_('an empty caller version reads the file and is not a disagreement',
    silent.ok && silent.version === '0.6.32' && silent.source === vfile);
  const disagree = resolve({ product: 'orion', family: 'orion-desktop', file: vfile, given: '0.5.2' });
  case_('a caller version the tree does not carry is refused, naming both numbers',
    !disagree.ok && /0\.6\.32/.test(disagree.why) && /0\.5\.2/.test(disagree.why));

  const fromPage = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'https://orion-2t5.pages.dev/version.json', given: '' });
  case_('a version read from the page the build packages resolves to it, and names the page as its source',
    fromPage.ok && fromPage.version === '0.6.42' && fromPage.tag === 'orion-desktop-v0.6.42' && /version\.json$/.test(fromPage.source));
  const pageAgree = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'page', given: '0.6.42' });
  case_('a caller that passes the version the page serves is accepted',
    pageAgree.ok && pageAgree.version === '0.6.42');
  /* THE CUT'S OWN NUMBER: one patch above the product's, accepted; anything else refused. */
  const oneUp = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'https://x/version.json', given: '0.6.43' });
  case_('a cut one patch above the product version is accepted and names the page as its base',
    oneUp.ok && oneUp.version === '0.6.43' && /plus one/.test(oneUp.source));
  const twoUp = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'https://x/version.json', given: '0.6.44' });
  case_('a cut two patches above the product version is refused, naming both',
    !twoUp.ok && /0\.6\.42/.test(twoUp.why) && /0\.6\.44/.test(twoUp.why));
  const behind = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'https://x/version.json', given: '0.6.41' });
  case_('a cut below the product version is refused',
    !behind.ok);
  const pageDisagree = resolve({ product: 'orion', family: 'orion-desktop', declared: '0.6.42', declaredSource: 'page', given: '0.6.32' });
  case_('a caller version the page does not serve is refused, naming both numbers',
    !pageDisagree.ok && /0\.6\.42/.test(pageDisagree.why) && /0\.6\.32/.test(pageDisagree.why));

  /* THE FALLBACK'S FLOOR: one deploy wide, closed by the page's own stamp. */
  const beforeFloor = productBlockState({ hasBlock: false, stamp: 'orion-web-v883' });
  case_('a page stamped before the block existed falls back, and says it is the transition',
    beforeFloor.ok && beforeFloor.transition === true);
  const atFloor = productBlockState({ hasBlock: false, stamp: 'orion-web-v884' });
  case_('a page stamped at the floor with no product block is refused, naming the stamp it lost',
    !atFloor.ok && /v884/.test(atFloor.why));
  const afterFloor = productBlockState({ hasBlock: false, stamp: 'orion-web-v900' });
  case_('a page stamped well after the floor with no block is refused too',
    !afterFloor.ok && /lost it/.test(afterFloor.why));
  const withBlock = productBlockState({ hasBlock: true, stamp: 'orion-web-v900' });
  case_('a page that carries the block is read normally whatever its stamp',
    withBlock.ok && withBlock.transition === false);
  const unstamped = productBlockState({ hasBlock: false, stamp: '' });
  case_('a page with no block and no stamp is refused rather than guessed at',
    !unstamped.ok && /no readable stamp/.test(unstamped.why));

  const missing = resolve({ product: 'x', family: 'x', file: '/nonexistent/VERSION-ORDER' });
  case_('a declared VERSION-ORDER that is not there is refused',
    !missing.ok && /is not there/.test(missing.why));

  const ok = resolve({ product: 'ferry', family: 'ferry', given: '0.1.1' });
  case_('an ordered version becomes a tag and a versionCode',
    ok.ok && ok.tag === 'ferry-v0.1.1' && ok.versionCode === 1001);

  console.log(`self-test: ${ran - failed}/${ran}`);
  return failed === 0 ? 0 : 1;
}

if (ARGV.includes('--self-test')) {
  process.exit(selfTest());
}

const product = arg('product');
const family = arg('family');
/* THE PAGE IS READ HERE, ONCE, AND ITS FAILURE IS COULD-NOT-RUN. A build that cannot read the page it
 * packages has no version, and falling back to a file beside the product is how the two numbers drift
 * apart in the first place. Exit 3, naming the URL, and nothing is built. */
const pageUrl = arg('from-page');
let declared = '';
let declaredSource = '';
if (pageUrl) {
  try {
    const r = await fetch(pageUrl, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    /* THE PRODUCT BLOCK IS AN OUTPUT OF A RELEASE, NEVER AN INPUT TO ONE. This used to read
     * `product.version` as the number a cut counts from, and that made the desktop version its own history:
     * the block is written BY the last desktop release, so reading it back means every cut numbers itself one
     * above the previous cut and never reaches the number the product is actually on. Measured 2026-12-29 on
     * ORION: the shell's version was 0.6.90 (the tree's VERSION-ORDER and the page's top-level `version` both
     * said so) while the block still said 0.6.42 from the last desktop release, so a cut dispatched with no
     * version input published 0.6.43 - a number nobody chose, 47 versions behind its own shell.
     * The block's PRESENCE still decides whether this page is old enough to need the transition fallback; its
     * VALUE is not read as an input. */
    const pv = j.product && j.product.version ? String(j.product.version).trim() : '';
    const state = productBlockState({ hasBlock: !!pv, stamp: j.stamp });
    if (!state.ok) {
      console.error(`FAIL: ${pageUrl}: ${state.why}`);
      process.exit(1);
    }
    if (state.transition) {
      /* ONE DEPLOY WIDE, AND IT SAYS SO IN THE LOG. A fallback nobody can see is the same as no floor. */
      console.log(`TRANSITION: the page (stamp ${j.stamp || 'none'}) has no product block yet, so this cut reads the web version ${j.version} once; from stamp orion-web-v${PRODUCT_BLOCK_FLOOR_STAMP} onwards a page without the block is refused`);
    }
    /* THE SHELL'S NUMBER IS THE PRODUCT'S. The top-level `version` moves with the shell, and the release writes
     * `product.version` on the way out - so a cut publishes the shell's number UNCHANGED. That is not a no-op:
     * it states that the shell has already moved past the last release, and a reader who does not know that
     * will read the absence of a bump as a bug and add one back. */
    declared = String(j.version || '').trim() || pv;
    if (!declared) throw new Error('the page version.json carries no version and no product version');
    declaredSource = pageUrl;
  } catch (e) {
    console.error(`COULD-NOT-RUN: ${pageUrl} could not be read (${e.message}), so the version this build would carry is not known - nothing is built on a guess`);
    process.exit(3);
  }
}
const out = resolve({ product, family, file: arg('file'), given: arg('version'), declared, declaredSource });
if (!out.ok) {
  console.error(`FAIL: ${out.why}`);
  process.exit(/both required/.test(out.why) ? 2 : 1);
}
console.log(`tag=${out.tag}`);
console.log(`version=${out.version}`);
console.log(`versionCode=${out.versionCode}`);
console.log(`source=${out.source}`);
