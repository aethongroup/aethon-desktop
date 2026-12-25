#!/usr/bin/env node
/* Does the page a person opens name the version its own feed offers?
 *
 * The hub's web job compares the route with the page it is about to publish - inside the job that publishes
 * it. When that job dies the comparison dies with it: on 2026-12-17 the web job failed on a dropped
 * `datum-hub/` path four runs in a row (#44, #46, #47, with #45 cancelled), and https://datum-hub-4o8.pages.dev
 * kept saying 1.1.11 while the feed answered 1.1.14 - four releases behind, with nothing reading the pair
 * afterwards, because the only thing that read it was the job that had stopped running. A red run asks a
 * person for attention; a page that lags its feed asks for nothing. So this reads the pair on its own.
 *
 * Two disagreements, and both are failures, because they are different bugs with one shape:
 *
 *   the page is behind the feed - it names a build the feed has already replaced. A person who opens the
 *   page is told they are on an older version than the one being offered, and an updater reading the same
 *   route offers them something the page does not describe.
 *
 *   the page is ahead of the feed - it names a build the feed does not offer yet. That is the 1.1.10 case:
 *   a page deployed at 10:52:13Z for a release that appeared at 10:54:39Z, so the page named a version that
 *   did not exist for two and a half minutes. Behind is stale; ahead is a promise nobody can keep.
 *
 * Exit: 0 the page names the version the feed offers, 1 they disagree, 3 the pair could not be read at all.
 *
 * Exit 3 is not a green result and this reader does not pretend it is. An unreadable side is retried inside
 * the run - a transient blip must not red a scheduled gate - and after the last read it is still exit 3, with
 * the count in its sentence, because a scheduled check that goes green when it cannot measure is protection
 * that has silently stopped while the dashboard stays calm. That is the same failure this gate exists to catch,
 * in a different costume.
 *
 * Usage: node tools/release/page-vs-feed.mjs --page <build.json url> --route <feed base, e.g. .../version/hub>
 *        [--attempts N] [--pause-ms MS]
 */

/* Versions are compared as numbers, segment by segment. A string comparison is not a smaller version of this
   and it is the trap that looks like it works: "1.1.9" > "1.1.10" as text, so a page one release behind would
   read as ahead and the gate would refuse the healthy case and pass the broken one. */
import { freshRead } from './fresh-read.mjs';

export function parseVersion(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^v/i, '');
  if (!/^\d+(\.\d+)*([-+].*)?$/.test(s)) return null;
  const core = s.split(/[-+]/)[0];
  return core.split('.').map(Number);
}

export function compareVersions(a, b) {
  const A = parseVersion(a);
  const B = parseVersion(b);
  if (!A || !B) return null;
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i += 1) {
    const x = A[i] ?? 0;
    const y = B[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/* The feed answers one document per platform. The page is one page, so the honest question is whether the feed
   offers one version for it: four platforms naming three versions is its own failure and it is not the page's,
   which is why it gets its own sentence rather than being flattened into the first number that parses. */
export function feedVersion(docs) {
  const offered = {};
  const unread = [];
  for (const [platform, doc] of Object.entries(docs)) {
    const v = doc && typeof doc.version === 'string' && doc.version.trim() ? doc.version.trim() : null;
    offered[platform] = v;
    if (!v) unread.push(platform);
  }
  const versions = [...new Set(Object.values(offered).filter(Boolean))];
  /* The document's own timestamp travels with the version so a refusal says which document it refused, not only
     which number: two documents can carry one version and be a day apart. */
  const generated = docs.linux && typeof docs.linux.generated === 'string' ? docs.linux.generated : null;
  return { offered, unread, versions, version: versions.length === 1 ? versions[0] : null, generated };
}

export function decide(pageDoc, feed, pageWhy = null) {
  const pageVersion = pageDoc && typeof pageDoc.version === 'string' ? pageDoc.version.trim() : '';
  const where = pageDoc && pageDoc.commit ? ` (commit ${String(pageDoc.commit).slice(0, 7)}, generated ${pageDoc.generated || 'unknown'})` : '';
  const feedWhere = feed && feed.version ? ` (feed document ${feed.generated || 'generated unknown'})` : '';

  if (!pageVersion) {
    /* A page that could not be read and a page that answered without a version are two different facts, and the
       log has to say which one, because only the second is a defect in the page's own bytes. */
    return { code: 3, kind: 'page-unread',
      line: pageWhy
        ? `COULD-NOT-RUN: the page could not be read (${pageWhy}), so there is nothing to compare with the feed.`
        : 'COULD-NOT-RUN: the page carries no version, so there is nothing to compare with the feed.' };
  }
  if (!feed || feed.versions.length === 0) {
    const which = feed && feed.unread && feed.unread.length ? ` (${feed.unread.join(', ')} unread)` : '';
    return { code: 3, kind: 'feed-unread',
      line: `COULD-NOT-RUN: the feed answered no version on any platform${which}, so the page was not compared with anything.` };
  }
  if (feed.versions.length > 1) {
    return { code: 1, kind: 'feed-split',
      line: `FAIL: the feed offers more than one version - ${feed.versions.join(', ')} - so there is no single number for the page to name.`
        + ` offered: ${JSON.stringify(feed.offered)}` };
  }
  const c = compareVersions(pageVersion, feed.version);
  if (c === null) {
    return { code: 3, kind: 'unparseable',
      line: `COULD-NOT-RUN: the page says '${pageVersion}' and the feed says '${feed.version}', and one of them is not a version this can compare.` };
  }
  if (c === 0) {
    return { code: 0, kind: 'same',
      line: `the page names ${pageVersion}, which is what the feed offers${where}${feedWhere}` };
  }
  if (c < 0) {
    return { code: 1, kind: 'behind',
      line: `FAIL: the page names ${pageVersion}${where} and the feed offers ${feed.version}${feedWhere} - the page is behind the feed.`
        + ' A person opening it is told they are on an older version than the one being offered.' };
  }
  return { code: 1, kind: 'ahead',
    line: `FAIL: the page names ${pageVersion}${where} and the feed offers ${feed.version}${feedWhere} - the page is ahead of the feed.`
      + ' It names a version the feed does not offer, so nothing that reads the feed can match it.' };
}

export const PLATFORMS = ['windows', 'linux', 'linux-deb', 'android'];

export async function readJson(url) {
  /* Every read carries a cache-buster. Measured 2026-12-17 on the ident site: the bare version.json answered the
     previous deploy's document for minutes after a green deploy, so an un-busted read of this pair can report a
     lag that has already been fixed, or hide one that has not. */
  const bust = `${url}${url.includes('?') ? '&' : '?'}cb=${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const res = await freshRead(bust, { signal: ctl.signal });
    if (!res.ok) return { ok: false, why: `answered ${res.status}` };
    return { ok: true, doc: await res.json() };
  } catch (e) {
    return { ok: false, why: e && e.message ? e.message : String(e) };
  } finally {
    clearTimeout(t);
  }
}

/* One measurement is a read of the pair, a verdict, and - when the verdict is "could not read" - another read.
   A disagreement is answered on the first read, because waiting does not change a number that was read. */
export async function measure({
  pageUrl, routeBase,
  read = readJson,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  max = 5,
  pauseMs = 12000,
  log = () => {},
} = {}) {
  let attempt = 1;
  let last = null;
  while (attempt <= max) {
    const docs = {};
    for (const p of PLATFORMS) {
      const r = await read(`${routeBase}/${p}`);
      docs[p] = r.ok ? r.doc : null;
      log(`  read ${attempt}/${max} feed ${p}: ${r.ok ? JSON.stringify({ version: r.doc.version ?? null, generated: r.doc.generated ?? null }) : `could not read (${r.why})`}`);
    }
    const pageRead = await read(pageUrl);
    log(`  read ${attempt}/${max} page: ${pageRead.ok ? JSON.stringify({ version: pageRead.doc.version ?? null, commit: (pageRead.doc.commit || '').slice(0, 7), generated: pageRead.doc.generated ?? null }) : `could not read (${pageRead.why})`}`);
    const verdict = decide(pageRead.ok ? pageRead.doc : null, feedVersion(docs), pageRead.ok ? null : pageRead.why);
    last = { verdict, attempts: attempt };
    if (verdict.code !== 3) return last;
    if (attempt < max) {
      log(`attempt ${attempt}/${max}: ${verdict.line}`);
      log(`  retrying in ${Math.round(pauseMs / 1000)}s - one unreadable read is not yet a fact about the page`);
      await sleep(pauseMs);
    }
    attempt += 1;
  }
  return last;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main() {
  const pageUrl = arg('page');
  const routeBase = arg('route');
  if (!pageUrl || !routeBase) {
    console.error('usage: node tools/release/page-vs-feed.mjs --page <build.json url> --route <feed base, e.g. https://datum-dl.pages.dev/version/hub> [--attempts N] [--pause-ms MS]');
    process.exit(3);
  }
  const max = Number(arg('attempts', '5'));
  const pauseMs = Number(arg('pause-ms', '12000'));

  console.log(`page ${pageUrl}`);
  console.log(`feed ${routeBase}`);
  const { verdict, attempts } = await measure({ pageUrl, routeBase, max, pauseMs, log: console.log });
  if (verdict.code === 3) {
    /* The count belongs in the sentence: "could not read" once is a blip, five times is the page being gone, and
       a reader of the log needs to know which one they are looking at without counting lines. */
    console.log(`${verdict.line} Read ${attempts} times${attempts > 1 ? ` over about ${Math.round(((attempts - 1) * pauseMs) / 1000)}s` : ''}; nothing was measured about the page.`);
  } else {
    console.log(verdict.line);
  }
  process.exit(verdict.code);
}

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('page-vs-feed.mjs');
if (invokedDirectly) main();
