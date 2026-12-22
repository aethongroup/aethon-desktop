#!/usr/bin/env node
/* Do not publish a tree the live site already carries a later version of.
 *
 * Every deploy path in this fleet has the same hole: a run that waited in a queue generates its tree LATE
 * from an OLD commit, so its stamp is the newest thing on the site and the tree underneath it is the oldest.
 * Measured 2026-12-22 on the download site: run 51044818773 was created at 11:22Z from 7c6506b8a, waited,
 * generated at 11:40:44Z and deployed over a site already serving 919d94520 - every stamp said it was newer,
 * so nothing refused, and the route that fix had added answered 404 fifteen minutes after it was verified.
 *
 * The decision is not made here. tools/release/deploy-lineage.mjs owns it, so every lane that asks the same
 * question gets the same answer instead of a copy that can drift. This file is the caller for a Worker: it
 * reads the commit the live Worker says it is serving, asks git which of the two trees is later, and prints
 * both commits whichever way it goes.
 *
 * WHERE THE LIVE COMMIT COMES FROM, and this is the part that decides whether the guard is real. A page's
 * "build" is not always a commit: alhayat-room's version.json carries a CONTENT ID derived from its tree
 * (tools/release/build-id.py, "v49c30be"), so asking the page would compare a commit with a hash and answer
 * "not established" forever. A Worker's own deployment record can carry the commit - `wrangler deploy --tag
 * <sha>` writes it as the version's workers/tag annotation - so that is what a Worker lane should read.
 *
 * Usage: refuse-superseded-worker-deploy.mjs --commit <sha>
 *          [--cf-worker NAME --cf-account ID]     the live commit, from the active deployment's tag
 *          [--site URL --version-doc /version.json]  the live commit, from a page that names one
 *          [--live-file PATH | --cf-fixture PATH]    offline, for a fixture
 *   exit 0  this run's tree is the newer one (or the lineage cannot be shown and the stamps do not say older)
 *   exit 1  REFUSED: the live tree is later by stamp and git cannot show this run's tree is a descendant
 *   exit 3  COULD-NOT-RUN: the live commit could not be read, so nothing was compared
 *   exit 4  ALREADY COVERED: the live site serves this same commit from a later generation
 *   exit 5  SUPERSEDED: the live site serves a descendant of this run's commit, so this tree is already in it
 *
 * WHO OWNS WHAT: this caller belongs to the rooms lane. tools/release/deploy-lineage.mjs belongs to the site
 * lane and its contract wins - a caller passes it the commits, never a word it could translate wrongly.
 * tools/release/deploy-lineage-callers.md is the survey of every deploy path that asks, and a new caller
 * registers there in the same commit that adds it.
 *
 * A lane decides what 4 and 5 mean for its own job. Neither is a failure of the build: both mean "there is
 * nothing of this tree left to publish", and the caller says so in its own words and skips its upload.
 */
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lineage, order } from './deploy-lineage.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt = '') => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};

if (args.includes('--self-test')) {
  selfTest();
  process.exit(0);
}

const COMMIT = flag('--commit');
const SITE = flag('--site');
const DOC = flag('--version-doc', '/version.json');
const LIVE_FILE = flag('--live-file');

if (!COMMIT) {
  console.error('usage: refuse-superseded-worker-deploy.mjs --commit <sha> [--site URL] [--version-doc /version.json] [--live-file PATH]');
  process.exit(1);
}

/* The served document is this fleet's own shape, and the commit in it is written three ways: the room writes
   "build": "v49c30be", some products write "id", and a product that has none of them is a product this check
   cannot read - which is a could-not-run, never a pass. */
/* The active deployment's version tag is the commit the live Worker was built from, when the deploy set one.
   Both reads are named in the output so a person can go and look: the deployment id, when it was created,
   and the version it serves. */
async function readLiveCloudflare(account, worker, fixture) {
  const get = async (url, key) => {
    if (fixture) {
      const j = JSON.parse(readFileSync(fixture, 'utf8'));
      if (!j[key]) throw new Error(`${fixture} carries no "${key}"`);
      return j[key];
    }
    const tok = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
    if (!tok) throw new Error('no CLOUDFLARE_API_TOKEN or CF_API_TOKEN in the environment, so the Worker was not asked');
    const res = await fetch(url, { headers: { authorization: `Bearer ${tok}` } });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.success) throw new Error(`${url} answered ${res.status}${j && j.errors ? ` (${JSON.stringify(j.errors).slice(0, 200)})` : ''}`);
    return j;
  };
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${worker}`;
  const deps = await get(`${base}/deployments`, 'deployments');
  const active = (deps.result && deps.result.deployments && deps.result.deployments[0]) || null;
  if (!active) throw new Error(`${worker} has no deployments, so the tree it serves was not read`);
  const served = (active.versions || []).find((v) => Number(v.percentage) === 100) || (active.versions || [])[0];
  if (!served || !served.version_id) throw new Error(`deployment ${active.id} names no version`);
  const ver = await get(`${base}/versions/${served.version_id}`, 'version');
  const tag = (ver.result && ver.result.annotations && (ver.result.annotations['workers/tag'] || ver.result.annotations['workers/message'])) || '';
  return { body: JSON.stringify({ commit: tag }), note: `deployment ${active.id} created ${active.created_on || 'unknown'}, serving version ${served.version_id}` };
}

function commitFromDoc(doc) {
  for (const k of ['build', 'id', 'commit', 'id_def']) {
    const v = doc && doc[k];
    if (typeof v === 'string' && /^v?[0-9a-f]{7,40}$/i.test(v)) return v.replace(/^v/i, '');
    if (typeof v === 'number') continue;
  }
  return '';
}

async function readLive() {
  const CF_WORKER = flag('--cf-worker');
  const CF_ACCOUNT = flag('--cf-account') || process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '';
  const CF_FIXTURE = flag('--cf-fixture');
  if (CF_WORKER) {
    if (!CF_ACCOUNT) return { ok: false, why: 'no --cf-account and no CLOUDFLARE_ACCOUNT_ID, so the Worker was not asked' };
    try {
      return { ok: true, kind: 'cf', ...(await readLiveCloudflare(CF_ACCOUNT, CF_WORKER, CF_FIXTURE)) };
    } catch (e) {
      return { ok: false, why: `${CF_WORKER}: ${e.message}` };
    }
  }
  if (LIVE_FILE) {
    try {
      return { ok: true, kind: 'page', body: readFileSync(LIVE_FILE, 'utf8') };
    } catch (e) {
      return { ok: false, why: `${LIVE_FILE} could not be read (${e.message})` };
    }
  }
  if (!SITE) return { ok: false, why: 'no --site and no --live-file, so there was nothing to ask' };
  const url = SITE.replace(/\/$/, '') + DOC;
  try {
    const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) return { ok: false, why: `${url} answered ${res.status}` };
    return { ok: true, kind: 'page', body: await res.text(), url };
  } catch (e) {
    return { ok: false, why: `${url} did not answer (${e.message})` };
  }
}

function commitTime(sha) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) return null;
  try {
    const out = execFileSync('git', ['show', '-s', '--format=%ct', sha], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const n = Number(out);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

const live = await readLive();
if (!live.ok) {
  console.error(`COULD-NOT-RUN: the live commit could not be read (${live.why}), so whether this run's tree is already published was not compared. This is not a pass: it is a check that could not look.`);
  process.exit(3);
}
let doc;
try {
  doc = JSON.parse(live.body);
} catch {
  console.error(`COULD-NOT-RUN: the live document at ${LIVE_FILE || SITE + DOC} is not JSON, so the commit it serves was not read. This is not a pass.`);
  process.exit(3);
}
if (live.note) console.log(`live Worker: ${live.note}`);
const liveCommit = commitFromDoc(doc);
if (!liveCommit) {
  if (live.kind === 'cf') {
    console.error(`COULD-NOT-RUN: the live deployment records no commit - its version annotations carry no workers/tag - so whether this run's tree is already published was not compared. This is not a pass. A deploy that passes --tag <commit> records it, and every deploy after that one can be compared; this check says so rather than guessing from a content id.`);
  } else {
    console.error(`COULD-NOT-RUN: the live document carries no commit (looked for build, id, commit, id_def), so whether this run's tree is already published was not compared. This is not a pass.`);
  }
  process.exit(3);
}

/* THE SAME COMMIT IS NOT TWO STRINGS. This compared "--commit 5e71d4e" with the tag's full
   "5e71d4e6734..." and called a run SUPERSEDED by itself - measured live on 2026-12-22 against the room's
   own deployment. Both sides are resolved to the full id before anything compares them. */
function fullSha(sha) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) return sha;
  try {
    return execFileSync('git', ['rev-parse', '--verify', `${sha}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return sha;
  }
}
const IN = fullSha(COMMIT);
const LIVE = fullSha(liveCommit);
const descends = lineage(IN, LIVE);
const inWhen = commitTime(IN);
const liveWhen = commitTime(LIVE);
const verdict = order({ inWhen, liveWhen, inCommit: IN, liveCommit: LIVE, descends });

const stamps = `incoming ${IN}${inWhen ? ` (committed ${new Date(inWhen * 1000).toISOString()})` : ' (commit time unknown here)'}, live ${LIVE}${liveWhen ? ` (committed ${new Date(liveWhen * 1000).toISOString()})` : ' (commit time unknown here)'}`;
/* THE WORDS ARE THE MODULE'S. lineage() answers 'a-before-b' | 'b-before-a' | 'same' | 'unknown', and order()
   asks the question itself from the two commits - so this line only explains a verdict it did not make. Before
   the contract moved, 'no' meant "this run's tree is the newer one" and order() did not know that word, which
   is how a legitimate deploy was refused as older. */
const why = IN === LIVE ? 'this run and the live site are the same commit'
  : descends === 'a-before-b' ? 'the live commit descends from this run\'s'
  : descends === 'b-before-a' ? 'this run\'s commit descends from the live one, so this tree is the later one'
  : descends === 'same' ? 'the live commit is this run\'s commit'
  : 'git could not establish the lineage here, so the commit times decided';

switch (verdict) {
  case 'superseded':
    console.log(`SUPERSEDED: the site already serves a later tree - ${stamps}. ${why}. Deploying this run would publish an older tree over a newer one, so nothing was uploaded.`);
    process.exit(5);
  case 'covered':
    console.log(`ALREADY COVERED: the site already serves this same commit from a later generation - ${stamps}. There is nothing of this tree left to publish, so nothing was uploaded.`);
    process.exit(4);
  case 'older':
    console.log(`REFUSED: the live tree is later than this run's and git could not show this run's tree is a descendant of it - ${stamps}. ${why}. Publishing this would go backwards.`);
    process.exit(1);
  default:
    console.log(`allow: this run's tree is not already published - ${stamps}. ${why}.`);
    process.exit(0);
}

/* The cases are run against a real repository with a real graph, because the question is about git and a
   stubbed git would only prove the stub. Two commits, one on top of the other, and the served document
   planted four ways. */
function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'lineage-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  let bad = 0;
  try {
    git('init', '-q');
    git('config', 'user.email', 't@t.invalid');
    git('config', 'user.name', 't');
    writeFileSync(join(dir, 'a.txt'), 'a\n');
    git('add', '.');
    git('commit', '-qm', 'a');
    const A = git('rev-parse', 'HEAD');
    writeFileSync(join(dir, 'b.txt'), 'b\n');
    git('add', '.');
    git('commit', '-qm', 'b');
    const B = git('rev-parse', 'HEAD');
    const caseRun = (name, want, liveDoc, commit) => {
      const livePath = join(dir, `live-${name}.json`);
      if (liveDoc !== null) writeFileSync(livePath, liveDoc);
      const r = spawnSync(process.execPath, [process.argv[1], '--commit', commit, '--live-file', livePath], { cwd: dir, encoding: 'utf8' });
      const rc = r.status;
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      if (rc === want) console.log(`PASS: ${name} -> exit ${rc}`);
      else { console.log(`FAIL: ${name} -> exit ${rc}, wanted ${want}: ${out.trim().slice(0, 300)}`); bad++; }
    };
    caseRun('a queued run whose tree the live site already contains', 5, JSON.stringify({ build: `v${B}` }), A);
    caseRun('a newer tree than the live one', 0, JSON.stringify({ build: `v${A}` }), B);
    caseRun('the same commit already served', 0, JSON.stringify({ build: `v${B}` }), B);
    caseRun('the live document is not readable', 3, null, A);
    caseRun('the live document carries no commit', 3, JSON.stringify({ version: '1.0.0' }), A);
    caseRun('the live document is not JSON', 3, 'not json at all', A);
    /* THE WORKER PATH, from a fixture of the two API answers, because a lane whose page carries a content id
       rather than a commit is the lane this guard most needs to work for. */
    const cfRun = (name, want, fixture, commit) => {
      const p = join(dir, `cf-${name}.json`);
      writeFileSync(p, JSON.stringify(fixture));
      const r = spawnSync(process.execPath, [process.argv[1], '--commit', commit, '--cf-worker', 'w', '--cf-account', 'a', '--cf-fixture', p], { cwd: dir, encoding: 'utf8' });
      const rc = r.status;
      if (rc === want) console.log(`PASS: ${name} -> exit ${rc}`);
      else { console.log(`FAIL: ${name} -> exit ${rc}, wanted ${want}: ${(r.stdout || '') + (r.stderr || '')}`.slice(0, 300)); bad++; }
    };
    const dep = (tag) => ({
      deployments: { result: { deployments: [{ id: 'dep-1', created_on: '2026-12-22T10:00:00Z', versions: [{ version_id: 'ver-1', percentage: 100 }] }] } },
      version: { result: { id: 'ver-1', annotations: tag === null ? { 'workers/triggered_by': 'version_upload' } : { 'workers/tag': tag } } },
    });
    cfRun('a Worker deployment whose tag is a later tree', 5, dep(B), A);
    /* MEASURED LIVE ON 2026-12-22: "--commit 5e71d4e" against a tag holding the full "5e71d4e6734..." was
       called SUPERSEDED by its own commit, because the two ids were compared as strings. */
    cfRun('the same commit, given short against a full tag', 0, dep(B), B.slice(0, 7));
    cfRun('a Worker deployment whose tag is an older tree', 0, dep(A), B);
    cfRun('a Worker deployment that records no commit', 3, dep(null), A);
    cfRun('a Worker fixture with no version answer', 3, { deployments: dep(A).deployments }, A);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(bad ? `SELF-TEST FAILED: ${bad} case(s)` : 'SELF-TEST PASSED: 11 cases - a queued run over a newer live tree is SUPERSEDED, a newer tree deploys, the same commit already served deploys, an unreadable, commitless or non-JSON live document is COULD-NOT-RUN rather than a pass, and the Worker path reads the commit from the active deployment tag: a later tree there is SUPERSEDED, an older one deploys, a deployment that records no commit is COULD-NOT-RUN, and the same commit given short against a full tag is allowed rather than read as its own successor');
  process.exit(bad ? 1 : 0);
}
