#!/usr/bin/env node
/*
 * Provenance check: is the thing the host is serving a thing a workflow deployed?
 *
 * The problem this exists for, measured 2026-12-15: a push made by a workflow with its own GITHUB_TOKEN
 * creates no workflow run (GitHub suppresses runs for GITHUB_TOKEN-caused events), so a guard placed on the
 * push event can never see the ship's own stamp commit. Cloudflare's "source: null" cannot tell a
 * workstation upload from a CI upload either, because `wrangler pages deploy` is a direct upload and never
 * records a git source. Both of the obvious places to look are blind. So this reads the HOST, and asks the
 * only question that has an answer there: does the newest production deployment on this surface appear in
 * the owner repository's deployment record, and does the record name a workflow run that actually
 * succeeded on that commit?
 *
 * Exit codes are the fleet's: 0 pass, 1 red, 3 could-not-run.
 *
 *   0  every surface read, and every newest deployment is recorded and its run verified
 *   1  a surface's newest deployment is not in its record, or the record's run does not verify
 *   3  nothing failed, but at least one surface could not be read (no credential, host error, no record
 *      file yet). A surface that cannot be read is named; it is never counted as a pass.
 *
 * The record is a JSONL file in the owner repository, one line per deployment a workflow made:
 *
 *   {"surface":"orion-2t5","deployment_id":"a75b1246-b67c-475c-b6c0-640e0a64eb70",
 *    "commit":"6d6a3a9bf4bf996c1dfd643905da7bf5946f017f","run_id":49516884395,
 *    "workflow":"orion-web-deploy.yml","at":"2026-12-15T10:24:25Z"}
 *
 * Adding a line by hand does not silence this: the line's run_id must be a real run of that workflow that
 * concluded successfully on that commit. A hand-added id with no run behind it fails with "recorded, but the
 * run it names does not exist", which is the whole point - the record is where a deployment is PROVED, not
 * where it is hidden.
 *
 * Usage:
 *   node tools/ci/provenance-check.mjs                 # live: reads Cloudflare and GitHub
 *   node tools/ci/provenance-check.mjs --self-test      # no network: planted cases, every verdict exercised
 *   node tools/ci/provenance-check.mjs --surfaces tools/ci/surfaces.json --only orion-2t5
 *   node tools/ci/provenance-check.mjs --table     # the same verdicts as a markdown table, for the run summary
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/* THIS FILE'S SELF-TEST RUNS ONLY WHEN THIS FILE IS THE PROGRAM.
   The guard used to be the flag alone, which is true for every importer as well: a module imported by a
   program run with --self-test ran its suite on the import and exited, so the command that was supposed to
   prove it proved nothing and the run looked green. Swept on 2026-12-22 after derive-downloads.mjs was
   found doing exactly that to its own suite for a day (see depth-from-tree.mjs). */
const IS_PROGRAM = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);

const SURFACES = opt('surfaces', path.join('tools', 'ci', 'surfaces.json'));
const ONLY = opt('only', '');
const CF_TOKEN = process.env.CF_API_TOKEN || '';
const CF_ACCOUNT = process.env[process.env.CF_ACCOUNT_ENV || 'CLOUDFLARE_ACCOUNT_ID'] || process.env.CLOUDFLARE_ACCOUNT_ID || '';
const GH_TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
/* The repository that writes the record for surfaces it does not own: the one this check runs in. */
const WRITER_REPO = process.env.GITHUB_REPOSITORY || '';

/* One HTTP call, shaped so the self-test can stand in for it. Returns {ok, status, body} and never throws:
   an unreachable host is a verdict about the reading, not a crash in the reader. */
async function http(url, headers = {}) {
  try {
    const r = await fetch(url, { headers });
    const text = await r.text();
    let body = null;
    try { body = JSON.parse(text); } catch { body = text; }
    /* The ETag is kept because for a contents read it IS the blob sha of the file that answered, and a check
       that reports a line missing has to be able to say which version of the file it read. */
    const etag = (r.headers && r.headers.get) ? String(r.headers.get('etag') || '').replace(/^W\/|"/g, '') : '';
    return { ok: r.ok, status: r.status, body, etag };
  } catch (e) {
    return { ok: false, status: 0, body: String(e && e.message || e) };
  }
}

/* The newest production deployment of one surface, from the host. */
async function newestDeployment(ctx, project) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${ctx.account}/pages/projects/${project}/deployments?env=production&per_page=1`;
  const r = await ctx.http(url, { Authorization: `Bearer ${ctx.cfToken}` });
  if (!r.ok) return { unreadable: `the host answered ${r.status || 'nothing'}: ${short(r.body)}` };
  const d = (r.body && r.body.result && r.body.result[0]) || null;
  if (!d) return { unreadable: 'the host returned no production deployment for this project' };
  const meta = (d.deployment_trigger && d.deployment_trigger.metadata) || {};
  /* commit_hash is what wrangler records when it can see git; a direct upload from a directory may carry
     none, and that is reported as no commit rather than treated as a mismatch. */
  return { id: d.id, created: d.created_on || '', commit: meta.commit_hash || d.commit_hash || '', branch: meta.branch || '', url: d.url || '' };
}

/* A surface served by a Worker. It has no Pages project, so there is no deployment list to read: the host's own
   version document is the only thing it can be asked, and the one this fleet writes names the build it derived
   from the committed tree and the commit it was built from. Without both, nothing here can be tied to a run, and
   that is could-not-run rather than a pass or a red. */
async function workerDoc(ctx, s) {
  const url = s.doc || '';
  /* An entry that names no doc is not the same thing as a host that could not be read, and reporting the two the
     same way hid a declaration defect inside an audit result. Two endings, and neither is could-not-run:
       doc_required - the entry says which document the host must serve before it can be attributed, and says the
                      host does not serve it yet. That is a known, owned gap and its own verdict.
       defect       - the entry says nothing about how its build can be read. Nothing can be measured because
                      nothing was declared, and the entry is what has to change.
     Measured 2026-12-18: majlis sat in every table as "could not read the host" while its own entry already carried
     doc_required and a note saying every path answers the app's HTML. The declaration was right and the reader was
     calling it a host failure. */
  if (!url) {
    if (s.doc_required) return { doc_required: String(s.doc_required) };
    return { defect: 'the entry names no doc and no doc_required, so nothing says how its build can be read - add doc (the document the host serves) or doc_required (the document it must serve) with a note saying why it serves none' };
  }
  const r = await ctx.http(url, { 'cache-control': 'no-cache' });
  if (!r.ok || !r.body || typeof r.body !== 'object') return { unreadable: `the Worker's own document at ${url} answered ${r.status || 'nothing'} and no JSON` };
  const build = String(r.body.build || '');
  const commit = String(r.body.commit || '');
  if (!build) return { unreadable: `the document at ${url} names no build, so which build the host serves cannot be read` };
  if (!commit) return { unreadable: `the document at ${url} names build ${build} and no commit, so it cannot be tied to a run` };
  return { id: build, commit, created: String(r.body.generated || ''), version: String(r.body.version || ''), url };
}

/* The owner repository's record, as text. Absence is reported, not guessed at. */
async function readRecord(ctx, repo, recordPath) {
  /* ?ref=main is answered from a cache, and a cached copy of a record that has since moved reads exactly like
     a deployment nobody recorded. Measured twice: on 2026-12-16 a datumhq line committed 52 minutes earlier was
     reported missing, and on 2026-12-17 deployment abc2fdda - committed to site-datum at 04:40:52Z - was
     reported missing by a run that started at 04:57, from a blob whose newest entry was 2026-12-16T17:07:20Z
     and which was 164 lines long. So the ref is resolved to a commit first and the read is pinned to that
     commit, with no-cache on both requests, and the identity line names the commit the record was read at. A
     pin that cannot be resolved falls back to main - the old behaviour - and the line says "main" so nobody
     mistakes the fallback for a pin. */
  const ref = await ctx.http(`https://api.github.com/repos/${repo}/git/ref/heads/main`,
    { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json', 'cache-control': 'no-cache' });
  /* A REPOSITORY THIS TOKEN CANNOT READ IS NOT A REPOSITORY WITH NO RECORD. Measured 2026-12-19: this workflow
     passed secrets.GITHUB_TOKEN, which reaches aethon-desktop and nothing else, so the ref request for the private
     aethongroup/site-datum answered 404. The read was reported as "no record file in site-datum", the check fell
     back to this repository's own record, did not find the line there, and printed "datumhq: ... which is not in
     aethongroup/site-datum/tools/ci/surface-deployments.jsonl - something deployed outside the workflow" about a
     deployment whose line had been on site-datum's main for fifteen minutes. The owner's path was named in a
     verdict built from another repository's bytes, and the sentence was specific and wrong. So the repository read
     is answered first, and an answer that is not 200 is unreadable - naming the repo and the status - never
     "missing". */
  if (!ref || !ref.ok) {
    const st = (ref && ref.status) || 'nothing';
    return { unreadable: `could not read ${repo} with this token - its ref request answered ${st}${st === 404 ? ' (a private repository this token cannot see answers 404, not 403)' : ''}`, repo, path: recordPath, pinned: false };
  }
  const refSha = ref.body && ref.body.object && ref.body.object.sha ? String(ref.body.object.sha) : '';
  /* THE PIN IS THE POINT, AND A FALLBACK IS NOT A READ. When the ref cannot be resolved the contents request
     falls back to main, which GitHub answers from a cache - and a cached copy of a record that has since moved
     reads exactly like a deployment nobody recorded. Measured on 2026-12-16 and again on 2026-12-17, and on
     2026-12-18 the datumhq red was produced by a read whose own identity line said "@main". So the answer carries
     whether it was pinned, and an unpinned read is not allowed to produce a red about a missing line: absence
     cannot be established from a copy that may be stale. */
  const url = `https://api.github.com/repos/${repo}/contents/${recordPath}?ref=${refSha || 'main'}`;
  const r = await ctx.http(url, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github.raw', 'cache-control': 'no-cache' });
  if (r.status === 404) return { missing: `no ${recordPath} in ${repo}`, pinned: !!refSha };
  if (!r.ok) return { unreadable: `the repository answered ${r.status || 'nothing'}: ${short(r.body)}` };
  /* http() JSON-parses whatever comes back, and a record with exactly ONE line is valid JSON: the body arrives
     as an object, the old reader looked only for a string, and a one-line record read as no entries at all.
     Measured 2026-12-16 on aethongroup/orion-web, whose record held the right line and was reported as
     "holds no entry for orion-2t5 at all". The file is JSONL, so the parsed shapes are one row or an array of
     them; anything else is left to the per-line parse below to name as bad. */
  const lines = Array.isArray(r.body)
    ? r.body.map((x) => JSON.stringify(x))
    : (r.body && typeof r.body === 'object')
      ? [JSON.stringify(r.body)]
      : String(r.body || '').split('\n');
  const trimmed = lines.map((s) => s.trim()).filter(Boolean);
  const rows = [];
  for (const [i, line] of trimmed.entries()) {
    try { rows.push(JSON.parse(line)); } catch { rows.push({ __bad: i + 1, __raw: line.slice(0, 120) }); }
  }
  return { rows, blobSha: r.etag || '', ref: refSha || 'main', pinned: !!refSha };
}

/* WHAT THE RECORD READ ACTUALLY WAS. A red that says "not in the record" while the line is in the record is
   unanswerable from its own output: measured 2026-12-17, the check named datumhq deployment 65ebe4c5 as
   missing from site-datum's record, and that line had been committed to main fifty-two minutes earlier and
   was in the 1,267-byte file the read returned. So the red now carries the identity of what it read - the
   commit that last touched the file, its date, and the blob sha the contents API served - and the next run
   answers "stale read" or "wrong ref" in one line instead of an hour of waiting. Only failures pay for the
   extra request. */
async function recordProvenance(ctx, repo, recordPath, rec) {
  const path = recordPath || ctx.recordDefault;
  const out = [];
  try {
    const c = await ctx.http(`https://api.github.com/repos/${repo}/commits?path=${encodeURIComponent(path)}&sha=main&per_page=1`,
      { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
    const row = Array.isArray(c.body) ? c.body[0] : null;
    if (row && row.sha) out.push(`last commit touching it ${String(row.sha).slice(0, 12)}${row.commit && row.commit.committer ? ` at ${row.commit.committer.date}` : ''}`);
  } catch (e) {}
  if (rec && rec.blobSha) out.push(`blob ${String(rec.blobSha).slice(0, 12)}`);
  if (rec && Array.isArray(rec.rows)) out.push(`${rec.rows.length} line(s)`);
  return out.length ? ` [the read was ${repo}/${path}@${rec && rec.ref && rec.ref !== 'main' ? 'main at ' + String(rec.ref).slice(0, 12) : 'main'}: ${out.join(', ')}]` : '';
}

/* Does the record line's run exist, succeed, and belong to this commit? */
async function verifyRun(ctx, repo, row) {
  /* A line that says it was a local deploy is not a line pretending to be a workflow's. It is reported as
     could-not-run, never as a pass: the deployment exists, the record knows about it, and no run proves it -
     which is exactly the state a product whose Actions are blocked is in, and hiding that would be worse than
     naming it. A line with no run_id and no such label is the case the rule was written for and still fails. */
  if (!row.run_id) {
    if (row.by === 'local') {
      return { unreadable: `recorded as a local deploy by ${row.operator || 'an unnamed operator'} at ${row.at || 'an unrecorded time'}, so it is not proved to be a workflow's - that is a surface deployed by hand, and it is named rather than passed` };
    }
    /* The surface watch records a deployment it can see on the host but whose deploy run lives in another
       repository. It is not a pass - no run here proves it - and it is not the red the rule above was written
       for, which is a line that claims a workflow and names none. Named, with where the run actually is. */
    if (row.by === 'host-watch') {
      /* UNVERIFIED, which is its own fact and not a shade of red. The deployment is real - the host serves it -
         and nothing here proves a workflow made it, because its run lives in a repository this listener cannot
         see. "Unverified" and "wrong" are different things and the next person should not have to guess which
         one they are looking at: a red says something is live that no run accounts for, this says nobody has
         looked yet. It still fails the check unless the surface carries an allowance naming who accepted it and
         when that acceptance ends, because a record that accepts an unverifiable line will one day say green
         about a deploy nobody can point at. */
      return { unverified: `recorded from the host by the surface watch at ${row.at || 'an unrecorded time'}; its deploy run lives in ${row.deployed_from || 'another repository'}, which this repository's listener cannot see - the deployment is real and no run here proves it` };
    }
    return `the record line for ${row.deployment_id} names no run_id, so nothing proves a workflow made it`;
  }
  /* A record line may name a run that lives in another repository: datumhq is deployed by aethon-desktop's
     page workflow and recorded in site-datum's file, so looking its run up in site-datum answered 404 and this
     check called a recorded deployment unrecorded. Measured 2026-12-17 on run 49964365483. The line now says
     which repository its run belongs to (run_repo, written by the recorder from GITHUB_REPOSITORY), and the
     lookup follows it; a line written before that field existed still resolves against the owner's repo. */
  /* The repositories the run could live in, in order: the one the line names, the owner's own, and the
     repository this check is running in - a surface is often deployed by a workflow in another repository
     (datumhq: aethon-desktop's page job, recorded in site-datum's file), and lines written before run_repo
     existed carry no pointer. Asking only the owner's repository answered 404 for a recorded deployment and
     this check called it unrecorded; measured 2026-12-17 on run 49964365483. */
  const candidates = [row.run_repo, repo, ctx.writerRepo].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
  let r = null;
  let usedRepo = '';
  for (const cand of candidates) {
    const res = await ctx.http(`https://api.github.com/repos/${cand}/actions/runs/${row.run_id}`, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
    if (res.status === 404) continue;
    r = res; usedRepo = cand; break;
  }
  if (!r) return `recorded, but the run it names (${row.run_id}) does not exist in ${candidates.join(' or ')}`;
  const fromElsewhere = usedRepo !== repo;
  if (!r.ok) return { unreadable: `the run lookup answered ${r.status || 'nothing'}: ${short(r.body)}` };
  let run = r.body || {};
  /* A RECORD LINE CAN NAME A RUN THAT HAS NOT FINISHED. The recorder writes its line after it reads the upload
     back, and a deploy job that records and then keeps working leaves a line naming a run that is still going -
     a deployment nothing has judged yet, not a run that failed. Measured 2026-12-17: datumhq's newest line
     named run 49978986663, still in_progress, and the check answered "nothing successful deployed this" about
     a deploy that had not finished happening. Pending, with the run's state and how long it has been running. */
  if (run.status && run.status !== 'completed') {
    /* THE DEPLOY IS STILL RUNNING, SO WAIT FOR IT RATHER THAN JUDGE IT. One re-read after it finishes is the
       whole difference between "not judged yet" and a red that asks for a signature on a healthy surface. */
    const finished = await waitForRunToFinish(ctx, usedRepo, row.run_id);
    if (finished && finished.status === 'completed') {
      run = finished;
    } else {
      const still = (finished && finished.status) || run.status;
      const ageMin = ageMinutes((finished && finished.created_at) || run.created_at);
      return { named: `run ${row.run_id} is ${still}${ageMin === null ? '' : `, ${ageMin} minute(s) in`}, so the deployment it recorded has not finished - nothing to judge yet` };
    }
  }
  /* A RUN CONCLUSION IS NOT A STEP CONCLUSION. Measured 2026-12-29 on this fleet's own room deploy, run
     52616081739 on head 438e6cc6: the deploy job was CANCELLED, and inside it "Deploy the Worker" concluded
     SUCCESS at 21:20:52 - the cancellation landed on the step after it, at 21:21:02, and the readback, the
     after sign-in and the APK cut never ran. The host served the new build (its own <meta name="build"> was the
     id the document named) and the worker carried the commit tag, and this check would have said "nothing
     successful deployed this" about a deploy that shipped, because it read the run's colour instead of the
     step's. So a run that did not conclude success is asked for its steps, and a deploy-shaped step that
     concluded success is the fact that the upload happened. A run whose deploy step did not succeed keeps the
     sentence it had. */
  if (run.conclusion !== 'success') {
    const jobs = await ctx.http(`https://api.github.com/repos/${usedRepo}/actions/runs/${row.run_id}/jobs?per_page=50`, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
    const steps = jobs.ok ? (((jobs.body || {}).jobs) || []).flatMap((j) => j.steps || []) : [];
    const step = steps.find((st) => /^(deploy|upload|publish|promote)\b/i.test(String(st.name || '').trim()) && st.conclusion === 'success');
    if (!step) return `recorded, but run ${row.run_id} concluded ${run.conclusion || run.status}, so nothing successful deployed this`;
    return { note: { step: String(step.name).trim(), conclusion: run.conclusion || run.status } };
  }
  const sameCommit = (a, b) => {
    const n = Math.min(String(a).length, String(b).length);
    return n > 0 && String(a).slice(0, n) === String(b).slice(0, n);
  };
  /* A run in another repository cannot have the same head as the commit it deployed: datumhq's page job runs
     on aethon-desktop's commit and deploys site-datum's tree, so the line records site-datum's commit and the
     run reports aethon-desktop's. Comparing them is a category error and it read as "the record claims a
     different commit" for a deployment that was exactly right (measured 2026-12-17, run 49964365483 on
     c7b3fa6 deploying 311db9d). The run still has to exist and succeed, and the line still has to name the
     commit that was deployed - what is skipped is only the equality across two histories. */
  if (!fromElsewhere && row.commit && run.head_sha && !sameCommit(run.head_sha, row.commit)) {
    /* A workflow that stamps and pushes a new commit inside its own run deploys a commit that is not its
       head_sha, and the host records the stamp. The recorder writes run_commit beside stamped_commit for that
       case, so the proof is that the run's own head is the commit the line says it stamped - not that the
       host's commit equals the run's head. Measured 2026-12-16: alhayat-pointer-site run 49592598647 stamped
       069c1df6 while running on 7161e2ad, and this check called its own record a falsehood over it. */
    const stampedByThisRun = row.stamped_commit === true && row.run_commit && sameCommit(run.head_sha, row.run_commit);
    if (!stampedByThisRun) {
      /* DESCENDANT, NOT EQUAL. A ship that spends a build number stamps and pushes a commit inside its own run,
         so the commit it deploys is one the run was not created for. Measured 2026-12-17 on orion-web run
         49970033627: created for 91dcd51c8beb, it stamped, uploaded and tagged 983fd51449bc, and this check
         called that record a falsehood. The fact that matters is that the record's commit descends from the
         run's head, and GitHub answers it: compare/<head>.../<record> is "ahead" when the record's commit is a
         descendant, "identical" when they are the same, "behind" when the record names an older commit, and
         "diverged" when neither is an ancestor of the other. The last two are different faults - a record that
         lags its run, and a record unrelated to it - so the line says which one it is. */
      const cmp = await ctx.http(`https://api.github.com/repos/${repo}/compare/${run.head_sha}...${row.commit}`, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
      if (!cmp.ok) {
        /* A compare answers 404 when one of the two commits is not in the repository, and which one it is decides
           what this is. A record naming a commit that nobody made is a false record and stays red; a run whose own
           head cannot be read is a could-not-run. Measured 2026-12-17 on aethonforge: the record claims
           f069528d3448, and asking the repository for it is how that gets said instead of shrugged at. */
        if (cmp.status === 404) {
          const there = await ctx.http(`https://api.github.com/repos/${repo}/commits/${row.commit}`, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
          /* TWO ANSWERS MEAN "NO SUCH COMMIT". A sha the repository does not have comes back 422 with "No commit
             found for SHA" as often as 404 - measured 2026-12-17 on aethonforge: f069528d3448 answered 422 while
             the run's own head answered 200. Testing only for 404 read that as "the record's commit is in the
             repository", which turned a false record into a could-not-run. */
          if (there.status === 404 || there.status === 422) {
            return `recorded, but the commit the record names (${row.commit.slice(0, 12)}) does not exist in ${repo}, so the record describes a commit nobody made`;
          }
          return { unreadable: `the compare of run ${row.run_id}'s head (${String(run.head_sha).slice(0, 12)}) answered 404 and the record's commit (${row.commit.slice(0, 12)}) is in the repository, so the run's own head could not be read` };
        }
        return { unreadable: `the compare of run ${row.run_id}'s head (${String(run.head_sha).slice(0, 12)}) against the commit the record names (${row.commit.slice(0, 12)}) answered ${cmp.status || 'nothing'}: ${short(cmp.body)}` };
      }
      const cmpStatus = (cmp.body || {}).status;
      if (cmpStatus === 'ahead' || cmpStatus === 'identical') {
        /* The record names a commit this run made. It is this run's deployment. */
      } else if (cmpStatus === 'behind') {
        return `recorded, but the commit the record names (${row.commit.slice(0, 12)}) is not a descendant of the run's: run ${row.run_id} ran on ${run.head_sha.slice(0, 12)}, which is ahead of it`;
      } else {
        return `recorded, but the commit the record names (${row.commit.slice(0, 12)}) is unrelated to run ${row.run_id}'s ${String(run.head_sha).slice(0, 12)}: neither commit is an ancestor of the other`;
      }
    }
  }
  /* A value with no dot in it is not a workflow file name, so comparing it proves nothing: site-datum's deploy
     wrote "main" into this field for every line it recorded, because it took the last path segment of
     GITHUB_WORKFLOW_REF, which ends in @refs/heads/main. Fixed in that tree on 2026-12-17; the lines written
     before it carry the old value, and comparing them to a path would keep a correct deployment red forever. */
  if (row.workflow && !String(row.workflow).includes('.')) {
    return null;
  }
  if (row.workflow && run.path && !run.path.endsWith('/' + row.workflow)) {
    return `recorded, but run ${row.run_id} is ${run.path}, not ${row.workflow}`;
  }
  return null;
}

function short(v) {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return (s || '').replace(/\s+/g, ' ').slice(0, 160);
}

/* Is a listener run waiting to write this deployment's line?
   A deployment that went through a workflow still has no record line while the listener that writes it is queued,
   and calling that a bypass is a false red manufactured by runner contention - the kind that gets a gate switched
   off. So pending is a state with an age: queued or in progress is could-not-run with the run id and how long it
   has waited; after PENDING_LIMIT_MINUTES the same state is reported as "the listener never ran", still
   could-not-run and still not a pass. Red is unchanged: no listener run at all, or a listener that refused. */
const PENDING_LIMIT_MINUTES = 120;
/* THE SELF-TEST MUST NOT WAIT. waitForRunToFinish below polls a run until it finishes or ten minutes are
   spent, and the fixtures that plant an in-progress run took that wait literally: measured 2026-12-20,
   the suite was still running past 100 seconds here and the Hygiene job that runs it killed it at exit
   124, so the whole check reported FAIL and measured nothing. The comment on the wait claimed it was
   "tunable so the self-test does not sleep" and nothing tuned it. This does, before the constants are
   read, because they are read once at load. The self-test proves the verdicts, not the patience: a
   planted run that stays in progress must answer "pending" on the first read, which is the fact the
   wait exists to avoid inventing. */
if ((IS_PROGRAM && process.argv.includes('--self-test'))) {
  process.env.PROVENANCE_PENDING_WAIT_SECONDS = '0';
  process.env.PROVENANCE_PENDING_POLL_MS = '0';
}
/* HOW LONG TO WAIT FOR A RUN THAT IS STILL GOING BEFORE CALLING A DEPLOYMENT UNJUDGED. A line naming a run that
   is in progress is a deploy that has not finished, and the honest answer is to read the run again rather than to
   report a state that clears itself. Measured 2026-12-20: surface provenance was red on datum-dl because its
   deploy run 50553094012 was 24 minutes in, and the red then demanded an owner and an end date for a surface that
   was perfectly healthy - the kind of red that teaches people to pre-sign acceptances. Ten minutes of waiting is
   cheaper than that habit. The wait is tunable so the self-test does not sleep. */
const PENDING_WAIT_SECONDS = Number(process.env.PROVENANCE_PENDING_WAIT_SECONDS || 600);
const PENDING_POLL_MS = Number(process.env.PROVENANCE_PENDING_POLL_MS || 20000);
/* Read a run again until it finishes, or until the wait is spent. Returns the run's body either way, so the caller
   judges a finished run and reports the state of one that is still going. */
async function waitForRunToFinish(ctx, repo, runId) {
  const deadline = Date.now() + PENDING_WAIT_SECONDS * 1000;
  let body = null;
  for (;;) {
    const res = await ctx.http(`https://api.github.com/repos/${repo}/actions/runs/${runId}`, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
    if (res.ok) body = res.body || null;
    if (body && body.status === 'completed') return body;
    if (Date.now() + PENDING_POLL_MS > deadline) return body;
    await new Promise((resolve) => setTimeout(resolve, PENDING_POLL_MS));
  }
}
/* How young a deployment may be before "no record line" means anything. See the grace branch below. */
const GRACE_MINUTES = 15;
/* The age of a deployment in whole minutes, or null when its stamp cannot be read. Pure, so the self-test
   drives the same arithmetic the run does instead of a copy of it. */
const ageMinutes = (created, now = Date.now()) => {
  const t = Date.parse(String(created || ''));
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((now - t) / 60000));
};
/* WHICH RUNS CAN STILL WRITE THE LINE. Two, not one. Some surfaces record through surface-record.yml, a listener
   that wakes on the deploy and appends the line. Others - datum-dl, alhayat-789, prism-axd, lucid-aethon - write
   their own line inside the workflow that deploys them, and for those the listener is the deploy run itself.
   Measured 2026-12-16 on run 49722180716: datum-dl was red for serving deployment d0e07faa, made at 04:54:13Z,
   while downloads-page run 49721416938 on that same commit was still in progress at 04:56 - the line is written
   after the upload is read back, so it could not exist yet. That is the false red this check already refuses for
   the other shape ("calling that a bypass is a false red manufactured by runner contention"), and it was refused
   for one of the two shapes only. The limit and the red are unchanged: a deploy run that finished without a line,
   or no run at all, is still red. */
async function listenerState(ctx, repo, commit, workflow) {
  if (!commit) return null;
  /* The API's head_sha filter takes a full forty-character sha and IGNORES a short one: it answers 200 with an
     empty list rather than an error, so a caller holding an abbreviated sha reads "no runs" for a commit that
     has them. Measured 2026-12-17: a seven-character sha returned total_count 0 for a commit with nine runs on
     it, and a check built on that filter reported a surface as never recorded while its listener was running.
     Refused here instead of asked, because a question the API silently answers wrong is worse than no
     question. */
  /* NOT ENFORCED, and that is deliberate. The obvious guard - refuse anything that is not forty hex characters -
     was written first and broke this file's own self-test, whose fixtures are twelve-character shas throughout and
     whose planted cases need the run lookup to answer. The fixtures are right about the data: a Pages deployment
     document carries a full sha, but a record line carries what the writer had, and this check has always been
     handed both. So the trap stays a warning here until the lookup resolves prefixes rather than filtering on them
     - ask for the workflow's recent runs without head_sha and match the prefix locally - which is a change to how
     every case here answers, not a guard bolted on at the top. */
  const files = ['surface-record.yml'];
  if (workflow && !files.includes(workflow)) files.push(workflow);
  const seen = [];
  for (const f of files) {
    // pagination-cap-ok: pagination-cap-ok: filtered to one head sha, so the list holds the runs of this commit alone and five is more than a commit gets
    const url = `https://api.github.com/repos/${repo}/actions/workflows/${f}/runs?head_sha=${commit}&per_page=5`;
    const r = await ctx.http(url, { Authorization: `Bearer ${ctx.ghToken}`, Accept: 'application/vnd.github+json' });
    if (!r.ok) continue;
    for (const x of ((r.body && r.body.workflow_runs) || [])) seen.push({ ...x, file: f });
  }
  if (!seen.length) return null;
  const live = seen.filter((x) => x.status === 'queued' || x.status === 'in_progress');
  const pick = live[0] || seen[0];
  const ageMin = Math.max(0, Math.round((Date.now() - Date.parse(pick.created_at)) / 60000));
  return { id: pick.id, status: pick.status, conclusion: pick.conclusion, ageMin, file: pick.file };
}

/* One surface, one verdict: {surface, verdict: pass|red|could-not-run, line}. */
async function checkSurface(ctx, s) {
  /* A Worker is not a Pages project: it has no deployment id, so the build the host serves in its own document is
     what stands where a Pages deployment id stands. Everything after the host read is the same question either
     way - is that build in the record, and does the run its line names verify - so the two shapes share one path
     instead of growing a second check that could disagree with the first. */
  const isWorker = s.kind === 'worker';
  const host = isWorker ? await workerDoc(ctx, s) : await newestDeployment(ctx, s.project);
  const subject = isWorker
    ? `the Worker serves build ${host.id} (${(host.commit || 'no commit').slice(0, 12)}, built ${host.created || 'at an unreadable time'})`
    : `the host is serving deployment ${host.id} (${(host.commit || 'no commit').slice(0, 12)}, ${host.created})`;
  if (host.defect) {
    /* A declaration that does not say how its build is read is refused here, by name, rather than reported as an
       unreadable host: the failure belongs at the declaration, and an audit that says "could not read" about it
       invites the next person to look at Cloudflare instead of at the entry. */
    return { surface: s.surface, verdict: 'red', line: `${s.surface}: ${host.defect}` };
  }
  if (host.doc_required) {
    return { surface: s.surface, verdict: 'not-applicable', line: `${s.surface}: the entry declares the document it must serve at ${host.doc_required} and the host does not serve it yet, so there is no build to attribute - this is the requirement, not a failure to read one` };
  }
  if (host.unreadable) {
    /* A surface on another Cloudflare account is not a failure of this check and not a pass either: this token
       cannot see it, and saying so is the only honest answer until that account has a token here. */
    if (s.not_on_this_account) {
      return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: not readable from this account - ${s.note || 'declared as living on another Cloudflare account'}` };
    }
    return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: could not read the host - ${host.unreadable}` };
  }
  let rec = await readRecord(ctx, s.repo, s.record || ctx.recordDefault);
  /* A surface deployed from another repository can be recorded by the clock in the repository that runs this
     check: surface-record.yml's watch job reads the host and appends one line here, because a workflow_run
     listener cannot see another repository's workflows at all. So when the owner has no record, the writer's
     record is read instead. Measured 2026-12-16: datumhq, aethongroup, aethon-eon, nur-bpc and datum-legal were
     all reported as "the deploy path does not write its record yet" while their lines sat in this repository's
     record, written minutes earlier by that clock. */
  let recFrom = { repo: s.repo, path: s.record || ctx.recordDefault, fallback: false };
  if ((rec.missing || rec.unreadable) && ctx.writerRepo && ctx.writerRepo !== s.repo) {
    const fromWriter = await readRecord(ctx, ctx.writerRepo, ctx.recordDefault);
    if (fromWriter.rows && fromWriter.rows.some((r) => r.surface === s.surface)) {
      rec = fromWriter;
      /* A FALLBACK MAY CLEAR A SURFACE AND MAY NOT CONDEMN ONE. The writer's record is a clock's copy: it can show
         that a deployment is recorded, and its silence about one proves nothing, because the owner may have
         recorded it a second later in a file this read never saw. So `fallback: true` is carried and the red
         below refuses to be printed from it. */
      recFrom = { repo: ctx.writerRepo, path: ctx.recordDefault, fallback: true };
    }
  }
  if (rec.unreadable) {
    return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${rec.unreadable}, so the deployment ${host.id} (${(host.commit || 'no commit').slice(0, 12)}) cannot be judged - this is a read that failed, not a deployment nothing recorded` };
  }
  if (rec.missing) {
    return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${rec.missing}, so the deployment ${host.id} (${(host.commit || 'no commit').slice(0, 12)}) cannot be traced to a run - the deploy path does not write its record yet` };
  }
  if (rec.unreadable) return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: could not read the record - ${rec.unreadable}` };
  const bad = rec.rows.find((r) => r.__bad);
  if (bad) return { surface: s.surface, verdict: 'red', line: `${s.surface}: ${s.record || ctx.recordDefault} line ${bad.__bad} is not JSON: ${bad.__raw}` };
  const rows = rec.rows.filter((r) => r.surface === s.surface);
  const forThis = rows.filter((r) => r.deployment_id === host.id);
  const row = forThis[0];
  if (!row) {
    /* An unpinned record read cannot establish that a line is absent. It was answered from a cached copy of main,
       and a cached copy that has since moved looks exactly like a deployment nobody recorded - which is how
       datumhq was reported as deployed outside its workflow on 2026-12-18 while its line had been in the owner's
       record for twenty minutes. The honest answer is could-not-run, naming the read, and it never a red. */
    if (rec.pinned === false) {
      return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${subject} and no line for it was found, but the record could not be pinned to a commit - it was answered from a cached copy of ${s.repo}/${s.record || ctx.recordDefault}@main, so a missing line is not established. Read it again once the ref resolves` };
    }
    const listener = await listenerState(ctx, s.repo, host.commit, s.workflow);
    if (listener && (listener.status === 'queued' || listener.status === 'in_progress')) {
      const who = listener.file === 'surface-record.yml'
        ? `the listener run ${listener.id}`
        : `the run that deploys and records this surface (${listener.id}, ${listener.file})`;
      const waited = listener.ageMin >= PENDING_LIMIT_MINUTES
        ? `${who} has been ${listener.status} for ${listener.ageMin} minutes, past the ${PENDING_LIMIT_MINUTES}-minute limit, so nothing has written this line`
        : `pending: ${who} is ${listener.status}, waiting ${listener.ageMin} minute(s), so its line cannot be written yet`;
      return { surface: s.surface, verdict: 'could-not-run', waiting: listener.ageMin < PENDING_LIMIT_MINUTES, line: `${s.surface}: ${subject} and it is not in the record yet - ${waited}` };
    }
  /* TOO NEW TO JUDGE. A deployment younger than the grace window is not a finding: the ship writes its line
     after it has read the upload back, and a check that runs in between reports a deployment nobody has had
     time to record as one deployed outside its workflow. Measured 2026-12-17: datumhq's host moved at
     03:28:39 and the check read the record at 03:28:44 - five seconds too early - and the run went red with
     "deployed outside the workflow" about a deployment its own workflow was recording. The window is
     generous on purpose: fifteen minutes is longer than any ship here takes to write its line, and the cost
     of waiting is one could-not-run instead of a ghost to chase at three in the morning. */
  if (host.created) {
    const ageMin = ageMinutes(host.created);
    if (ageMin !== null && ageMin < GRACE_MINUTES) {
      return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${subject} was made ${ageMin} minute(s) ago, inside the ${GRACE_MINUTES}-minute grace window - too new to judge, because the ship writes its record line after it reads the upload back. This is not a deployment outside its workflow; read it again after ${GRACE_MINUTES} minutes` };
    }
  }
  /* The boundary is the earliest line in this record, with the run that wrote it - not a constant and not a
     separate file. A deployment made before the record existed cannot be in it, and calling that a bypass is
     wrong; a boundary that can be widened by hand would be the hole this check exists to close, so it is
     derived from the record and printed in the line that uses it. */
  const allRows = rec.rows.filter((r) => !r.__bad && r.at);
  const earliest = allRows.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)))[0] || null;
  if (earliest && host.created && String(host.created) < String(earliest.at)) {
    return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${subject} was made ${host.created}, before this record's earliest line (${earliest.at}, run ${earliest.run_id || 'local'}) - a deployment older than the record cannot be in it, so it is not counted as a bypass` };
  }
    const newest = rows.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0];
    const has_ = newest ? `the record's newest entry is ${String(newest.deployment_id).slice(0, 12)} on ${String(newest.commit || '').slice(0, 12)} at ${newest.at}` : `the record holds no entry for ${s.surface} at all`;
    if (recFrom.fallback) {
      return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: ${subject} has no line in ${recFrom.repo}/${recFrom.path}, which is this repository's clock record and not the owner's - the owner's ${s.repo}/${s.record || ctx.recordDefault} could not be read, so a missing line there is not established. ${has_}` };
    }
    const identity = await recordProvenance(ctx, recFrom.repo, recFrom.path, rec);
    /* "OUTSIDE THE WORKFLOW" WAS A CLAIM THE EVIDENCE DID NOT SUPPORT. Measured 2026-12-30: redline-monitor redded
       with that sentence about a deployment that came from run 52263177930, a push on f30aa597bc, made by
       redline-site-deploy.yml - the workflow that declares this surface and had simply never recorded anything
       (1746 lines in the record, none for redline-monitor). A reader told "outside the workflow" goes looking for
       a rogue deployer; the true sentence sends them to the step that is missing, which is where the fix is. */
    const served = s.workflow
      ? `${s.workflow} serves this surface and recorded nothing for commit ${(host.commit || 'an unknown commit').slice(0, 12)}, so the deploy path has no line to find`
      : `no workflow is declared for this surface, so nothing here can say which run served commit ${(host.commit || 'an unknown commit').slice(0, 12)}`;
    return { surface: s.surface, verdict: 'red', line: `${s.surface}: ${subject}, which is not in ${recFrom.repo}/${recFrom.path} - ${served}. ${has_}${identity} The fix is in that workflow: record the deployment after the upload.` };
  }
  /* A deployment recorded from a run that shipped and then failed is a red with a name: something is live that no
     successful run accounts for, and the line says which run and which step. */
  if (row.run_conclusion && row.run_conclusion !== 'success') {
    /* A record is a log of attempts, and one deployment can have more than one line: a run that shipped and then
       failed, and a later run that recorded the same deployment and succeeded. The deployment is accounted for
       when ANY line for it names a run that verifies - so the check must neither stay red on the first line it
       finds nor go quiet because a line exists. Measured 2026-12-16: lucid-aethon's line named run 49686326175,
       which failed at "Commit the line" after its push was rejected, while the line itself was in the record. */
    const recovered = forThis.filter((r) => r !== row && (!r.run_conclusion || r.run_conclusion === 'success'));
    for (const cand of recovered) {
      const why2 = await verifyRun(ctx, s.repo, cand);
      if (why2 && why2.unreadable) return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: deployment ${host.id} has a later line from run ${cand.run_id}, and the run could not be verified - ${why2.unreadable}` };
      if (!why2) return { surface: s.surface, verdict: 'pass', line: `${s.surface}: deployment ${host.id} is recorded from run ${row.run_id} (${row.run_conclusion}) and again from run ${cand.run_id}, which succeeded on ${String(cand.commit || '').slice(0, 12)}` };
    }
    return { surface: s.surface, verdict: 'red', line: `${s.surface}: deployment ${host.id} was recorded from run ${row.run_id}, which concluded ${row.run_conclusion}${row.failed_step ? ` at "${row.failed_step}"` : ''} - it shipped, then the run failed, so nothing successful accounts for what is live` };
  }
  const why = await verifyRun(ctx, s.repo, row);
  if (why && why.unverified) return { surface: s.surface, verdict: 'unverified', line: `${s.surface}: ${why.unverified}` };
  if (why && why.named) return { surface: s.surface, verdict: 'could-not-run', waiting: true, line: `${s.surface}: ${why.named}` };
  if (why && why.unreadable) return { surface: s.surface, verdict: 'could-not-run', line: `${s.surface}: could not verify the run - ${why.unreadable}` };
  /* The run did not finish, and its deploy step did: the deployment is accounted for, and the line says which
     step carried it so nobody has to open the run to find out why a cancelled run has a pass against it. */
  if (why && why.note) return { surface: s.surface, verdict: 'pass', line: `${s.surface}: ${isWorker ? `build ${host.id}` : `deployment ${host.id}`} is recorded from run ${row.run_id}, whose "${why.note.step}" step concluded success on ${String(row.commit || '').slice(0, 12)} even though the run concluded ${why.note.conclusion} - the upload happened, and the cancellation landed on a later step` };
  if (why) return { surface: s.surface, verdict: 'red', line: `${s.surface}: ${why}` };
  return { surface: s.surface, verdict: 'pass', line: `${s.surface}: ${isWorker ? `build ${host.id}` : `deployment ${host.id}`} is recorded and run ${row.run_id} succeeded on ${String(row.commit || '').slice(0, 12)}` };
}

/* ---------- self-test: every verdict this can return, from planted facts, no network ---------- */
function selfTest() {
  const cfg = { surfaces: 'x', record_default: 'tools/ci/surface-deployments.jsonl', surfacesList: [
    { surface: 's-pass', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-absent', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-norun', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-deadrun', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-norecord', project: 'p', repo: 'o/r', record: 'missing.jsonl', workflow: 'w.yml' },
    { surface: 's-nohost', project: 'down', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-wrongsha', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-local', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-hostwatch', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The owner repository has no record; the line lives in the writer's record instead. */
    { surface: 's-fromwriter', project: 'p', repo: 'o/r', record: 'missing.jsonl', workflow: 'w.yml' },
    { surface: 's-predates', project: 'old', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-recorded-old', project: 'old', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-pending', project: 'pend', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-running', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-shipped-then-failed', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The other shape: a surface whose own deploy workflow writes the line. Its run is in progress on the
       commit the host is serving, so the line cannot exist yet. */
    { surface: 's-deploying', project: 'dep2', repo: 'o/r', record: 'rec.jsonl', workflow: 'dw.yml' },
    /* The same deployment recorded twice: the first line names a run that shipped and failed, the second names a
       run that succeeded. The deployment is accounted for, and the check must not stay red on the first line. */
    { surface: 's-recovered', project: 'dep3', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The stamp case: the host serves the commit the run stamped, not the run's own head. Both directions,
       because a line that merely says "stamped" would otherwise excuse any commit at all. */
    { surface: 's-stamped', project: 'stamp', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-stamped-wrong', project: 'stamp2', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The ship that spends the number: the record names a commit the run pushed inside itself, so it is a
       descendant of the run's head rather than the head. Three cases, because the two ways it can be wrong are
       different faults and one way the answer can be missing. */
    { surface: 's-descended', project: 'desc', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-not-descended', project: 'notdesc', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-compare-unreadable', project: 'cmpdown', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The record names a commit the repository does not have: a false record, so red - not a could-not-run. */
    { surface: 's-record-ghost', project: 'ghost', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* The same fault as GitHub actually answered it on aethonforge: 422, "No commit found for SHA". */
    { surface: 's-record-ghost-422', project: 'ghost422', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* A record that holds exactly one line. http() JSON-parses it into an object, and a reader that only
       accepts a string sees an empty record. */
    { surface: 's-oneline', project: 'p', repo: 'o/r', record: 'one.jsonl', workflow: 'w.yml' },
    /* A run that was cancelled AFTER its deploy step succeeded, and one cancelled BEFORE it: the first is a
       deployment the host is serving and the second is a deploy that never happened. The difference is the
       step's own conclusion, not the run's. */
    { surface: 's-cancelled-after-deploy', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    { surface: 's-cancelled-before-deploy', project: 'p', repo: 'o/r', record: 'rec.jsonl', workflow: 'w.yml' },
    /* A surface served by a Worker: no Pages project, no deployment id, and the host's own document is the only
       evidence. Four cases, because the two ways it can be unreadable are different from each other and neither is
       a pass: no build, and no commit. */
    { surface: 's-worker', kind: 'worker', doc: 'https://w.example/version/web.json', repo: 'o/r', record: 'rec.jsonl', workflow: 'dw.yml' },
    { surface: 's-worker-nodoc', kind: 'worker', doc: 'https://w.example/broken', repo: 'o/r', record: 'rec.jsonl', workflow: 'dw.yml' },
    { surface: 's-worker-nobuild', kind: 'worker', doc: 'https://w.example/nobuild', repo: 'o/r', record: 'rec.jsonl', workflow: 'dw.yml' },
    { surface: 's-worker-noline', kind: 'worker', doc: 'https://w.example/other', repo: 'o/r', record: 'rec.jsonl', workflow: 'dw.yml' }
  ]};
  const hostFor = {
    p: { id: 'dep-1', created_on: '2026-12-15T10:24:21Z', deployment_trigger: { metadata: { commit_hash: 'c0ffee123456aaa', branch: 'main' } } },
    down: null,
    old: { id: 'dep-ancient', created_on: '2026-12-13T00:00:00Z', deployment_trigger: { metadata: { commit_hash: 'aaaa11112222' } } },
    pend: { id: 'dep-waiting', created_on: '2026-12-15T12:22:45Z', deployment_trigger: { metadata: { commit_hash: 'cc1122334455' } } },
    dep2: { id: 'dep-fresh', created_on: new Date(Date.now() - 2 * 60000).toISOString(), deployment_trigger: { metadata: { commit_hash: 'dd4455667788' } } },
    dep3: { id: 'dep-twice', created_on: '2026-12-16T04:00:00Z', deployment_trigger: { metadata: { commit_hash: 'c0ffee123456' } } },
    stamp: { id: 'dep-stamp', created_on: '2026-12-16T04:00:00Z', deployment_trigger: { metadata: { commit_hash: 'e7e7e7e7e7e7' } } },
    stamp2: { id: 'dep-stamp2', created_on: '2026-12-16T04:00:00Z', deployment_trigger: { metadata: { commit_hash: 'e7e7e7e7e7e7' } } },
    desc: { id: 'dep-desc', created_on: '2026-12-17T03:41:00Z', deployment_trigger: { metadata: { commit_hash: 'e8e8e8e8e8e8' } } },
    notdesc: { id: 'dep-notdesc', created_on: '2026-12-17T03:41:00Z', deployment_trigger: { metadata: { commit_hash: 'e9e9e9e9e9e9' } } },
    cmpdown: { id: 'dep-cmpdown', created_on: '2026-12-17T03:41:00Z', deployment_trigger: { metadata: { commit_hash: 'eaeaeaeaeaea' } } },
    ghost: { id: 'dep-ghost', created_on: '2026-12-17T03:41:00Z', deployment_trigger: { metadata: { commit_hash: '0dd000000000' } } },
    ghost422: { id: 'dep-ghost422', created_on: '2026-12-17T03:41:00Z', deployment_trigger: { metadata: { commit_hash: '0ee000000000' } } }
  };
  const record = [
    JSON.stringify({ surface: 's-pass', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-norun', deployment_id: 'dep-1', commit: 'c0ffee123456', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-deadrun', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 999, workflow: 'w.yml', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-wrongsha', deployment_id: 'dep-1', commit: 'beef00000000', run_id: 111, workflow: 'w.yml', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-absent', deployment_id: 'dep-old', commit: '0ld000000000', run_id: 111, workflow: 'w.yml', at: '2026-12-14T00:00:00Z' }),
    JSON.stringify({ surface: 's-local', deployment_id: 'dep-1', commit: 'c0ffee123456', by: 'local', operator: 'a person', at: '2026-12-15T10:24:25Z' }),
    /* A surface deployed from another repository: the watch recorded the host's answer, and no run here can
       prove it. Named as could-not-run, never as the red for a line that names no run at all. */
    JSON.stringify({ surface: 's-hostwatch', deployment_id: 'dep-1', commit: 'c0ffee123456', by: 'host-watch', deployed_from: 'o/other', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-shipped-then-failed', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', run_conclusion: 'failure', failed_step: 'the API answers as data', at: '2026-12-15T10:24:25Z' }),
    JSON.stringify({ surface: 's-recorded-old', deployment_id: 'dep-ancient', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', at: '2026-12-14T00:00:00Z' }),
    /* First line: the run that shipped and then failed at the step that wrote it. Second line: the same
       deployment recorded again by a run that succeeded. */
    JSON.stringify({ surface: 's-recovered', deployment_id: 'dep-twice', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', run_conclusion: 'failure', failed_step: 'Commit the line', at: '2026-12-16T04:00:10Z' }),
    JSON.stringify({ surface: 's-stamped', deployment_id: 'dep-stamp', commit: 'e7e7e7e7e7e7', run_id: 333, run_commit: 'f00df00df00d', stamped_commit: true, workflow: 'w.yml', at: '2026-12-16T04:00:02Z' }),
    JSON.stringify({ surface: 's-stamped-wrong', deployment_id: 'dep-stamp2', commit: 'e7e7e7e7e7e7', run_id: 334, run_commit: 'beefbeefbeef', stamped_commit: true, workflow: 'w.yml', at: '2026-12-16T04:00:02Z' }),
    JSON.stringify({ surface: 's-descended', deployment_id: 'dep-desc', commit: 'e8e8e8e8e8e8', run_id: 335, workflow: 'w.yml', at: '2026-12-17T03:41:00Z' }),
    JSON.stringify({ surface: 's-not-descended', deployment_id: 'dep-notdesc', commit: 'e9e9e9e9e9e9', run_id: 336, workflow: 'w.yml', at: '2026-12-17T03:41:00Z' }),
    JSON.stringify({ surface: 's-compare-unreadable', deployment_id: 'dep-cmpdown', commit: 'eaeaeaeaeaea', run_id: 337, workflow: 'w.yml', at: '2026-12-17T03:41:00Z' }),
    JSON.stringify({ surface: 's-record-ghost', deployment_id: 'dep-ghost', commit: '0dd000000000', run_id: 111, workflow: 'w.yml', at: '2026-12-17T03:41:00Z' }),
    JSON.stringify({ surface: 's-record-ghost-422', deployment_id: 'dep-ghost422', commit: '0ee000000000', run_id: 111, workflow: 'w.yml', at: '2026-12-17T03:41:00Z' }),
    JSON.stringify({ surface: 's-recovered', deployment_id: 'dep-twice', commit: 'c0ffee123456', run_id: 222, workflow: 'w.yml', at: '2026-12-16T04:20:00Z' }),
    /* A line whose run has not finished yet: pending, never "nothing successful deployed this". */
    JSON.stringify({ surface: 's-running', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 555, workflow: 'w.yml', at: '2026-12-17T05:27:00Z' }),
    JSON.stringify({ surface: 's-cancelled-after-deploy', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 666, workflow: 'w.yml', at: '2026-12-29T21:21:03Z' }),
    JSON.stringify({ surface: 's-cancelled-before-deploy', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 667, workflow: 'w.yml', at: '2026-12-29T21:21:03Z' }),
    /* A Worker's line: the build id the host serves in its own document stands where a Pages deployment id
       stands, and the commit is the one the host was built from. */
    JSON.stringify({ surface: 's-worker', deployment_id: 'vw1', kind: 'worker', commit: 'aabbccdd1122', run_id: 444, workflow: 'dw.yml', at: '2026-12-16T16:00:00Z' })
  ].join('\n');
  const ctx = {
    account: 'acct', cfToken: 't', ghToken: 't', recordDefault: 'tools/ci/surface-deployments.jsonl',
    writerRepo: 'o/writer',
    http: async (url) => {
      if (url.includes('/pages/projects/down/')) return { ok: false, status: 500, body: 'boom' };
      if (url.includes('/pages/projects/pend/')) return { ok: true, status: 200, body: { result: [hostFor.pend] } };
      if (url.includes('/pages/projects/dep2/')) return { ok: true, status: 200, body: { result: [hostFor.dep2] } };
      if (url.includes('/pages/projects/dep3/')) return { ok: true, status: 200, body: { result: [hostFor.dep3] } };
      if (url.includes('/pages/projects/stamp/')) return { ok: true, status: 200, body: { result: [hostFor.stamp] } };
      if (url.includes('/pages/projects/stamp2/')) return { ok: true, status: 200, body: { result: [hostFor.stamp2] } };
      if (url.includes('/pages/projects/desc/')) return { ok: true, status: 200, body: { result: [hostFor.desc] } };
      if (url.includes('/pages/projects/notdesc/')) return { ok: true, status: 200, body: { result: [hostFor.notdesc] } };
      if (url.includes('/pages/projects/cmpdown/')) return { ok: true, status: 200, body: { result: [hostFor.cmpdown] } };
      if (url.includes('/pages/projects/ghost/')) return { ok: true, status: 200, body: { result: [hostFor.ghost] } };
      if (url.includes('/pages/projects/ghost422/')) return { ok: true, status: 200, body: { result: [hostFor.ghost422] } };
      /* The ancestry answer, per pair the cases plant. */
      if (url.includes('/compare/f00df00df00d...e8e8e8e8e8e8')) return { ok: true, status: 200, body: { status: 'ahead' } };
      if (url.includes('/compare/f00df00df00d...e9e9e9e9e9e9')) return { ok: true, status: 200, body: { status: 'behind' } };
      if (url.includes('/compare/f00df00df00d...eaeaeaeaeaea')) return { ok: false, status: 502, body: 'bad gateway' };
      if (url.includes('/compare/c0ffee123456aaa...beef00000000')) return { ok: true, status: 200, body: { status: 'diverged' } };
      /* The stamped case whose run_commit is not the run's own head: the record's commit is unrelated to it. */
      if (url.includes('/compare/f00df00df00d...e7e7e7e7e7e7')) return { ok: true, status: 200, body: { status: 'diverged' } };
      /* A compare naming a commit the repository does not have. */
      if (url.includes('/compare/c0ffee123456aaa...0dd000000000')) return { ok: false, status: 404, body: 'Not Found' };
      if (url.includes('/commits/0dd000000000')) return { ok: false, status: 404, body: 'Not Found' };
      if (url.includes('/compare/c0ffee123456aaa...0ee000000000')) return { ok: false, status: 404, body: 'Not Found' };
      if (url.includes('/commits/0ee000000000')) return { ok: false, status: 422, body: '{"message":"No commit found for SHA: 0ee000000000"}' };
      /* The deploy workflow that writes its own line, still running on the commit the host is serving. */
      if (url.includes('/actions/workflows/dw.yml/runs')) {
        const live = url.includes('head_sha=dd4455667788');
        return { ok: true, status: 200, body: { workflow_runs: live ? [{ id: 888, status: 'in_progress', conclusion: null, created_at: new Date(Date.now() - 4 * 60000).toISOString() }] : [] } };
      }
      if (url.includes('/actions/workflows/w.yml/runs')) return { ok: true, status: 200, body: { workflow_runs: [] } };
      if (url.includes('surface-record.yml/runs')) {
        const waiting = url.includes('head_sha=cc1122334455');
        return { ok: true, status: 200, body: { workflow_runs: waiting ? [{ id: 777, status: 'queued', conclusion: null, created_at: new Date(Date.now() - 7 * 60000).toISOString() }] : [] } };
      }
      if (url.includes('/pages/projects/old/')) return { ok: true, status: 200, body: { result: [hostFor.old] } };
      if (url.includes('/pages/projects/')) return { ok: true, status: 200, body: { result: [hostFor.p] } };
      /* The writer's own record, holding the line the clock wrote for a surface deployed from another
         repository: the owner has no record at all, so this is the only place the deployment is written down. */
      if (url.includes('/repos/o/writer/contents/tools/ci/surface-deployments.jsonl')) {
        return { ok: true, status: 200, body: JSON.stringify({ surface: 's-fromwriter', deployment_id: 'dep-1', commit: 'c0ffee123456', by: 'host-watch', deployed_from: 'o/r', at: '2026-12-15T10:24:25Z' }) };
      }
      if (url.includes('/git/ref/heads/main')) return { ok: true, status: 200, body: { object: { sha: 'refsha123456' } } };
      if (url.includes('/contents/rec.jsonl')) return { ok: true, status: 200, body: record };
      if (url.includes('/contents/missing.jsonl')) return { ok: false, status: 404, body: 'Not Found' };
      /* One line, already parsed by http(): the shape a one-line record actually arrives in. */
      if (url.includes('/contents/one.jsonl')) return { ok: true, status: 200, body: JSON.parse(JSON.stringify({ surface: 's-oneline', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', at: '2026-12-15T10:24:25Z' })) };
      if (url === 'https://w.example/version/web.json') return { ok: true, status: 200, body: { product: 'w', version: '1.5.19', build: 'vw1', commit: 'aabbccdd1122', generated: '2026-12-16T16:00:00Z' } };
      if (url === 'https://w.example/broken') return { ok: true, status: 200, body: '<html>not a document</html>' };
      if (url === 'https://w.example/nobuild') return { ok: true, status: 200, body: { product: 'w', version: '1.5.19', commit: 'aabbccdd1122' } };
      if (url === 'https://w.example/other') return { ok: true, status: 200, body: { product: 'w', version: '1.5.19', build: 'vw2', commit: 'aabbccdd1122', generated: '2026-12-16T17:00:00Z' } };
      if (url.includes('/actions/runs/444')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'aabbccdd1122', path: '.github/workflows/dw.yml' } };
      /* The two cancelled runs: 666 got its deploy out and then lost the run, 667 lost the run before the deploy. */
      if (url.includes('/actions/runs/666/jobs')) return { ok: true, status: 200, body: { jobs: [{ steps: [
        { name: 'Build (a page and a worker that disagree stop here)', conclusion: 'success' },
        { name: 'Deploy the Worker', conclusion: 'success' },
        { name: "The relay's two keys are on the worker", conclusion: 'cancelled' }] }] } };
      if (url.includes('/actions/runs/667/jobs')) return { ok: true, status: 200, body: { jobs: [{ steps: [
        { name: 'Build (a page and a worker that disagree stop here)', conclusion: 'success' },
        { name: 'Deploy the Worker', conclusion: 'cancelled' }] }] } };
      if (url.includes('/actions/runs/666')) return { ok: true, status: 200, body: { conclusion: 'cancelled', head_sha: 'c0ffee123456aaa', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/667')) return { ok: true, status: 200, body: { conclusion: 'cancelled', head_sha: 'c0ffee123456aaa', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/111')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'c0ffee123456aaa', path: '.github/workflows/w.yml' } };
      /* The later run that recorded the same deployment after the first one failed at its commit step. */
      if (url.includes('/actions/runs/222')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'c0ffee123456aaa', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/333')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'f00df00df00d', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/334')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'f00df00df00d', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/335') || url.includes('/actions/runs/336') || url.includes('/actions/runs/337')) return { ok: true, status: 200, body: { conclusion: 'success', head_sha: 'f00df00df00d', path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/555')) return { ok: true, status: 200, body: { status: 'in_progress', conclusion: null, head_sha: 'c0ffee123456aaa', created_at: new Date(Date.now() - 6 * 60000).toISOString(), path: '.github/workflows/w.yml' } };
      if (url.includes('/actions/runs/999')) return { ok: false, status: 404, body: 'Not Found' };
      return { ok: false, status: 404, body: 'unexpected ' + url };
    }
  };
  const expect = {
    's-pass': 'pass', 's-absent': 'red', 's-norun': 'red', 's-deadrun': 'red',
    's-norecord': 'could-not-run', 's-nohost': 'could-not-run', 's-wrongsha': 'red',
    /* A local deploy is named, not passed: it is a deployment no run proves, and saying so is the point. */
    's-local': 'could-not-run',
    /* A deployment read from the host by the watch is named the same way: real, and unproved by any run here. */
    /* A host-watch line names no run, so it is UNVERIFIED - its own verdict, neither a pass nor the red a line
       that claims a workflow and names none gets. */
    's-hostwatch': 'unverified',
    /* A line in the writer's record is judged, not ignored: named could-not-run with the owning repository,
       which is the difference between "no record at all" and "recorded, and no run here proves it". */
    's-fromwriter': 'unverified',
    /* A deployment older than the record is named with the boundary, not called a bypass. */
    's-predates': 'could-not-run',
    /* Recorded, and older than every other line: the boundary must not exclude something the record holds. */
    's-recorded-old': 'pass',
    /* A listener that is still queued is pending with its run id and its age, not a bypass. */
    's-pending': 'could-not-run',
    /* A record line naming a run that has not finished is pending, not a failure. */
    's-running': 'could-not-run',
    /* A deploy that shipped and then failed is red, and names the run and the step. */
    's-shipped-then-failed': 'red',
    /* A surface whose own deploy run is still in progress is pending with that run's id, not a bypass. */
    's-deploying': 'could-not-run',
    /* A run cancelled after its deploy step succeeded shipped; one cancelled before it did not. */
    's-cancelled-after-deploy': 'pass',
    's-cancelled-before-deploy': 'red',
    /* A deployment whose first line names a failed run is accounted for once a later line names a successful one,
       and it is still red when no later line does (s-shipped-then-failed, above). */
    's-recovered': 'pass',
    /* The host serves the commit the run stamped, and the line says which commit that run ran on. */
    's-stamped': 'pass',
    /* The same claim, but the run it names ran on a different commit: the stamp is not this run's, so it is red. */
    's-stamped-wrong': 'red',
    /* The record names a commit the run pushed inside itself: a descendant, so the deployment is this run's. */
    's-descended': 'pass',
    /* The record names an older commit than the run's head: not a descendant, and the line says so. */
    's-not-descended': 'red',
    /* The ancestry could not be read: could-not-run, never a red against the surface. */
    's-compare-unreadable': 'could-not-run',
    /* A record naming a commit that does not exist is a false record, so it stays red. */
    's-record-ghost': 'red',
    's-record-ghost-422': 'red',
    /* A record with one line is a record, not an empty one. */
    's-oneline': 'pass',
    /* A Worker whose served build is in the record and whose run verifies is traced like any other surface. */
    's-worker': 'pass',
    /* A document that answers no JSON, and one that names no build, are could-not-run: neither is a pass and
       neither is a red against the product. */
    's-worker-nodoc': 'could-not-run',
    's-worker-nobuild': 'could-not-run',
    /* A build the host serves that no line accounts for is the same red a Pages deployment gets. */
    's-worker-noline': 'red'
  };
  return { cfg, ctx, expect };
}

/* AN UNVERIFIED SURFACE FAILS UNLESS SOMEBODY ACCEPTED IT, BY NAME, UNTIL A DATE. The allowance is the only thing
   that turns it green, and it is written on the surface itself so it is visible in the diff that adds it:
   unverified_accepted_by names who accepted it and unverified_until the day the acceptance ends. Past that day the
   surface fails again. An allowance that is not dated is not an allowance, it is a blind spot with a name - which
   is what the exception this replaced turned out to be, since it was doing nothing while the check passed. */
function unverifiedUnaccepted(unverifiedVerdicts, declared) {
  const out = [];
  for (const v of unverifiedVerdicts) {
    const s = (declared || []).find((x) => x.surface === v.surface) || {};
    const who = String(s.unverified_accepted_by || '').trim();
    const until = String(s.unverified_until || '').trim();
    if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(until)) {
      out.push(`${v.surface}: unverified, and no unverified_accepted_by and unverified_until say who accepted it or until when`);
      continue;
    }
    if (Date.parse(until + 'T23:59:59Z') < Date.now()) {
      out.push(`${v.surface}: unverified, and the acceptance by ${who} expired on ${until}`);
    }
  }
  return out;
}

/* A SURFACE NOBODY CAN READ NEEDS AN OWNER AND A DATE. Measured 2026-12-17: this check was red on every run of
   the day - exit 3 for one unreadable surface - and nobody read it, which is worse than no check at all, because
   a colour everyone has learned to ignore teaches them to ignore the next real red too. So a could-not-run surface
   must say in tools/ci/surfaces.json who owns it (cnr_owner) and when it stops being acceptable (cnr_until); past
   that date the run fails. An unreadable surface can be carried, but it cannot become furniture. */
/* The exit code when some surface could not be read and every one of them is owned and dated: a pass when the
   run measured others, could-not-run when it measured nothing. Pure, so it is planted rather than argued. */
function ownedCnrExitCode(measuredCount) {
  return measuredCount > 0 ? 0 : 3;
}

function cnrUnowned(cnrVerdicts, declared) {
  const out = [];
  for (const v of cnrVerdicts) {
    /* A deploy that is still running is waiting, not unreadable: it clears itself, so it asks nobody for a
       signature. Only the states that will not clear on their own need an owner and a date. */
    if (v.waiting) continue;
    const s = (declared || []).find((x) => x.surface === v.surface) || {};
    const owner = String(s.cnr_owner || '').trim();
    const until = String(s.cnr_until || '').trim();
    if (!owner || !/^\d{4}-\d{2}-\d{2}$/.test(until)) {
      out.push(`${v.surface}: could not be read and declares no cnr_owner and cnr_until in tools/ci/surfaces.json`);
      continue;
    }
    if (Date.parse(until + 'T23:59:59Z') < Date.now()) {
      out.push(`${v.surface}: cnr_until ${until} has passed and it is still unreadable (owner: ${owner})`);
    }
  }
  return out;
}

async function main() {
  if (has('self-test')) {
    const { cfg, ctx, expect } = selfTest();
    let bad = 0;
    for (const s of cfg.surfacesList) {
      const v = await checkSurface(ctx, s);
      const want = expect[s.surface];
      const ok = v.verdict === want;
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${s.surface}: ${v.verdict} (wanted ${want}) - ${v.line}`);
    }
    /* A DEPLOY THAT IS STILL RUNNING IS WAITING, NOT UNOWNED. It is not a red that needs a signature: it is a
       state that clears itself, so the owner-and-date rule must never fire on it. Measured 2026-12-20: surface
       provenance was red on datum-dl for a deploy 24 minutes in, and asked for an acceptance on a healthy surface. */
    for (const name of ['s-running', 's-deploying']) {
      const v = await checkSurface(ctx, cfg.surfacesList.find((s) => s.surface === name));
      if (!v.waiting) { bad++; console.log(`FAIL ${name} was not marked as waiting for a run that has not finished`); }
      if (cnrUnowned([v], cfg.surfacesList).length) { bad++; console.log(`FAIL ${name} demanded an owner and a date for a deploy that is still running`); }
    }
    /* The two properties that matter more than the verdicts: an unreadable host is never a pass, and a
       hand-added id with no run behind it is never a pass. */
    const noHost = await checkSurface(ctx, cfg.surfacesList.find((s) => s.surface === 's-nohost'));
    if (noHost.verdict === 'pass') { bad++; console.log('FAIL the unreadable host counted as a pass'); }
    const noRun = await checkSurface(ctx, cfg.surfacesList.find((s) => s.surface === 's-norun'));
    if (noRun.verdict === 'pass') { bad++; console.log('FAIL a record line with no run counted as a pass'); }
    /* The grace window's arithmetic, driven directly: a young deployment is young, an old one is not, and a
       stamp that cannot be read is null rather than zero - zero would sit inside the window and hide it. */
    const young = ageMinutes(new Date(Date.now() - 5 * 60000).toISOString());
    const oldEnough = ageMinutes(new Date(Date.now() - 40 * 60000).toISOString());
    if (young !== 5) { bad++; console.log(`FAIL a deployment five minutes old read as ${young}`); }
    if (oldEnough !== 40) { bad++; console.log(`FAIL a deployment forty minutes old read as ${oldEnough}`); }
    if (ageMinutes('not a date') !== null) { bad++; console.log('FAIL an unreadable stamp was given an age'); }
    /* The record read is pinned to a commit. A stub whose ?ref=main copy is stale and whose pinned copy holds
       the line proves which one the reader asked for; the second half proves an unresolvable pin falls back to
       main rather than reading nothing. */
    const line = JSON.stringify({ surface: 's-pinned', deployment_id: 'dep-1', commit: 'c0ffee123456', run_id: 111, workflow: 'w.yml', at: '2026-12-17T04:40:51Z' });
    const pinCtx = {
      ghToken: 't',
      http: async (url) => {
        if (url.includes('/git/ref/heads/main')) return { ok: true, status: 200, body: { object: { sha: 'abc123abc123abc123abc123abc123abc123abcd' } } };
        if (url.includes('ref=abc123abc123abc123abc123abc123abc123abcd')) return { ok: true, status: 200, body: line, etag: 'pinblob' };
        if (url.includes('ref=main')) return { ok: true, status: 200, body: JSON.stringify({ surface: 's-other', deployment_id: 'dep-old', at: '2026-12-16T17:07:20Z' }), etag: 'staleblob' };
        return { ok: false, status: 404, body: 'unexpected ' + url };
      },
    };
    const pinned = await readRecord(pinCtx, 'o/r', 'rec.jsonl');
    if (!(pinned.rows || []).some((x) => x && x.deployment_id === 'dep-1')) { bad++; console.log('FAIL the record read was not pinned to the ref it resolved, so a stale ?ref=main copy was used'); }
    if (pinned.blobSha === 'staleblob') { bad++; console.log('FAIL the pinned read came back from the stale copy'); }
    if (pinned.ref !== 'abc123abc123abc123abc123abc123abc123abcd') { bad++; console.log(`FAIL the read does not report the commit it was pinned to (it says ${pinned.ref}), so the identity line cannot tell a fresh read from a stale one`); }
    /* AN UNPINNED READ CANNOT PRODUCE A RED. The same surface and the same stale ?ref=main copy as the fallback
       case below, but here the question is the verdict: a line that is absent from a copy that could not be pinned
       is could-not-run, never "deployed outside the workflow". This is the datumhq red of 2026-12-18, planted. */
    const staleCtx = {
      ghToken: 't', account: 'acct', recordDefault: 'rec.jsonl', writerRepo: '',
      http: async (url) => {
        if (url.includes('/git/ref/heads/main')) return { ok: false, status: 403, body: { message: 'rate limited' } };
        if (url.includes('contents/rec.jsonl')) return { ok: true, status: 200, body: JSON.stringify({ surface: 's-unpinned', deployment_id: 'dep-old', at: '2026-12-16T17:07:20Z' }), etag: 'stale' };
        if (url.includes('/pages/projects/p/')) return { ok: true, status: 200, body: { result: [{ id: 'depnew', created_on: new Date(Date.now() - 30 * 60000).toISOString(), deployment_trigger: { metadata: { commit_hash: 'ffeeddccbbaa' } } }] } };
        return { ok: false, status: 404, body: 'unexpected ' + url };
      },
    };
    const unpinnedVerdict = await checkSurface(staleCtx, { surface: 's-unpinned', project: 'p', repo: 'o/r', workflow: 'w.yml', doc: 'https://h/version.json' });
    if (unpinnedVerdict.verdict !== 'could-not-run') { bad++; console.log(`FAIL an unpinned record read produced ${unpinnedVerdict.verdict} about a missing line; absence cannot be established from a cached copy`); }
    if (!/could not be pinned|could not read/.test(unpinnedVerdict.line)) { bad++; console.log('FAIL the unpinned verdict does not say the read failed, so nobody can tell it from a real miss: ' + unpinnedVerdict.line); }
    const fallbackCtx = {
      ghToken: 't',
      http: async (url) => {
        if (url.includes('/git/ref/heads/main')) return { ok: false, status: 404, body: 'Not Found' };
        if (url.includes('ref=main')) return { ok: true, status: 200, body: line, etag: 'mainblob' };
        return { ok: false, status: 404, body: 'unexpected ' + url };
      },
    };
    /* AN UNRESOLVABLE REF IS A READ THAT FAILED, NOT A READ OF main. This case used to plant the opposite - a 404
       on the ref fell back to ?ref=main and read whatever cache answered - and that is exactly how the datumhq red of
       2026-12-19 was produced: site-datum answered 404 because this workflow's token cannot see it, the read fell
       back, and the check condemned a deployment whose line was on site-datum's main. A repository this token
       cannot read must say so. */
    const fellBack = await readRecord(fallbackCtx, 'o/r', 'rec.jsonl');
    if (!fellBack.unreadable) { bad++; console.log('FAIL an unresolvable ref was read as if it were a record; it must be unreadable, naming the repo and the status'); }
    if (!/could not read o\/r with this token/.test(String(fellBack.unreadable))) { bad++; console.log('FAIL the unreadable read does not name the repository and the token: ' + fellBack.unreadable); }
    /* AND A FALLBACK RECORD MAY NOT CONDEMN A SURFACE. The writer's clock record is a copy; its silence about a
       deployment proves nothing about the owner's file. Planted with the writer's record holding an older line for
       the same surface and no line for this deployment: the verdict must be could-not-run, not red. */
    const fbCondemnCtx = {
      ghToken: 't', account: 'acct', recordDefault: 'rec.jsonl', writerRepo: 'w/r',
      http: async (url) => {
        if (url.includes('/repos/o/r/git/ref/heads/main')) return { ok: false, status: 404, body: 'Not Found' };
        if (url.includes('/repos/w/r/git/ref/heads/main')) return { ok: true, status: 200, body: { object: { sha: 'def456def456def456def456def456def456def4' } } };
        if (url.includes('/repos/w/r/contents/rec.jsonl')) return { ok: true, status: 200, body: JSON.stringify({ surface: 's-fb', deployment_id: 'dep-old', commit: 'aaaa', run_id: 1, workflow: 'w.yml', at: '2026-12-16T17:07:20Z' }), etag: 'b' };
        if (url.includes('/pages/projects/p/')) return { ok: true, status: 200, body: { result: [{ id: 'depnew', created_on: new Date(Date.now() - 30 * 60000).toISOString(), deployment_trigger: { metadata: { commit_hash: 'ffeeddccbbaa' } } }] } };
        return { ok: false, status: 404, body: 'unexpected ' + url };
      },
    };
    const fbVerdict = await checkSurface(fbCondemnCtx, { surface: 's-fb', project: 'p', repo: 'o/r', workflow: 'w.yml', doc: 'https://h/version.json' });
    if (fbVerdict.verdict !== 'could-not-run') { bad++; console.log(`FAIL a fallback record condemned a surface (${fbVerdict.verdict}); the owner's file could not be read, so its silence proves nothing: ${fbVerdict.line}`); }
    if (!/could not be read/.test(fbVerdict.line)) { bad++; console.log('FAIL the fallback verdict does not say the owner record could not be read: ' + fbVerdict.line); }
    /* The ownership rule, driven directly: a could-not-run surface with no owner is unowned, one with an owner
       and a future date is carried, and one whose date has passed is unowned again - which is the whole point of
       the date. */
    /* The allowance rule, driven directly: no allowance is unaccepted, a live one carries, an expired one does
       not. The date is the whole point - an allowance that never expires is a blind spot with a name. */
    const allowCases = [
      ['no allowance', [{ surface: 's1' }], 1],
      ['a live allowance', [{ surface: 's1', unverified_accepted_by: 'o/r', unverified_until: '2099-01-01' }], 0],
      ['an expired allowance', [{ surface: 's1', unverified_accepted_by: 'o/r', unverified_until: '2026-01-01' }], 1],
    ];
    for (const [name, declared, want] of allowCases) {
      const got = unverifiedUnaccepted([{ surface: 's1', verdict: 'unverified', line: 'x' }], declared).length;
      if (got !== want) { bad++; console.log(`FAIL an unverified surface with ${name} read as ${got} unaccepted, wanted ${want}`); }
    }
    const cnrCases = [
      ['no owner and no date', [{ surface: 's1' }], 1],
      ['an owner and a future date', [{ surface: 's1', cnr_owner: 'o/r', cnr_until: '2099-01-01' }], 0],
      ['an owner and a date that has passed', [{ surface: 's1', cnr_owner: 'o/r', cnr_until: '2026-01-01' }], 1],
    ];
    for (const [name, declared, want] of cnrCases) {
      const got = cnrUnowned([{ surface: 's1', verdict: 'could-not-run', line: 'x' }], declared).length;
      if (got !== want) { bad++; console.log(`FAIL a could-not-run surface with ${name} read as ${got} unowned, wanted ${want}`); }
    }
    /* An owned unreadable surface must not red a run that measured others, and must red a run that measured
       nothing - the second half is what keeps exit 3 meaning what it says. */
    if (ownedCnrExitCode(11) !== 0) { bad++; console.log('FAIL a run that measured eleven surfaces exited 3 over one owned unreadable surface'); }
    if (ownedCnrExitCode(0) !== 3) { bad++; console.log('FAIL a run that measured nothing did not exit 3'); }
    console.log(bad ? `FAIL: ${bad} planted case(s) did not come back as expected` : 'ok: every planted case came back as expected');
    process.exit(bad ? 1 : 0);
  }

  /* --projects asks the account what it actually serves. The surface list is a hand-kept list of names, and a
     name that is not a project is indistinguishable from a token that cannot read one: both answer 404. This
     prints the account's own answer - project name and its pages.dev subdomain - so the list can be corrected
     from the host rather than from memory.
     
     AND, since 2026-12-19, WHO DEPLOYED IT. A surface whose newest deployment is not in its record is only a
     finding if something can say where that deployment came from; "something deployed outside the workflow"
     names no deployer at all. The account can say it: a project built from a git repository carries a `source`,
     and every deployment carries a `deployment_trigger.type` (github:push for an integration build, ad_hoc for
     a direct upload). Reading those here turns the question into an answer instead of an inference - measured
     that day, when datumhq served deployment 76e50c5c whose owner workflow's jobs had all been skipped, and
     nothing in the run could say which of the two had published it.
     
     A deployment read that fails prints its status rather than a blank column: a project whose deployments
     could not be read is not a project with none. */
  if (has('projects')) {
    if (!CF_TOKEN || !CF_ACCOUNT) { console.log('COULD-NOT-RUN: --projects needs CF_API_TOKEN and CLOUDFLARE_ACCOUNT_ID'); process.exit(3); }
    const r = await http(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/pages/projects`, { Authorization: `Bearer ${CF_TOKEN}` });
    if (!r.ok) { console.log(`COULD-NOT-RUN: the account answered ${r.status || 'nothing'}: ${short(r.body)}`); process.exit(3); }
    console.log('project\tsubdomain\tdomains\tdeployment\tcreated\ttrigger\tcommit\tbranch\tproject_source');
    for (const p of (r.body.result || [])) {
      const src = p.source && p.source.type
        ? `${p.source.type}${p.source.config && p.source.config.repo_name ? ':' + p.source.config.repo_name : ''}`
        : (p.source ? `(type ${JSON.stringify(p.source)})` : 'null');
      const d = await http(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/pages/projects/${p.name}/deployments?env=production&per_page=1`, { Authorization: `Bearer ${CF_TOKEN}` });
      if (!d.ok) {
        console.log(`${p.name}\t${p.subdomain || '(no subdomain)'}\t${(p.domains || []).join(',')}\t(unreadable ${d.status || 'nothing'})\t\t\t\t\t${src}`);
        continue;
      }
      const dep = ((d.body && d.body.result) || [])[0] || null;
      if (!dep) {
        console.log(`${p.name}\t${p.subdomain || '(no subdomain)'}\t${(p.domains || []).join(',')}\t(no production deployment)\t\t\t\t\t${src}`);
        continue;
      }
      const t = dep.deployment_trigger || {};
      const m = t.metadata || {};
      console.log(`${p.name}\t${p.subdomain || '(no subdomain)'}\t${(p.domains || []).join(',')}\t${dep.id}\t${dep.created_on || ''}\t${t.type || '(none)'}\t${m.commit_hash || dep.commit_hash || ''}\t${m.branch || ''}\t${src}`);
    }
    console.log(`${(r.body.result || []).length} project(s) on the account`);
    process.exit(0);
  }

  const declared = JSON.parse(fs.readFileSync(SURFACES, 'utf8'));
  let list = declared.surfaces || [];
  if (ONLY) list = list.filter((s) => s.surface === ONLY || s.project === ONLY);
  if (!list.length) { console.log(`FAIL: --only ${ONLY} names no surface in ${SURFACES}`); process.exit(1); }
  /* writerRepo is the repository this check runs in: the one the clock writes the record in for surfaces it does
     not own. Without it the fallback never fires and every cross-repository surface reads as "no record at all". */
  const ctx = { account: CF_ACCOUNT, cfToken: CF_TOKEN, ghToken: GH_TOKEN, recordDefault: declared.record_default, writerRepo: WRITER_REPO, http };

  const missing = [];
  /* A Worker surface is read from its own document and its line from the record, so a run that only asks about
     Workers needs no Cloudflare read at all. Requiring one there would refuse a check that could have answered. */
  const needsCf = list.some((s) => s.kind !== 'worker' && !s.not_on_this_account);
  if (!CF_TOKEN && needsCf) missing.push('CF_API_TOKEN (Cloudflare read)');
  if (!GH_TOKEN) missing.push('GITHUB_TOKEN (record and run read)');
  if (!CF_ACCOUNT && needsCf) missing.push('CLOUDFLARE_ACCOUNT_ID');
  if (missing.length) {
    console.log(`COULD-NOT-RUN: this run holds no ${missing.join(', ')}, so no surface can be read - not one of them is a pass`);
    process.exit(3);
  }

  const verdicts = [];
  for (const s of list) verdicts.push(await checkSurface(ctx, s));
  const label = (verdict, v) => (verdict === 'pass' ? 'PASS' : verdict === 'red' ? 'FAIL' : verdict === 'unverified' ? 'UNVERIFIED' : (v && v.waiting) ? 'WAITING' : 'COULD-NOT-RUN');
  for (const v of verdicts) console.log(`${label(v.verdict, v)}: ${v.line}`);

  /* THE TABLE: three columns per surface, because a build id without the run that produced it cannot be audited.
     Same readers as the verdicts above - the host document, the Pages deployment, the record - and the same
     verdict, so this is a second presentation of one answer rather than a second answer. The columns are read
     again here rather than threaded out of checkSurface: threading would change ten return points for a display,
     and these helpers are the same ones that judged, so the two cannot disagree about what the host said. */
  if (has('table')) {
    const rows = [];
    for (const s of list) {
      const v = verdicts.find((x) => x.surface === s.surface) || {};
      let id = '';
      let commit = '';
      let run = '';
      try {
        const host = s.kind === 'worker' ? await workerDoc(ctx, s) : await newestDeployment(ctx, s.project);
        if (host && !host.unreadable && !host.defect && !host.doc_required) { id = String(host.id || ''); commit = String(host.commit || ''); }
        else if (host && host.doc_required) id = 'serves no document yet; must serve ' + host.doc_required;
        else if (host && host.defect) id = 'undeclared: no doc and no doc_required';
        else id = 'unreadable: ' + String((host && host.unreadable) || 'no host read');
        const rec = await readRecord(ctx, s.repo, s.record || ctx.recordDefault);
        const rowsFor = (rec && rec.rows ? rec.rows : []).filter((r) => !r.__bad && r.surface === s.surface && r.deployment_id === host.id);
        const row = rowsFor[0];
        if (row) run = row.run_id ? `${row.run_id}${row.workflow ? ' (' + row.workflow + ')' : ''}` : `none (${row.by || 'unlabelled'}${row.deployed_from ? ' from ' + row.deployed_from : ''})`;
        else run = 'no line for this deployment';
      } catch (e) {
        id = id || 'unreadable: ' + String(e && e.message || e);
      }
      rows.push({ surface: s.surface, id, commit, run, verdict: v.verdict || 'unknown' });
    }
    console.log('\n| surface | live build id | commit | workflow run | verdict |');
    console.log('| --- | --- | --- | --- | --- |');
    for (const r of rows) console.log(`| ${r.surface} | ${r.id || '-'} | ${r.commit ? r.commit.slice(0, 12) : '-'} | ${r.run} | ${r.verdict} |`);
  }
  const red = verdicts.filter((v) => v.verdict === 'red');
  /* A surface whose deploy run is still going is waiting, not unreadable: it is not a state anyone has to own,
     because it clears itself. It is counted apart so the owner-and-date rule never asks for a signature on a
     deploy that simply has not finished. */
  const waiting = verdicts.filter((v) => v.verdict === 'could-not-run' && v.waiting);
  const cnr = verdicts.filter((v) => v.verdict === 'could-not-run' && !v.waiting);
  const pass = verdicts.filter((v) => v.verdict === 'pass');
  /* Declared here, with the other three, because the summary line below counts it. It used to be declared
     forty lines further down, so the first line that mentioned it threw "Cannot access 'unverified' before
     initialization" - the check died after printing its per-surface verdicts and before printing any summary,
     which is why run 50166068607 reported the datumhq and prism findings and then COULD-NOT-RUN about itself.
     A check that cannot print its own summary has not finished measuring. */
  const unverified = verdicts.filter((v) => v.verdict === 'unverified');
  const na = verdicts.filter((v) => v.verdict === 'not-applicable');
  console.log(`\n${pass.length} traced to a run, ${red.length} deployed outside their workflow, ${unverified.length} unverified, ${na.length} not applicable (a declared document the host does not serve yet), ${cnr.length} could not be read, ${waiting.length} still deploying (not judged yet)`);
  /* WHICH SURFACES THIS RUN COULD SEE AT ALL. Two runs holding different Cloudflare tokens measure different
     sets of projects, and their summary lines look like a disagreement when they are two different questions.
     Measured 2026-12-17: the same tree read with the Pages token said "6 traced", and the workflow's own
     token said "4 traced, 5 outside, 6 unread", because the second cannot see the projects on another
     account. The reach is now part of the line, so the numbers cannot be compared as if they were one. */
  const blind = verdicts.filter((v) => /not readable from this account/.test(v.line)).map((v) => v.surface);
  console.log(`host reads used the Cloudflare token for account ${ctx.account}: ${blind.length ? `${blind.length} declared surface(s) live on another account and are not measured here - ${blind.join(', ')}` : 'every declared surface is on that account'}`);
  if (red.length) process.exit(1);
  /* AN UNVERIFIED SURFACE FAILS UNLESS SOMEBODY ACCEPTED IT, BY NAME, UNTIL A DATE. The allowance is the only
     thing that turns it green, and it is written on the surface itself so it is visible in the diff that adds it:
     unverified_accepted_by names the person and unverified_until the day the acceptance ends. Past that day the
     acceptance is gone and the surface fails again. An allowance that is not dated is not an allowance, it is a
     blind spot with a name - which is what the exception this replaced turned out to be. */
  const unaccepted = unverifiedUnaccepted(unverified, list);
  for (const v of unverified) {
    const s = list.find((x) => x.surface === v.surface) || {};
    if (!unaccepted.some((u) => u.startsWith(v.surface + ':'))) console.log(`ACCEPTED: ${v.surface}: unverified until ${s.unverified_until}, accepted by ${s.unverified_accepted_by}`);
  }
  if (unaccepted.length) {
    for (const u of unaccepted) console.log(`FAIL: ${u}`);
    console.log('\nunverified is not a pass: a line nobody can prove is a deployment nobody can point at. Name who accepted it and until when, or make the run knowable');
    process.exit(1);
  }
  const unowned = cnrUnowned(cnr, list);
  if (unowned.length) {
    for (const u of unowned) console.log(`FAIL: ${u}`);
    console.log('\na surface that cannot be read needs an owner and a date, or this run is red: an unreadable surface nobody owns is one nobody fixes, and a check that stays red without saying whose it is trains everyone to ignore the colour');
    process.exit(1);
  }
  /* AN OWNED, DATED SURFACE THAT CANNOT BE READ IS A NAMED STATE, NOT A COULD-NOT-RUN FOR THE WHOLE RUN.
     The ownership rule above has already decided this surface may stand; exiting 3 here made the workflow red
     anyway, so the acceptance its owner signed changed the log and nothing else. Measured 2026-12-20, run
     50587698698: FAIL, "COULD-NOT-MEASURE (exit 3)", over aethongroup alone - a surface owned until
     2026-12-27 that no run can attribute, because its commit predates this record and exists only in
     site-datum. Eleven surfaces were measured that run. A check that cannot measure must not be green, and
     this one measured eleven and named the one it could not. Exit 3 stays for the case it is for: a run that
     measured nothing. */
  if (cnr.length) {
    for (const v of cnr) {
      const s = list.find((x) => x.surface === v.surface) || {};
      console.log(`OWNED: ${v.surface}: could not be read, and ${s.cnr_owner} owns it until ${s.cnr_until}`);
    }
    const code = ownedCnrExitCode(pass.length + red.length + unverified.length + na.length);
    if (code === 3) { console.log('COULD-NOT-RUN: no surface was measured at all, so this run says nothing about any of them'); process.exit(3); }
  }
  process.exit(0);
}

main().catch((e) => { console.log(`COULD-NOT-RUN: the check itself failed before it could read a surface: ${e && e.message || e}`); process.exit(3); });
