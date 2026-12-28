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
 * Options: --feed URL (default https://datum-dl.pages.dev/versions.json), --timeout SECONDS (default 600),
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
  'the-derived-deb-is-never-the-row': {
    feed: { products: { room: { platforms: { linux: { version: '1.5.322' }, 'linux-deb': { version: '1.5.329' } } } } },
    product: 'room', version: '1.5.329', platform: 'linux', want: false,
  },
};

function selfTest() {
  let bad = 0;
  for (const [name, c] of Object.entries(FIXTURES)) {
    const v = verdict(c.feed, c.product, c.version, c.platform);
    const ok = v.ok === c.want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` -> ${v.reason}`}`);
    if (!ok) bad += 1;
  }
  /* The refusals: a feed that cannot be read is exit 3, and a feed with no products is not a pass either. */
  const empty = verdict({ products: {} }, 'room', '1.5.329', 'android');
  if (empty.ok) { console.log('FAIL an empty feed was read as agreement'); bad += 1; }
  else console.log('ok   an empty feed is not agreement: ' + empty.reason);
  if (bad) { console.log(`self-test: FAILED on ${bad} case(s)`); return 1; }
  console.log('self-test: all cases behaved - the cut is found on its own platform, a stale feed and another platform carrying it are both refused, the derived deb is never the row, and an absent product is named');
  return 0;
}

if (IS_PROGRAM && process.argv.includes('--self-test')) process.exit(selfTest());

if (IS_PROGRAM) {
  const product = arg('product', '');
  const version = arg('version', '');
  const platform = arg('platform', '');
  const feedUrl = arg('feed', 'https://datum-dl.pages.dev/versions.json');
  const timeout = Number(arg('timeout', '600'));
  const interval = Number(arg('interval', '20'));
  if (!product || !version) {
    console.error('usage: feed-carries-cut.mjs --product <name> --version <x.y.z> [--platform <p>] [--feed URL] [--timeout s]');
    process.exit(2);
  }
  const started = Date.now();
  let last = null;
  let reads = 0;
  while (true) {
    reads += 1;
    let feed;
    try {
      const r = await fetch(feedUrl, { headers: { 'cache-control': 'no-cache' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      feed = await r.json();
    } catch (e) {
      /* A feed that cannot be read is not a stale feed: nothing is known. Only the last read decides this,
       * and the window is bounded, so a host that stays unreadable ends as COULD-NOT-RUN. */
      last = { ok: false, reason: `the feed at ${feedUrl} could not be read (${e.message})` };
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
      console.error(`FAIL: this cut published ${product} ${version} and the feed does not carry it after ${Math.round((Date.now() - started) / 1000)}s: ${v.reason}. The release exists and the feed is advertising something else, which is how a person installs an old build and reports a bug already fixed.`);
      process.exit(1);
    }
    await new Promise((s) => setTimeout(s, interval * 1000));
  }
}
