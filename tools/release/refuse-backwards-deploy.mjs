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
 *   exit 0  the incoming build is newer than, or the same as, what is live
 *   exit 1  the incoming build is older, or its provenance cannot be checked
 *   exit 3  COULD-NOT-RUN: the live build could not be read, so nothing was compared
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
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const args = process.argv.slice(2);
const dir = args[0];
if (!dir) {
  console.error('usage: refuse-backwards-deploy.mjs <dir-with-build.json> [--live URL]');
  process.exit(1);
}
const liveIdx = args.indexOf('--live');
const LIVE = liveIdx >= 0 && args[liveIdx + 1] ? args[liveIdx + 1] : 'https://datum-dl.pages.dev/build.json';
const FIRST = args.includes('--first-deploy');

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
  console.error(`COULD-NOT-RUN: the live build at ${LIVE} could not be read (${liveStatus}), so the incoming build (${incoming.generated}, commit ${incoming.commit}) was not compared with it and this deploy is not proved safe. If this project has genuinely never been published, say so with --first-deploy.`);
  process.exit(3);
}

const liveWhen = parse(live.generated);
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

if (inWhen < liveWhen && live.commit && incoming.commit && live.commit === incoming.commit) {
  /* The same commit, published by a sibling run after this one generated its tree. Run 49816527947
     (2026-12-16) is the case: a push run and a release run on 49769881 were created in the same second,
     the release run's deploy published at 14:13:39.801Z, and four seconds after it finished this run's
     deploy refused its own 14:13 tree as older. Nothing was wrong with the site and the run went red, so
     the lane learned to ignore its reds. A no-op is said out loud instead, and only for the same commit:
     a newer build of a DIFFERENT commit is a real ordering question and stays a refusal. */
  console.log('ALREADY COVERED: the live build is newer than this one and carries the same commit, so the live site already has this change and this run has nothing to publish.');
  console.log(`  this run: generated ${incoming.generated}, commit ${incoming.commit}`);
  console.log(`  live:     generated ${live.generated}, commit ${live.commit}`);
  console.log('  A sibling run of the same commit published after this run generated its tree. Nothing is deployed and nothing is wrong.');
  process.exit(4);
}

if (inWhen < liveWhen && live.commit && incoming.commit && live.commit !== incoming.commit) {
  /* A later generation has already published. On a linear main the later commit's tree contains this
     run's change, so nothing is lost by standing down - but only when the lineage can be shown, because
     "a later tree probably contains mine" is the assumption that publishes the wrong thing. Descendancy
     is asked of git in this tree; a commit this clone does not have, or a different line of history,
     answers "not established" and falls through to the refusal below. */
  const known = (c) => /^[0-9a-f]{7,64}$/i.test(String(c || ''));
  let descends = 'not established';
  if (known(incoming.commit) && known(live.commit)) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', incoming.commit, live.commit], { stdio: 'ignore' });
      descends = 'yes';
    } catch (e) {
      descends = e && e.status === 1 ? 'no' : 'not established';
    }
  }
  if (descends === 'yes') {
    console.log('SUPERSEDED: a later generation has already published, and this run\'s commit is in its history, so the live page already carries this change.');
    console.log(`  this run: generated ${incoming.generated}, commit ${incoming.commit}`);
    console.log(`  live:     generated ${live.generated}, commit ${live.commit} (descendant of this run's commit)`);
    console.log('  Nothing is deployed from this run, and nothing is wrong: the newer generation is live.');
    process.exit(5);
  }
  console.log(`deploy guard: the live build is newer and carries a different commit, and descendancy is ${descends}, so this is judged by the ordering rule below.`);
}

if (inWhen < liveWhen) {
  console.error(`REFUSING TO DEPLOY: this build is OLDER than the one being served.`);
  console.error(`  incoming: generated ${incoming.generated}, commit ${incoming.commit}`);
  console.error(`  live:     generated ${live.generated}, commit ${live.commit}`);
  console.error('  A deploy path that can publish a day-old artifact publishes the wrong products in public. Regenerate from the tree that holds the change (downloads-page.yml does this) instead of deploying a committed snapshot.');
  process.exit(1);
}

console.log(`deploy guard: incoming ${incoming.generated} (commit ${incoming.commit}) is not older than live ${live.generated} (commit ${live.commit}) - publishing is allowed`);
