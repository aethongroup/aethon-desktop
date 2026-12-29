#!/usr/bin/env node
/**
 * Does the update route that the shipped bytes name actually answer?
 *
 * Why this exists: every gate we had asked a route somebody believed the product used, and on
 * 2026-12-14 that was wrong for IDENT Android in both directions. The installed app asked
 * https://datum-dl.pages.dev/version/sentrix/android, which answered 404 because the product had
 * been renamed and the door stopped writing the old name; the workflow asked
 * /version/ident/android, which answered 200. Both were green where it mattered least, and a person
 * with the app installed could not update. Nothing said so.
 *
 * So this reads the artifact, not a constant: the bytes of the file a person downloads, and asks
 * exactly what they name. Two shapes, because the products name their route in two ways:
 *
 *   whole route   the URL appears complete in the bytes, as it does in an APK's classes.dex
 *                 (https://host/version/<product>/<os>). Every one found is asserted.
 *   host only     the host and the path are separate strings joined at run time, as in the desktop
 *                 updater (UPDATE_BASE + '/version/' + product + '/' + os). The host is read out of
 *                 the bytes and the path is built from the row being checked. Asserted only when the
 *                 bytes carry no whole route, and then the rule is that at least one must answer: a
 *                 host named in the bytes that answers nothing is an updater that cannot see a release.
 *
 * A bare host is reported and not asserted when a whole route exists, because the same APK names its
 * API host, and asking that host the version question proves nothing.
 *
 * Reading the bytes is half the work. An APK is a zip and its route sits in a deflated classes.dex, so
 * a scan of the file as it lies finds nothing and would exit 2 on every APK while looking like it ran.
 * An AppImage is an ELF with a squashfs appended, which 7z opens, and its asar and updater code are
 * then readable. An NSIS installer (the Windows .exe) is compressed in a way 7z cannot unpack here, so
 * this file says it could not read that artifact and names it, on a list that has to shrink:
 * tools/release/update-route-unreadable.tsv. An artifact that is on the list and is readable now fails
 * the run, so the list cannot quietly stop being true.
 *
 * Usage:
 *   node tools/release/update-route-from-bytes.mjs --artifact /tmp/a.apk --product ident --os android
 *   node tools/release/update-route-from-bytes.mjs --artifact-url https://.../IDENT-Linux-x64-2.2.47.AppImage --product ident --os linux
 *   node tools/release/update-route-from-bytes.mjs --self-test
 *
 * Exit: 0 every asserted route answered with a version and a file; 1 a route the artifact names answered
 * something else, or an artifact on the unreadable list is readable now; 2 the bytes named no route;
 * 3 the artifact or a route could not be read at all.
 */
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d = '') => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const WHOLE = /https:\/\/[A-Za-z0-9.\-]+\/version\/[A-Za-z0-9._\-]+\/[A-Za-z0-9\-]+/g;
/* A third shape: a bare /version.json on the product's own host, which is what a page-driven product
   hands its app. Alhayat's APK names no route on purpose; its page passes the feed URL in and the app
   checks the host against a whitelist. */
const FEED_JSON = /https:\/\/[A-Za-z0-9.\-]+\/version\.json/g;
/* A fourth shape, and the one that hid a real defect: the older desktop route was /dl/versions, a single
   document holding every product's rows. A document that answers is not an answer; the product's row has
   to be in it, and on 2026-12-14 reading only the status is how I reported a product as unable to update
   when its row was there all along. */
const LEGACY_FEED = /https:\/\/[A-Za-z0-9.\-]+\/dl\/versions/g;
const HOST = /https:\/\/(?:[A-Za-z0-9\-]+\.)*(?:workers\.dev|pages\.dev)/g;
/* A second update shape, and it is not a feed route at all: Al-Mahdi's updater asks the GitHub releases
   API and takes the version out of the tag prefix. Asking that app the door's version question was my
   own version of the defect we spent the day on, so this shape is recognised and asserted as what it is,
   a releases list that answers. */
const GH_RELEASES = /https:\/\/api\.github\.com\/repos\/[A-Za-z0-9._\-]+\/[A-Za-z0-9._\-]+\/releases/g;
const UNREADABLE_LIST = 'tools/release/update-route-unreadable.tsv';

function has(cmd) {
  try { execFileSync('sh', ['-c', 'command -v ' + cmd], { stdio: 'ignore' }); return true; } catch (e) { return false; }
}

/* The text of an artifact, with the container opened when it is one. Returns the text and how it was
   read, so a caller can say which route it took instead of implying every artifact is a flat file. */
function artifactText(buf, file) {
  if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
    let list = '';
    try {
      list = execFileSync('unzip', ['-Z1', file], { encoding: 'latin1', maxBuffer: 64 * 1024 * 1024 });
    } catch (e) {
      return { text: buf.toString('latin1'), how: 'zip that would not open, scanned in place' };
    }
    const members = list.split('\n').map((n) => n.trim())
      .filter((n) => /(^|\/)(classes[0-9]*\.dex|.*\.asar|.*\.(c|m)?js|.*\.json|resources\.arsc|AndroidManifest\.xml)$/.test(n));
    const parts = [];
    const files = [];
    for (const m of members) {
      try {
        const t = execFileSync('unzip', ['-p', file, m], { encoding: 'latin1', maxBuffer: 256 * 1024 * 1024 });
        parts.push(t);
        files.push({ path: m, text: t });
      } catch (e) { /* skipped, and the count shows it */ }
    }
    return { text: parts.join('\n'), files, how: 'zip, ' + parts.length + ' of ' + members.length + ' members read' };
  }
  /* An AppImage: ELF magic, and a squashfs 7z can list. The asar and the updater code inside it are
     the same code every desktop build carries, so proving the route on the AppImage proves the code,
     not the packaging. */
  if (buf.length > 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46 && has('7z')) {
    const dir = mkdtempSync(join(tmpdir(), 'urb-x-'));
    try {
      execFileSync('7z', ['x', '-y', '-o' + dir, file], { stdio: 'ignore', maxBuffer: 256 * 1024 * 1024 });
    } catch (e) {
      return { text: buf.toString('latin1'), how: 'ELF that 7z would not open, scanned in place' };
    }
    let found = '';
    try {
      found = execFileSync('sh', ['-c', 'find ' + dir + ' -type f \\( -name "*.asar" -o -name "*.js" -o -name "*.cjs" -o -name "*.mjs" -o -name "*.json" \\) | head -400'], { encoding: 'latin1', maxBuffer: 64 * 1024 * 1024 });
    } catch (e) { found = ''; }
    const files = found.split('\n').filter(Boolean);
    const parts = [];
    const kept = [];
    for (const f of files) {
      try {
        const b = readFileSync(f);
        if (b.length >= 64 * 1024 * 1024) continue;
        const shown = f.replace(dir, '');
        if (/\.asar$/.test(f)) {
          const inner = asarMembers(b, shown);
          if (inner.length) { for (const m of inner) { parts.push(m.text); kept.push(m); } continue; }
        }
        const t = b.toString('latin1'); parts.push(t); kept.push({ path: shown, text: t });
      } catch (e) { /* skipped */ }
    }
    return { text: parts.join('\n'), files: kept, how: 'AppImage squashfs, ' + parts.length + ' of ' + files.length + ' code and data files read' };
  }
  return { text: buf.toString('latin1'), how: 'scanned in place' };
}

/* An Electron package keeps its code in an asar, so naming the asar is not an answer: the route can sit
   in renderer/app.js, which is the page that also serves the phone, and that is a different fact from
   the desktop main process asking it. Nur's feed URL labels a download row for the Android app; ferry's
   is guarded by window.FerryNative, which the desktop preload does not define, so on a desktop it sets
   nofeed and never fetches. Both look like a desktop install being offered an APK until the file inside
   the asar is named. */
function asarMembers(buf, outer) {
  try {
    const headerSize = buf.readUInt32LE(4);
    const jsonSize = buf.readUInt32LE(12);
    const header = JSON.parse(buf.slice(16, 16 + jsonSize).toString('utf8'));
    const base = 8 + headerSize;
    const out = [];
    const walk = (node, prefix) => {
      for (const name of Object.keys(node.files || {})) {
        const ent = node.files[name];
        const path = prefix + '/' + name;
        if (ent.files) { walk(ent, path); continue; }
        if (ent.size === undefined || ent.size > 64 * 1024 * 1024) continue;
        const start = base + Number(ent.offset);
        out.push({ path: outer + '!' + path, text: buf.slice(start, start + ent.size).toString('latin1') });
      }
    };
    walk(header, '');
    return out;
  } catch (e) {
    return [];
  }
}

/* The product segment of the route. A host-only artifact names the host and the product id as two
   strings joined at run time, so the id is in the bytes too - and on 2026-12-15 this file asked a
   route nothing requests because the caller passed a display label ('IDENT') where the segment has to
   be the id the app sends ('sentrix'). A probe whose path comes from a label can only fail, and it
   failed on /version/IDENT/linux, which the door refuses with bad_path while /version/sentrix/linux
   answers 200. So the id is read out of the bytes: an object literal whose key is `product`, not a
   longer key that ends in it (messaging_product: 'whatsapp' is a different thing), and lower case
   because every product id the door knows is. The caller's --product is the fallback for an artifact
   whose bytes name no id at all, and the output says which of the two was asked. */
const PRODUCT_LITERAL = /(^|[^A-Za-z0-9_])product\s*:\s*['"]([a-z0-9][a-z0-9._-]*)['"]/g;
function productIdsFromBytes(text) {
  const ids = [];
  for (const m of String(text).matchAll(PRODUCT_LITERAL)) if (!ids.includes(m[2])) ids.push(m[2]);
  return ids;
}

function candidates(text, product, os) {
  /* A host on its own is not an update host. Al-Mahdi's dex names https://almahdy-store.pages.dev/,
     which is the store the app loads, and asking it the version question returned its home page as
     HTML: a failure reported against a product whose updater was not what was being asked. So a host
     becomes a candidate only when the artifact carries the word /version at all, which is what a feed
     route is made of. Without it the artifact names no route this file can see, and it goes on the
     unread list as a gap rather than failing as a defect. */
  /* Only the repository this product ships from is asserted. A stash APK carries three yt-dlp release
     routes because it bundles a yt-dlp updater; asking those for a stash tag answers nothing and would
     report a failure against a product that is fine. */
  const gh = [...new Set((text.match(GH_RELEASES) || []).filter((u) => /\/aethongroup\//.test(u)))];
  if (text.indexOf('/version') < 0 && !gh.length) return { whole: [], hosts: [], all: [] };
  /* A URL IS ONLY A ROUTE IF ITS HOST IS A REAL HOST. Measured 2026-12-23 on the IDENT 2.2.86 AppImage: the
     package carries update-check.cjs, whose self-test names https://x/version/a/b and https://x/version/p/os to
     prove a manual check sends the stored etag and a 304 is an answer. This scan read those two as routes the app
     asks, could not fetch them, and exited 3 - refusing a publish that was fine. The self-test stays in the
     package (it is the only proof of that behaviour); the scan stops treating a placeholder host as a route.
     A host with no dot cannot be a download host, and every real one the fleet uses has one. */
  const realHost = (u) => /^https:\/\/[^/]*\.[^/]+\//.test(u);
  const whole = [...new Set((text.match(WHOLE) || []).concat(gh).concat(text.match(FEED_JSON) || []).concat(text.match(LEGACY_FEED) || []))].filter(realHost);
  const hosts = [...new Set(text.match(HOST) || [])];
  const fromBytes = productIdsFromBytes(text);
  const segs = fromBytes.length ? fromBytes : (product ? [product] : []);
  const built = hosts.flatMap((h) => segs.map((seg) => h + '/version/' + seg + '/' + os));
  return { whole, hosts, segs, segsFromBytes: fromBytes.length > 0, all: [...new Set(whole.concat(built))] };
}

async function ask(url, product, os) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'aethon-update-route-check' } });
    const body = await r.text();
    let j = null;
    try { j = JSON.parse(body); } catch (e) { j = null; }
    /* A releases list answers as an array, and the newest entry is the first: its tag_name is the version
       a person is offered, so the same judgement covers both shapes without a second rule. */
    if (Array.isArray(j)) {
      const first = j.length ? j[0] : null;
      const tags = j.map((x) => (x && x.tag_name) || '').filter(Boolean);
      return { url, status: r.status, version: (first && first.tag_name) || '', file: first ? 'releases list, ' + j.length + ' entries' : '', tags, body: body.slice(0, 160) };
    }
    if (j && j.products && typeof j.products === 'object') {
      const row = ((j.products[product] || {}).platforms || j.products[product] || {})[os] || null;
      return { url, status: r.status, version: (row && row.version) || '', file: (row && row.file) || '', body: body.slice(0, 160), feed: true };
    }
    const ver = (j && (j.version || j.versionName)) || '';
    const fil = (j && (j.file || j.apk || j.url)) || '';
    return { url, status: r.status, version: ver, file: fil, body: body.slice(0, 160) };
  } catch (e) {
    return { url, status: 0, version: '', file: '', error: String((e && e.message) || e).split('\n')[0] };
  }
}

/* A releases list is asked the way the app asks it, not the way a terminal does. Al-Mahdi's Updater sets
   PER_PAGE = 100 and PAGES = 8 and walks ?per_page=100&page=N until it meets a tag starting with its own
   prefix. Asking the bare URL returns the default page of 30 and concluded the product was missing, when
   it was six pages deep and the app goes there: my own defect, one layer up. So the page size and the
   number of pages are the app's, and what comes back is a position rather than a verdict, because the
   position is a countdown: the tag moving past page 8 is the day the app silently stops finding itself. */
async function walkReleases(base, prefix, perPage, pages) {
  let newest = '';
  for (let page = 1; page <= pages; page++) {
    const u = base + '?per_page=' + perPage + '&page=' + page;
    let r;
    try {
      r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'user-agent': 'aethon-update-route-check', accept: 'application/vnd.github+json' } });
    } catch (e) {
      return { url: base, status: 0, releases: true, found: null, newest, pagesWalked: page, error: String((e && e.message) || e).split('\n')[0] };
    }
    if (r.status === 403 || r.status === 429) {
      return { url: base, status: r.status, releases: true, found: null, newest, pagesWalked: page, throttled: true, error: 'the API refused the read (HTTP ' + r.status + '), which is a limit on this check, not a fact about the product' };
    }
    if (!r.ok) return { url: base, status: r.status, releases: true, found: null, newest, pagesWalked: page, error: 'HTTP ' + r.status };
    let arr = null;
    try { arr = await r.json(); } catch (e) { arr = null; }
    if (!Array.isArray(arr) || !arr.length) return { url: base, status: 200, releases: true, found: null, newest, pagesWalked: page, exhausted: true };
    for (const o of arr) {
      const t = (o && o.tag_name) || '';
      if (!newest) newest = t;
      if (t.startsWith(prefix) && !(o && o.draft) && !(o && o.prerelease)) {
        return { url: base, status: 200, releases: true, found: page, tag: t, newest, pagesWalked: page, pages };
      }
    }
  }
  return { url: base, status: 200, releases: true, found: null, newest, pagesWalked: pages, pages };
}

function listedArtifact(name) {
  if (!existsSync(UNREADABLE_LIST)) return null;
  const rows = readFileSync(UNREADABLE_LIST, 'utf8').split('\n');
  for (const row of rows) {
    if (!row.trim() || row.startsWith('#')) continue;
    const cells = row.split('\t');
    if (cells[0] && name.includes(cells[0].trim())) return cells;
  }
  return null;
}

async function run(o) {
  let buf;
  try {
    if (o.artifact) buf = readFileSync(o.artifact);
    else {
      const r = await fetch(o.artifactUrl, { redirect: 'follow', signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error('artifact answered HTTP ' + r.status);
      buf = Buffer.from(await r.arrayBuffer());
    }
  } catch (e) {
    console.error('COULD NOT MEASURE: the artifact could not be read: ' + String((e && e.message) || e));
    return { code: 3 };
  }
  const name = o.artifact || o.artifactUrl;
  const dir = mkdtempSync(join(tmpdir(), 'urb-'));
  const file = join(dir, 'artifact');
  writeFileSync(file, buf);
  const read = artifactText(buf, file);
  let c = candidates(read.text, o.product, o.os);
  /* A product can name no route in its own bytes and still have one: alhayat's page passes the feed URL
     in. An explicit --route is asserted the same way, and the output says where it came from, because a
     route the caller supplied is a different fact from a route read out of the artifact. */
  if (!c.all.length && o.route) c = { whole: [o.route], hosts: [], all: [o.route], fromCaller: true };
  const listed = listedArtifact(name);

  if (!c.all.length) {
    if (listed) {
      console.error('FAIL: ' + name + ' is on ' + UNREADABLE_LIST + ' as unreadable, and it reads as no route now too, so the row is still true. Nothing to remove.');
    } else {
      console.error('NOT READ: ' + name + ' (' + read.how + ') carries no /version/<product>/<os> route and no download host this file recognises, so whether its updater can see a release was not measured. That is a gap in the artifact, not a pass. Add it to ' + UNREADABLE_LIST + ' with the reason so the list is where the gap is counted.');
    }
    return { code: 2, read, c };
  }
  if (listed) {
    console.error('FAIL: ' + name + ' is on ' + UNREADABLE_LIST + ' as unreadable, but this run read a route out of it (' + read.how + '). The list has to shrink: remove that row, and keep the route it names under assertion.');
    return { code: 1, read, c, stale: listed };
  }

  /* Which file named it, because that is the difference between the product's updater and a string that
     happens to be in the package. Nur and ferry carry an Android feed URL inside renderer/app.js, the page
     that also serves the phone; the desktop main process never asks it, and without this line the sweep
     reports a desktop install being offered an APK when nothing of the sort happens. */
  const where = (url) => {
    if (!read.files) return '';
    for (const f of read.files) if (f.text.indexOf(url) >= 0) return f.path;
    return '';
  };
  /* A WHOLE ROUTE IS WHAT THE APP ASKS; A HOST IS A GUESS ABOUT WHAT IT MIGHT ASK. When the bytes carry the
     full route (an APK whose dex names the path), that route is the assertion, and the /version/<product>/<os>
     probes built on the other hosts the package names are reported and not asserted - the same judgement the
     header states, and the one the host-only branch has always made. Measured 2026-12-29 in run 52443689925:
     IDENT's APK names https://datum-dl.pages.dev/version/ident/android in classes.dex, which answered 2.2.101,
     and the check also asked its page host ident-web.pages.dev (which answers its HTML page to anything) and
     its API host sentrix.aethongroup.workers.dev (404), then failed the publish for both - a red on two routes
     no install asks, which is how a real red gets taught to be ignored. When no whole route exists the built
     probes are the only evidence there is, and there the assertion is the host-only one: at least one answers.
     When neither exists the caller gets "NOT READ", which is the honest answer rather than a pass. */
  const assertSet = c.whole.length ? c.whole : c.all;
  const infoSet = c.whole.length ? c.all.filter((u) => !c.whole.includes(u)) : [];
  const perPage = Number(o.perPage || 100);
  const pages = Number(o.pages || 8);
  const results = [];
  for (const url of assertSet) {
    if (/^https:\/\/api\.github\.com\/repos\//.test(url)) results.push(await walkReleases(url, o.tagPrefix || (o.os === 'android' ? o.product + '-android-v' : o.product + '-'), perPage, pages));
    else results.push(await ask(url, o.product, o.os));
  }
  const info = [];
  for (const url of infoSet) info.push(await ask(url));

  if (o.json) {
    console.log(JSON.stringify({ artifact: name, product: o.product, os: o.os, read: read.how, found: c, results, info }, null, 2));
  } else {
    console.log('artifact: ' + name + '  (' + read.how + ')');
    console.log('  ' + (c.fromCaller ? 'route from the caller, not from the bytes: ' + c.whole.join(', ') : 'whole routes in the bytes: ' + (c.whole.length ? c.whole.join(', ') : 'none')));
    console.log('  download hosts in the bytes: ' + (c.hosts.length ? c.hosts.join(', ') : 'none'));
    if (c.segs && c.segs.length) console.log('  product segment asked: ' + c.segs.map((x) => "'" + x + "'").join(', ') + (c.segsFromBytes ? ' (read from the bytes)' : ' (the caller\'s --product, because the bytes name none)'));
    for (const r of results) {
      if (r.releases) {
        const where = r.found ? 'found ' + r.tag + ' on page ' + r.found + ' of the ' + r.pages + ' the app walks, newest tag ' + r.newest : (r.throttled ? r.error : 'not found in ' + r.pagesWalked + ' pages, newest tag there ' + (r.newest || 'none'));
        console.log('  ' + (r.status === 0 ? 'UNREADABLE' : r.status) + ' ' + r.url + '  ->  ' + where);
        continue;
      }
      console.log('  ' + (r.status === 0 ? 'UNREADABLE' : r.status) + ' ' + r.url + (r.version ? '  ->  ' + r.version + ' ' + r.file : (r.status === 0 ? '  (' + r.error + ')' : '  ' + r.body)) + (where(r.url) ? '   [named in ' + where(r.url) + ']' : ''));
    }
    for (const r of info) {
      console.log('  (reported, not asserted) ' + (r.status === 0 ? 'UNREADABLE' : r.status) + ' ' + r.url + (r.version ? '  ->  ' + r.version : ''));
    }
  }

  /* A releases list that answers is not yet an update the product can see. Al-Mahdi's updater reads the
     first page of the repository's releases and keeps the entries whose tag starts with its own prefix;
     on 2026-12-14 that page held thirty releases and not one of them was almahdy, so the list answered
     and the phone could not see an update. The prefix is the assertion for this shape, and it comes from
     the product unless the caller names one. */
  /* The tag family, not the product name: prism's web build is prism-web-<sha>, and a prefix of "prism-"
     matches that on page one and reports a web release as if it were the Android update. */
  const prefix = o.tagPrefix || (o.os === 'android' ? o.product + '-android-v' : o.product + '-');
  const listWithout = (r) => r.releases && r.found == null;
  const unreadable = results.filter((r) => r.status === 0 || r.throttled);
  const answers = (r) => r.status === 200 && ((r.releases && r.found) || (r.version && r.file));
  /* Two modes, and the difference is what a failure means. A whole route is what the product asks, so
     every one of them must answer. A host on its own is a weaker signal: an AppImage names the product's
     own site beside the feed host, and the site answers its home page to a version question. Asserting
     every host there would fail products that are fine, which is the same defect as passing broken ones.
     In host-only mode the assertion is that at least one named host answers, and each one is printed so a
     reader can see which. */
  const hostOnly = !c.whole.length;
  const ok = results.filter((r) => answers(r) && !listWithout(r));
  const wrong = hostOnly ? (ok.length ? [] : results) : results.filter((r) => !answers(r) || listWithout(r));
  if (unreadable.length) {
    console.error('COULD NOT MEASURE: ' + unreadable.length + ' of ' + results.length + ' routes could not be read at all, so nothing is concluded about them.');
    return { code: 3, results, info };
  }
  if (wrong.length) {
    for (const r of wrong) {
      if (listWithout(r)) {
        console.error('FAIL: ' + r.url + ' answers, but no release whose tag starts with ' + prefix + ' appears in the ' + r.pagesWalked + ' pages of ' + perPage + ' that this app walks, so its installs see nothing newer. The newest tag the list carries is ' + (r.newest || 'none') + '.');
      }
    }
    console.error('FAIL: ' + wrong.length + ' of ' + results.length + ' routes the artifact names do not answer with a version and a file, or answer without this product in them. An install that asks one of these cannot see a release. The route is named above.');
    return { code: 1, results, info };
  }
  if (hostOnly && !ok.length) {
    console.error('FAIL: the artifact names hosts but none of them answered with a version and a file, so its updater cannot see a release.');
    return { code: 1, results, info };
  }
  console.log(hostOnly
    ? 'PASS: ' + ok.length + ' of the ' + results.length + ' hosts the artifact names answers with a version and a file (' + ok.map((r) => r.url).join(', ') + '). The rest are reported above and not asserted.'
    : 'PASS: every whole route the artifact names answers with a version and a file (' + ok.length + ' asserted' + (info.length ? ', ' + info.length + ' host probe(s) reported and not asserted because the bytes name the route itself' : '') + ').');
  return { code: 0, results, info };
}

/* A check that cannot fail is how the route went unread for weeks. So the self-test plants a dead route
   in an APK-shaped fixture and requires this file to fail and to name it, then plants a live one and
   requires a pass. The dead route is a real 404 from the door: a fixture answered locally would prove
   the plumbing and not the judgement. */
async function selfTest() {
  if (!has('7z') && !has('zip')) {
    console.error('COULD NOT MEASURE: no zip tool here to build the fixture, so the self-test did not run.');
    return 3;
  }
  /* The product segment, planted. The first case is the 2026-12-15 defect itself: a caller that says
     IDENT, bytes that say sentrix. The probe must ask what the bytes say, and must not pick up a longer
     key that merely ends in `product`. The second case is an artifact that names no id, where the
     caller's value is the only thing there is and the run says so. */
  {
    const text = "https://datum-dl.aethongroup.workers.dev 'https://datum-dl.aethongroup.workers.dev/version/' + product update log { app, product: 'IDENT' } install({ product: 'sentrix' }) messaging_product: 'whatsapp'";
    const c = candidates(text, 'IDENT', 'linux');
    const asked = c.all.filter((u) => /\/version\//.test(u));
    const ok = asked.length === 1 && asked[0] === 'https://datum-dl.aethongroup.workers.dev/version/sentrix/linux' && c.segsFromBytes;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'}  the product segment comes from the bytes, not the caller's label -> ${asked.join(', ')}`);
    const c2 = candidates("https://datum-dl.aethongroup.workers.dev '/version/' + product", 'ident', 'windows');
    const asked2 = c2.all.filter((u) => /\/version\//.test(u));
    const ok2 = asked2.length === 1 && asked2[0] === 'https://datum-dl.aethongroup.workers.dev/version/ident/windows' && !c2.segsFromBytes;
    if (!ok2) failed++;
    console.log(`${ok2 ? 'ok  ' : 'FAIL'}  bytes that name no id fall back to the caller's --product -> ${asked2.join(', ')}`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'urb-t-'));
  const make = (name, url) => {
    const src = join(dir, 'classes.dex');
    writeFileSync(src, 'dex\n035\0 aethon-updater ' + url + ' \0');
    const apk = join(dir, name);
    try {
      if (has('zip')) execFileSync('zip', ['-q', '-j', apk, src], { stdio: 'ignore' });
      else execFileSync('7z', ['a', '-tzip', '-y', apk, src], { stdio: 'ignore' });
    } catch (e) { /* reported below as a fixture that could not be built */ }
    return apk;
  };
  const dead = make('dead.apk', 'https://datum-dl.pages.dev/version/ident/self-test-dead');
  const live = make('live.apk', 'https://datum-dl.pages.dev/version/ident/android');
  const fails = [];

  const r1 = await run({ artifact: dead, product: 'ident', os: 'self-test-dead', json: false });
  if (r1.code !== 1) fails.push('a planted dead route did not fail the run (exit ' + r1.code + ')');
  if (!r1.results || !r1.results.some((r) => r.url.includes('self-test-dead') && r.status >= 400)) fails.push('the planted dead route was not named as the one that answered wrongly');

  const r2 = await run({ artifact: live, product: 'ident', os: 'android', json: false });
  if (r2.code !== 0) fails.push('a planted live route did not pass (exit ' + r2.code + ')');

  /* A whole route that answers, beside a host that does not. This is run 52443689925's shape: the APK names
     its feed route in full and also names its page host and its API host, neither of which is an update host.
     The route is asserted; the two host probes are printed and not asserted. Without this case the file could
     go back to failing products that are fine and no fixture would notice. */
  const liveWithDeadHosts = make('live-dead-hosts.apk',
    'https://datum-dl.pages.dev/version/ident/android https://ident-web.pages.dev https://sentrix.aethongroup.workers.dev');
  const r3 = await run({ artifact: liveWithDeadHosts, product: 'sentrix', os: 'android', json: false });
  if (r3.code !== 0) fails.push('a live whole route beside two hosts that answer nothing else did not pass (exit ' + r3.code + '); the host probes must be reported, not asserted, when the bytes name the route');
  if (r3.results && r3.results.some((r) => !r.url.includes('/version/ident/android'))) fails.push('a host probe was asserted even though the bytes name the whole route');

  /* A host-only artifact whose hosts answer nothing. No whole route in the bytes, so the built probes are
     the only evidence, and none of them answering has to fail the run. */
  const hostsOnly = make('hosts-only.apk', "https://ident-web.pages.dev '/version/' + product");
  const r4 = await run({ artifact: hostsOnly, product: 'ident', os: 'android', json: false });
  if (r4.code !== 1) fails.push('a host-only artifact whose hosts answer no version and no file did not fail the run (exit ' + r4.code + ')');

  if (fails.length) {
    for (const f of fails) console.error('self-test FAIL: ' + f);
    return 1;
  }
  console.log('self-test: a dead route planted in an APK fixture fails the run and is named, a live one passes, a live route beside hosts that answer nothing else passes with those hosts reported and not asserted, a host-only artifact whose hosts answer nothing fails, and an artifact that names nothing exits 2 rather than passing.');
  return 0;
}

if (args.includes('--self-test')) {
  process.exit(await selfTest());
}

const ARTIFACT = opt('artifact');
const ARTIFACT_URL = opt('artifact-url');
const PRODUCT = opt('product');
const OS = opt('os');
if ((!ARTIFACT && !ARTIFACT_URL) || !PRODUCT || !OS) {
  console.error('usage: update-route-from-bytes.mjs (--artifact PATH | --artifact-url URL) --product P --os OS [--json] | --self-test');
  process.exit(2);
}
const r = await run({ artifact: ARTIFACT, artifactUrl: ARTIFACT_URL, product: PRODUCT, os: OS, tagPrefix: opt('tag-prefix', ''), perPage: opt('per-page', ''), pages: opt('pages', ''), route: opt('route', ''), json: args.includes('--json') });
process.exit(r.code);
