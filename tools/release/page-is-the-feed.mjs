#!/usr/bin/env node
/* The download page must be the feed, on every name a person can reach it by.
 *
 * Measured 2026-12-25: datum-dl.pages.dev served a page generated 00:37 that still said Al-Hayat Room
 * 1.5.180 on desktop and 1.5.177 on mac while the feed said 1.5.201. datum-dl is the host the feed's own
 * door URLs name, so it is the address most likely handed to a person, and it can show an older number
 * than the app's own updater would install - the same shape as an app going back to an old version.
 *
 * Nothing compared the two. dl-three-ways compares a row across sheet, feed, route and release, which is a
 * different question: it asks whether four sources name one version, not whether the page a person opens
 * says the generation the feed was built at. A page can agree row by row with a feed it is a day behind.
 *
 * So this asks the two questions the page alone can answer:
 *   the STAMP  - the page states the generation it was built from, and it is the feed's own `generated`;
 *   the ROWS   - every version the feed calls a build is printed on that product's part of the page;
 *   the NAMES  - each host is either the canonical one or a redirect onto it, never a second copy. A copy
 *                is the failure mode that started this: two documents, one of them older, both answering.
 *
 * usage:
 *   node tools/release/page-is-the-feed.mjs [--feed URL] [--canonical URL] [--host URL ...] [--json]
 *   offline, for the cases: --feed-file F --page-file F   (one host, compared against the feed)
 * exit 0: every host is the canonical one or a redirect to it, every page states the feed's generation and
 *         prints every build version the feed names;
 * exit 1: at least one of those is false, each named with the number on both sides;
 * exit 3: the feed or a page could not be read, so nothing was measured.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const many = (k) => args.reduce((out, a, i) => (a === '--' + k ? [...out, args[i + 1]] : out), []);

const FEED = opt('feed', 'https://datum-dl.pages.dev/versions.json');
const CANONICAL = opt('canonical', 'https://datum-dl.pages.dev/');
const HOSTS = many('host').length ? many('host') : ['https://datum-dl.pages.dev/', 'https://aethon-dl.aethongroup.workers.dev/', 'https://datum-dl.aethongroup.workers.dev/'];
const JSONOUT = args.includes('--json');

/* A page states its generation twice: a meta tag a machine reads and a sentence a person reads. Both are
   the same instant, and a page that states neither cannot be checked against a feed at all. */
function stampOf(html) {
  const meta = /name="generated"\s+content="([^"]+)"/.exec(html);
  if (meta) return meta[1];
  const said = /generated \(([^)]+)\)/.exec(html);
  return said ? said[1] : '';
}


/* A ROW THAT IS NOT ITS PRODUCT'S NEWEST BUILD HAS TO SAY SO ON THE ROW, AND THIS READS THE SERVED DOCUMENT.
 *
 * 2026-12-26: derive-downloads.mjs had computed row.behindProduct since 2026-12-24 and its self-test asserted the
 * annotation both ways, and the served page carried no marker at all - alhayat-room's two macOS rows read 1.5.247
 * three lines under windows, AppImage and deb all saying 1.5.254. A test that asserts on the deriver proves the
 * deriver; it proves nothing about what a visitor reads. So the assertion lives here, on the HTML the host serves,
 * and it needs nothing from the feed: within one product's section the highest version printed is the newest this
 * page offers, and every lower row must carry the marker.
 *
 * It is not a check that a product's rows agree - a product legitimately has a Mac row a release behind when the
 * Mac leg did not run. It is a check that the page SAYS so. */
function cmpVersion(a, b) {
  const pa = String(a).split(/[.+-]/);
  const pb = String(b).split(/[.+-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] === undefined ? '0' : pa[i];
    const y = pb[i] === undefined ? '0' : pb[i];
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) { if (Number(x) !== Number(y)) return Number(x) - Number(y); continue; }
    if (x !== y) return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

export function unmarkedBehindRows(html) {
  const out = [];
  const marks = [...html.matchAll(/<section>[\s\S]*?<h2>([^<]*)<\/h2>/g)];
  for (let i = 0; i < marks.length; i++) {
    const label = marks[i][1].trim();
    const from = marks[i].index;
    const to = i + 1 < marks.length ? marks[i + 1].index : html.length;
    const body = html.slice(from, to);
    const rows = [...body.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => m[0]).filter((row) => /<span class="ver">/.test(row));
    const versions = rows.map((row) => {
      const m = /<span class="ver">([^<]*)<\/span>/.exec(row);
      return m ? m[1].trim() : '';
    }).filter((v) => /^\d+(\.\d+)+/.test(v));
    if (versions.length < 2) continue;
    const newest = versions.reduce((best, v) => (cmpVersion(v, best) > 0 ? v : best), versions[0]);
    rows.forEach((row, idx) => {
      const v = versions[idx];
      if (!v || cmpVersion(v, newest) >= 0) return;
      if (!/class="behind"/.test(row)) {
        out.push(`${label}: a row serves ${v} while this page serves ${newest} for the same product, and the row does not say so`);
      }
    });
  }
  return out;
}

/* The product sections, by the label the feed gives them. A version is printed as <span class="ver">X</span>
   inside the section for that product, so the section decides which product a number belongs to - a page
   wide set of numbers would let one product's version answer for another's. */
function sectionsOf(html) {
  const out = new Map();
  const marks = [...html.matchAll(/<section>[\s\S]*?<h2>([^<]*)<\/h2>/g)];
  for (let i = 0; i < marks.length; i++) {
    const label = marks[i][1].trim();
    const from = marks[i].index;
    const to = i + 1 < marks.length ? marks[i + 1].index : html.length;
    const body = html.slice(from, to);
    out.set(label, [...body.matchAll(/<span class="ver">([^<]*)<\/span>/g)].map((m) => m[1].trim()));
  }
  return out;
}

/* What the feed says a person can install: state "build" only. A withheld or retired row is a row the page
   is right not to print, and counting it would make this check demand a link to something nobody may have. */
function buildsOf(feed) {
  const out = [];
  for (const [key, product] of Object.entries((feed && feed.products) || {})) {
    const label = String(product.label || key);
    const versions = new Set();
    for (const row of Object.values(product.platforms || {})) {
      if (row && row.state === 'build' && row.version) versions.add(String(row.version));
    }
    out.push({ key, label, versions: [...versions] });
  }
  return out;
}

/* WHY A FAMILY IS ABSENT IS A DECISION WITH A DATE, and it already lives in one file that the generator,
   the in-workflow version-document gate and the page-version check all read. This check printed the absent
   families as a bare list on every run - seven of them on 2026-12-25 - which reads as a mystery and cost a
   person a question: every one of the seven had a recorded reason, from the user's own «شيل اوريون» to a
   retirement to a product that has no build yet. So the reason is printed beside the name, and a family
   that is absent, has a build, and has no recorded reason is the failure - that is the only absence
   nobody chose. */
function unlistedFrom(file) {
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    return { map: new Map((doc.products || []).map((e) => [String(e.product), e])), error: '' };
  } catch (e) {
    return { map: null, error: e.code === 'ENOENT' ? 'the file is not there' : e.message };
  }
}

/* WHERE THE LIST LIVES, AND WHY THAT IS NOT A DETAIL.
 *
 * This was `new URL('./unlisted-products.json', import.meta.url)` - beside the script - and a missing file
 * threw, was caught, and became an empty map. An empty map says "no product is absent on purpose", so every
 * family the page does not offer was reported as a product nobody had explained. Run from a directory where
 * that file was absent, the same tree produced three findings against a page that was correct; run with it,
 * the same tree passed. Measured on 2026-12-26: an ORBIT alarm raised from /tmp and retracted five minutes
 * later from a directory holding the file.
 *
 * So: the path is resolved from the repository root, not from the script and not from the working directory,
 * and a list that could not be read is COULD-NOT-RUN naming the path rather than an empty list. An unreadable
 * list and an empty list must never produce the same word.
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const UNLISTED_PATH = join(ROOT, 'tools/release/unlisted-products.json');
const UNLISTED_READ = unlistedFrom(UNLISTED_PATH);
const UNLISTED = UNLISTED_READ.map;

let notOfferedNote = '';

export function judge({ feed, page, finalUrl, canonical, unlisted = UNLISTED }) {
  if (!unlisted) throw new Error('the unlisted-products list was not read, so a product the page does not offer cannot be called absent on purpose or absent by accident');
  const bad = [];
  notOfferedNote = '';
  const feedStamp = String(feed.generated || '');
  const pageStamp = stampOf(page);
  if (!feedStamp) bad.push('the feed states no generated instant, so there is nothing for a page to be equal to');
  if (!pageStamp) bad.push('the page states no generation of its own, so a reader cannot tell how old it is');
  if (feedStamp && pageStamp && Date.parse(pageStamp) !== Date.parse(feedStamp)) {
    bad.push(`the page was built from ${pageStamp} and the feed was generated ${feedStamp}: the page is a different generation and can show older numbers`);
  }
  const sections = sectionsOf(page);
  const lower = new Map([...sections].map(([k, v]) => [k.toLowerCase(), v]));
  const notOffered = [];
  for (const b of buildsOf(feed)) {
    /* THE PAGE OFFERS A CURATED LIST, and the feed carries more products than it offers. So a product with no
       section is named and counted, not failed: dropping one from the page is a decision somebody makes, and a
       check that failed on it would be demanding a link to a thing nobody chose to offer. What is refused is a
       product the page DOES offer disagreeing with the feed. */
    const printed = lower.get(String(b.label).toLowerCase()) || lower.get(String(b.key).toLowerCase());
    if (!printed) {
      const why = unlisted && unlisted.get(b.key);
      if (!b.versions.length) {
        // Nothing to download: absent is the only thing a page could say about it, so it is named and not
        // judged - with its reason when one is recorded, which is how a product waiting for its first build
        // stops reading as an oversight.
        notOffered.push(`${b.key} (no build to offer)${why ? ` - ${why.reason}` : ''}`);
        continue;
      }
      if (why) { notOffered.push(`${b.key} (${b.versions.join(', ')}) - ${why.reason} (since ${why.since})`); continue; }
      bad.push(`${b.key} has a build (${b.versions.join(', ')}) and no section on this page, and no reason is recorded for it in tools/release/unlisted-products.json - a family absent by accident is the gap this check exists for`);
      continue;
    }
    for (const v of b.versions) {
      if (!printed.includes(v)) bad.push(`${b.key}: the feed calls ${v} a build and the page prints ${[...new Set(printed)].join(', ') || 'nothing'} for it`);
    }
  }
  for (const line of unmarkedBehindRows(page)) bad.push(line);
  if (notOffered.length) notOfferedNote = `not offered on this page: ${notOffered.join('; ')}`;
  if (canonical && finalUrl && finalUrl.replace(/\/+$/, '') !== canonical.replace(/\/+$/, '')) {
    bad.push(`this host served its own copy from ${finalUrl} instead of redirecting to ${canonical}: two documents answer, and the older one can be the one a person gets`);
  }
  return bad;
}

if (args.includes('--self-test') && IS_PROGRAM) {
  let n = 0;
  const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} self-test: ${m}`); if (!c) n++; };
  const feed = { generated: '2026-12-25T08:24:13.328Z', products: {
    'alhayat-room': { label: 'Al-Hayat Room', platforms: { windows: { state: 'build', version: '1.5.183' }, android: { state: 'build', version: '1.5.201' } } },
    orbit: { label: 'ORBIT', platforms: { windows: { state: 'build', version: '0.6.32' }, mac: { state: 'withheld', version: '0.6.99' } } } } };
  const page = (stamp, alhayat, orbit) => `<meta name="generated" content="${stamp}">`
    + `<section><h2>Al-Hayat Room</h2>${alhayat.map((v) => `<span class="ver">${v}</span>`).join('')}</section>`
    + `<section><h2>ORBIT</h2>${orbit.map((v) => `<span class="ver">${v}</span>`).join('')}</section>`;
  const canon = 'https://datum-dl.pages.dev/';
  const NO_UNLISTED = new Map();   // the self-test must not depend on a file on disk: it runs anywhere

  const good = page(feed.generated, ['1.5.183', '1.5.201'], ['0.6.32']);
  ok(judge({ feed, page: good, finalUrl: canon, canonical: canon, unlisted: NO_UNLISTED }).length === 0, 'a page of the feed\'s own generation, printing every build version, passes');

  const stale = judge({ feed, page: page('2026-12-25T00:37:00Z', ['1.5.183', '1.5.201'], ['0.6.32']), finalUrl: canon, canonical: canon, unlisted: NO_UNLISTED });
  ok(stale.length === 1 && /different generation/.test(stale[0]), 'a page one generation behind is refused, and says both instants');

  const old = judge({ feed, page: page(feed.generated, ['1.5.180', '1.5.177'], ['0.6.32']), finalUrl: canon, canonical: canon, unlisted: NO_UNLISTED });
  ok(old.length === 2 && old.every((m) => /the feed calls/.test(m)), 'a page printing an older number for a build is refused once per number');

  const withheld = judge({ feed, page: page(feed.generated, ['1.5.183', '1.5.201'], ['0.6.32', '0.6.99']), finalUrl: canon, canonical: canon, unlisted: NO_UNLISTED });
  ok(withheld.length === 0, 'a withheld row printed on the page is not a disagreement: the feed does not call it a build');

  const copy = judge({ feed, page: good, finalUrl: 'https://aethon-dl.aethongroup.workers.dev/', canonical: canon, unlisted: NO_UNLISTED });
  ok(copy.length === 1 && /served its own copy/.test(copy[0]), 'a host serving its own copy instead of redirecting is refused');

  const silent = judge({ feed, page: '<section><h2>Al-Hayat Room</h2><span class="ver">1.5.183</span></section>', finalUrl: canon, canonical: canon, unlisted: NO_UNLISTED });
  ok(silent.some((m) => /states no generation/.test(m)), 'a page that states no generation is refused, not assumed fresh');

  /* ABSENT ON PURPOSE IS NAMED WITH ITS REASON; ABSENT BY ACCIDENT IS THE FAILURE. The same page is judged
     twice, once with the decision recorded and once without, so the difference between the two is proved
     rather than asserted. */
  const decided = new Map([['alhayat-room', { product: 'alhayat-room', since: '2026-12-20', reason: 'the room app is the product now, so the classroom build is no longer offered' }]]);
  const missing = judge({ feed, page: `<meta name="generated" content="${feed.generated}"><section><h2>ORBIT</h2><span class="ver">0.6.32</span></section>`, finalUrl: canon, canonical: canon, unlisted: decided });
  ok(missing.length === 0 && /not offered on this page: alhayat-room/.test(notOfferedNote) && /the room app is the product now/.test(notOfferedNote) && /since 2026-12-20/.test(notOfferedNote), 'a product the page does not offer is named as not offered with its recorded reason and date, and the ones it does offer are still judged');
  const unexplained = judge({ feed, page: `<meta name="generated" content="${feed.generated}"><section><h2>ORBIT</h2><span class="ver">0.6.32</span></section>`, finalUrl: canon, canonical: canon, unlisted: new Map() });
  ok(unexplained.length === 1 && /alhayat-room has a build/.test(unexplained[0]) && /no reason is recorded/.test(unexplained[0]), 'a product with a build, no section and no recorded reason is refused, and the refusal says where the reason belongs');
  const nobuild = judge({ feed: { generated: feed.generated, products: { 'orion-sim': { label: 'ORION Simulator', platforms: { windows: { state: 'reason', reason: 'prerelease only' } } } } }, page: `<meta name="generated" content="${feed.generated}">`, finalUrl: canon, canonical: canon, unlisted: new Map() });
  ok(nobuild.length === 0 && /orion-sim \(no build to offer\)/.test(notOfferedNote), 'a product with nothing to download is named as having no build, and is not a failure');

  /* THE MARKER, ASSERTED ON THE DOCUMENT. The deriver's own self-test proved the annotation was attached and the
     served page carried none, so these three cases read the HTML a host would serve: a row below the newest must
     carry class="behind", the newest must not be marked, and a product whose rows agree needs nothing. */
  const rowHtml = (v, behind) => `<li><a href="u"><span class="os">macOS (Intel)</span><span class="ver">${v}</span>`
    + `<span class="meta" dir="ltr">103.5 MB · 2026-12-26</span></a>${behind ? `<span class="behind" dir="ltr">not the newest build · newest is 1.5.254 on Windows</span>` : ''}</li>`;
  const behindPage = `<section><h2>Al-Hayat Room</h2>${rowHtml('1.5.247', false)}${rowHtml('1.5.254', false)}</section>`;
  const markedPage = `<section><h2>Al-Hayat Room</h2>${rowHtml('1.5.247', true)}${rowHtml('1.5.254', false)}</section>`;
  const agreedPage = `<section><h2>Al-Hayat Room</h2>${rowHtml('1.5.254', false)}${rowHtml('1.5.254', false)}</section>`;
  const unmarked = unmarkedBehindRows(behindPage);
  ok(unmarked.length === 1 && /serves 1\.5\.247/.test(unmarked[0]) && /1\.5\.254/.test(unmarked[0]),
    'a row below the newest on the same page and not marked behind is refused, and the refusal names both versions');
  ok(unmarkedBehindRows(markedPage).length === 0, 'the same row with the marker is accepted');
  ok(unmarkedBehindRows(agreedPage).length === 0, 'a product whose rows agree needs no marker');

  /* AN UNREADABLE LIST IS NOT AN EMPTY ONE. judge() is handed null, which is what an unreadable list now
     becomes, and it must refuse rather than call every product the page does not offer unexplained. */
  let refused = '';
  try { judge({ feed, page: good, finalUrl: canon, canonical: canon, unlisted: null }); }
  catch (e) { refused = e.message; }
  ok(/was not read/.test(refused), 'an unreadable unlisted list is refused, not read as an empty one');

  console.log(n ? `FAIL: ${n} self-test case(s)` : 'PASS: the page-is-the-feed check refuses a stale page, an old number, a copy and a silent page, passes an agreeing one, names an absent product with its recorded reason and date, refuses an absent product nobody explained, refuses an unreadable list rather than reading it as an empty one, and does not call a product with no build a failure');
  process.exit(n ? 1 : 0);
}

if (!IS_PROGRAM) throw new Error('page-is-the-feed is a program, not a module');

// An unreadable list is not an empty one. Refuse before measuring anything, and name the path it looked for.
if (!UNLISTED) {
  console.error(`COULD-NOT-RUN: the unlisted-products list at ${UNLISTED_PATH} could not be read (${UNLISTED_READ.error}), so whether a product the page does not offer is absent on purpose was not measured`);
  process.exit(3);
}

const feedFile = opt('feed-file'), pageFile = opt('page-file');
let feed, pages = [];
if (feedFile && pageFile) {
  feed = JSON.parse(readFileSync(feedFile, 'utf8'));
  pages = [{ host: pageFile, finalUrl: '', html: readFileSync(pageFile, 'utf8') }];
} else {
  const get = async (url) => {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`${url} answered HTTP ${r.status}`);
    return { finalUrl: r.url, html: await r.text() };
  };
  try { feed = await (await fetch(FEED, { signal: AbortSignal.timeout(30000) })).json(); }
  catch (e) { console.error(`COULD-NOT-RUN: the feed at ${FEED} could not be read (${e.message}), so no page was compared with it`); process.exit(3); }
  for (const host of HOSTS) {
    try { const g = await get(host); pages.push({ host, ...g }); }
    catch (e) { console.error(`COULD-NOT-RUN: ${host} could not be read (${e.message})`); process.exit(3); }
  }
}

const results = pages.map((p) => ({ host: p.host, finalUrl: p.finalUrl, stamp: stampOf(p.html), problems: judge({ feed, page: p.html, finalUrl: p.finalUrl, canonical: CANONICAL }), notOffered: notOfferedNote }));
if (JSONOUT) console.log(JSON.stringify({ feed: FEED, canonical: CANONICAL, generated: feed.generated, hosts: results }, null, 1));
else {
  for (const r of results) {
    console.log(`${r.host}${r.finalUrl && r.finalUrl !== r.host ? ' -> ' + r.finalUrl : ''}: ${r.stamp || 'no generation stated'}`);
    for (const m of r.problems) console.log('   ' + m);
    if (r.notOffered) console.log('   ' + r.notOffered);
  }
}
const total = results.reduce((n, r) => n + r.problems.length, 0);
console.log(total
  ? `FAIL: ${total} problem(s) across ${results.length} host(s) - each page must be the feed's own generation, print every build version the feed names, and be the canonical host or a redirect onto it`
  : `PASS: ${results.length} host(s), each the canonical page or a redirect onto it, each stating ${feed.generated} and printing every build version the feed names`);
process.exit(total ? 1 : 0);
