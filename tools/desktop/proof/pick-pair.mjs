#!/usr/bin/env node
// WHICH PAIR IS THE HONEST ONE TO PROVE.
//
// The from-build is the newest published build strictly below the version the feed names. It is never
// "the feed's number minus one", and it is never the pair a person would guess by reading two numbers
// in a row.
//
// WHY. On 2026-12-23 Room cut 1.5.79 at 05:45Z, 1.5.80 at 07:00Z and 1.5.81 at 07:20Z while the feed
// generation that names a build runs about every 30 minutes. At 07:24Z the feed named 1.5.80 and 1.5.81
// was already published, so the pair the numbers suggest, 1.5.79 -> 1.5.80, was one cut away from being
// stale before the app launched. Dispatching it produces one of two things and neither is a fact about
// the product: the run's own feed precondition refuses it, or the app is offered 1.5.81 while the row
// expects 1.5.80 and the row comes back red because the feed moved. A red caused by the feed's own lag
// teaches nothing and costs a run (main, 2026-12-23).
//
// So the rule is decided here, once, and the sweep refuses a pair that breaks it rather than proving it:
//
//   1. the feed must name the to-build,
//   2. the to-build must be the newest published build for that family,
//   3. the from-build must be the newest published build strictly below the to-build.
//
// A refusal is COULD-NOT-RUN: it says the pair was not proved, not that the product failed.
//
// Run (as the sweep does):
//   node tools/desktop/proof/pick-pair.mjs --family alhayat-room-desktop --from 1.5.79 --to 1.5.80
// Exit 0 when the pair is the honest one, 3 when it is refused, 1 when the instrument could not read.
import process from 'node:process';

// A version is a dotted list of numbers. Anything after the numbers ("-beta") is ignored for ordering,
// and a missing segment counts as 0, so 1.5 and 1.5.0 are the same build.
export function compareVersions(a, b) {
  const pa = String(a).split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = String(b).split(/[^0-9]+/).filter(Boolean).map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

const highest = (list) => list.reduce((best, v) => (best === null || compareVersions(v, best) > 0 ? v : best), null);

// The rule, with no network in it, so it can be tested for what it decides rather than for what it fetches.
// published: every published version for this family, any order, duplicates allowed.
export function pickPair({ feedVersion, published, fromVersion, toVersion }) {
  const versions = (published || []).map(String);
  if (!toVersion) return { ok: false, reason: 'no to-build was named, so there is nothing to prove' };
  if (!feedVersion) {
    return { ok: false, reason: `the feed named no version, so nothing can be paired with ${toVersion}` };
  }
  if (compareVersions(feedVersion, toVersion) !== 0) {
    return {
      ok: false,
      reason: `the feed names ${feedVersion}, not ${toVersion}: this pair is not the pair the feed serves`,
    };
  }
  const newest = highest(versions);
  if (newest === null) {
    return { ok: false, reason: 'no build of this family is published, so there is no from-build' };
  }
  if (compareVersions(newest, toVersion) > 0) {
    return {
      ok: false,
      reason: `a newer build is published than the feed names (${newest} is published, the feed names ${toVersion}); `
        + `proving ${fromVersion} -> ${toVersion} would prove a pair the feed has already left behind - `
        + `wait for the feed to name ${newest} and prove ${toVersion} -> ${newest}`,
    };
  }
  const below = versions.filter((v) => compareVersions(v, toVersion) < 0);
  const expectedFrom = highest(below);
  if (expectedFrom === null) {
    return { ok: false, reason: `nothing is published below ${toVersion}, so there is no build to update from` };
  }
  if (compareVersions(fromVersion || '', expectedFrom) !== 0) {
    return {
      ok: false,
      reason: `the from-build must be the newest published build below ${toVersion} (${expectedFrom}), not ${fromVersion}`,
    };
  }
  return { ok: true, reason: `${fromVersion} -> ${toVersion}: the feed names it and it is the newest pair published` };
}

// ---- the sweep's side: read the feed and the releases, then apply the rule ---------------------------
const argOf = (name) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : '';
};

async function feedVersionFor(slug) {
  const url = `https://datum-dl.pages.dev/version/${slug}/windows`;
  const r = await fetch(url, { headers: { 'user-agent': 'windows-updater-sweep' } });
  if (!r.ok) throw new Error(`the feed answered ${r.status} at ${url}`);
  const doc = await r.json();
  return String(doc.version || '');
}

// HOW DEEP TO PAGE. Releases come newest-first, so the first page that carries a Windows build below the to-version
// already contains every build above it - the newest below is the highest of the ones seen. Stopping at a fixed
// three pages missed cortex-desktop-v5.162.21 (published 2026-12-21T17:53:32Z) on 2026-12-23, because the repo had
// cut more than 300 releases since; the sweep then refused 5.162.21 -> 5.162.24 with "nothing is published below
// 5.162.24" about a build that was published and downloadable. So the loop stops when it has what it needs.
/* ONE CEILING, NAMED ONCE. The loop allowed 40 pages while the sentence it throws still said "twelve pages
   of 100" - the number was widened on 2026-12-23 to reach a build 300 releases back, and the message kept the
   old figure, so a reader was told a limit the code did not have. The constant is used in both places now, and
   the witness in tools/desktop/proof/workflow-fixes.test.mjs checks that it is, instead of pinning a number
   that will be widened again the next time a family cuts faster than this reader pages. */
const PAGE_CEILING = 40;

async function publishedVersionsFor(repo, family, token, toVersion) {
  const out = [];
  const below = () => out.some((v) => compareVersions(v, toVersion) < 0);
  let pagedToEnd = false;
  // pagination-cap-ok: the read ends on a short page, and reaching this ceiling with a full last page is loud - it names the truncated history and refuses to report a total - so a longer list cannot pass as the whole list
  for (let page = 1; page <= PAGE_CEILING; page += 1) {
    const url = `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`;
    const r = await fetch(url, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'windows-updater-sweep',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
    });
    if (!r.ok) throw new Error(`GitHub answered ${r.status} reading the releases of ${repo}`);
    const batch = await r.json();
    for (const rel of batch) {
      if (rel.draft || rel.prerelease) continue;
      const prefix = family + '-v';
      if (!String(rel.tag_name || '').startsWith(prefix)) continue;
      // A Windows desktop build is the release that ships a .exe. The same family also cuts Android,
      // Linux and macOS releases, and an APK is not a build the Windows updater can install.
      const hasExe = (rel.assets || []).some((a) => /\.exe$/i.test(a.name || ''));
      if (!hasExe) continue;
      out.push(String(rel.tag_name).slice(prefix.length));
    }
    if (batch.length < 100) { pagedToEnd = true; break; }
    if (toVersion && below()) { pagedToEnd = true; break; }
  }
  /* A FULL LAST PAGE IS NOT THE END OF THE LIST. This read pages until a page comes back short; the
     ceiling of 40 exists only so a host that always answers a full page cannot spin here forever. Reaching
     it with a full last page means the history is longer than this reader can see, and saying nothing would
     turn the oldest releases into ones that do not exist. */
  if (!pagedToEnd) throw new Error(`${repo}: the release list is longer than ${PAGE_CEILING} pages of 100, so the pair cannot be picked from a history this reader never reached the end of`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const family = argOf('family');
  const from = argOf('from');
  const to = argOf('to');
  const repo = argOf('repo') || process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop';
  if (!family || !to) {
    console.error('usage: pick-pair.mjs --family <family> --from <from_version> --to <to_version> [--repo owner/name]');
    process.exit(1);
  }
  const slug = family.replace(/-desktop$/, '');
  try {
    const feedVersion = await feedVersionFor(slug);
    const published = await publishedVersionsFor(repo, family, process.env.GITHUB_TOKEN || process.env.GH_TOKEN, to);
    const verdict = pickPair({ feedVersion, published, fromVersion: from, toVersion: to });
    if (verdict.ok) {
      console.log('OK: ' + verdict.reason);
      process.exit(0);
    }
    console.log('COULD-NOT-RUN: ' + verdict.reason);
    console.log('               The pair was not proved. This is a statement about the pair, not about ' + family + '.');
    process.exit(3);
  } catch (e) {
    console.log('COULD-NOT-RUN: the instrument could not read what it needs: ' + e.message);
    process.exit(3);
  }
}
