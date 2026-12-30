#!/usr/bin/env node
/* Two questions about the download router, both of which were answered "wrong" only by accident before.
 *
 * 1. Is the deployed worker the same router as the one in this repo?
 *    The table that decides which tag family a route resolves lives in worker.js, and it only reaches
 *    production when someone deploys. On 2026-12-09 main declared ORION's desktop family and the
 *    deployed worker did not have it, so five routes answered 404 on artifacts that existed. Nothing
 *    compared the two until an audit happened to look.
 *
 * 2. Is there a release the router cannot classify?
 *    A release whose tag matches no family prefix is invisible to every route, forever, without an
 *    error anywhere. prism-web-prism-static-v271 and prism-web-prism-static-v267 both sat unseen for
 *    a day each. This lists them by name with their upload time, so a naming drift is loud on the
 *    next run instead of whenever someone notices a download is a build behind.
 *
 * Usage: CF_API_TOKEN=... GITHUB_TOKEN=... node tools/release/dl-worker-drift.mjs [--live-only]
 * Exit: 0 when the deployed worker matches the repo and every recent release classifies, 1 otherwise.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
/* One decision, read in both places. This check used to keep its own copy of the retired families, which
   is how declaring FERRY unrouted in the generator left this check red: the same fact written twice, and
   one of the copies stale. The lists live in datum-dl-worker/tag-families.mjs and are imported here. */
const { RETIRED_TAG_FAMILIES, UNROUTED_TAG_FAMILIES, FOREIGN_REPO_PRODUCTS } =
  await import(new URL('./datum-dl-worker/tag-families.mjs', import.meta.url).href);

const ACCOUNT = process.env.CF_ACCOUNT || '958e5017e0e74e6858938ea978382ae9';
const TOKEN = process.env.CF_API_TOKEN;
const GH = process.env.GITHUB_TOKEN;
const REPO = process.env.DL_REPO || 'aethongroup/aethon-desktop';
const WORKER_FILE = new URL('./datum-dl-worker/worker.js', import.meta.url);
const SCRIPTS = (process.env.DL_SCRIPTS || 'aethon-dl,datum-dl').split(',').map((s) => s.trim()).filter(Boolean);
const LIVE_ONLY = process.argv.includes('--live-only');

/* --self-test runs the declared-foreign-repo comparison against planted tables and exits. It is here,
 * before the token check, because a self-test that needs a Cloudflare token to run is one nobody runs. */
/* THE ENVELOPE, PROVEN ON THE SHAPE THE API ACTUALLY SENDS: a body whose payload ends in boundary-like bytes must
   come back as the payload and not as payload-plus-terminator. This is the assertion the readback lacked. */
function envelopeSelfTest() {
  const payload = 'var a = 1;\n// --BOUND looks like a boundary and is part of the script\n';
  const wrapped = '--BOUND\r\nContent-Disposition: form-data; name="worker.js"\r\n\r\n' + payload + '\r\n--BOUND--\r\n';
  const got = scriptFromBody(wrapped.replace(/\r\n/g, '\n'));
  const ok = got === payload;
  console.log((ok ? 'PASS ' : 'FAIL ') + 'a multipart answer unwraps to its payload, closing boundary and all -> '
    + (ok ? 'exact' : JSON.stringify(got.slice(-40))));
  return ok ? 0 : 1;
}

if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  const table = (lines) => ['var PRODUCTS = {', ...lines, '};'].join('\n');
  const declared = [{ product: 'redline', repo: 'aethongroup/redline-downloads', why: 'test' }];
  const cases = [
    ['the one declared product alone passes', declared,
      table(['  redline: { repo: "aethongroup/redline-downloads", desk: ["v"], mac: ["v"], android: ["v"], web: null },']), 0],
    ['a second product releasing elsewhere fails', declared, table([
      '  redline: { repo: "aethongroup/redline-downloads", desk: ["v"], android: ["v"] },',
      '  forge: { repo: "aethongroup/forge-downloads", desk: ["forge-desktop-v"], android: ["forge-android-v"] },']), 1],
    ['a declared product that moved back fails', declared,
      table(['  forge: { desk: ["forge-desktop-v"], android: ["forge-android-v"] },']), 1],
    ['a declared repo that disagrees with the table fails', declared,
      table(['  redline: { repo: "aethongroup/somewhere-else", desk: ["v"], android: ["v"] },']), 1],
    ['no declarations and no foreign products passes', [],
      table(['  nur: { desk: ["nur-desktop-v"], android: ["nur-android-v"] },']), 0],
    ['an empty declaration list against a foreign product fails', [],
      table(['  redline: { repo: "aethongroup/redline-downloads", desk: ["v"], android: ["v"] },']), 1],
  ];
  let bad = 0;
  for (const [name, decl, src, want] of cases) {
    const got = foreignProblems(src, decl).length ? 1 : 0;
    if (got !== want) { bad++; console.log(`FAIL self-test: ${name} - wanted ${want ? 'a failure' : 'no failure'} and got ${got ? 'a failure' : 'no failure'}`); }
    else console.log(`ok   self-test: ${name}`);
  }
  // The neutered copy: the same second-product table with the declaration check removed must pass, which
  // proves the case above failed because of the check and not because the table was unreadable.
  const planted = table([
    '  redline: { repo: "aethongroup/redline-downloads", desk: ["v"], android: ["v"] },',
    '  forge: { repo: "aethongroup/forge-downloads", desk: ["forge-desktop-v"], android: ["forge-android-v"] },']);
  const neutered = foreignProblems(planted, [
    { product: 'redline', repo: 'aethongroup/redline-downloads', why: 'test' },
    { product: 'forge', repo: 'aethongroup/forge-downloads', why: 'test' },
  ]);
  if (neutered.length) { bad++; console.log('FAIL self-test: the planted second product still fails when it is declared, so the case above proves nothing'); }
  else console.log('ok   self-test: the same table passes once the second product is declared (the check is the comparison, not the parse)');
  if (envelopeSelfTest()) bad++;
  if (bad) { console.log(`self-test FAILED: ${bad} case(s)`); process.exit(1); }
  console.log(`self-test passed: ${cases.length + 2} cases`);
  process.exit(0);
}

if (!TOKEN) {
  console.error('FAIL: CF_API_TOKEN is not set, so the deployed script cannot be read');
  process.exit(2);
}

/* The product table: two spaces, a name (quoted when it has a dash), then "desk:" and the rest. Those
 * lines survive the bundler verbatim, which is why they can be compared as text. */
function tableLines(src) {
  const out = new Set();
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (/^("[a-z0-9-]+"|[a-z][a-z0-9-]*): \{ desk: /.test(line)) out.add(line.replace(/,$/, ''));
  }
  return out;
}

/* Every tag prefix the router knows, and the products whose releases live in another repo (their tags
 * are not in this one's release list, so they cannot be classified here). */
function families(src) {
  const prefixes = new Set();
  const foreign = [];
  const foreignRepos = {};
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    const m = line.match(/^("[a-z0-9-]+"|[a-z][a-z0-9-]*): \{ (.*) \},?$/);
    if (!m) continue;
    const name = m[1].replace(/"/g, '');
    const repo = m[2].match(/\brepo: "([^"]+)"/);
    if (repo) { foreign.push(name); foreignRepos[name] = repo[1]; continue; }
    for (const p of m[2].matchAll(/"([^"]+)"/g)) {
      // A family prefix is a tag prefix: it ends with a dash or is a bare version marker.
      prefixes.add(p[1]);
    }
  }
  return { prefixes: [...prefixes], foreign, foreignRepos };
}

/* The products that release from another repository are a declared set, not a count in a log line.
 *
 * A product in the router's table with a repo: line publishes somewhere this check cannot read, so its
 * releases are never in the list below and nothing here would notice it starting or stopping. The set
 * lives in tag-families.mjs beside the other declared lists, one entry per product with the reason it is
 * there, and this function is the whole comparison: a product the table says releases elsewhere and the
 * list does not name, a declaration whose product no longer carries a repo: line, and a declared
 * repository that disagrees with the table are each a failure with its own sentence.
 *
 * Pure, and takes the worker source rather than reading the file, so the self-test can plant a second
 * foreign-repo product without a Worker or a token. */
function foreignProblems(src, declared) {
  const { foreign, foreignRepos } = families(src);
  const byProduct = new Map(declared.map((e) => [e.product, e]));
  const problems = [];
  for (const name of foreign) {
    const entry = byProduct.get(name);
    if (!entry) {
      problems.push(`${name} releases from ${foreignRepos[name]} and is not declared in FOREIGN_REPO_PRODUCTS: `
        + 'its releases are not in this repository, so nothing here classified them, and a new one of these '
        + 'is a product that answers 404 on artifacts that exist. Add it there with the reason it publishes elsewhere.');
      continue;
    }
    if (entry.repo !== foreignRepos[name]) {
      problems.push(`${name} is declared as releasing from ${entry.repo} and the router's table says ${foreignRepos[name]}: `
        + 'one of the two is stale, and the family prefix points at whichever the table names.');
    }
  }
  for (const entry of declared) {
    if (!foreign.includes(entry.product)) {
      problems.push(`${entry.product} is declared in FOREIGN_REPO_PRODUCTS as releasing from ${entry.repo}, and the router's `
        + 'table no longer gives it a repo: line. Either it moved back into this repository, in which case remove the '
        + 'declaration, or the line was lost and its releases are now expected here and are not.');
    }
  }
  return problems;
}

async function liveScript(name) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${name}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  if (!r.ok) throw new Error(`reading the deployed ${name} answered ${r.status}`);
  const text = await r.text();
  return scriptFromBody(text);
}

/* wrangler answers with a multipart body: headers, a blank line, then the script, and then the closing boundary -
 * which is a random string the API picks per response. This reader does not hash the body, so a kept boundary could
 * not make it call two identical deploys different the way it did in the readback (2026-12-30, run 52766418825: the
 * live body digest moved with the boundary on every fetch). It is the same shape and the same one-line fix, so it
 * is stripped here too and the self-test holds it to the payload exactly. */
function scriptFromBody(text) {
  const i = text.indexOf('\n\n');
  if (i < 0) return text;
  let body = text.slice(i + 2);
  const tail = body.lastIndexOf('\n--');
  if (tail >= 0) body = body.slice(0, tail);
  return body;
}

/* The script endpoint hands back the newest UPLOAD, not the version that is serving. After a rollback
 * those are different, and a check that only looks at the newest upload would call a rolled-back
 * worker correct. So ask what is serving too. */
async function servingAndUploaded(name) {
  const get = async (path) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${name}${path}`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    if (!r.ok) throw new Error(`${name}${path} answered ${r.status}`);
    return r.json();
  };
  const dep = await get('/deployments?per_page=1');
  const ver = await get('/versions?per_page=1');
  const serving = (((dep.result || {}).deployments || [])[0] || {}).versions?.[0]?.version_id || '';
  const uploaded = (((ver.result || {}).items || [])[0] || {}).id || '';
  return { serving, uploaded };
}

async function releases() {
  // Page until a short page, not for a fixed number of pages. Three pages was 300 releases, and this repo
  // passed 400 on 2026-12-09: an unclassified release beyond the third page would have been reported as
  // "all N releases classify" while the release that broke the rule sat unread. A cap is still needed, so
  // hitting it with a full last page is an error rather than a quiet truncation.
  const CAP = 50;
  const out = [];
  let full = false;
  for (let page = 1; page <= CAP; page++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`, {
      headers: { Authorization: `token ${GH}`, accept: 'application/vnd.github+json' },
    });
    if (!r.ok) throw new Error(`listing releases answered ${r.status}`);
    const page_ = await r.json();
    out.push(...page_);
    full = page_.length === 100;
    if (!full) break;
    if (page === CAP) {
      throw new Error(`the release listing hit the ${CAP}-page cap with a full page, so some releases were not read`);
    }
  }
  console.log(`     read ${out.length} releases from ${Math.ceil(out.length / 100) || 1} page(s)` + (full ? ' (last page full)' : ''));
  return out;
}

const repo = fs.readFileSync(WORKER_FILE, 'utf8');
const repoTable = tableLines(repo);
const { prefixes, foreign } = families(repo);
let failures = 0;

console.log(`repo worker.js: ${repoTable.size} product lines, ${prefixes.length} family prefixes` +
  (foreign.length ? `, ${foreign.length} product(s) releasing from another repo (${foreign.join(', ')})` : ''));

/* The declared set of products that release from another repository, compared to the router's own table.
 * Read out of the same source as everything else here, so the two cannot disagree without a red. */
for (const problem of foreignProblems(repo, FOREIGN_REPO_PRODUCTS)) {
  failures++;
  console.log(`FAIL [foreign-repo] ${problem}`);
}
if (!foreignProblems(repo, FOREIGN_REPO_PRODUCTS).length) {
  console.log(`ok   [foreign-repo] the ${foreign.length} product(s) releasing from another repo are the ones declared, `
    + 'with the reason each one is');
}

for (const name of SCRIPTS) {
  let live;
  try {
    live = await liveScript(name);
  } catch (e) {
    console.log(`FAIL [deployed] ${e.message}`);
    failures++;
    continue;
  }
  const liveTable = tableLines(live);
  const missing = [...repoTable].filter((l) => !liveTable.has(l));
  const extra = [...liveTable].filter((l) => !repoTable.has(l));
  if (!missing.length && !extra.length) {
    console.log(`ok   [deployed] ${name} carries the same ${liveTable.size} product lines as this repo`);
  } else {
    failures++;
    console.log(`FAIL [deployed] ${name} differs from this repo - the deployed router is not the one in main`);
    for (const l of missing) console.log(`     in repo, not deployed: ${l}`);
    for (const l of extra) console.log(`     deployed, not in repo: ${l}`);
  }
  try {
    const { serving, uploaded } = await servingAndUploaded(name);
    if (serving && uploaded && serving !== uploaded) {
      failures++;
      console.log(`FAIL [serving] ${name} is serving version ${serving.slice(0, 8)} but the newest upload is ${uploaded.slice(0, 8)}`);
      console.log('     that is a rollback, or a deploy that never went out: production is not the newest build');
    } else if (serving) {
      console.log(`ok   [serving] ${name} serves its newest upload (${serving.slice(0, 8)})`);
    }
  } catch (e) {
    failures++;
    console.log(`FAIL [serving] ${e.message}`);
  }
}

if (!LIVE_ONLY) {
  let rel;
  try {
    rel = await releases();
  } catch (e) {
    console.log(`FAIL [releases] ${e.message}`);
    rel = [];
    failures++;
  }
  /* Tags that are deliberately not download routes. Each one has a reason, and a tag only gets in
   * here by matching the shape, so a new kind of tag is still reported until someone decides about it. */
  const NOT_A_ROUTE = [
    /* Payload bundles, as they are actually named today: {product}-payload-v<version>[-<hash>], e.g.
       forge-payload-v1.0.31 and forge-payload-vab8b440-aa674720. The old rule was /-payload-v[0-9a-z]+$/,
       written when payload tags carried no dots and no second hash segment; the naming moved to
       {tag}-{hash} and to dotted versions and the rule kept matching its old subject, so five real payload
       releases read as unclassifiable and this check was red on every run from about 06:22Z. Written
       against the shape being produced now - a digit-or-letter first character, then anything word-like,
       dotted or hyphenated to the end - and it will drift again: when it does, read the tag that failed
       and write the rule against that. */
    [/-payload-v[\w][\w.-]*$/, 'build payload bundle consumed by the app, not a download route'],
    /* The update channel manifest for STASH builds that were shipped to him directly. It carries
       update.json and no installer, so no /dl or /latest route can serve it and none should. */
    [/^stash-channel$/, 'STASH: the update-channel manifest for builds shipped to him directly, not a download route (instinct-ci, 2026-12-11)'],
    /* The Nur recitation payload. It is a channel, not a route: nothing fetches that tarball at
       runtime - the app streams recitation from everyayah.com and the bundled manifest only names
       keys - and neither the app nor the APK build reads the release. It is a payload for builds
       shipped to him directly, the same shape as stash-channel. Classified by its owner on
       2026-12-12 after the watch failed on every push with "nur-audio-925-v1 matches no family
       prefix", so the next person reads why rather than a bare exemption. */
    [/^nur-audio-[\w.-]*$/, 'Nur: a recitation payload for builds shipped to him directly - nothing reads it at runtime, so no route serves it and none should (owner, 2026-12-12)'],
    [/-android-store-v[\d.]+$/, 'store build, deliberately never offered as an update (AppGallery 3.9)'],
    // Classified in writing, not by omission: a release that is deliberately not routed says so here,
    // with who decided and when, so the check keeps failing for everything nobody has classified.
    [/^stash-android-v/, 'STASH: built and shipped to him directly, not on the public site until he says so (main, 2026-12-09)'],
    // Retired families and families that ship with no route yet, read from the one list the generator
    // uses rather than copied here. The retired half is history that will never be served; the unrouted
    // half is a live product waiting on a decision, and each entry carries its own reason.
    ...RETIRED_TAG_FAMILIES.map((f) => [f.match, f.why + ' (retired)']),
    ...UNROUTED_TAG_FAMILIES.map((f) => [f.match, f.why]),
    // Artifacts that were never product releases in the first place.
    [/^packs-/, 'a pack bundle the app downloads, not a product release'],
    [/^setup-kit-/, 'an internal setup kit, not a product'],
    [/^stash-test-/, 'STASH test builds, never offered as a download'],
    [/^msix-test$/, 'a test upload for the Windows MSIX pipeline'],
    // A candidate tag is a device-gate build: it is built to prove an app opens on an emulator or a
    // phone, and it is not something anyone downloads. It has no route by design, so its absence from
    // every route is correct rather than drift. Measured 2026-12-11: candidate-lucid-island-android-
    // f62e4961 was the only thing keeping this check red, and it kept commenting on a closed issue
    // every run. The bigger half of that is not this check's to fix - a debug APK should not be in the
    // public releases list at all - and it is routed to the LUCID lane separately. If a candidate ever
    // needs to be downloadable it needs a real product tag, not an exception here.
    [/^candidate-/, 'a device-gate candidate build, not a product release'],
  ];
  const unclassified = [];
  const ignored = [];
  for (const r of rel) {
    const tag = r.tag_name || '';
    if (!tag || r.draft) continue;
    if (prefixes.some((p) => tag.startsWith(p))) continue;
    const notRoute = NOT_A_ROUTE.find(([re]) => re.test(tag));
    if (notRoute) { ignored.push({ tag, why: notRoute[1] }); continue; }
    unclassified.push({ tag, published: r.published_at, assets: r.assets.map((a) => a.name) });
  }
  if (ignored.length) console.log(`     (${ignored.length} tag(s) are not routes by design: ${ignored.slice(0, 3).map((i) => i.tag).join(', ')}${ignored.length > 3 ? ', ...' : ''})`);
  for (const i of ignored) if (/shipped to him/.test(i.why)) console.log(`     classified, not routed: ${i.tag} - ${i.why}`);
  if (!unclassified.length) {
    console.log(`ok   [releases] all ${rel.length} releases either classify into a family the router knows or are not routes`);
  } else {
    // A release nobody can classify is not an error in the router: it is a tag the router cannot see,
    // so it is reported loudly and the run fails, because silence is how two of these sat for a day.
    failures++;
    console.log(`FAIL [releases] ${unclassified.length} release(s) match no family prefix and are invisible to every route:`);
    for (const u of unclassified) {
      console.log(`     ${u.tag}  uploaded ${u.published || '(no date)'}  assets ${u.assets.join(', ')}`);
    }
    console.log(`     known prefixes: ${prefixes.slice(0, 12).join(', ')}${prefixes.length > 12 ? ', ...' : ''}`);
  }
}

console.log(failures ? `VERDICT FAIL [router drift]: ${failures} problem(s)` : 'VERDICT PASS [router drift]: deployed worker matches this repo and every release classifies');
process.exit(failures ? 1 : 0);
