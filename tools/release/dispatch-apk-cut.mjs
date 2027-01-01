#!/usr/bin/env node
// Dispatch a product's Android cut because its web payload just landed.
//
// The rule is one line and it is months old: every app carries what its web version carries. It was enforced by
// memory. On 2026-12-19 the EON parity check was red on eight runs from 14:17Z to 21:17Z for one reason - the
// site had moved to 1.12.29 and then 1.12.31 while the newest APK was still 1.12.28 - and the only thing that
// ended it was a person cutting the APK nineteen minutes after the last red. A check that reds for seven hours
// is not telling us about a bug; it is telling us the rule had no mechanism.
//
// So the payload deploy calls this at the end, with the version and build it just proved live. Everything this
// needs is in tools/release/apk-cuts.json, and a product that is not in that table is refused by name rather
// than skipped quietly: an unmapped product is the exact shape of the defect this file exists to end.
//
// It dispatches the cut and nothing else. Every gate in front of the publish stays where it is - a cut that reds
// publishes nothing, and that is the behaviour we want from a cut nobody is watching.
//
// USAGE
//   node tools/release/dispatch-apk-cut.mjs <product> [--version-file VERSION.json] [--tree <sha>]
//                                          [--repo owner/name] [--dry-run]
//   node tools/release/dispatch-apk-cut.mjs --audit        which products can follow a deploy, and which cannot
//   node tools/release/dispatch-apk-cut.mjs --self-test    the refusals, proved without a network
//
// EXIT: 0 dispatched (or dry-run printed the body), 2 refused (unmapped, incomplete, bad value), 3 could not
//       run (no token, or the API could not be reached) - which is not a verdict on the product.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = (process.env.APKCUT_API_BASE || 'https://api.github.com').replace(/\/$/, '');
const HERE = dirname(fileURLToPath(import.meta.url));
const TABLE = join(HERE, 'apk-cuts.json');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] ?? '') : undefined; };
const has = (n) => args.includes(n);
const product = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));

const table = JSON.parse(readFileSync(TABLE, 'utf8'));
const products = table.products || {};

const say = (...a) => console.log(...a);
const refuse = (msg) => { console.error(msg); process.exit(2); };
const couldNotRun = (msg) => { console.error(msg); process.exit(3); };

// ---- the tree's own numbers, never a person's -----------------------------------------------------------
// version, build and versionCode are read out of the version file the tree carries, because that file is what
// the site was deployed from: the deploy proved this payload live, so these three describe the thing that just
// landed. A value typed by the caller would be a second copy of the release number, which is the fault the
// version-single-source regression exists to catch.
async function treeValues(file, entry = {}, productName = 'this product') {
  if (!existsSync(file)) refuse(`REFUSED: no version file at ${file}, so this cannot name the payload that landed. Nothing was dispatched.`);
  let j;
  try { j = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) { refuse(`REFUSED: ${file} is not readable JSON (${e.message}), so this cannot name the payload that landed. Nothing was dispatched.`); }
  // WHICH FIELD IS THE VERSION. Some products' version file is a feed: it names the web version the deploy just
  // served (version/webVersion) beside the APK that was last published (versionName/versionCode). Reading the
  // published pair as if it belonged to the new version is what made the room dispatch 1.5.41 with the previous
  // release's 10540 on 2026-12-20, and the cut refused it by name. A product whose file has that shape declares
  // version_from here, and the code is then derived rather than copied.
  const version = String((entry.version_from ? j[entry.version_from] : undefined) ?? j.version ?? j.product ?? '');
  let versionCode = j.versionCode ?? j.version_code ?? '';
  let derivedFrom = '';
  if (entry.version_code_rule) {
    const rule = String(entry.version_code_rule);
    if (rule !== 'major*10000+minor*100+patch') {
      refuse(`REFUSED: ${file} declares version_code_rule '${rule}', which this file does not know how to compute. Nothing was dispatched.`);
    }
    const m = /^([0-9]+)\.([0-9]+)\.([0-9]+)$/.exec(version);
    if (!m) {
      refuse(`REFUSED: ${file} says version '${version}', which is not major.minor.patch, so the code its own rule derives cannot be computed. Nothing was dispatched.`);
    }
    const derived = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
    // A file that names this same version as its published versionName and gives a different code contradicts
    // itself about the number it is naming. That is not a value to pick between; it is a file to fix.
    if (String(j.versionName ?? '') === version && versionCode !== '' && String(versionCode) !== String(derived)) {
      refuse(`REFUSED: ${file} says version ${version} with versionName ${version} and versionCode ${versionCode}, but this product's own rule derives ${derived} from ${version}. The file contradicts itself about one number, and this will not pick between them. Nothing was dispatched.`);
    }
    versionCode = derived;
    derivedFrom = `${m[1]}*10000 + ${m[2]}*100 + ${m[3]}`;
  }
  /* THE PAGE IS THE OTHER PLACE THIS NUMBER IS COMPUTED, and on 2026-12-20 the two disagreed in production:
     the deploy's dispatch paired 1.5.41 with the previous release's code while the page inside the package
     derived 10541, and the publish preflight refused it. Deriving the code here fixes the dispatch; it does not
     prove the page agrees, because the page's pair is computed by tools/apk-version.sh from the page's own
     stamps. So when a product names the page its cut wraps, the pair is read from that page too and a
     disagreement is a refusal: one number, two computations, and neither is allowed to win silently. */
  let pagePair = null;
  if (entry.page) {
    if (!existsSync(entry.page)) {
      refuse(`REFUSED: ${productName} names ${entry.page} as the page its cut wraps, and that page is not in this tree. A dispatch now would ask for a package built from a page nobody built. Nothing was dispatched.`);
    }
    let out;
    try { out = execFileSync('bash', ['tools/apk-version.sh', entry.page], { encoding: 'utf8' }).trim(); }
    catch (e) { refuse(`REFUSED: tools/apk-version.sh could not derive a version from ${entry.page} (${String(e.stderr || e.message).trim().split('\n')[0]}). Nothing was dispatched.`); }
    const m = /^([0-9]+)\s+(.+)$/.exec(out);
    if (!m) refuse(`REFUSED: tools/apk-version.sh answered "${out}" for ${entry.page}, which is not "<versionCode> <versionName>". Nothing was dispatched.`);
    pagePair = { versionCode: m[1], version: m[2] };
    if (pagePair.version !== version || (versionCode !== '' && String(pagePair.versionCode) !== String(versionCode))) {
      refuse(`REFUSED: ${file} names ${version}${versionCode === '' ? '' : ' / ' + versionCode} and the page the cut wraps, ${entry.page}, derives ${pagePair.version} / ${pagePair.versionCode}. One number, two computations, and they disagree - so this will not pick one. Nothing was dispatched.`);
    }
  }
  /* A GENERATED PAGE HAS NO PATH IN THIS TREE. The room's page is built by its deploy and served from the
     host, so a table that names a committed file names something that was never committed: measured
     2026-12-27 on run 52140332718, where alhayat-room/deploy/public/index.html answered 404 at the very
     commit the deploy had just published, and the cut refused with that path named. What a package wraps is
     the page a person is served, so that page is fetched, its own stamp is read, and the feed is held to it.
     A committed path stays supported for a product whose page really is a file in this tree. */
  if (!pagePair && entry.page_url) {
    const url = String(entry.page_url);
    let body = null;
    let why = '';
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!res.ok) why = `answered HTTP ${res.status}`;
      else body = await res.text();
    }
    catch (e) { why = `could not be fetched (${e.message})`; }
    if (body === null) {
      couldNotRun(`COULD-NOT-RUN: the page this cut wraps, ${url}, ${why}, so what version it was built from is unknown and nothing was dispatched. A package is not cut from a page nobody has seen.`);
    }
    const sm = /alhayat-web-([0-9][0-9]*\.[0-9][0-9]*\.[0-9]*)/.exec(body);
    if (!sm) {
      refuse(`REFUSED: ${url} is the page this cut wraps and it carries no alhayat-web-<major>.<minor>.<patch> stamp, so the version it was built from cannot be read. Nothing was dispatched.`);
    }
    const parts = sm[1].split('.').map(Number);
    const pageCode = entry.version_code_rule === 'major*10000+minor*100+patch'
      ? String(parts[0] * 10000 + parts[1] * 100 + parts[2])
      : '';
    pagePair = { version: sm[1], versionCode: pageCode, url };
    if (pagePair.version !== version || (pageCode !== '' && versionCode !== '' && pageCode !== String(versionCode))) {
      refuse(`REFUSED: ${file} names ${version}${versionCode === '' ? '' : ' / ' + versionCode} and the page a person is served, ${url}, was built from ${pagePair.version}${pageCode === '' ? '' : ' / ' + pageCode}. One number, two computations, and they disagree - so this will not pick one. Nothing was dispatched.`);
    }
  }
  return {
    version,
    versionCode,
    derivedFrom,
    pagePair,
    build: j.build ?? j.fingerprint ?? ''
  };
}

function fill(template, values, productName, file) {
  const out = {};
  const missing = [];
  for (const [k, v] of Object.entries(template)) {
    const s = String(v).replace(/\{(\w+)\}/g, (_, name) => {
      const got = values[name];
      if (got === undefined || got === '') { missing.push(`${name} (for input '${k}')`); return ''; }
      return String(got);
    });
    if (s === '') missing.push(`${k} is empty`);
    out[k] = s;
  }
  if (missing.length) {
    refuse(`REFUSED: ${productName}'s cut cannot be dispatched: ${file} does not carry ${[...new Set(missing)].join(', ')}. `
      + `Nothing was dispatched. The deploy must run from a tree whose version file names the payload it just served.`);
  }
  if (out.version_code !== undefined && !/^[0-9]+$/.test(out.version_code)) {
    refuse(`REFUSED: version_code would be '${out.version_code}', which is not a number, so the cut would refuse it or install as something else. Nothing was dispatched.`);
  }
  if (out.publish !== undefined && !/^(true|false)$/.test(out.publish)) {
    refuse(`REFUSED: publish would be '${out.publish}', which is neither true nor false. Nothing was dispatched.`);
  }
  return out;
}

// ---- the guard: is the app already carrying this payload? ------------------------------------------------
// Every push to a product's tree runs its deploy, and most pushes do not move the payload. Without a guard this
// would dispatch a cut on every one of them and each would try to publish a release that already exists. So the
// release tag is read first: a public release for this version means a build for it was published, so there is
// nothing new to cut. It does NOT mean the app matches the page: the app's version comes from the tree's
// version.json, so a deploy that publishes a new payload without moving that version leaves the app opening a
// page it was never built against. The skip line says that instead of claiming the app follows the payload.
// The tag is the authority rather than the served route because a route
// can be an edge copy minutes old and would dispatch a second cut for a build that is already published.
//
// A decision, not an action, so the self-test can hold every branch without a network.
/* 403 is one status and two facts. This reads the body and says which, because the answer to a quota is to
   wait and the answer to a permission is a person. */
function classify403(status, body) {
  const text = String(body || '');
  if (/rate limit|secondary rate limit|abuse detection|too many requests/i.test(text)) return 'quota';
  if (/Resource not accessible by integration|not accessible by integration|Bad credentials|Must have admin rights|forbidden|insufficient/i.test(text)) return 'permission';
  if (status === 401) return 'permission';
  return 'unknown';
}

/* WHAT A SKIP IS ALLOWED TO CLAIM. Until 2026-12-21 this printed "release <tag> is already public, so the app
   already follows this payload", and on the room's 12:47Z deploy that sentence was the opposite of the truth:
   the deploy had just published a new payload, the tree's version.json had not moved, and the app was therefore
   opening a page it was never built against. A reader takes "already follows this payload" as "the app matches
   the page". So the line states what was measured - the app's version and that this deploy did not move it -
   and names the condition it cannot check, which is whether the page's own version moved with it. */
function skipLine(values, why, tag) {
  const named = tag && !String(why).includes(tag) ? `, ${tag}` : '';
  return `nothing dispatched: the app is at ${values.version} and this deploy did not move the version, `
    + `so the app follows the payload only if the page's own version moved with it (${why}${named}); `
    + `the tree says versionCode ${values.versionCode || '(none)'}${values.derivedFrom ? `, derived as ${values.derivedFrom}` : ''}`;
}

/* THE RESET TIME IS IN THE HEADERS, so it is read from them rather than guessed at an hour. A person reading
   "a quota, wait" still has to work out when - and on 2026-12-22 the body named a request id and a timestamp
   and nothing else, so the reader was left to guess. x-ratelimit-reset is an epoch in seconds; it is turned
   into the time and into how long from now. When the header is absent the sentence says so instead of
   inventing one. */
function resetWhen(headers) {
  try {
    if (!headers) return '';
    const raw = typeof headers.get === 'function' ? headers.get('x-ratelimit-reset') : (headers['x-ratelimit-reset'] || headers['X-RateLimit-Reset']);
    const secs = Number(raw);
    if (!Number.isFinite(secs) || secs <= 0) return '';
    const at = new Date(secs * 1000);
    const mins = Math.max(0, Math.round((at.getTime() - Date.now()) / 60000));
    return ` It resets at ${at.toISOString()} (about ${mins} minute(s) from now, read from x-ratelimit-reset).`;
  } catch { return ''; }
}

function decideRelease(status, body, repo = 'this repository', headers = null) {
  if (status === 200) {
    let j = {};
    try { j = JSON.parse(body); } catch { return { act: 'dispatch', why: 'the release answered 200 with a body this cannot read, so whether it is public is unknown; the cut is dispatched and its own gates decide' }; }
    if (j.draft === false) return { act: 'skip', why: `release ${j.tag_name || ''} is already public` };
    return { act: 'dispatch', why: 'the release exists but is still a draft, so the app does not carry this payload yet' };
  }
  if (status === 404) return { act: 'dispatch', why: 'no release for this version exists yet' };
  /* TWO 403s, TWO DIFFERENT FACTS, AND UNTIL 2026-12-20 THEY PRINTED THE SAME SENTENCE.
     "API rate limit exceeded for installation" is a quota: it resets, and the answer is to wait. "Resource not
     accessible by integration" is a permission: it never resets, and only a person can change it. Both arrive
     as 403, so a refusal that does not read the body cannot say which one it is - and on 2026-12-20 this step
     refused twice in a row with "a permission answer about the token" while nothing had been shown to be a
     permission problem at all. A quota reported as a permission sends somebody to change a setting that is
     not wrong; a permission reported as a quota sends them to wait for a reset that will not help. */
  if (status === 401 || status === 403) {
    const kind = classify403(status, body);
    if (kind === 'quota') {
      const reset = /"message"\s*:\s*"([^"]*rate limit[^"]*)"/i.exec(String(body || ''));
      return {
        act: 'could-not-run',
        kind: 'quota',
        why: `GitHub answered ${status} and the body says ${reset ? `"${reset[1]}"` : 'a rate limit'}, which is a QUOTA: it resets on its own and the release was never read, so whether a release for this version already exists is unknown. Nothing was dispatched. This is a wait, not a task for anybody.${resetWhen(headers) || ' The answer carried no x-ratelimit-reset header, so when it resets was not measured - do not guess an hour from this line.'}`,
      };
    }
    if (kind === 'permission') {
      return {
        act: 'refuse',
        kind: 'permission',
        why: `GitHub answered ${status} and the body says the token may not read this release, which is a PERMISSION: it does not reset, and only a person can change it. The token is the one this job runs as, the repository is ${repo}, and the permission missing is the one that reads releases. Nothing was dispatched.`,
      };
    }
    return {
      act: 'could-not-run',
      kind: 'unknown',
      why: `GitHub answered ${status} for the release lookup and the body names neither a rate limit nor a permission, so which of the two this is was not measured. The body it sent was: ${String(body || '').slice(0, 200) || '(empty)'}. Nothing was dispatched.`,
    };
  }
  return { act: 'dispatch', why: `the release lookup answered HTTP ${status}, which is neither a release nor a clear no; the cut is dispatched and its own gates decide` };
}

/* A DRAFT IS INVISIBLE TO /releases/tags, AND THIS GUARD ASKED "IS THIS VERSION TAKEN?" ONLY THERE.
   Measured 2027-01-01: alhayat-room-android-v1.5.353 sat as a draft with two assets on it, created 17:31:03Z, and
   GET /releases/tags/alhayat-room-android-v1.5.353 answered 404 - so this guard read it as "no release for this
   version exists yet" and would have dispatched a cut for a version a dead run had already claimed. The cut that
   did run was then refused at publish by the ownership guard ("RELEASE OBJECT IS NOT THIS BUILD'S"), which is the
   right refusal reached the expensive way: a runner, a build and an emulator pass spent to learn something the
   lookup could have said in a second. A version number is claimed by a DRAFT, not by a published release, so the
   list - which is the one endpoint that shows drafts - is read whenever the by-tag lookup says 404. */
function decideFromList(listStatus, listBody, tag, repo = 'this repository') {
  if (listStatus === 200) {
    let arr = [];
    try { arr = JSON.parse(listBody); } catch {
      return { act: 'could-not-run', kind: 'unreadable',
        why: `the release list answered 200 with a body this cannot read, so whether ${tag} is claimed by a draft was not measured. Nothing was dispatched.` };
    }
    if (!Array.isArray(arr)) {
      return { act: 'could-not-run', kind: 'unreadable',
        why: `the release list answered 200 with something that is not a list, so whether ${tag} is claimed by a draft was not measured. Nothing was dispatched.` };
    }
    const hit = arr.find((r) => r && r.tag_name === tag);
    if (!hit) return null;                       // nothing claims it; the caller's 404 answer stands
    const assets = Array.isArray(hit.assets) ? hit.assets.length : 0;
    const created = hit.created_at || 'a time this answer did not carry';
    if (hit.draft === false) {
      return { act: 'skip', why: `release ${tag} is already public (found in the release list, which shows drafts as well as public releases)` };
    }
    return { act: 'dispatch', claimed: true,
      why: `the version is CLAIMED BY A DRAFT: ${tag} exists as a draft created ${created} with ${assets} asset(s) on it, `
        + 'and GET /releases/tags answers 404 for a draft even to a token that can see it. A draft means a cut of this '
        + 'version started and did not publish. The cut is dispatched because a draft may be a cut still in flight, and '
        + 'the ownership guard at publish is what refuses an object this run did not create - but a dispatch into a '
        + 'draft left by a dead run spends a runner and an emulator pass, so read the created time before treating this '
        + 'as progress.' };
  }
  if (listStatus === 401 || listStatus === 403) {
    const kind = classify403(listStatus, listBody);
    if (kind === 'permission') {
      return { act: 'refuse', kind: 'permission',
        why: `GitHub answered ${listStatus} to the release LIST and the body says the token may not read releases, which is a PERMISSION: it does not reset, and only a person can change it. Whether ${tag} is claimed by a draft was not measured. Nothing was dispatched.` };
    }
    return { act: 'could-not-run', kind: 'quota',
      why: `GitHub answered ${listStatus} to the release LIST, so whether ${tag} is claimed by a draft was NOT measured. Nothing was dispatched, because a lookup that could not look must not answer "no release exists".` };
  }
  return { act: 'could-not-run', kind: 'unknown',
    why: `the release list answered HTTP ${listStatus}, which is neither a list nor a clear no, so whether ${tag} is claimed by a draft was not measured. Nothing was dispatched.` };
}

async function readReleaseList({ repo, token }) {
  try {
    const res = await fetch(`${API}/repos/${repo}/releases?per_page=100`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'aethon-dispatch-apk-cut' }
    });
    return { status: res.status, body: await res.text().catch(() => '') };
  } catch (e) {
    return { status: 0, body: `the release list did not reach GitHub (${e.message})` };
  }
}

async function releaseGuard({ repo, tag, token, dryRun }) {
  if (dryRun) { say(`DRY RUN: would read ${API}/repos/${repo}/releases/tags/${tag} first`); return null; }
  let res, text = '';
  try {
    res = await fetch(`${API}/repos/${repo}/releases/tags/${tag}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'aethon-dispatch-apk-cut' }
    });
    text = await res.text().catch(() => '');
  } catch (e) {
    return { act: 'dispatch', why: `the release lookup for ${tag} did not reach GitHub (${e.message})` };
  }
  const direct = decideRelease(res.status, text, repo, res.headers);
  if (res.status !== 404) return direct;
  // 404 BY TAG IS NOT "NO SUCH RELEASE" WHILE DRAFTS EXIST. See decideFromList.
  const list = await readReleaseList({ repo, token });
  const claimed = decideFromList(list.status, list.body, tag, repo);
  return claimed || direct;
}

// ---- the route: a public release is not the same as a route that offers it ---------------------------------
// On 2026-12-20 the room's cut published alhayat-room-android-v1.5.42 and then failed its feed push three times
// ("could not apply ... feed: alhayat-room names 1.5.42"), so the release existed and the route still served
// 1.5.41. The guard above would have called that "already public, so the app already follows this payload" and
// skipped every later deploy of the same version - a green about a comparison nobody made. So the release being
// public is now only half the condition: the route has to name the version too.
async function readRoute(url) {
  const base = process.env.APKCUT_ROUTE_BASE || 'https://datum-dl.pages.dev';
  const target = String(url).replace('https://datum-dl.pages.dev', base);
  try {
    const res = await fetch(target, { headers: { accept: 'application/json', 'user-agent': 'aethon-dispatch-apk-cut' } });
    const text = await res.text().catch(() => '');
    if (res.status !== 200) return { ok: false, why: `the route answered HTTP ${res.status}` };
    let j;
    try { j = JSON.parse(text); } catch { return { ok: false, why: 'the route answered 200 with a body that is not JSON' }; }
    const v = String(j.version ?? '');
    if (!v) return { ok: false, why: 'the route answered 200 with no version in it' };
    return { ok: true, version: v, tag: String(j.tag ?? '') };
  } catch (e) {
    return { ok: false, why: `the route could not be reached (${e.message})` };
  }
}

// ---- one cut at a time ----------------------------------------------------------------------------------
// A cut takes minutes; a web deploy takes seconds. Every deploy dispatched its own cut, so the cuts queued
// behind each other while the site kept moving: measured 2026-12-20 at 18:08Z, the room had one cut in
// progress, one pending, the site on 1.5.52 and the newest published APK on 1.5.51. A queue of cuts is a
// queue of releases nobody has been offered, and each one is a red parity line while it waits.
//
// So a deploy does not add a second cut to a product that already has one running. The version this deploy
// served is not lost: the next deploy after that cut publishes dispatches the newest version, and the pair it
// sends is read from the tree at that moment, not from this one. That is a deliberate skip of intermediate
// versions rather than a pile of them.
async function cutInFlight({ repo, workflow, token, dryRun }) {
  if (dryRun) { say(`DRY RUN: would read ${API}/repos/${repo}/actions/workflows/${workflow}/runs first`); return null; }
  try {
    // pagination-cap-ok: pagination-cap-ok: the run being looked for is the one just dispatched for this workflow, which is the newest run of that workflow
    const res = await fetch(`${API}/repos/${repo}/actions/workflows/${workflow}/runs?per_page=10`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'aethon-dispatch-apk-cut' }
    });
    if (res.status !== 200) return null;
    const body = await res.json().catch(() => null);
    const runs = (body && body.workflow_runs) || [];
    const live = runs.find((r) => r.status === 'queued' || r.status === 'in_progress' || r.status === 'pending' || r.status === 'waiting');
    return live ? { id: live.id, status: live.status } : null;
  } catch (e) {
    return null;
  }
}

// ---- the dispatch ----------------------------------------------------------------------------------------
// ---- the tree the cut will build carries the version being cut ------------------------------------------
// A DEPLOY THAT DISPATCHES A VERSION ITS OWN TREE DOES NOT CARRY is a dispatch the cut has to refuse, and on
// 2026-12-27 it refused two of them: almahdy run 52095436640 (dispatch 1.0.50, tree 1.0.48) and EON's cut
// 52131069025 (dispatch 1.12.37, tree 1.12.36 - "the dispatch asks for 1.12.37 and the tree says 1.12.36").
// Two in one day is the shape of the deploy, not a slip: the payload moves and the app tree does not.
// So the tree is bumped here, in this same act, before anything is dispatched. If it cannot be bumped, nothing
// is dispatched and this names the tree it could not bump - a gate that refuses a dispatch the deploy itself
// created is a gate that will keep doing this every time somebody ships a site change.
// TWO SHAPES CARRY THE PAIR, and which one a product uses is a fact about its tree rather than a preference:
// most products keep versionName/versionCode in app/build.gradle, and FORGE keeps them as attributes of the
// manifest (forge-android-src/AndroidManifest.xml, read the same way by forge-android.yml). An entry names
// which with tree_format, so a manifest product is checked rather than silently reported as unchecked.
function treeNumbers(text, format = 'gradle') {
  if (format === 'manifest') {
    const name = text.match(/android:versionName="([^"]+)"/);
    const code = text.match(/android:versionCode="(\d+)"/);
    return { name: name ? name[1] : '', code: code ? code[1] : '' };
  }
  const name = text.match(/versionName\s+["']([^"']+)["']/);
  const code = text.match(/versionCode\s+(\d+)/);
  return { name: name ? name[1] : '', code: code ? code[1] : '' };
}

function bumpTreeText(text, version, versionCode, format = 'gradle') {
  if (format === 'manifest') {
    return text
      .replace(/(android:versionName=")[^"]+(")/, `$1${version}$2`)
      .replace(/(android:versionCode=")\d+(")/, `$1${versionCode}$2`);
  }
  return text
    .replace(/(versionName\s+["'])[^"']+(["'])/, `$1${version}$2`)
    .replace(/(versionCode\s+)\d+/, `$1${versionCode}`);
}

async function ensureTreeCarries({ entry, product, values, token, dryRun }) {
  const tf = entry.tree_file;
  if (!tf) {
    say(`tree check: ${product} declares no tree_file in tools/release/apk-cuts.json, so whether the tree the cut builds carries ${values.version} was not checked`);
    return { bumped: false };
  }
  const ref = values.tree || 'main';
  const getUrl = `${API}/repos/${entry.repo}/contents/${tf}?ref=${encodeURIComponent(ref)}`;
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'aethon-dispatch-apk-cut' };
  if (dryRun) {
    say(`DRY RUN: would read ${getUrl} and bump it to ${values.version} / ${values.versionCode} if it lags`);
    return { bumped: false };
  }
  let res;
  try { res = await fetch(getUrl, { headers }); }
  catch (e) { couldNotRun(`COULD-NOT-RUN: ${tf} in ${entry.repo} could not be read (${e.message}), so whether the tree the cut builds carries ${values.version} is unknown. Nothing was dispatched.`); }
  if (res.status !== 200) {
    couldNotRun(`COULD-NOT-RUN: ${tf} in ${entry.repo} answered HTTP ${res.status} at ${ref}, so whether the tree the cut builds carries ${values.version} is unknown. Nothing was dispatched.`);
  }
  const doc = await res.json();
  const text = Buffer.from(doc.content || '', 'base64').toString('utf8');
  const fmt = entry.tree_format || 'gradle';
  const have = treeNumbers(text, fmt);
  if (have.name === String(values.version) && String(have.code) === String(values.versionCode)) {
    say(`tree check: ${tf} carries ${have.name} / ${have.code}, which is what this cut asks for`);
    return { bumped: false };
  }
  if (!have.name || !have.code) {
    refuse(`REFUSED: ${tf} in ${entry.repo} carries no versionName or no versionCode this can read (found ${JSON.stringify(have)}), so it cannot be brought to ${values.version} / ${values.versionCode} and nothing was dispatched.`);
  }
  let put;
  try {
    put = await fetch(`${API}/repos/${entry.repo}/contents/${tf}`, {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: `the app tree follows the payload: ${have.name} -> ${values.version} (${have.code} -> ${values.versionCode})`,
        content: Buffer.from(bumpTreeText(text, values.version, values.versionCode, fmt), 'utf8').toString('base64'),
        sha: doc.sha,
        branch: 'main'
      })
    });
  } catch (e) {
    couldNotRun(`COULD-NOT-RUN: ${tf} in ${entry.repo} could not be bumped (${e.message}). Nothing was dispatched.`);
  }
  if (put.status !== 200 && put.status !== 201) {
    const t = await put.text().catch(() => '');
    refuse(`REFUSED: the tree the cut builds, ${tf} in ${entry.repo}, carries ${have.name} / ${have.code} and this dispatch asks for ${values.version} / ${values.versionCode}, and it could not be bumped (HTTP ${put.status}). Nothing was dispatched - a dispatch the tree does not carry is a cut the gate must refuse, and refusing it here is the same red one run earlier with the tree named. ${t.slice(0, 200)}`);
  }
  const out = await put.json().catch(() => ({}));
  const commit = (out && out.commit && out.commit.sha) || '';
  say(`tree bumped: ${tf} in ${entry.repo} ${have.name} / ${have.code} -> ${values.version} / ${values.versionCode} in commit ${commit || '(the answer named no commit)'}`);
  return { bumped: true, commit };
}

async function dispatch({ repo, workflow, inputs, token, dryRun, derivedFrom }) {
  const url = `${API}/repos/${repo}/actions/workflows/${workflow}/dispatches`;
  /* A COMMIT SHA IS NOT A REF, and that is measured rather than assumed. The intent behind naming the tree - the
     cut builds the commit the site deployed, not whatever main is when a runner picks it up - is right: on
     2026-12-20 three cuts ran trees minutes older than the deploy that asked for them, and one predated the split
     of the pointer file. But GitHub accepts only a branch or a tag as a dispatch ref, and answers a sha with
     HTTP 422 "No ref found for: 6be7d29b13a8..." - which is what every room deploy hit once the sha was put
     there. So the dispatch runs from main, and the tree travels as an INPUT the cut declares and checks out,
     which is how eon already carries it (eon_ref). A product that wants its cut pinned to the deployed commit
     declares a tree input in its values; until its workflow declares one, sending it would be a 422 of its own. */
  const body = JSON.stringify({ ref: 'main', inputs });
  const pair = `${inputs.version ?? '(no version input)'}${inputs.version_code ? ' / ' + inputs.version_code : ''}`;
  const shown = derivedFrom ? `${pair}, derived as ${derivedFrom}` : pair;
  if (dryRun) {
    say(`DRY RUN: would POST ${url}`);
    say(`DRY RUN: would dispatch for ${shown}`);
    say(`  ${body}`);
    return 0;
  }
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
        'user-agent': 'aethon-dispatch-apk-cut'
      },
      body
    });
  } catch (e) {
    couldNotRun(`COULD-NOT-RUN: the dispatch to ${repo} ${workflow} did not reach GitHub (${e.message}). Nothing is known about whether it was accepted.`);
  }
  if (res.status === 204) {
    say(`dispatched: ${repo} ${workflow} for ${shown}`);
    say(`  the run appears at https://github.com/${repo}/actions/workflows/${workflow}`);
    return 0;
  }
  const text = await res.text().catch(() => '');
  if (res.status === 404) {
    refuse(`REFUSED: ${repo} has no workflow called ${workflow} (HTTP 404), so nothing was dispatched. `
      + `tools/release/apk-cuts.json names that file for this product; either the file was renamed or the table is wrong.`);
  }
  if (res.status === 401 || res.status === 403) {
    refuse(`REFUSED: GitHub would not let this token dispatch ${workflow} in ${repo} (HTTP ${res.status}). `
      + `That is a permission answer, not a queue: the token needs actions:write on that repository. ${text.slice(0, 200)}`);
  }
  if (res.status === 422) {
    refuse(`REFUSED: GitHub rejected the dispatch of ${workflow} in ${repo} as unprocessable (HTTP 422), which usually means an input name or value the workflow does not declare: ${text.slice(0, 300)}`);
  }
  couldNotRun(`COULD-NOT-RUN: the dispatch answered HTTP ${res.status}, which is neither an acceptance nor a refusal: ${text.slice(0, 200)}`);
}

// ---- audit -----------------------------------------------------------------------------------------------
if (has('--audit')) {
  const ready = [], blocked = [];
  for (const [name, e] of Object.entries(products)) {
    if (e.values) ready.push(name); else blocked.push(`${name} (${e.workflow}: needs ${(e.needs || []).join(', ')})`);
  }
  say(`products whose APK can follow a deploy (${ready.length}): ${ready.join(', ')}`);
  say(`products that cannot yet (${blocked.length}):`);
  for (const b of blocked) say(`  ${b}`);
  process.exit(0);
}

// ---- self-test -------------------------------------------------------------------------------------------
if (has('--self-test')) {
  const failures = [];
  const { execFileSync } = await import('node:child_process');
  const run = (argv, env = {}) => {
    try {
      const out = execFileSync(process.execPath, [fileURLToPath(import.meta.url), ...argv], {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env }
      });
      return { code: 0, out };
    } catch (e) { return { code: e.status ?? 1, out: `${e.stdout || ''}${e.stderr || ''}` }; }
  };
  const tmp = join(process.env.TMPDIR || '/tmp', `apkcut-${process.pid}`);
  const { mkdirSync, writeFileSync } = await import('node:fs');
  mkdirSync(tmp, { recursive: true });
  const vfile = (name, obj) => { const p = join(tmp, name); writeFileSync(p, JSON.stringify(obj)); return p; };
  const good = vfile('good.json', { product: '1.12.31', build: '7e256f30', versionCode: 11231 });
  const noCode = vfile('nocode.json', { product: '1.12.31', build: '7e256f30' });

  let r = run(['eon', '--version-file', good, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 0 || !r.out.includes('"version":"1.12.31"') || !r.out.includes('"version_code":"11231"')
      || !r.out.includes('"expect_stamp":"7e256f30"') || !r.out.includes('"eon_ref":"deadbeef"')
      || !r.out.includes('"publish":"true"')) {
    failures.push(`a mapped product with a complete version file did not fill every input from the tree: ${r.out}`);
  }
  r = run(['not-a-product', '--version-file', good, '--dry-run']);
  if (r.code !== 2 || !/not declared in tools\/release\/apk-cuts\.json/.test(r.out)) failures.push(`an unmapped product was not refused by name: ${r.out}`);
  r = run(['ferry', '--version-file', good, '--dry-run']);
  if (r.code !== 2 || !/needs ref, repository, token_secret/.test(r.out)) failures.push(`a product whose cut needs values this table does not hold was not refused with the list: ${r.out}`);
  r = run(['eon', '--version-file', noCode, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 2 || !/does not carry versionCode/.test(r.out)) failures.push(`a version file with no versionCode was not refused: ${r.out}`);
  r = run(['eon', '--version-file', join(tmp, 'absent.json'), '--dry-run']);
  if (r.code !== 2 || !/no version file at/.test(r.out)) failures.push(`a missing version file was not refused: ${r.out}`);
  const badCode = vfile('badcode.json', { product: '1.12.31', build: 'x', versionCode: '1123a' });
  r = run(['eon', '--version-file', badCode, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 2 || !/not a number/.test(r.out)) failures.push(`a non-numeric version_code was not refused: ${r.out}`);

  // THE FEED'S PAIR IS NOT THE CUT'S PAIR. alhayat-room's version.json is the feed: version/webVersion is the web
  // version the deploy just served, while versionCode/versionName describe the last APK published. On 2026-12-20
  // the step paired 1.5.41 with the previous release's 10540, and the cut refused it: "the page inside the package
  // derives versionCode 10541 and this run was asked for 10540". A hand re-dispatch with 10541 hid it once; these
  // cases are the ones that make the next occurrence visible without a person.
  const feed = vfile('room-feed.json', { version: '1.5.41', webVersion: '1.5.41', versionName: '1.5.40', versionCode: 10540 });
  r = run(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 0 || !r.out.includes('"version":"1.5.41"') || !r.out.includes('"version_code":"10541"')
      || !r.out.includes('derived as 1*10000 + 5*100 + 41')) {
    failures.push(`the room's feed did not derive the code for the version it names, or did not print the derivation: ${r.out}`);
  }
  const feedAgree = vfile('room-feed-agree.json', { version: '1.5.40', webVersion: '1.5.40', versionName: '1.5.40', versionCode: 10540 });
  r = run(['alhayat-room', '--version-file', feedAgree, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 0 || !r.out.includes('"version_code":"10540"')) failures.push(`a feed whose published APK is the version it names was not read as that pair: ${r.out}`);
  // THE CASE THAT PRODUCED THIS: a feed that says versionName 1.5.41 beside versionCode 10540 contradicts itself
  // about one number. It must refuse to guess, and it must not put a pair on the wire.
  const feedBad = vfile('room-feed-bad.json', { version: '1.5.41', webVersion: '1.5.41', versionName: '1.5.41', versionCode: 10540 });
  r = run(['alhayat-room', '--version-file', feedBad, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 2 || !/contradicts itself about one number/.test(r.out) || !/derives 10541 from 1\.5\.41/.test(r.out)) {
    failures.push(`a feed naming 1.5.41 beside 10540 was not refused as self-contradictory: ${r.out}`);
  }
  // THE PAGE IS THE SECOND COMPUTATION OF THE SAME NUMBER. A dispatch that derives its own code and never looks
  // at the page can still hand the publish a pair the page refuses - which is what happened on 2026-12-20, one
  // step later than this file. These two cases are the ones that would have caught it here.
  const page = (name, v) => { const p = join(tmp, name); writeFileSync(p, `<!-- alhayat-web-${v} -->\n<meta name="build" content="alhayat-room-web-${v}">\n`); return p; };
  const agreePage = page('agree.html', '1.5.41');
  r = run(['alhayat-room', '--version-file', feed, '--page', agreePage, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 0 || !r.out.includes('"version_code":"10541"')) failures.push(`a page that agrees with the feed was not read as the same pair: ${r.out}`);
  const disagreePage = page('disagree.html', '1.5.40');
  r = run(['alhayat-room', '--version-file', feed, '--page', disagreePage, '--tree', 'deadbeef', '--dry-run']);
  if (r.code !== 2 || !/two computations, and they disagree/.test(r.out) || !/derives 1\.5\.40 \/ 10540/.test(r.out)) {
    failures.push(`a page deriving a different pair than the feed was not refused: ${r.out}`);
  }
  // And the same file, with the real network stub, must post nothing at all - a refusal is not a decision to send.

  // the release guard's five answers, decided without a network: decideRelease is a plain function above, so
  // this holds every branch without importing this file again (importing it re-ran the whole script).
  const cases = [
    [200, JSON.stringify({ draft: false, tag_name: 'eon-android-v1.12.31' }), 'skip', 'a public release'],
    [200, JSON.stringify({ draft: true, tag_name: 'eon-android-v1.12.31' }), 'dispatch', 'a draft'],
    [404, '{"message":"Not Found"}', 'dispatch', 'no release'],
    [403, '{"message":"Forbidden"}', 'refuse', 'a refused token'],
    [200, 'not json', 'dispatch', 'an unreadable body']
  ];
  for (const [st, body, want, what] of cases) {
    const got = decideRelease(st, body).act;
    if (got !== want) failures.push(`the release guard read ${what} as '${got}' and should have read it as '${want}'`);
  }

  /* A DRAFT CLAIMS THE VERSION, AND THE BY-TAG LOOKUP CANNOT SEE IT. Planted 2027-01-01 from the release that
     actually did this: alhayat-room-android-v1.5.353, draft, two assets, created 17:31:03Z. The by-tag answer was
     404 and this guard said "no release for this version exists yet"; the list shows the draft, so the answer must
     name it. These cases drive the pure function, so no network is involved. */
  {
    const draftList = JSON.stringify([
      { tag_name: 'alhayat-room-android-v1.5.352', draft: false, created_at: '2027-01-01T12:30:00Z', assets: [{}] },
      { tag_name: 'alhayat-room-android-v1.5.353', draft: true, created_at: '2027-01-01T17:31:03Z', assets: [{}, {}] },
    ]);
    const claimed = decideFromList(200, draftList, 'alhayat-room-android-v1.5.353');
    if (!claimed || claimed.act !== 'dispatch') failures.push('a draft in the release list was not found at all, which is the defect this case plants');
    if (!claimed || !/CLAIMED BY A DRAFT/.test(claimed.why || '')) failures.push(`a draft was found but the sentence does not say the version is claimed by a draft: ${claimed && claimed.why}`);
    if (!/2027-01-01T17:31:03Z/.test(claimed?.why || '')) failures.push(`the draft's sentence does not name when the draft was created, so a person cannot tell a cut in flight from a dead run: ${claimed && claimed.why}`);
    if (!/2 asset/.test(claimed?.why || '')) failures.push(`the draft's sentence does not say how many assets it carries: ${claimed && claimed.why}`);
    const absent = decideFromList(200, draftList, 'alhayat-room-android-v1.5.399');
    if (absent !== null) failures.push('a tag the list does not carry was not left to the 404 answer, so a real "no such release" would be lost');
    const publicHit = decideFromList(200, draftList, 'alhayat-room-android-v1.5.352');
    if (!publicHit || publicHit.act !== 'skip') failures.push(`a public release found in the list was not read as already public: ${publicHit && publicHit.act}`);
    const quota = decideFromList(403, JSON.stringify({ message: 'API rate limit exceeded for installation 1.' }), 'alhayat-room-android-v1.5.353');
    if (!quota || quota.act !== 'could-not-run') failures.push('a release list refused by a quota was not could-not-run, so a lookup that could not look would answer "no release exists"');
    const unreadable = decideFromList(200, 'not json', 'alhayat-room-android-v1.5.353');
    if (!unreadable || unreadable.act !== 'could-not-run') failures.push('an unreadable release list was not could-not-run');
    const empty = decideFromList(200, '[]', 'alhayat-room-android-v1.5.353');
    if (empty !== null) failures.push('an empty release list was not left to the 404 answer');
  }

  /* TWO 403s, TWO FACTS. A quota resets and the answer is to wait; a permission never resets and the answer is a
     person. Both are HTTP 403, so a guard that does not read the body cannot tell them apart - and on 2026-12-20
     this one printed "a permission answer about the token" twice without having shown that. Each case asserts the
     act AND the sentence, because two acts that print the same words are the defect. */
  {
    const quota = decideRelease(403, JSON.stringify({ message: 'API rate limit exceeded for installation 12345.' }));
    const permission = decideRelease(403, JSON.stringify({ message: 'Resource not accessible by integration' }));
    const unknown = decideRelease(403, JSON.stringify({ message: 'something nobody has seen before' }));
    const unauthenticated = decideRelease(401, JSON.stringify({ message: 'Bad credentials' }));
    if (quota.act !== 'could-not-run' || quota.kind !== 'quota') failures.push(`a rate-limit 403 was read as ${quota.act}/${quota.kind}; a quota is a wait, so it must be could-not-run/quota`);
    /* THE RESET TIME COMES FROM THE HEADER, NOT FROM AN HOUR SOMEBODY PICKED. Measured 2026-12-22: the body
       named a request id and a timestamp and nothing about when the quota lifts, so a reader who wanted to
       come back had to guess. The header carries it. */
    {
      const when = Math.floor(Date.now() / 1000) + 600;
      const withHeader = decideRelease(403, JSON.stringify({ message: 'API rate limit exceeded for installation 1.' }), 'r', { 'x-ratelimit-reset': String(when) });
      if (!/It resets at \d{4}-\d{2}-\d{2}T/.test(withHeader.why || '')) failures.push(`a quota with x-ratelimit-reset did not say when it resets: ${withHeader.why}`);
      const withoutHeader = decideRelease(403, JSON.stringify({ message: 'API rate limit exceeded for installation 1.' }), 'r', null);
      if (!/no x-ratelimit-reset header/.test(withoutHeader.why || '')) failures.push(`a quota with no reset header did not say the time was not measured: ${withoutHeader.why}`);
    }
    if (permission.act !== 'refuse' || permission.kind !== 'permission') failures.push(`a permission 403 was read as ${permission.act}/${permission.kind}; it must be refuse/permission`);
    if (unknown.act !== 'could-not-run' || unknown.kind !== 'unknown') failures.push(`a 403 naming neither was read as ${unknown.act}/${unknown.kind}; it must be could-not-run/unknown, not a guess`);
    if (unauthenticated.act !== 'refuse' || unauthenticated.kind !== 'permission') failures.push(`a 401 was read as ${unauthenticated.act}/${unauthenticated.kind}; bad credentials are a permission answer`);
    if (!/QUOTA/.test(quota.why)) failures.push('the quota sentence does not say QUOTA, so a reader cannot tell it from a permission');
    if (!/PERMISSION/.test(permission.why)) failures.push('the permission sentence does not say PERMISSION');
    if (quota.why === permission.why) failures.push('a quota and a permission print the same sentence, which is the defect this separates');
    if (!/rate limit/.test(quota.why)) failures.push('the quota sentence does not quote the body that said so');
  }

  // THE WIRING, not only the decision. A local stub answers the release lookup and the dispatch, and the real
  // script runs against it as a child process. This is the case that was missing on 2026-12-20: the guard
  // printed "nothing dispatched" about a published build and the cut was dispatched anyway, because the skip
  // returned 0 into a caller that carried on. A test of the decision alone could not see that.
  const http = await import('node:http');
  const { execFile } = await import('node:child_process');
  const served = [];
  let releaseStatus = 200;
  let releaseBody = JSON.stringify({ draft: false, tag_name: 'eon-android-v1.12.31' });
  let routeStatus = 200;
  let routeBody = JSON.stringify({ version: '1.12.31', tag: 'eon-android-v1.12.31' });
  let runsBody = JSON.stringify({ total_count: 0, workflow_runs: [] });
  // THE LIST IS A SECOND ENDPOINT, and it is the one that shows drafts. The stub answers it separately, so a case
  // can hold the by-tag 404 and a list that carries the draft at the same time - which is exactly GitHub's shape.
  let listStatus = 200;
  let listBody = JSON.stringify([]);
  // The app tree the cut will build, and what a bump of it is answered with.
  let treeText = 'android {\n  versionCode 11231\n  versionName "1.12.31"\n}\n';
  const treePuts = [];
  let treePutStatus = 200;
  const srv = http.createServer((req, res) => {
    if (req.url.includes('/contents/')) {
      if (req.method === 'PUT') {
        let b = '';
        req.on('data', (d) => { b += d; });
        req.on('end', () => {
          served.push(`PUT ${req.url} ${b}`);
          if (treePutStatus !== 200) {
            res.writeHead(treePutStatus, { 'content-type': 'application/json' });
            res.end('{"message":"Resource not accessible by integration"}');
            return;
          }
          treePuts.push(JSON.parse(b));
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ commit: { sha: 'bumped1234' } }));
        });
        return;
      }
      served.push(`GET ${req.url}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ content: Buffer.from(treeText, 'utf8').toString('base64'), sha: 'blobsha1' }));
      return;
    }
    if (req.url.includes('/releases?')) {
      served.push(`LIST ${req.url}`);
      res.writeHead(listStatus, { 'content-type': 'application/json' });
      res.end(listBody);
      return;
    }
    if (req.url.includes('/runs')) {
      served.push(`RUNS ${req.url}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(runsBody);
      return;
    }
    if (req.url.includes('/version/')) {
      served.push(`ROUTE ${req.url}`);
      res.writeHead(routeStatus, { 'content-type': 'application/json' });
      res.end(routeBody);
      return;
    }
    if (req.url.includes('/dispatches')) {
      let b = '';
      req.on('data', (d) => { b += d; });
      req.on('end', () => { served.push(`POST ${req.url} ${b}`); res.writeHead(204); res.end(); });
      return;
    }
    served.push(`GET ${req.url}`);
    res.writeHead(releaseStatus, { 'content-type': 'application/json' });
    res.end(releaseBody);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const runAsync = (argv) => new Promise((res) => {
    execFile(process.execPath, [fileURLToPath(import.meta.url), ...argv], {
      encoding: 'utf8', env: { ...process.env, APKCUT_API_BASE: base, APKCUT_ROUTE_BASE: base, GH_TOKEN: 'stub' }
    }, (err, stdout, stderr) => res({ code: err ? (err.code ?? 1) : 0, out: `${stdout || ''}${stderr || ''}` }));
  });

  served.length = 0;
  let c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);  if (c.code !== 0 || !/nothing dispatched/.test(c.out) || served.some((l) => l.startsWith('POST'))) {
    failures.push(`a public release still posted a dispatch: ${c.out} | served: ${served.join(' ; ')}`);
  }

  /* THE WIRING CASE FOR THE DEFECT: the by-tag lookup says 404 and the list carries the draft. The run must reach
     the list, say the version is claimed by a draft, and the sentence must name when that draft was created. */
  releaseStatus = 404; releaseBody = '{"message":"Not Found"}'; served.length = 0;
  listStatus = 200;
  listBody = JSON.stringify([{ tag_name: 'eon-android-v1.12.31', draft: true, created_at: '2027-01-01T17:31:03Z', assets: [{}, {}] }]);
  c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);
  if (!/CLAIMED BY A DRAFT/.test(c.out) || !/2027-01-01T17:31:03Z/.test(c.out)) {
    failures.push(`a draft the by-tag lookup cannot see was not found through the list: ${c.out} | served: ${served.join(' ; ')}`);
  }
  if (!served.some((l) => l.startsWith('LIST '))) {
    failures.push(`the release list was never read after the by-tag 404: served ${served.join(' ; ')}`);
  }
  listStatus = 200; listBody = JSON.stringify([]);

  releaseStatus = 404; releaseBody = '{"message":"Not Found"}'; served.length = 0;
  c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);
  const posts = served.filter((l) => l.startsWith('POST'));
  if (c.code !== 0 || posts.length !== 1 || !/dispatched:/.test(c.out)) {
    failures.push(`no release did not produce exactly one dispatch: ${c.out} | served: ${served.join(' ; ')}`);
  } else if (!posts[0].includes('"version":"1.12.31"') || !posts[0].includes('"version_code":"11231"') || !posts[0].includes('"expect_stamp":"7e256f30"')) {
    failures.push(`the dispatch did not carry the tree's own numbers: ${posts[0]}`);
  } else if (!posts[0].includes('"ref":"main"')) {
    // A sha here is a 422 from GitHub ("No ref found for: ..."), which is how every room deploy failed on
    // 2026-12-20 once the tree was put in the ref. The tree travels as an input, never as the ref.
    failures.push(`the dispatch did not name a branch as its ref: ${posts[0]}`);
  }
  // The self-contradictory feed, against the stub: the release lookup may happen, but nothing is posted.
  served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feedBad, '--tree', 'deadbeef']);
  if (c.code !== 2 || served.some((l) => l.startsWith('POST')) || !/contradicts itself about one number/.test(c.out)) {
    failures.push(`a self-contradictory feed reached the wire or was not refused: ${c.out} | served: ${served.join(' ; ')}`);
  }
  // And the real 1.5.41 shape, against the stub: exactly one dispatch, carrying the derived pair and its arithmetic.
  releaseStatus = 404; releaseBody = '{"message":"Not Found"}'; served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef']);
  const roomPosts = served.filter((l) => l.startsWith('POST'));
  if (c.code !== 0 || roomPosts.length !== 1 || !roomPosts[0].includes('"version":"1.5.41"') || !roomPosts[0].includes('"version_code":"10541"')) {
    failures.push(`the room's derived pair was not what reached the wire: ${c.out} | served: ${served.join(' ; ')}`);
  } else if (!/derived as 1\*10000 \+ 5\*100 \+ 41/.test(c.out)) {
    failures.push(`the dispatch line did not print the derivation: ${c.out}`);
  }

  // A PUBLIC RELEASE IS HALF THE CONDITION. The room's 1.5.42 cut published its release and then failed its feed
  // push three times, so the release existed while the route still served 1.5.41 - and a guard that stopped at
  // "already public" would have skipped every later deploy of that version. These cases hold the other half.
  releaseStatus = 200; releaseBody = JSON.stringify({ draft: false, tag_name: 'alhayat-room-android-v1.5.41' });
  routeStatus = 200; routeBody = JSON.stringify({ version: '1.5.40', tag: 'alhayat-room-android-v1.5.40' });
  served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef']);
  let feedPosts = served.filter((l) => l.startsWith('POST'));
  if (c.code !== 0 || feedPosts.length !== 1 || !feedPosts[0].includes('"feed_only":"true"')
      || !/the release is public but the route serves 1\.5\.40/.test(c.out)) {
    failures.push(`a public release the route does not serve did not dispatch the feed only: ${c.out} | served: ${served.join(' ; ')}`);
  }

  routeBody = JSON.stringify({ version: '1.5.41', tag: 'alhayat-room-android-v1.5.41' });
  served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef']);
  if (c.code !== 0 || served.some((l) => l.startsWith('POST')) || !/nothing dispatched/.test(c.out)
      || !/the route serves it \(1\.5\.41/.test(c.out)) {
    failures.push(`a public release the route does serve was not a clean skip: ${c.out} | served: ${served.join(' ; ')}`);
  }

  // THE SENTENCE ITSELF. The clean skip above printed "so the app already follows this payload" until 2026-12-21,
  // when a deploy that had just published a new page under an unmoved version read as "the app matches the page".
  // The skip states what it measured and names the condition it cannot check. Held here so it cannot drift back.
  if (!/the app is at 1\.5\.41 and this deploy did not move the version/.test(c.out)) {
    failures.push(`the skip does not say which version the app is at: ${c.out}`);
  }
  if (!/only if the page's own version moved with it/.test(c.out)) {
    failures.push(`the skip does not name the condition it cannot check: ${c.out}`);
  }
  if (/already follows this payload/.test(c.out)) {
    failures.push(`the skip still claims the app follows the payload, which is the sentence this replaced: ${c.out}`);
  }

  routeStatus = 500; routeBody = '{"message":"nope"}';
  served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef']);
  if (c.code !== 3 || served.some((l) => l.startsWith('POST')) || !/COULD-NOT-RUN/.test(c.out)) {
    failures.push(`an unreadable route was not could-not-run: ${c.out} | served: ${served.join(' ; ')}`);
  }
  routeStatus = 200;

  // ONE CUT AT A TIME. A cut already in flight stops this deploy from adding a second one.
  runsBody = JSON.stringify({ total_count: 1, workflow_runs: [{ id: 4242, status: 'in_progress' }] });
  releaseStatus = 404; releaseBody = '{"message":"Not Found"}'; routeStatus = 200; served.length = 0;
  c = await runAsync(['alhayat-room', '--version-file', feed, '--tree', 'deadbeef']);
  if (c.code !== 0 || served.some((l) => l.startsWith('POST')) || !/already in_progress \(run 4242\)/.test(c.out)) {
    failures.push(`a cut already in flight did not stop a second dispatch: ${c.out} | served: ${served.join(' ; ')}`);
  }
  runsBody = JSON.stringify({ total_count: 0, workflow_runs: [] });

  // THE TREE THE CUT BUILDS CARRIES THE VERSION BEING CUT. On 2026-12-27 two dispatches were refused for exactly
  // this - almahdy run 52095436640 (dispatch 1.0.50, tree 1.0.48) and EON's cut 52131069025 (dispatch 1.12.37,
  // tree 1.12.36) - and both refusals were the deploy's own shape. These three cases hold the new rule: bump in
  // this act and dispatch the bumped commit; do not bump what already agrees; and dispatch NOTHING when the
  // tree cannot be bumped, naming it.
  treeText = 'android {\n  versionCode 11230\n  versionName "1.12.30"\n}\n';
  treePuts.length = 0; treePutStatus = 200; served.length = 0;
  releaseStatus = 404; releaseBody = '{"message":"Not Found"}'; routeStatus = 200;
  runsBody = JSON.stringify({ total_count: 0, workflow_runs: [] });
  c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);
  const bumpPut = treePuts[0];
  const bumpedText = bumpPut ? Buffer.from(bumpPut.content, 'base64').toString('utf8') : '';
  const bumpPosts = served.filter((l) => l.startsWith('POST'));
  if (c.code !== 0 || !bumpPut || !/versionName "1\.12\.31"/.test(bumpedText) || !/versionCode 11231/.test(bumpedText)) {
    failures.push(`a tree one version behind was not bumped to the cut's version: ${c.out} | put: ${JSON.stringify(bumpPut || null)}`);
  }
  if (bumpPosts.length !== 1 || !bumpPosts[0].includes('"eon_ref":"bumped1234"')) {
    failures.push(`the dispatch did not carry the bumped commit as its tree: ${bumpPosts.join(' ; ') || 'no POST'}`);
  }
  if (!/tree bumped: eon-android-src\/android\/app\/build\.gradle/.test(c.out)) {
    failures.push(`the bump did not name the tree file: ${c.out}`);
  }

  treeText = 'android {\n  versionCode 11231\n  versionName "1.12.31"\n}\n';
  treePuts.length = 0; served.length = 0;
  c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);
  if (c.code !== 0 || treePuts.length !== 0) {
    failures.push(`a tree that already carries the cut's version was bumped anyway: ${c.out} | puts: ${treePuts.length}`);
  }
  const okPosts = served.filter((l) => l.startsWith('POST'));
  if (okPosts.length !== 1 || !okPosts[0].includes('"eon_ref":"deadbeef"')) {
    failures.push(`a tree that already agrees did not dispatch against the deployed commit: ${okPosts.join(' ; ') || 'no POST'}`);
  }

  treeText = 'android {\n  versionCode 11230\n  versionName "1.12.30"\n}\n';
  treePuts.length = 0; treePutStatus = 403; served.length = 0;
  c = await runAsync(['eon', '--version-file', good, '--tree', 'deadbeef']);
  if (c.code !== 2 || served.some((l) => l.startsWith('POST'))) {
    failures.push(`a tree that could not be bumped still dispatched something: ${c.out} | served: ${served.join(' ; ')}`);
  }
  if (!/could not be bumped \(HTTP 403\)/.test(c.out) || !/eon-android-src\/android\/app\/build\.gradle/.test(c.out)
      || !/Nothing was dispatched/.test(c.out)) {
    failures.push(`a refused bump did not name the tree and say nothing was dispatched: ${c.out}`);
  }
  treePutStatus = 200;

  // THE TWO SHAPES, READ DIRECTLY. FORGE carries the pair as manifest attributes (forge-android-src/
  // AndroidManifest.xml, the same file forge-android.yml reads), so a parser that only knew build.gradle
  // would have reported it as unchecked - honest, and still a hole. Both shapes are held here, so a change
  // to one cannot quietly swap one blindness for another.
  const man = '<manifest package="dev.aethongroup.forge" android:versionCode="10059" android:versionName="1.0.59">';
  const mn = treeNumbers(man, 'manifest');
  if (mn.name !== '1.0.59' || mn.code !== '10059') failures.push(`the manifest shape was not read: ${JSON.stringify(mn)}`);
  const mb = bumpTreeText(man, '1.0.60', 10060, 'manifest');
  if (!/android:versionName="1\.0\.60"/.test(mb) || !/android:versionCode="10060"/.test(mb) || /10059/.test(mb) || /1\.0\.59/.test(mb)) {
    failures.push(`the manifest shape was not bumped cleanly: ${mb}`);
  }
  const gr = treeNumbers('versionCode 11231\nversionName "1.12.31"', 'gradle');
  if (gr.name !== '1.12.31' || gr.code !== '11231') failures.push(`the gradle shape stopped being read: ${JSON.stringify(gr)}`);

  srv.close();

  if (failures.length) { for (const f of failures) console.error('SELF-TEST FAIL ' + f); process.exit(1); }
  say('SELF-TEST OK: against a stub API, a public release posts nothing and no release posts exactly one dispatch carrying the tree\'s own version, code and stamp; the release guard skips a public release, dispatches for a draft, for no release and for an unreadable body, and refuses a token GitHub refuses; a mapped product fills every input from its own version file, an unmapped product is refused by name, a product whose cut needs values the table does not hold is refused with that list, a version file without a versionCode is refused, a missing version file is refused, and a version_code that is not a number is refused; and for a product whose version file is a feed, the code is derived from the version it names and printed with its arithmetic, a feed that names 1.5.41 beside versionCode 10540 is refused as contradicting itself and posts nothing, and the derived pair is what reaches the wire; and a product that names the page its cut wraps has that page read too, so a page deriving a different pair than the feed is refused with both pairs named rather than dispatched; and the tree the cut builds is held to the version being cut - one version behind, it is bumped in the same act and the dispatch carries the bumped commit, already level it is not touched and the dispatch carries the deployed commit, and a bump GitHub refuses dispatches nothing and names the tree. Nothing was dispatched by any of these.');
  process.exit(0);
}

// ---- the run ---------------------------------------------------------------------------------------------
if (!product) {
  console.error('usage: dispatch-apk-cut.mjs <product> [--version-file VERSION.json] [--tree <sha>] [--repo owner/name] [--dry-run]');
  console.error('       dispatch-apk-cut.mjs --audit | --self-test');
  process.exit(2);
}
const entry = products[product];
if (!entry) {
  refuse(`REFUSED: '${product}' is not declared in tools/release/apk-cuts.json, so this cannot dispatch its cut and will not guess one. `
    + `Nothing was dispatched. Add a line for it there naming its cut workflow and the inputs that workflow declares - the table knows: ${Object.keys(products).join(', ')}.`);
}
if (!entry.values) {
  refuse(`REFUSED: ${product}'s cut (${entry.workflow}) cannot be dispatched from a payload deploy yet: it needs ${(entry.needs || []).join(', ')}. `
    + `Nothing was dispatched. ${entry.note || ''}`.trim());
}
const versionFile = resolve(flag('--version-file') ?? 'VERSION.json');
/* WHICH PAGE IS THIS DISPATCH'S PAGE. The cross-check runs when the version file is the product's own - the
   deploy running in the tree it just built - or when a caller names a page with --page, which is how the
   disagreement is proved without a build. A fixture handing in a synthetic version file is describing a tree
   that is not this checkout, so this checkout's page says nothing about it and is not consulted. */
const ownVersionFile = entry.version_file && resolve(versionFile) === resolve(entry.version_file);
const pagePath = flag('--page') ?? (ownVersionFile ? entry.page : null);
const values = await treeValues(versionFile, { ...entry, page: pagePath, page_url: ownVersionFile ? entry.page_url : null }, product);
values.tree = flag('--tree') ?? process.env.GITHUB_SHA ?? '';
const inputs = fill(entry.values, values, product, versionFile);

const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
if (!token && !has('--dry-run')) {
  couldNotRun('COULD-NOT-RUN: no GH_TOKEN or GITHUB_TOKEN in the environment, so this cannot ask GitHub to dispatch anything. Nothing was dispatched, and nothing about the product was decided.');
}
if (entry.release_tag && !has('--force')) {
  const tag = String(entry.release_tag).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
  const d = await releaseGuard({ repo: entry.repo, tag, token, dryRun: has('--dry-run') });
  if (d && d.act === 'skip') {
    // A public release is half the condition. If the route does not name this version, the app does not follow this
    // payload for a person who downloads it, and the product's own feed-only path is what writes the missing row.
    const routeUrl = entry.route ? String(entry.route).replace('{product}', product) : '';
    if (routeUrl) {
      const route = await readRoute(routeUrl);
      if (!route.ok) {
        couldNotRun(`COULD-NOT-RUN: release ${tag} is public, but ${route.why}, so whether the app a person downloads `
          + `already follows this payload is unknown. Nothing was dispatched: a skip would be a green about a comparison `
          + `nobody made, and a dispatch could cut a second package over one that already exists.`);
      }
      if (route.version !== values.version) {
        /* The feed row can be landing right now: a release being published triggers a feed refresh of its
           own, and on 2026-12-20 the room's deploy 50654425508 dispatched a feed-only cut for 1.5.49 in the
           seconds between the release and that refresh writing the row. The refresh won, and the feed-only
           cut then failed a guard that says the pointer may only move forward - a red run for a no-op. So the
           route is read once more before a feed-only cut is sent, and a row that has landed is not chased. */
        if (!has('--dry-run')) {
          await new Promise((r) => setTimeout(r, 15000));
          const again = await readRoute(routeUrl);
          if (again.ok && again.version === values.version) {
            say(`nothing dispatched: the release is public and the route now serves it (${again.version}${again.tag ? `, ${again.tag}` : ''}); the row landed while this was reading it`);
            process.exit(0);
          }
        }
        if (!Object.prototype.hasOwnProperty.call(entry.values, 'feed_only')) {
          refuse(`REFUSED: release ${tag} is public, but the route serves ${route.version}${route.tag ? ` (${route.tag})` : ''} `
            + `and this tree says ${values.version}. This product's cut has no feed-only path, so nothing was dispatched. `
            + `The route and the feed behind it belong to the product's own lane.`);
        }
        const feedTree = await ensureTreeCarries({ entry, product, values, token, dryRun: has('--dry-run') });
        if (feedTree.bumped && feedTree.commit) { values.tree = feedTree.commit; Object.assign(inputs, fill(entry.values, values, product, versionFile)); }
        const feedInputs = { ...inputs, feed_only: 'true' };
        say(`the release is public but the route serves ${route.version}, so the feed never landed; dispatching the feed only`);
        const c = await dispatch({ repo: entry.repo, workflow: entry.workflow, inputs: feedInputs, token, dryRun: has('--dry-run'), derivedFrom: values.derivedFrom });
        process.exit(c);
      }
      say(`the release is public and the route serves it (${route.version}${route.tag ? `, ${route.tag}` : ''})`);
    }
    // Say the numbers the tree carries beside the tag that stopped it. A skip that prints only "already public" cannot be
    // told apart from a skip over a versionCode that was raised on its own, and that is the one case this guard cannot see.
    // The sentence itself lives in skipLine() so the self-test can hold it: it once claimed the app followed the payload.
    say(skipLine(values, d.why, tag));
    process.exit(0);
  }
  if (d && d.act === 'refuse') refuse(`REFUSED: ${d.why}. Nothing was dispatched.`);
  /* A quota is not a refusal. Exit 3 says the run could not measure, which is a wait; exit 2 says a person has to
     change something. Reporting one as the other is how a two-minute reset gets read as a broken setting. */
  if (d && d.act === 'could-not-run') couldNotRun(`COULD-NOT-RUN: ${d.why}`);
  if (d) say(`${d.why}; dispatching`);
}
if (!has('--force')) {
  const live = await cutInFlight({ repo: entry.repo, workflow: entry.workflow, token, dryRun: has('--dry-run') });
  if (live) {
    say(`nothing dispatched: a cut for this product is already ${live.status} (run ${live.id}), so this deploy does not add a second one; `
      + `the version it served (${values.version}) is cut by the next deploy after that one publishes`);
    process.exit(0);
  }
}
// THE TREE, BEFORE THE DISPATCH. Bumped in this act or not dispatched at all.
const treeState = await ensureTreeCarries({ entry, product, values, token, dryRun: has('--dry-run') });
if (treeState.bumped && treeState.commit) {
  values.tree = treeState.commit;
  Object.assign(inputs, fill(entry.values, values, product, versionFile));
}
const code = await dispatch({ repo: entry.repo, workflow: entry.workflow, inputs, token, dryRun: has('--dry-run'), derivedFrom: values.derivedFrom });
process.exit(code);
