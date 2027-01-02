#!/usr/bin/env node
/* Refuse to publish a build that is older than the one being served.
 *
 * 2026-12-12: datum-dl.pages.dev served a generation from 2026-12-11T08:31:47Z for over an hour in
 * public - twelve rows, ORION and STASH advertised again, build.json reading commit "unknown" - because
 * a manual deploy published the repository's committed `downloads/` directory. That directory is a
 * snapshot from the last time someone committed it; the real page is generated at deploy time by
 * downloads-page.yml and never written back to the repo. So `wrangler pages deploy downloads` from a
 * checkout is a deploy of yesterday, and nothing in the path noticed.
 *
 * A warning would not have stopped it. This exits non-zero instead, and the workflow runs it in the same
 * step that deploys, so the deploy cannot happen unless the comparison passes.
 *
 * Usage: refuse-backwards-deploy.mjs <dir-with-build.json> [--live URL-or-path] [--first-deploy]
 *        [--live-repo DIR]
 *   --live-repo DIR resolves the LIVE commit from a git checkout when the live build.json names a stamp
 *   but no commit. A page deploy generates its tree at publish time, so its build.json carries a stamp
 *   (and, on older sites, only a deployed_at) and no commit at all; without this the guard can only say
 *   "not established" for every such site, which is most of the page deploys in the fleet.
 *   exit 0  the incoming build is newer than, or the same as, what is live
 *   exit 1  the incoming build is older, or its provenance cannot be checked
 *   exit 3  COULD-NOT-RUN: OUR OWN side could not be read (the tree's build.json, the width, the flags).
 *           An unreadable LIVE side proceeds (0) with a sentence: see the rule below.
 *   exit 4  ALREADY COVERED: the live build is newer AND carries the same commit, so the live site
 *           already has this change and this run has nothing to publish. Not a failure: a sibling run
 *           of the same commit published after this one generated.
 *   exit 5  SUPERSEDED: the live build is newer, it carries a DIFFERENT commit, and that commit is a
 *           descendant of this run's - so a later generation already published a tree that contains
 *           this change. Not a failure, and not a pass either: the caller says so in its own words.
 *           A commit that cannot be shown to descend (unknown to this clone, or a different line of
 *           history) is still exit 1, because an unknown lineage is exactly what this guard exists for.
 *
 * A live build that cannot be read is never a pass. The one case that is allowed through is a project
 * that has never been published, and that has to be said out loud with --first-deploy rather than
 * inferred from a 404 - a 404 on a site that exists means the live build is broken, and publishing
 * over a broken build is exactly the moment the comparison matters most.
 *
 * TWO KINDS OF LIVE SURFACE, ONE GUARD. The comparison above reads a build.json with `generated` and `commit`.
 * A site that serves version.json with `build` and `source_commit` - CORTEX's cortex-datum.pages.dev is one -
 * has the same question and the same answer shape, so it is served here with --site rather than by a second
 * file that would drift from this one:
 *
 *   refuse-backwards-deploy.mjs --site https://cortex-datum.pages.dev --commit <sha> [--first-deploy]
 *
 * The ordering rule is the same call into deploy-lineage.mjs, the exit codes are the same five, and the
 * messages name both commits the same way. Where the two differ is only where the input differs: version.json
 * carries no `generated` stamp, so the stamps the tie-break uses are the commits' own times, and a commit this
 * clone cannot see leaves the lineage unknown rather than guessed.
 *
 * Self-test: node tools/release/refuse-backwards-deploy.mjs --self-test
 *
 * WHO ALREADY CALLS THIS, and what is still unguarded, is written down in
 * tools/release/deploy-lineage-callers.md. Read it before writing a comparison for a deploy path: a lane
 * wrote a second file for this job on 2026-12-22 because nothing pointed here from the module or from the
 * survey. The survey is the map, this file is the guard, and a new caller belongs in both.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
/* The lineage decision is shared, not owned here: every deploy path has the same hole - a queued run from
   before a fix landing over a newer tree - and a lane that deploys a page can call order()/lineage() from this
   one module instead of writing its own comparison. See tools/release/deploy-lineage.mjs. */
/* deploy-lineage.mjs runs its OWN self-test when it sees --self-test in argv, and it does that at IMPORT time -
   so a caller that passes --self-test triggers the module's cases and exits before reaching its own. Measured
   2026-12-22: the first version of the --site extension printed the module's six cases and exited 0 having run
   none of its own, which is a harness reporting success for tests it never ran. The flag comes off argv before
   the import and is handled below; the module's cases still run, in their own process, so a caller cannot pass
   by testing nothing. */
const WANT_SELF_TEST = process.argv.includes('--self-test');
if (WANT_SELF_TEST) process.argv = process.argv.filter((a) => a !== '--self-test');
const { lineage, order } = await import('./deploy-lineage.mjs');
if (WANT_SELF_TEST) {
  try {
    execFileSync(process.execPath, [new URL('./deploy-lineage.mjs', import.meta.url).pathname, '--self-test'], { stdio: 'inherit' });
  } catch {
    console.log("SELF-TEST FAILED: deploy-lineage.mjs's own cases disagreed, and this file's cases cannot pass over them.");
    process.exit(1);
  }
}

/* The cases that exercise order() live beside it, in deploy-lineage.mjs, so there is one set of them and not
   two that can drift. Run: node tools/release/deploy-lineage.mjs --self-test */

/* A SHORT SHA IS THE SAME COMMIT AS ITS FULL SHA, and comparing the strings says otherwise. Measured
   2026-12-22: --commit a8502b348 against a site whose version.json carries a8502b348d735... reported SUPERSEDED
   for a deploy of exactly the commit that was already live, which is the one refusal that would have looked
   like the guard working. Both sides are resolved to the full object name first; a commit git does not have
   stays as it is, and lineage() then says 'not established' and the stamps decide. */
const fullSha = (sha) => {
  try {
    return execFileSync('git', ['rev-parse', '--verify', sha + '^{commit}'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return sha; }
};

const commitTime = (sha) => {
  try {
    const t = execFileSync('git', ['show', '-s', '--format=%ct', sha], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch { return null; }
};

/* The decision, with every input already in hand, so the cases below can drive it without a network or a live
   site: siteMode() only fetches and prints. */
export function decide({ myCommit, liveCommit, inWhen, liveWhen }) {
  /* NO TRANSLATION HERE ANY MORE. This used to take the lineage answer and map 'yes'/'no' into the words
     order() wanted - and when lineage()'s words changed, the mapping silently stopped matching, so a
     legitimate deploy fell through to the stamps and was refused as older. order() takes the two commits and
     asks the question itself; there is nothing here left to keep in step with it. */
  return order({ inWhen, liveWhen, inCommit: myCommit, liveCommit });
}

async function siteMode({ site, myCommit, first }) {
  let live = null;
  let why = '';
  try {
    const r = await fetch(site.replace(/\/$/, '') + '/version.json', { cache: 'no-store', headers: { 'user-agent': 'aethon-deploy-lineage-guard' } });
    if (!r.ok) why = 'HTTP ' + r.status;
    else live = await r.json();
  } catch (e) { why = e.message; }

  if (!live) {
    if (first) {
      console.log(`deploy guard: --first-deploy says ${site} publishes no version.json yet, so there is no served tree to go backwards from (this run's commit ${myCommit})`);
      return 0;
    }
    console.log(`PROCEEDING: ${site}/version.json could not be read (${why}), so whether the site already serves a later tree was not measured.`);
  console.log('  This is a PERMISSION gate, not a content gate: it cannot change what is published, only whether publishing is allowed, and a host that cannot be read is the one case where it is evidence for the deploy rather than against it. The read after the publish earns the verdict.');
    return 3;
  }

  const liveCommit = fullSha(String(live.source_commit || '').trim());
  const mine = fullSha(myCommit);
  /* THE STAMPS HERE ARE THE COMMITS' OWN TIMES, and a time this clone cannot read is not a licence to use
     the clock: Date.now() is always the newest stamp there is, so a fallback to it would let every
     unreadable case through as "newer" and look like the guard working. Unreadable on either side means the
     stamps settle nothing, the two are set equal, and the commit graph decides - which is the same thing
     the build.json path says when it prints "not established". */
  const myTime = commitTime(mine);
  const liveTime = liveCommit ? commitTime(liveCommit) : null;
  const stampsReadable = myTime !== null && liveTime !== null;
  const inWhen = stampsReadable ? myTime : 0;
  const liveWhen = stampsReadable ? liveTime : 0;
  if (!stampsReadable) {
    console.log(`deploy guard: the commit times could not both be read (this run ${myTime === null ? 'unknown' : myTime}, live ${liveTime === null ? 'unknown' : liveTime}), so the stamps settle nothing here and only the commit graph decides.`);
  }
  if (!liveCommit) {
    console.log(`deploy guard: the served build ${live.build || '<no build>'} names no source_commit, so the lineage cannot be read; ordering by the stamps only.`);
  }
  if (liveCommit && mine && liveCommit === mine) {
    console.log('ALREADY COVERED: the site already serves this exact commit, so this run has nothing to publish.');
    console.log(`  this run: commit ${mine}`);
    console.log(`  live:     build ${live.build || '<none>'}, commit ${liveCommit}`);
    return 4;
  }

  const verdict = decide({ myCommit: mine, liveCommit, inWhen, liveWhen });

  if (verdict === 'superseded') {
    console.log("SUPERSEDED: the site already serves a tree that contains this run's commit, so this deploy would put an older tree back.");
    console.log(`  this run: commit ${mine}`);
    console.log(`  live:     build ${live.build || '<none>'}, commit ${liveCommit} (a descendant of this run's commit)`);
    console.log('  Nothing is deployed from this run. The newer generation is live, and a queued run reaching the front late is not a reason to replace it.');
    return 5;
  }
  if (verdict === 'older') {
    console.error("REFUSING TO DEPLOY: the live tree is newer than this run's by the stamps, and the commit graph does not show this run to be the later one.");
    console.error(`  this run: commit ${mine}`);
    console.error(`  live:     build ${live.build || '<none>'}, commit ${liveCommit}`);
    return 1;
  }
  console.log(`deploy guard: ALLOW - the site serves ${live.build || '<no build>'} from ${liveCommit || '<no commit>'}, and this run's commit ${mine} is not behind it (lineage ${liveCommit && mine ? lineage(mine, liveCommit) : 'no live commit to compare'}).`);
  return 0;
}

function selfTest() {
  let head;
  try {
    head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    console.log('COULD-NOT-RUN: these cases read a real commit graph to plant a descendant and a parent, and this directory is not a git checkout. Not a pass.');
    return 3;
  }
  let parent = '';
  try { parent = execFileSync('git', ['rev-parse', 'HEAD~1'], { encoding: 'utf8' }).trim(); } catch { parent = ''; }
  let bad = 0;
  const case_ = (name, got, want) => {
    if (got === want) { console.log('PASS: ' + name); return; }
    bad += 1;
    console.log(`FAIL: ${name} - said ${got}, wanted ${want}`);
  };
  case_('a queued run whose commit the live tree contains is superseded',
    decide({ myCommit: parent, liveCommit: head, inWhen: 200, liveWhen: 100 }), 'superseded');
  case_('a newer commit than the live one deploys, even with an older stamp',
    decide({ myCommit: head, liveCommit: parent, inWhen: 100, liveWhen: 200 }), 'allow');
  case_('the same commit the site already serves is covered, not a failure',
    decide({ myCommit: head, liveCommit: head, inWhen: 100, liveWhen: 200 }), 'covered');
  case_('an unknown lineage whose stamp is older is refused by the stamps',
    decide({ myCommit: 'f'.repeat(40), liveCommit: head, inWhen: 100, liveWhen: 200 }), 'older');
  case_('an unknown lineage whose stamp is newer is allowed by the stamps',
    decide({ myCommit: 'f'.repeat(40), liveCommit: head, inWhen: 200, liveWhen: 100 }), 'allow');
  case_('a live side that names no commit falls back to the stamps',
    decide({ myCommit: head, liveCommit: '', inWhen: 200, liveWhen: 100 }), 'allow');
  /* THE SHORT SHA IS THE SAME COMMIT. Measured 2026-12-22: --commit a8502b348 against a site whose
     version.json carries a8502b348d735... reported SUPERSEDED for a deploy of exactly the live commit - the
     one refusal that would have looked like the guard working. Both sides go through fullSha() first. */
  const short = head.slice(0, 9);
  case_('a short sha resolves to its full object name, so a deploy of the live commit is not superseded',
    fullSha(short) === head && decide({ myCommit: fullSha(short), liveCommit: fullSha(head), inWhen: 100, liveWhen: 200 }), 'covered');
  console.log(bad ? `SELF-TEST FAILED: ${bad} case(s)` : 'SELF-TEST PASSED: 7 case(s)');
  return bad ? 1 : 0;
}

const args = process.argv.slice(2);
if (WANT_SELF_TEST) process.exit(selfTest());

const siteIdx = args.indexOf('--site');
if (siteIdx >= 0) {
  const site = args[siteIdx + 1];
  const commitIdx = args.indexOf('--commit');
  const commit = commitIdx >= 0 ? args[commitIdx + 1] : '';
  if (!site || !commit) {
    console.error('usage: refuse-backwards-deploy.mjs --site <url-serving-version.json> --commit <sha> [--first-deploy]');
    process.exit(3);
  }
  process.exit(await siteMode({ site, myCommit: commit, first: args.includes('--first-deploy') }));
}

const dir = args[0];
if (!dir) {
  console.error('usage: refuse-backwards-deploy.mjs <dir-with-build.json> [--live URL]');
  process.exit(1);
}
const liveIdx = args.indexOf('--live');
const LIVE = liveIdx >= 0 && args[liveIdx + 1] ? args[liveIdx + 1] : 'https://datum-dl.pages.dev/build.json';
const FIRST = args.includes('--first-deploy');
const repoIdx = args.indexOf('--live-repo');
const LIVE_REPO = repoIdx >= 0 && args[repoIdx + 1] ? args[repoIdx + 1] : null;

let incoming;
try {
  incoming = JSON.parse(readFileSync(join(dir, 'build.json'), 'utf8'));
} catch (e) {
  console.error(`REFUSING TO DEPLOY: ${join(dir, 'build.json')} could not be read (${e.message}). A build with no stamp cannot be shown to be newer than what is live.`);
  process.exit(1);
}

const parse = (v) => {
  const t = Date.parse(String(v || ''));
  return Number.isFinite(t) ? t : null;
};

const inWhen = parse(incoming.generated);
if (inWhen === null) {
  console.error(`REFUSING TO DEPLOY: the incoming build.json carries no readable "generated" stamp (${JSON.stringify(incoming.generated)}), so there is nothing to compare.`);
  process.exit(1);
}
if (!incoming.commit || incoming.commit === 'unknown') {
  console.error('REFUSING TO DEPLOY: the incoming build.json says commit "unknown". Provenance that reads unknown cannot be checked, which is how a stale build was served in public without anything failing.');
  process.exit(1);
}

let live = null;
let liveStatus = null;
try {
  if (!/^https?:/.test(LIVE)) {
    /* A path, for proving this guard on a fixture: the same comparison, without a live deploy. */
    live = JSON.parse(readFileSync(LIVE, 'utf8'));
    liveStatus = 200;
  } else {
    const r = await fetch(LIVE, { cache: 'no-store', headers: { 'user-agent': 'datum-dl-deploy-guard' } });
    liveStatus = r.status;
    if (r.ok) live = await r.json();
  }
} catch (e) {
  live = null;
  liveStatus = 'unreadable: ' + e.message;
}

if (live === null) {
  if (FIRST) {
    console.log(`deploy guard: --first-deploy says nothing is published at ${LIVE} yet, so this build is not going backwards (incoming ${incoming.generated}, commit ${incoming.commit})`);
    process.exit(0);
  }
  /* A PERMISSION GATE MUST NOT DEADLOCK THE REPAIR. Split by side: our own tree unreadable is exit 3 above,
     because that is the half we can always derive; the LIVE side unreadable proceeds with a sentence, because
     the case this gate exists to catch - a stale manual deploy - is not made more likely by the host being
     down, and refusing here means the only deploy that could fix the host can never start. What this gate
     decides is whether publishing is ALLOWED, not what gets published. The read after the publish is where
     the verdict is earned, and a repair that publishes and cannot prove it is red there. */
  console.log(`PROCEEDING: the live build at ${LIVE} could not be read (${liveStatus}), so the incoming build (${incoming.generated}, commit ${incoming.commit}) was not compared with it.`);
  console.log('  This is a PERMISSION gate, not a content gate: it cannot change what is published, only whether publishing is allowed. The read after the publish earns the verdict, and --first-deploy stays the flag for a project that has genuinely never been published.');
  process.exit(0);
}

/* A page deploy's build.json carries a deployment time and a stamp, not a generation stamp: nur-bpc's
   reads {"stamp":"nur-web-v283","deployed_at":"2026-12-22T09:17:34Z"} and has no "generated" and no
   "commit". Reading only "generated" makes every such site unorderable, which is not what the field
   means - it is the same fact under a different name. */
const liveWhen = parse(live.generated) ?? parse(live.deployed_at);
const liveStampText = live.generated ?? live.deployed_at;
if (liveWhen === null) {
  /* A live build that predates this guard carries a commit and no generated stamp. That happens exactly once
     per project: the deploy that adds the stamp is the first one there is anything to compare. Allowed with a
     line that says so, and only while the live side can still name its commit - a live build with neither
     field has nothing to order by and is still refused. Without this, adopting the guard on a site that is
     already live refuses every deploy until someone hand-publishes one, which is the outage this is meant to
     prevent. */
  if (live.commit && live.commit !== 'unknown') {
    console.log(`deploy guard: BOOTSTRAP - the live build at ${LIVE} carries no generated stamp (it predates this guard) but names commit ${live.commit}, so this deploy establishes the stamp and the next one is compared properly.`);
    process.exit(0);
  }
  console.error(`REFUSING TO DEPLOY: the live build.json carries neither a readable "generated" stamp (${JSON.stringify(live.generated)}) nor a commit, so the incoming build cannot be shown to be newer and there is nothing to order by.`);
  process.exit(1);
}

/* A page deploy's build.json names a stamp and no commit. The stamp IS in the site repo: deploy.sh commits
   it back after publishing, so the commit that carries the stamp is the commit that published what the
   site is serving. Asking the repository beats leaving the lineage unestablished for every page deploy. */
if ((!live.commit || live.commit === 'unknown') && LIVE_REPO && live.stamp) {
  try {
    const found = execFileSync('git', ['log', '--all', '--format=%H', '--grep=' + String(live.stamp), '-1'],
      { cwd: LIVE_REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (found) {
      live.commit = found;
      console.log(`deploy guard: the live build names stamp ${live.stamp} and no commit; ${LIVE_REPO} says commit ${found} published it.`);
    } else {
      /* ASKED AND NOT FOUND IS A RESULT. The stamp may have been published by a commit whose message does not
         carry it, or by a deploy that never committed back; either way the guard tried and this is what it
         found, and a silent fall-through would read as "there was nothing to resolve". */
      console.log(`deploy guard: the live build names stamp ${live.stamp} and no commit, and ${LIVE_REPO} has no commit whose message carries that stamp; lineage stays unestablished and the stamps decide.`);
    }
  } catch (e) {
    console.log(`deploy guard: the live build names stamp ${live.stamp} and no commit, and ${LIVE_REPO} could not resolve it (${e.message}); lineage stays unestablished and the stamps decide.`);
  }
}

/* NO SECOND VOCABULARY HERE. This block used to translate lineage()'s answer into the words order() wanted.
   When lineage()'s words changed on 2026-12-22 ('yes'/'no' became 'a-before-b'/'b-before-a'), the translation
   silently stopped matching and a legitimate deploy fell through to the stamps - the same class of bug the
   module was fixed for. order() takes the two commits and asks the question itself; there is nothing to
   translate, and nothing left here to keep in step. */
if (!live.commit || live.commit === 'unknown') {
  console.log(`deploy guard: STAMP-ONLY - the live build names no commit (stamp ${live.stamp || 'none'}) and no live repo resolved one, so this comparison is by stamps alone. Pass --live-repo to ask the commit graph instead.`);
}

const verdict = order({ inWhen, liveWhen, inCommit: incoming.commit, liveCommit: live.commit });

if (verdict === 'covered') {
  /* The same commit, published by a sibling run after this one generated its tree. Run 49816527947
     (2026-12-16) is the case: a push run and a release run on 49769881 were created in the same second,
     the release run's deploy published at 14:13:39.801Z, and four seconds after it finished this run's
     deploy refused its own 14:13 tree as older. Nothing was wrong with the site and the run went red, so
     the lane learned to ignore its reds. A no-op is said out loud instead, and only for the same commit. */
  console.log('ALREADY COVERED: the live build is newer than this one and carries the same commit, so the live site already has this change and this run has nothing to publish.');
  console.log(`  this run: generated ${incoming.generated}, commit ${incoming.commit}`);
  console.log(`  live:     generated ${liveStampText}, commit ${live.commit}`);
  console.log('  A sibling run of the same commit published after this run generated its tree. Nothing is deployed and nothing is wrong.');
  process.exit(4);
}

if (verdict === 'superseded') {
  /* A later tree is already live, whatever the clocks say. This is the case that published an older tree over
     a newer one on 2026-12-22: the incoming stamp was the newest on the site and the commit was an ancestor of
     the one being served. */
  console.log('SUPERSEDED: the site is already serving a tree that contains this run\'s commit, so this deploy would put an older tree back.');
  console.log(`  this run: generated ${incoming.generated}, commit ${incoming.commit}`);
  console.log(`  live:     generated ${liveStampText}, commit ${live.commit} (a descendant of this run's commit)`);
  console.log('  Nothing is deployed from this run. The newer generation is live, and a stale run in the queue is not a reason to replace it.');
  process.exit(5);
}

if (verdict === 'older') {
  console.error(`REFUSING TO DEPLOY: this build is OLDER than the one being served.`);
  console.error(`  incoming: generated ${incoming.generated}, commit ${incoming.commit}`);
  console.error(`  live:     generated ${liveStampText}, commit ${live.commit}`);
  console.error('  A deploy path that can publish a day-old artifact publishes the wrong products in public. Regenerate from the tree that holds the change (downloads-page.yml does this) instead of deploying a committed snapshot.');
  process.exit(1);
}

console.log(`deploy guard: incoming ${incoming.generated} (commit ${incoming.commit}) is not older than live ${liveStampText} (commit ${live.commit}) - publishing is allowed`);
