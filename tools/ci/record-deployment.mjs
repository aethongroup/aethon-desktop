#!/usr/bin/env node
/*
 * Record one deployment in the owner repository's record, so provenance-check can trace it later.
 *
 * A deploy workflow calls this AFTER its upload succeeded, and only then - a record line is a claim that a
 * workflow deployed this deployment id, and provenance-check verifies the run it names. Called before the
 * upload it would claim something that had not happened yet; called by hand it would claim a run that does not
 * exist, which is exactly the line the check refuses.
 *
 *   node tools/ci/record-deployment.mjs --surface almahdy-store \
 *     --deployment-id a75b1246-b67c-475c-b6c0-640e0a64eb70 \
 *     --commit "$GITHUB_SHA" --run-id "$GITHUB_RUN_ID" --workflow almahdy-site-deploy.yml
 *
 * Appends one JSON line to tools/ci/surface-deployments.jsonl. Append-only on purpose: the record is a log, and
 * two deploys racing must not lose each other's line (measured 2026-12-15: a read-modify-write record lost 20
 * of 40 entries).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);
/* A STEP CONSUMES THIS SCRIPT, SO IT SPEAKS IN ONE MACHINE-READABLE LINE WHEN ASKED. Measured 2026-12-19: the
   downloads-page record step ran this with --json, read stdout as JSON, got prose, and failed the run with "the
   recorder wrote no deployment id" on a deployment that had recorded itself correctly. A script whose result is
   parsed by another step prints that result as data - one JSON line on stdout, on every exit path, success or
   not - and keeps the human sentence for the log, on stderr. Two tools coupled by English is a coupling that
   breaks the first time someone improves a sentence. */
const JSON_OUT = has('json');
const say = (...a) => (JSON_OUT ? console.error(...a) : console.log(...a));

const surface = opt('surface', '');
const deployment = opt('deployment-id', '');
const commit = opt('commit', process.env.GITHUB_SHA || '');
let runId = opt('run-id', process.env.GITHUB_RUN_ID || '');
const workflow = opt('workflow', (process.env.GITHUB_WORKFLOW_REF || '').split('/').slice(-2, -1)[0] || '') || (surfaceRow(surface).workflow || '');
const file = opt('file', path.join('tools', 'ci', 'surface-deployments.jsonl'));
/* One machine-readable line on EVERY exit path, refusals included, so a caller never has to read prose. The exit
   code still says which: 0 wrote or found the line, 1 refused with a reason, 3 could not run. */
const RESULT = { ok: false, code: 0, surface, deployment_id: null, commit: commit || null, run_id: runId || null, workflow: workflow || null, file };
if (JSON_OUT) {
  process.on('exit', (code) => {
    RESULT.ok = code === 0;
    RESULT.code = code == null ? 0 : code;
    process.stdout.write(JSON.stringify(RESULT) + '\n');
  });
}
/* A local deploy is recorded as what it is. It carries no run id, because there is no run, and the check
   reports it as could-not-run with the operator's name rather than passing it - the honest middle between
   refusing a product its only deploy path and letting a hand deploy look like a workflow's.
   WHEN THIS ROUTE IS RIGHT, AND WHEN IT IS NOT. A hand deploy recorded this way skips the deploy path's own
   gates - the build-id derivation, the stamp and page-integrity checks, the version gate, and the preview-then-
   promote proof - so it is for one case only: the content is provably identical to what the host already
   serves, and the alternative is leaving a read path blind. Measured 2026-12-20 on prism-axd: the Pages
   project had carried the SPEND KV binding since the day before, but a deployment is given its bindings when
   it is made, so the live deployment - older than the binding - still answered /api/spend "available: false".
   The deploy path refuses to upload bytes the site already serves ("no-op: the site already publishes..."),
   so the same stamped tree was uploaded again: wrangler reported "Uploaded 0 files (288 already uploaded)",
   the page's sha256 did not change, and the binding reached production. That is the shape this route is for.
   A routine change is not: it belongs in the deploy path, with its gates and its run. */
/* A deploy that happens in ANOTHER repository cannot be heard by this repository's workflow_run listener: a
   listener only ever sees its own repository's workflows. Measured 2026-12-16: datumhq, aethongroup and
   datum-legal are deployed from aethongroup/site-datum and nur-bpc from aethongroup/nur-web, so none of them
   could ever be recorded and the provenance check reported four surfaces nobody could trace. This mode records
   one from the host alone, on a clock, with no run id - the deployment is real and the run that made it lives
   somewhere this record cannot read, which the line says rather than hides. */
const BY = opt('by', '');
const HOST_WATCH = BY === 'host-watch';
/* THE CLOCK'S OWN RUN ID IS NOT A DEPLOYMENT'S. Measured 2026-12-18: nur-bpc's lines carried runs 50304067105
   and 50338081189, both of which are this repository's own Surface record runs - the reader naming itself as the
   deployer. Provenance then read the surface as "recorded, but run 50338081189 concluded failure" for a
   deployment no workflow made, and aethongroup/nur-web has never run a single Actions job (total_count 0), so
   there was never a run to name. A host watch records what the host says; it names a deploying run only when a
   caller passes one. */
if (HOST_WATCH && !has('run-id')) runId = '';
/* A deploy that shipped and then failed leaves a live deployment and no successful run. Staying silent about it
   is what makes the deployment unattributable, so the line is written and carries what went wrong: the run's
   conclusion and the step it failed at. The check reports that line as red, which is the actionable state. */
const RUN_CONCLUSION = opt('run-conclusion', '');
/* A workflow that stamps and pushes a new commit during its own run deploys a commit that is NOT its head_sha, and
   the host records the stamp commit. Measured 2026-12-15: downloads-page run 49534162705 (head 2be9f33bc) deployed
   6ddaed1a on ee0dd7fa, the stamp commit it had just pushed. The commit check refuses that by default - correctly,
   since it cannot tell a stamp from a stranger - so the run's own window is what distinguishes them: a deployment
   created between the run's start and its end is this run's, whatever commit it names. */
const RUN_STARTED = opt('run-started', '');
const RUN_FINISHED = opt('run-finished', '');
const FAILED_STEP = opt('failed-step', '');
const OPERATOR = opt('operator', process.env.USER || process.env.LOGNAME || '');
/* Ask the host which deployment it just took, instead of parsing wrangler's output. The newest production
   deployment is only accepted as this run's when the host names the commit this run is for: a deploy that
   failed, or a run that shipped nothing, leaves someone else's deployment at the top of that list, and
   recording it would be a claim about a deployment this run did not make. */
const FROM_HOST = has('from-host');
/* A Worker is not a Pages project, and this file could only read Pages deployments - so the one surface this
   fleet serves from a Worker had no way to be recorded at all. The Worker's own document is the evidence:
   build.sh derives a content id from the committed tree, writes it into /version/web.json beside the commit
   it was built from, and the host serves it. Reading that is reading the host, not inferring from a run that
   finished - which is the difference a green line has to mean. */
const FROM_WORKER_DOC = opt('from-worker-doc', '');
/* Verify-only: ask whether a line for the host's newest deployment exists, and write nothing. The ship writes
   the line immediately after its upload returns, so the workflow's own step must not write a second one - two
   writers for one deployment is how a record gets two lines for one deploy, and a line written at the end of a
   job only exists when everything before it succeeded, which is backwards. Measured 2026-12-16: run 49617547760
   promoted prism-axd, failed in the proof chain, and left a live deployment with no line at all. */
const VERIFY_ONLY = has('verify-only');
/* The Pages project name lives in tools/ci/surfaces.json and nowhere else. It is not the surface: prism-axd is
   served by project `prism`, alhayat-789 by `alhayat`, orion-2t5 by `orion`, nur-bpc by `nur`. A caller that
   passes the surface name asks the API for a project that does not exist and the answer is "Project not found",
   which reads like a credential problem. Measured 2026-12-16: surface-record.yml passed --project "$SURFACE", so
   every surface whose project differs from its name had no listener-written line at all, while provenance-check
   read the same host through the right name and reported the deployment as unattributable. --project still wins
   when a caller passes it, for the one deploy that names a project deliberately. */
function surfaceRow(name) {
  try {
    const spec = JSON.parse(fs.readFileSync(path.join('tools', 'ci', 'surfaces.json'), 'utf8'));
    return (spec.surfaces || []).find((x) => x.surface === name) || {};
  } catch {
    return {};
  }
}
const ROW = surfaceRow(surface);
const project = opt('project', '') || ROW.project || surface;
const account = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const cfToken = process.env.CF_API_TOKEN || '';
const ghToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

/* A vendored surface is built from another repository's commit and deployed by a commit of this one, so two
   different commits are in play and a line naming one of them lets a later reader take it for the other.
   Measured 2026-12-16: run 49813803738 deployed almahdy-store from aethon-desktop 557ecf3, whose payload was
   aethongroup/almahdy 7eeb6e8, and the host records 557ecf3. The workflow passed the product commit and the
   check refused it - correctly. So commit is always the commit the deployment was made from (what the host
   names), and source_commit is always the product commit the surface was built from. A surface that
   surfaces.json marks vendored must supply both, or nothing is written. */
const SOURCE_COMMIT = opt('source-commit', '');
const VENDORED = !!ROW.vendored;

const missing = [];
if (BY === 'local' && !OPERATOR) missing.push('--operator (a local deploy must name who made it)');
if (!surface) missing.push('--surface');
if (!deployment && !FROM_HOST && !FROM_WORKER_DOC) missing.push('--deployment-id');
if (!commit && !HOST_WATCH) missing.push('--commit (or GITHUB_SHA)');
if (!runId && BY !== 'local' && !HOST_WATCH) missing.push('--run-id (or GITHUB_RUN_ID)');
if (VENDORED && !HOST_WATCH && !SOURCE_COMMIT) missing.push('--source-commit (this surface is vendored: it is built from another repository\'s commit, and a line naming only the deploying commit would read as if that commit were the product)');
if (!VENDORED && SOURCE_COMMIT) missing.push('--source-commit (tools/ci/surfaces.json does not mark ' + surface + ' as vendored, so a product commit here would be a second name for the same commit)');
if (HOST_WATCH && !FROM_HOST && !FROM_WORKER_DOC) missing.push('--from-host or --from-worker-doc (a host watch records what the host says, and nothing else)');
if (missing.length) {
  say(`COULD-NOT-RUN: nothing was written, because the line would not be verifiable without ${missing.join(', ')}`);
  process.exit(3);
}

let STAMPED = false;
let deploymentId = deployment;
let deploymentCommit = commit;
RESULT.deployment_id = deploymentId || null;
RESULT.commit = deploymentCommit || null;
if (FROM_HOST && ROW.kind === 'worker') {
  /* A WORKER HAS NO PAGES DEPLOYMENT LIST, AND ASKING FOR ONE GETS AN ANSWER ABOUT SOMETHING ELSE. Measured
     2026-12-30 on dispatch 52627610560: alhayat-room is a Worker, the listener asked the Pages API for project
     `alhayat-room`, got a deployment that was not this run's, and refused with a sentence about a list that
     surface does not have - while the host was serving the build this run deployed. The reader is named here
     instead, so the next caller gets the sentence that tells it which witness to use. */
  say(`COULD-NOT-RUN: ${surface} is a Worker, and a Worker has no Pages deployment list, so the deployment list cannot witness it. Pass --from-worker-doc ${ROW.doc || '<the document the Worker serves>'} instead: the record needs the commit that document names, which must be this run's commit.`);
  process.exit(3);
}
if (FROM_HOST) {
  if (!cfToken || !account) {
    say('COULD-NOT-RUN: --from-host needs CF_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, and this run holds neither');
    process.exit(3);
  }
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${project}/deployments?env=production&per_page=1`;
  const readNewest = async () => {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${cfToken}` } }).then(async (x) => ({ ok: x.ok, status: x.status, body: await x.json().catch(() => null) })).catch((e) => ({ ok: false, status: 0, body: String(e) }));
    return { r: res, d: res.ok && res.body && res.body.result && res.body.result[0] };
  };
  let { r, d } = await readNewest();
  /* The host lists a deployment a moment after the upload returns, so the first read can answer with the
     previous one - and the message that follows would then say "another run deployed on top of this one"
     about a deployment this run had not yet been given. Measured 2026-12-16: prism-web-v626647d was
     published at 22:12:48 and the servable gate asked at 22:13:07 and found no assets, the same shape one
     layer over. A bounded wait for the deployment this run is for, then the existing messages, which are
     about a real difference rather than about a read that arrived early. Only when this is a run claiming a
     deployment: a host watch records whatever the host says and must not wait for anything. */
  if (!HOST_WATCH && commit) {
    for (let i = 0; i < 12; i++) {
      const meta = (d && d.deployment_trigger && d.deployment_trigger.metadata) || {};
      const hc = meta.commit_hash || '';
      const n = Math.min(hc.length, String(commit).length);
      if (hc && n > 0 && hc.slice(0, n) === String(commit).slice(0, n)) break;
      /* A VENDORED SURFACE NEVER NAMES THE DEPLOYING COMMIT, so waiting for it to is a minute spent on a
         comparison that cannot succeed. Measured 2026-12-18 on alhayat-789: the host records the product tree's
         commit, and the deploying commit is this run's. A host that already names the source commit this run was
         told to record has listed this deployment, which is the only thing the wait is for. */
      if (VENDORED && SOURCE_COMMIT && hc && hc.slice(0, Math.min(hc.length, SOURCE_COMMIT.length)) === SOURCE_COMMIT.slice(0, Math.min(hc.length, SOURCE_COMMIT.length))) break;
      await new Promise((res) => setTimeout(res, 5000));
      const again = await readNewest();
      if (again.d) { r = again.r; d = again.d; }
    }
  }
  if (!d) {
    say(`COULD-NOT-RUN: the host did not name a newest production deployment for ${project} (${r.status}), so nothing was recorded`);
    process.exit(3);
  }
  const meta = (d.deployment_trigger && d.deployment_trigger.metadata) || {};
  const hostCommit = meta.commit_hash || '';
  if (VERIFY_ONLY) {
    /* Read the record and the remote, and answer one question: does a line for this deployment exist? Nothing
       is written, so this cannot become the second writer. */
    const want = String(d.id);
    const lineFor = (text) => String(text || '').split('\n').some((l) => {
      try { const j = JSON.parse(l); return j.surface === surface && String(j.deployment_id) === want; } catch { return false; }
    });
    const local = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    let remote = '';
    try {
      remote = execFileSync('git', ['show', `origin/main:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { remote = ''; }
    const inLocal = lineFor(local);
    const inRemote = lineFor(remote);
    if (inLocal || inRemote) {
      say(`verified: ${surface} deployment ${want} is in the record (${inLocal ? 'this tree' : 'origin/main only'}) - written by the ship, not by this step`);
      process.exit(0);
    }
    say(`FAIL: ${surface} is serving deployment ${want} on commit ${hostCommit.slice(0, 12)} and no line for it exists in ${file} or on origin/main. The ship is supposed to write the line immediately after its upload returns, so this deployment shipped without one.`);
    process.exit(1);
  }
  if (!hostCommit) {
    say(`COULD-NOT-RUN: the host records no commit for deployment ${d.id} on ${project}, so nothing here proves it is this run's - pass --deployment-id with the id wrangler printed`);
    process.exit(3);
  }
  /* A host watch has no run to compare against: the host's newest production deployment IS the fact it is
     recording, and the dedupe below keeps it to one line per deployment. Every other caller is a run claiming
     this deployment, and that claim is what the comparison tests. */
  const n = HOST_WATCH ? 0 : Math.min(hostCommit.length, commit.length);
  /* A VENDORED SURFACE'S HOST NAMES THE PRODUCT TREE, NOT THE DEPLOYING COMMIT. Measured 2026-12-18 on
     alhayat-789: the pointer site is deployed by running aethongroup/bench-alhayat's own deploy script, so the
     host records bench-alhayat's commit (2e63b9ef) while the run that made the deployment is aethon-desktop's
     (52ce60b3). The line named a commit that exists in no aethon-desktop history, and provenance called the
     record false (surface provenance run 50395177525). When a vendored surface's host names exactly the source
     commit this run was told to record, the host has named the product tree: the deploying commit is the one
     this run is for, and the source commit is the one the host named. */
  const hostIsSource = !!(VENDORED && SOURCE_COMMIT && hostCommit
    && hostCommit.slice(0, Math.min(hostCommit.length, SOURCE_COMMIT.length)) === SOURCE_COMMIT.slice(0, Math.min(hostCommit.length, SOURCE_COMMIT.length)));
  if (hostIsSource) {
    say(`note: the host names ${hostCommit.slice(0, 12)}, which is this run's source commit, so the deployment was made from the product tree and the deploying commit is ${String(commit).slice(0, 12)}`);
  }
  if (!HOST_WATCH && !hostIsSource && hostCommit.slice(0, n) !== commit.slice(0, n)) {
    const created = d.created_on || '';
    const inWindow = RUN_STARTED && RUN_FINISHED && created && created >= RUN_STARTED && created <= RUN_FINISHED;
    if (!inWindow) {
      /* Say what the difference means, not only what the two commits are. On 2026-12-16 orion-web's deploy
         (run 49847670175) and a sibling run on the same commit started in the same second; the sibling deployed
         and this one found a newer deployment on top. The old line named the id, the commit, the created time and
         the run window, and still left the reader to work out whether the project had moved under it or its own
         deploy had failed - which are opposite verdicts. A deployment created after this run started is another
         run's, and the line now says so and says what to do about it. */
      const landedUnder = created && RUN_STARTED && created >= RUN_STARTED;
      say(`COULD-NOT-RUN: the newest deployment on ${project} is ${d.id} on commit ${hostCommit.slice(0, 12)}, and this run is for ${commit.slice(0, 12)} - nothing was recorded, because recording it would claim a deployment this run did not make (created ${created || 'at an unknown time'}, run window ${RUN_STARTED || '?'}..${RUN_FINISHED || '?'}). ${landedUnder ? `That deployment was created after this run started, so another run deployed this project on top of this one: nothing here says this run's deploy failed. Re-run it, or read the run that made ${d.id}.` : 'It was created before this run started, so the project had already moved before this run deployed anything.'}`);
      process.exit(3);
    }
    say(`note: the host names ${hostCommit.slice(0, 12)}, not this run's ${commit.slice(0, 12)}, and the deployment was created inside this run's window - recording it as this run's stamp commit`);
    STAMPED = true;
  }
  deploymentId = d.id;
  deploymentCommit = hostIsSource ? commit : hostCommit;
}

let WORKER_BUILD = '';
if (FROM_WORKER_DOC) {
  const docUrl = FROM_WORKER_DOC;
  const readDoc = () => fetch(docUrl, { headers: { 'user-agent': 'record-deployment', 'cache-control': 'no-cache' } })
    .then(async (x) => ({ ok: x.ok, status: x.status, body: await x.json().catch(() => null) }))
    .catch((e) => ({ ok: false, status: 0, body: String(e) }));
  /* WAIT FOR THE DEPLOY THIS RUN DISPATCHED, THEN COMPARE.
     On 2026-12-20 this read the host once, found the PREVIOUS deploy's document still live (vee656d7 from
     c1754abc) while the run was for 0b456091, and refused - which reads on screen as the host being wrong when
     it was simply a deploy still in flight. A recorder that samples once cannot tell "not yet" from "never".
     So it samples for a bounded while and only then decides, and the decision names both generations: the one
     the host serves and the one this run is for. HOST_WATCH (a clock that watches a surface nobody in this run
     deployed) does not wait - there is nothing of ours to wait for. */
  /* SUPERSEDED IS NOT A FAILURE AND NOT A TEN-MINUTE WAIT. Measured 2026-12-20 on run 50661047500: a deploy of
     an older tree lost the host to a newer one and this step waited 602s for a sha that was never going to be
     served - ten runner-minutes off a queue that was already saturated. If the host is serving a commit this
     run's commit is behind (or has diverged from), another deploy has moved past this one, and the honest answer
     is SUPERSEDED with both generations, in the first few seconds. GitHub's compare is the arbiter: it is the one
     place that knows the order of two commits. */
  async function supersededBy(hostCommit) {
    const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
    if (!repo || !tok || !commit || !hostCommit) return null;
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/compare/${commit}...${hostCommit}`, {
        headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json' } });
      if (!res.ok) return null;
      const j = await res.json();
      /* compare A...B answers from B's side: 'ahead' means B carries commits A does not, so the HOST is ahead
         of this run and this run has been superseded. 'diverged' means neither contains the other, which is
         also not this run's deploy being live. */
      return j.status === 'ahead' || j.status === 'diverged' ? j.status : null;
    } catch (e) { return null; }
  }
  /* A DEPLOY THAT NEVER UPLOADED HAS NOTHING TO RECORD, AND WAITING FOR IT IS THE SAME BUG ONE DOOR OVER.
     Measured 2026-12-20 on run 50665919543: the bytes guard refused before the upload and this step then
     waited its full window for a host that could not move - ten runner-minutes for a deploy that never
     happened, on a queue that was already saturated. "Behind" is a state to recognise, not to wait out, so
     ask this run's own upload step before asking the host anything. */
  async function uploadedNothing() {
    const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
    const runId = process.env.GITHUB_RUN_ID;
    if (!repo || !tok || !runId) return null;
    try {
      // pagination-cap-ok: pagination-cap-ok: the job list of one run; the record names the run, and a run with more than 50 jobs is not a shape this repository produces
      const res = await fetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs?per_page=50`, {
        headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json' } });
      if (!res.ok) return null;
      const j = await res.json();
      const step = (j.jobs || []).flatMap((x) => x.steps || []).find((x) => x.name === 'Deploy the Worker');
      if (!step) return null;
      return step.conclusion === 'success' ? false : (step.conclusion || 'did not run');
    } catch (e) { return null; }
  }
  const WAIT_MS = Number(process.env.RECORD_WAIT_MS || 600000);
  const STEP_MS = 15000;
  let r = await readDoc();
  if (!HOST_WATCH && r.ok && r.body && String(r.body.commit || '') && String(r.body.commit || '') !== String(commit || '')) {
    const started = Date.now();
    let last = r;
    /* before waiting at all: has the host moved past this run? */
    const noUpload = await uploadedNothing();
    if (noUpload) {
      say(`NOT RECORDED: this run's "Deploy the Worker" step ${noUpload}, so this run uploaded nothing and the host cannot carry ${String(commit || '').slice(0, 12)}. Nothing was recorded, and nothing was waited for: the deploy that is live is somebody else's, or none.`);
      process.exit(0);
    }
    const firstOrder = await supersededBy(String((last.body || {}).commit || ''));
    if (firstOrder) {
      say(`SUPERSEDED: the host serves ${String((last.body || {}).build || 'a build')} built from ${String((last.body || {}).commit || '').slice(0, 12)}, and this run is for ${String(commit || '').slice(0, 12)} - the host's commit is ${firstOrder} this run's, so a later deploy moved past this one. Nothing was recorded for this run, and nothing is wrong with it: the deploy that is live is the newer one.`);
      process.exit(0);
    }
    while (Date.now() - started < WAIT_MS) {
      await new Promise((res) => setTimeout(res, STEP_MS));
      last = await readDoc();
      if (last.ok && last.body && String(last.body.commit || '') === String(commit || '')) break;
    }
    r = last;
    if (!(r.ok && r.body && String(r.body.commit || '') === String(commit || ''))) {
      say(`COULD-NOT-RUN: after ${Math.round((Date.now() - started) / 1000)}s of waiting the host still serves ${String((r.body || {}).build || 'an unreadable document')} built from ${String((r.body || {}).commit || 'an unnamed commit').slice(0, 12)}, and this run is for ${String(commit || '').slice(0, 12)}. Nothing was recorded: whether this run's deploy landed was not measured, and a wait that ran out is not the host being wrong.`);
      process.exit(3);
    }
  }
  if (!r.ok || !r.body) {
    say(`COULD-NOT-RUN: the Worker's own document at ${docUrl} answered ${r.status} and no JSON, so which deployment the host serves was not read and nothing was recorded`);
    process.exit(3);
  }
  const hostCommit = String(r.body.commit || '');
  const hostBuild = String(r.body.build || '');
  if (!hostCommit) {
    say(`COULD-NOT-RUN: the document at ${docUrl} names no commit, so it cannot be tied to a run - a Worker record needs the commit the host was built from, not just its build name`);
    process.exit(3);
  }
  if (!hostBuild) {
    say(`COULD-NOT-RUN: the document at ${docUrl} names no build, so there is no id to record for this deployment`);
    process.exit(3);
  }
  const n = HOST_WATCH ? 0 : Math.min(hostCommit.length, commit.length);
  if (!HOST_WATCH && hostCommit.slice(0, n) !== commit.slice(0, n)) {
    say(`COULD-NOT-RUN: the Worker serves the document built from ${hostCommit.slice(0, 12)} (${hostBuild}) and this run is for ${commit.slice(0, 12)} - nothing was recorded, because recording it would claim a deployment this run did not make. Two generations, neither treated as the wrong one: the host is serving what the last deploy left, and this run's own deploy is not what the host answers with.`);
    process.exit(3);
  }
  deploymentId = hostBuild;
  deploymentCommit = hostCommit;
  WORKER_BUILD = hostBuild;
}

/* A CROSS-REPOSITORY SURFACE GETS ITS RUN ID FROM THE REPOSITORY THAT MADE THE RUN. The clock can read the host
   and cannot hear another repository's workflow_run events, so its lines said "its deploy run lives in <repo>" and
   named no run - a record that cannot be verified is a record that proves nothing. Measured 2026-12-17: this
   repository's token reads aethongroup/site-datum's actions/runs, so datum-legal's line can name the run instead.
   The match is the workflow the surface declares, on the commit the host says it is serving, concluded
   successfully; anything else is left unnamed and said out loud, because a wrong run id is worse than none. */
let hostRunNote = '';
if (HOST_WATCH && ROW.repo && ROW.repo !== (process.env.GITHUB_REPOSITORY || '') && ghToken) {
  // pagination-cap-ok: filtered to one head sha, so the list holds the runs of this commit alone and 50 is far more than a commit gets
  const q = `https://api.github.com/repos/${ROW.repo}/actions/runs?head_sha=${deploymentCommit}&per_page=50`;
  const res = await fetch(q, { headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) })
    .then(async (x) => ({ ok: x.ok, status: x.status, body: await x.json().catch(() => null) })).catch((e) => ({ ok: false, status: 0, body: String(e) }));
  if (res.ok && res.body) {
    const runs = res.body.workflow_runs || [];
    const named = runs.filter((x) => x.conclusion === 'success' && (!ROW.workflow || String(x.path || '').endsWith('/' + ROW.workflow)));
    if (named.length === 1) { runId = String(named[0].id); hostRunNote = `; its run ${runId} (${named[0].name})`; }
    else if (named.length > 1) hostRunNote = `; ${named.length} successful runs on that commit name ${ROW.workflow}, so no run was named`;
    else hostRunNote = `; no successful run of ${ROW.workflow || 'a workflow'} exists on that commit in ${ROW.repo}`;
  } else {
    hostRunNote = `; the run list in ${ROW.repo} answered ${res.status || 'nothing'}, so no run was named`;
  }
} else if (HOST_WATCH && ROW.repo && !ghToken) {
  hostRunNote = '; no GITHUB_TOKEN in this run, so the deploying repository could not be asked for the run';
}
/* A run that could not be named is said on the RUN PAGE, not only in the log. Measured 2026-12-17: the first clock
   run after this wiring landed was green and datum-legal's line still carried no run id, and the reason was only in
   a log that needs a token to read - so the next person would have had to guess between four causes. The annotation
   costs nothing and makes the clock's own answer readable from outside. */
if (HOST_WATCH && ROW.repo && !runId && hostRunNote) {
  say(`::warning title=no run named for ${surface}::${surface}: ${hostRunNote.replace(/^; /, '')}`);
}

const line = JSON.stringify({
  surface,
  deployment_id: deploymentId,
  ...(WORKER_BUILD ? { kind: 'worker', deployment_id_role: 'the build id the Worker serves in its own version document, not a Pages deployment id' } : {}),
  commit: deploymentCommit,
  ...(VENDORED
    ? {
        source_commit: SOURCE_COMMIT,
        commit_role: 'the repository commit the deployment was made from',
        source_commit_role: 'the product commit the surface was built from',
      }
    : {}),
  ...(BY === 'local'
    ? { by: 'local', operator: OPERATOR }
    : HOST_WATCH
      ? { by: 'host-watch', ...(ROW.repo ? { deployed_from: ROW.repo } : {}), ...(runId ? { run_id: Number(runId) } : {}) }
      : { run_id: Number(runId) }),
  ...(STAMPED ? { run_commit: commit, stamped_commit: true } : {}),
  ...(RUN_CONCLUSION && RUN_CONCLUSION !== 'success' ? { run_conclusion: RUN_CONCLUSION, ...(FAILED_STEP ? { failed_step: FAILED_STEP } : {}) } : {}),
  workflow,
  at: new Date().toISOString(),
});
fs.mkdirSync(path.dirname(file), { recursive: true });
/* One line per deployment. Two listener runs can see the same host deployment (measured 2026-12-15: lucid-aethon
   had two lines for 4120a0d1 from runs 49533801043 and 49533804592), and two lines for one deployment read as two
   deploys. The line is written only if this deployment id is not already recorded. */
if (fs.existsSync(file)) {
  const rows = fs.readFileSync(file, 'utf8').split('\n');
  let hit = -1;
  let hadRun = false;
  rows.forEach((l, i) => {
    try { const j = JSON.parse(l); if (j.deployment_id === deploymentId) { hit = i; hadRun = !!j.run_id; } } catch {}
  });
  if (hit >= 0 && !(runId && !hadRun)) { say(`already recorded: ${surface} deployment ${deploymentId} is in ${file}, so nothing was added`); process.exit(0); }
  /* A line that named no run can be UPGRADED in place, once, when the run becomes knowable. The clock wrote
     "its deploy run lives in <repo>" for every cross-repository surface; now that it can read that repository it
     would otherwise be refused by the one-line-per-deployment rule and the record would keep the weaker line
     forever. Replacing the line keeps one line per deployment, which is the invariant that rule protects. */
  if (hit >= 0 && runId && !hadRun) {
    rows[hit] = line;
    fs.writeFileSync(file, rows.join('\n'));
    say(`upgraded the existing line for ${surface} deployment ${deploymentId} with its run ${runId}; still one line for one deployment`);
    say('commit this file with the deploy, so the record and the tree that was deployed travel together');
    process.exit(0);
  }
}
fs.appendFileSync(file, line + '\n');
say(`recorded ${surface} deployment ${deploymentId} on ${deploymentCommit.slice(0, 12)}${VENDORED ? ` (built from ${SOURCE_COMMIT.slice(0, 12)})` : ''} (${BY === 'local' ? `local deploy by ${OPERATOR}` : HOST_WATCH ? `read from the host${ROW.repo ? '; deployed from ' + ROW.repo : ''}${hostRunNote}` : `run ${runId}`}) in ${file}`);
say('commit this file with the deploy, so the record and the tree that was deployed travel together');
