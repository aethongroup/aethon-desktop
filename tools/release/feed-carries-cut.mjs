#!/usr/bin/env node
/* A publish is not finished when the release exists. It is finished when the feed carries what it published.
 *
 * Measured 2026-12-26: 1.5.259 was published at 15:32:41Z and datum-dl still advertised 1.5.258 at 15:38,
 * because the feed's deploy is gated on refs/heads/main and the release event fires the generation on the TAG
 * ref. Nothing failed. The feed simply kept advertising the previous version until an unrelated push to main
 * happened to carry it, and a person installing from the page got an old APK and reported a bug already fixed.
 *
 * The workflows now ask for a generation on main as part of publishing. Asking is not proof: a dispatch returns
 * 204 whether or not the generation reads this release, and the generation takes minutes. So this reads the
 * feed back and says whether the row names the cut, waiting for it inside a bounded window rather than
 * assuming it.
 *
 * Usage:
 *   node tools/release/feed-carries-cut.mjs --product alhayat-room --version 1.5.329 [--platform android]
 *   node tools/release/feed-carries-cut.mjs --self-test
 *
 * IT READS THE ROUTE AN INSTALLER READS, AND IT PRINTS THE STAMP IT READ. Measured 2026-12-28 in
 * alhayat-room-android-publish run 52386253454: the cut published 1.5.335 at 21:16:19Z, the document that
 * carries it was generated at 21:16:56Z, and this tool read 1.5.329 at 21:21 and again at 21:36 - so it was
 * not reading what the host serves. A check that can only say which number it saw cannot tell "the host is
 * behind" from "I read an old copy". The per-product route is computed on every request (its own
 * cache-control says no-store) and carries the tag, the published time and the digest, so it is both the
 * installer's view and the evidence. Every read now prints that stamp, pass or fail.
 *
 * Options: --feed URL (default https://datum-dl.pages.dev/versions.json), --match-tag (a web package's row names
 *          the build in its tag rather than its version), --timeout SECONDS (default 600),
 *          --interval SECONDS (default 20), --json
 *
 * Exit: 0 the feed carries this version, 1 it does not within the window (the last row read is printed),
 *       3 the feed could not be read at all (an inability to look is never a pass).
 */
import process from 'node:process';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === `file://${process.argv[1]}`;
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

/* The row this cut should leave behind. A product's platform rows live under products[name].platforms, and a
 * platform row carries the version it ships. linux-deb is a derived package of linux and is never the row a
 * cut is proven by. */
export function rowsFor(feed, product, platform) {
  const p = feed && feed.products && feed.products[product];
  if (!p) return { found: false, why: `${product} is not in the feed at all`, rows: [] };
  const pl = p.platforms || {};
  const rows = Object.entries(pl)
    .filter(([k, v]) => v && typeof v === 'object' && k !== 'linux-deb' && k !== 'web')
    .map(([k, v]) => ({ platform: k, version: v.version || null, tag: v.tag || null }));
  const want = platform ? rows.filter((r) => r.platform === platform) : rows;
  if (!want.length) return { found: false, why: `${product} carries no ${platform || 'platform'} row`, rows };
  return { found: true, rows: want, why: '' };
}

/* Does the feed carry this version on this platform? Both halves are read: the row has to exist and its
 * version has to be the one this run published. A row that exists at another version is the stale feed this
 * file was written for, and it is named with the version it does carry. */
export function verdict(feed, product, version, platform) {
  const r = rowsFor(feed, product, platform);
  if (!r.found) return { ok: false, reason: r.why, rows: r.rows };
  const hit = r.rows.find((row) => row.version === version);
  if (hit) return { ok: true, reason: `the feed carries ${product} ${hit.platform} ${version}${hit.tag ? ` (tag ${hit.tag})` : ''}`, rows: r.rows };
  const carrying = r.rows.map((row) => `${row.platform} ${row.version || 'no version'}`).join(', ');
  return { ok: false, reason: `the feed carries ${product} ${carrying}, not ${version}`, rows: r.rows };
}

/* The row the route answers with, judged against what this cut published. Pure, so the self-test can plant
 * every arm without a network. A row whose version differs is a failure; a row that carries no version at all
 * is an inability to read, not a mismatch. */
/* WHICH FIELD NAMES THIS CUT. For every platform but web the row's version IS the cut's version, so the
 * version is what is compared. A web package is different: its row carries the PRODUCT version and names the
 * build in its tag, while the publish names the cut by its build id - measured 2026-12-28 in prism-web-release
 * run 52408419768, whose line read "the route carries 1.0.157 (tag prism-web-v98cb3ca), not 9667d51dc97b",
 * a comparison that cannot succeed because a build id never equals a product version. So the caller says which
 * field names its cut, and the tag arm compares the tag or the build inside it and nothing else.
 * Unknown on either side is a refusal, never a pass. */
export function routeVerdict(row, version, opts = {}) {
  if (!row) return { ok: false, why: 'the route answered nothing that can be read as a row' };
  if (opts.matchTag) {
    const want = String(version);
    const tag = typeof row.tag === 'string' ? row.tag : '';
    if (!tag) return { ok: false, why: `the route answered a row with no tag in it, and this cut is named by its tag (${want})` };
    const inside = tag.endsWith('-' + want) || tag.endsWith('-v' + want);
    if (tag === want || inside) {
      return { ok: true, why: `the route carries tag ${tag}, which names this cut (${want})` };
    }
    return { ok: false, why: `the route carries tag ${tag}, which does not name ${want}` };
  }
  if (!row.version) return { ok: false, why: 'the route answered a row with no version in it' };
  if (row.version === version) {
    return { ok: true, why: `the route carries ${row.product || 'this product'} ${row.os || ''} ${row.version}${row.tag ? ` (tag ${row.tag})` : ''}`.replace('  ', ' ') };
  }
  return { ok: false, why: `the route carries ${row.version}${row.tag ? ` (tag ${row.tag})` : ''}, not ${version}` };
}

/* Is the copy I hold too old to describe the release under test? Unknown on either side is NOT stale: an
 * unknown stamp cannot be compared, and calling it stale would be inventing a fact to excuse a red. */
export function staleRead(generatedMs, publishedMs) {
  if (!generatedMs || !Number.isFinite(publishedMs)) return false;
  return generatedMs < publishedMs;
}

/* The route an installer asks: /version/<product>/<os> on the same host as the document. cache-busted, because
 * the point of this read is that no copy between here and the host answers for it. */
async function readRoute(origin, product, platform) {
  const url = `${origin}/version/${encodeURIComponent(product)}/${encodeURIComponent(platform)}?cb=${Date.now()}`;
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  const cacheControl = r.headers.get('cache-control') || '(none)';
  const text = await r.text();
  let row = null;
  try { row = JSON.parse(text); } catch { row = null; }
  return { url, status: r.status, cacheControl, etag: r.headers.get('etag') || '(none)', cfCache: r.headers.get('cf-cache-status') || '(none)', row };
}

/* The document's own generation stamp, read for context only: it never decides the verdict, it is printed so a
 * reader can see whether the document moved even when the route did not. */
async function readDocumentStamp(feedUrl) {
  try {
    const r = await fetch(`${feedUrl}?cb=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
    if (!r.ok) return { line: `document: unreadable (HTTP ${r.status})`, generatedMs: null };
    const d = await r.json();
    const g = d.generated || null;
    const ms = g ? Date.parse(g) : NaN;
    return {
      line: `document: generated=${g || '(no stamp)'} etag=${r.headers.get('etag') || '(none)'} cf-cache-status=${r.headers.get('cf-cache-status') || '(none)'} cache-control=${r.headers.get('cache-control') || '(none)'}`,
      generatedMs: Number.isFinite(ms) ? ms : null,
    };
  } catch (e) {
    return { line: `document: unreadable (${e.message})`, generatedMs: null };
  }
}

const FIXTURES = {
  'the-cut-is-in-the-feed': {
    feed: { products: { room: { platforms: { android: { version: '1.5.329', tag: 'alhayat-room-v1.5.329' }, windows: { version: '1.5.329' } } } } },
    product: 'room', version: '1.5.329', platform: 'android', want: true,
  },
  'the-feed-still-advertises-the-previous-version': {
    feed: { products: { room: { platforms: { android: { version: '1.5.322' } } } } },
    product: 'room', version: '1.5.329', platform: 'android', want: false,
  },
  'another-platform-carrying-it-is-not-this-platform-carrying-it': {
    feed: { products: { room: { platforms: { android: { version: '1.5.322' }, windows: { version: '1.5.329' } } } } },
    product: 'room', version: '1.5.329', platform: 'android', want: false,
  },
  'a-product-the-feed-does-not-carry': {
    feed: { products: {} }, product: 'maktab-library', version: '1.0.1', platform: 'android', want: false,
  },
  'the-route-carries-this-cut': {
    route: { product: 'alhayat-room', os: 'android', version: '1.5.335', tag: 'alhayat-room-android-v1.5.335' }, version: '1.5.335', want: true,
  },
  'the-route-is-a-version-behind': {
    route: { product: 'alhayat-room', os: 'android', version: '1.5.329' }, version: '1.5.335', want: false,
  },
  'a-route-with-no-version-is-not-a-pass': {
    route: { product: 'alhayat-room', os: 'android' }, version: '1.5.335', want: false,
  },
  'a-route-that-answered-nothing-is-not-a-pass': {
    route: null, version: '1.5.335', want: false,
  },
  'the-web-cut-is-named-by-its-tag': {
    route: { product: 'prism', os: 'web', version: '1.0.158', tag: 'prism-web-v9667d51dc97b' }, version: '9667d51dc97b', matchTag: true, want: true,
  },
  'the-old-comparison-cannot-pass-a-web-cut': {
    route: { product: 'prism', os: 'web', version: '1.0.158', tag: 'prism-web-v9667d51dc97b' }, version: '9667d51dc97b', matchTag: false, want: false,
  },
  'a-web-row-whose-tag-names-another-build-is-refused': {
    route: { product: 'prism', os: 'web', version: '1.0.158', tag: 'prism-web-v98cb3ca' }, version: '9667d51dc97b', matchTag: true, want: false,
  },
  'a-web-row-with-no-tag-is-refused': {
    route: { product: 'prism', os: 'web', version: '1.0.158' }, version: '9667d51dc97b', matchTag: true, want: false,
  },
  'the-tag-arm-does-not-accept-a-version-that-only-matches-the-version-field': {
    route: { product: 'prism', os: 'web', version: '9667d51dc97b', tag: 'prism-web-v98cb3ca' }, version: '9667d51dc97b', matchTag: true, want: false,
  },
  'the-derived-deb-is-never-the-row': {
    feed: { products: { room: { platforms: { linux: { version: '1.5.322' }, 'linux-deb': { version: '1.5.329' } } } } },
    product: 'room', version: '1.5.329', platform: 'linux', want: false,
  },
};

function selfTest() {
  let bad = 0;
  for (const [name, c] of Object.entries(FIXTURES)) {
    const v = c.route !== undefined ? routeVerdict(c.route, c.version, { matchTag: Boolean(c.matchTag) }) : verdict(c.feed, c.product, c.version, c.platform);
    const ok = v.ok === c.want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${v.why || v.reason}`}`);
    if (!ok) bad += 1;
  }
  /* The refusals: a feed that cannot be read is exit 3, and a feed with no products is not a pass either. */
  const empty = verdict({ products: {} }, 'room', '1.5.329', 'android');
  if (empty.ok) { console.log('FAIL an empty feed was read as agreement'); bad += 1; }
  else console.log('ok   an empty feed is not agreement: ' + empty.reason);
  /* The stale-read rule, both arms, with the numbers from run 52386253454: a document generated 37s after the
   * release is fresh; the same document against a release published an hour later is stale; and an unknown
   * stamp on either side is not stale. */
  const t = (iso) => Date.parse(iso);
  const stale = [
    ['a document generated after the release is not stale', staleRead(t('2026-12-28T21:16:56Z'), t('2026-12-28T21:16:19Z')), false],
    ['a document generated before the release is stale', staleRead(t('2026-12-28T20:16:56Z'), t('2026-12-28T21:16:19Z')), true],
    ['no stamp is not stale', staleRead(null, t('2026-12-28T21:16:19Z')), false],
    ['no published time is not stale', staleRead(t('2026-12-28T21:16:56Z'), NaN), false],
  ];
  for (const [name, got, want] of stale) {
    const ok = got === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${got}`}`);
    if (!ok) bad += 1;
  }
  if (bad) { console.log(`self-test: FAILED on ${bad} case(s)`); return 1; }
  console.log('self-test: all cases behaved - the cut is found on its own platform, a stale feed and another platform carrying it are both refused, the derived deb is never the row, and an absent product is named');
  return 0;
}

if (IS_PROGRAM && process.argv.includes('--self-test')) process.exit(selfTest());

if (IS_PROGRAM) {
  const product = arg('product', '');
  const version = arg('version', '');
  const platform = arg('platform', '');
  const matchTag = process.argv.includes('--match-tag');
  const feedUrl = arg('feed', 'https://datum-dl.pages.dev/versions.json');
  const timeout = Number(arg('timeout', '600'));
  const interval = Number(arg('interval', '20'));
  if (!product || !version) {
    console.error('usage: feed-carries-cut.mjs --product <name> --version <x.y.z> [--platform <p>] [--feed URL] [--timeout s]');
    process.exit(2);
  }
  const origin = feedUrl.replace(/\/versions\.json$/, '').replace(/\/$/, '');
  const started = Date.now();
  let last = null;
  let reads = 0;
  while (true) {
    reads += 1;
    let feed;
    try {
      /* THE ROUTE FIRST, AND THE STAMP PRINTED WHATEVER IT SAYS. The document below is read only so the log
       * carries the generation it saw; it never decides anything. */
      const route = await readRoute(origin, product, platform);
      console.log(`stamp read ${reads}: url=${route.url.split('?')[0]} status=${route.status} cache-control="${route.cacheControl}" cf-cache-status=${route.cfCache} etag=${route.etag} version=${route.row && route.row.version ? route.row.version : '(none)'}${route.row && route.row.published ? ` published=${route.row.published}` : ''}${route.row && route.row.sha256 ? ` sha256=${String(route.row.sha256).slice(0, 12)}` : ''}`);
      const doc = await readDocumentStamp(feedUrl);
      console.log(`  ${doc.line}`);
      if (route.status !== 200) throw new Error(`the route answered HTTP ${route.status}`);
      /* A STALE READ IS NOT A RED ON THE HOST. Measured 2026-12-28 by the site lane: datum-dl answered
       * cf-cache-status: HIT with the same ETag even with a cache-buster, so a query string does not bypass
       * whatever the edge holds. If the document I read was generated before the release under test was
       * published, the copy I am holding cannot describe that release, and saying the host is behind would be
       * the same lie in the other direction. That is COULD-NOT-RUN, named, with the stamp and ETag in it. */
      const publishedMs = route.row && route.row.published ? Date.parse(route.row.published) : NaN;
      if (staleRead(doc.generatedMs, publishedMs)) {
        console.error(`COULD-NOT-RUN: the document I read was generated ${new Date(doc.generatedMs).toISOString()}, before this cut published at ${new Date(publishedMs).toISOString()} - so the copy in front of me cannot describe this release and nothing is claimed about the host (${doc.line})`);
        process.exit(3);
      }
      const v = routeVerdict(route.row, version, { matchTag });
      if (v.ok) {
        console.log(`OK: ${v.why} - read ${reads} time(s) from ${origin}/version/${product}/${platform}`);
        process.exit(0);
      }
      last = v;
      if (Date.now() - started + interval * 1000 > timeout * 1000) {
        console.error(`FAIL: this cut published ${product} ${version} and the route does not carry it after ${Math.round((Date.now() - started) / 1000)}s (waited against a bound of ${timeout}s, reading every ${interval}s): ${v.why}. The release exists and the route is advertising something else, which is how a person installs an old build and reports a bug already fixed.`);
        process.exit(1);
      }
      await new Promise((s) => setTimeout(s, interval * 1000));
      continue;
    } catch (e) {
      /* A feed that cannot be read is not a stale feed: nothing is known. Only the last read decides this,
       * and the window is bounded, so a host that stays unreadable ends as COULD-NOT-RUN. */
      last = { ok: false, reason: `the route at ${origin}/version/${product}/${platform} could not be read (${e.message})` };
      console.log(`read ${reads}: ${last.reason}`);
      if (Date.now() - started + interval * 1000 > timeout * 1000) {
        console.error(`COULD-NOT-RUN: ${last.reason}, and it stayed unreadable for ${Math.round((Date.now() - started) / 1000)}s - nothing is claimed about this cut's row`);
        process.exit(3);
      }
      await new Promise((s) => setTimeout(s, interval * 1000));
      continue;
    }
    const v = verdict(feed, product, version, platform);
    console.log(`read ${reads} after ${Math.round((Date.now() - started) / 1000)}s: ${v.reason}`);
    if (v.ok) {
      console.log(`OK: ${v.reason} - read ${reads} time(s) from ${feedUrl}`);
      process.exit(0);
    }
    last = v;
    if (Date.now() - started + interval * 1000 > timeout * 1000) {
      console.error(`FAIL: this cut published ${product} ${version} and the feed does not carry it after ${Math.round((Date.now() - started) / 1000)}s (waited against a bound of ${timeout}s, reading every ${interval}s): ${v.reason}. The release exists and the feed is advertising something else, which is how a person installs an old build and reports a bug already fixed.`);
      process.exit(1);
    }
    await new Promise((s) => setTimeout(s, interval * 1000));
  }
}
