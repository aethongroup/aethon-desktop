# Gate lessons

Rules learned from a gate that passed or failed for the wrong reason. Each one is here because a run
produced a confident number that meant something other than what it looked like.

## A health check that opens nothing can only report that the Worker loaded.

Measured 2026-12-17 on `cortex-cloud-api`: `/health` answered 200 with `{"ok":true,"service":"cortex-cloud-api"}`
on every probe while `POST /v1/auth/session`, `POST /v1/auditor/auth/session` and `POST /v1/auth/register` all
answered 500 `server_error` for every caller. CORTEX sign-in was broken for every person who tried it, and every
probe said healthy.

The handler is one line: it returns a constant and a timestamp, opens no binding and runs no query, so it cannot
fail for any reason except the Worker not loading. Every route that would have revealed the breakage either
queries D1 and 500s, or gates on auth first and answers 401 to an unauthenticated caller - and 401 is exactly
what a healthy Worker answers to the same caller. A probe of the shape "health 200, protected route 401, CORS
correct" could not see this by construction, on this deploy or any deploy.

The same day produced the second half of the lesson. A probe reported 19 of the 32 `cortex_*` tables missing,
and that number was an instrument error: the job printed its table list through `tail -c 1200`, the JSON was
truncated, and the comparison invented sixteen tables that had existed all along. The real gap was three. Then
the DDL was applied additively, all 32 tables were present, and every auth route still answered 500 - so the
schema was not the cause either. Two confident numbers, one outage, neither of them the thing.

  a health check reports on the thing it measures, not the thing it is named after; if it opens no dependency,
  its 200 means "the process answered", and it must never be quoted as evidence that the product works. Give it
  a mode that runs the work the failing path runs - a prepared statement against the table that path reads
  first - and let it answer 503 with the error it caught. Counting objects proves a schema exists; it does not
  prove the Worker can use it, and on this day it would have answered healthy on a Worker whose every auth
  route 500s.

The fix that came out of it: `GET /health?deep=1` runs the work the failing paths run - a prepared read against
`cortex_login_attempts`, one against `cortex_auditor_users`, and one PBKDF2 derivation at the configured
iteration count - and answers 503 `auth_path_unreadable` naming the error it caught, with the table count as a
detail reported only after something has already failed. The expected-table list is carried in the Worker and
asserted against `cortex-schema.sql` plus every migration by `scripts/test-health-deep.mjs`, because a list that
can drift from the schema is the same rumour in another place. The plain `/health` is left as it was: a deploy
probe that answers in a millisecond is useful, it is only forbidden to call it evidence.

The derivation is in that list because it turned out to be the cause. Workers refuses PBKDF2 above 100,000
iterations with `NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported`, and this
Worker asked for 210,000, so every route that hashes a password - register, owner sign-in, auditor sign-in -
threw and answered 500 while everything else was healthy. workerd and `wrangler dev` carry no such cap, which is
why every local test passed; the limit lives in the hosted runtime's limit enforcer and nowhere in the source.
The general form: a runtime limit that only exists in production is invisible to a test suite, and the only
probe that can see it is one that performs the operation the failing path performs.

## An error body has no rows, so "refused" and "nothing there" must not read the same.

Measured 2026-12-17 on eon's desktop-release-on-bump run 50070540976: it printed
`site deploy for f0627632...: none / none` sixty times over twenty minutes, while the site deploy had in
fact completed thirty seconds after the push. The run-list query was authenticated with a token GitHub
rejects, and a rejected response has no `workflow_runs` array - so the extraction fell through to its
`none` default and the loop could not tell "the API refused me" from "there is no such run".

  a reader that turns a missing answer into a default value is an instrument that cannot tell silence
  from an answer; check the status code and print what came back, then stop, rather than looping on a
  default.

The same shape appeared three times the same day: a grep that matched its own filename, a DOM probe that
could only report absence for a product whose offer is a dialog, and this one. The tell is a default
value that cannot be told apart from a real finding.

## A tag-dispatched run measures the tag's tree, not main.

Measured 2026-12-17 on eon-desktop-v1.12.29: the tag was dispatched twice, and both runs executed the
workflow file that the tag's commit carried. A fix pushed to main in between - the secret guard moved
into the job that reads the token - was in neither run, so the second attempt failed in exactly the
words of the first, and it read as "the fix did not work" rather than "the fix was never run".

  a fix reaches a tag-dispatched run only if the tag is cut from a commit that carries the fix; when a
  re-dispatch is meant to pick up a workflow change, cut a new version instead of re-dispatching the
  old tag.

The same applies to a branch dispatch that pins `ref:` to an older commit: what runs is that tree. When
a re-run is being used to test a change, say which tree the run measured, because a run that measured
the wrong tree looks identical to a change that did nothing.

## The check sits on the wrong side of what it depends on. That is one failure, not three.

Three faults on 2026-12-17, in three different files, each found by a different person, and each one the
same mistake:

- A guard ran before its own checkout, so it judged a tree that was not there yet.
- A step assumed an artifact existed because a sibling tree's did, and reported a product's failure when
  the thing it was reading had never been built in that lane.
- A credential was checked after the build it gates. Three deploys built a web release zip and discarded
  it, because the last step of the job was the first place that anything noticed the token answered 401.

None of these is a wrong check. Each check was correct about the wrong moment. So the rule is not "check
more", and it is not three rules for three files:

  a check belongs immediately after the thing it depends on exists and before anything depends on the
  check. A precondition that can be decided in the first second of a job and is decided in its last step
  has not been checked, it has been discovered - and the bill is every minute of work in between.

Two habits follow, and they are cheaper than remembering the three stories: when adding a check, write
down what it reads and ask whether that exists at that point in the job; and when a step fails, ask what
the job knew earlier that would have made the failure free.

## A pinned tree is pinned by a full sha. Anything shorter is a branch name to actions/checkout.

Measured 2026-12-17, eon site deploy 50045151311: a pin written `ref: 43db830` asked the runner for
`+refs/heads/43db830*:refs/remotes/origin/43db830*`, the fetch failed, and the job died at step 4 - before
the deploy, before the guard, with nothing in the log but "The process '/usr/bin/git' failed with exit
code 1". The same commit written as its forty characters pinned the same tree and ran normally.

The failure mode is worth knowing because of where it lands: a short sha does not fail at the pin, where
a reader is looking for it, and it does not fail the guard that exists to catch a stale pin. It fails at
checkout, so the log reads like an infrastructure fault and the tempting next move is a re-run.

  a pinned commit is written in full, and a pin that fails at checkout is a malformed pin before it is a
  broken runner.

## A step that could not do its work says COULD-NOT-RUN and stops. Nothing downstream judges the product on what was never read.

This is the headline rule, and the argument for it is one day. On 2026-12-14, four separate mechanisms produced
a verdict about something that had not been measured:

- A run was cancelled 34 seconds in by another lane's dispatch of the same workflow (the concurrency group was
  keyed on the branch). Its result sat in a list beside runs that did measure. Fixed by keying the group on what
  the run is about.
- The APK smoke test printed "adb: device offline" twice during setup, swallowed both with `|| true` - one was
  the keyguard dismissal - and then reported "no 'Create this EON' control after 40s, so the app did not reach
  its first-run gallery". Every word about the app, from a device that had said it was not there. The same APK
  on a device whose setup was checked reached its gallery.
- The contrast row measured a block whose five "painted" frames carried no label at all, and the label box row
  reported 4.15-4.61 for it - the wallpaper's contrast with itself - under a name that means "can a person read
  this".
- A cut TLS connection on one file of 967 was reported as "1 file(s) the manifest names did not arrive as
  published", the same words used for a site serving wrong bytes, and it took the whole build down.

Four mechanisms, one shape: the run could not do its work, and something downstream still said something about
the product. Each is fixed at its own site, but the rule is the same one, and it is cheaper to apply the rule
than to keep rediscovering it:

  the step that could not do its work exits 3 with a sentence naming what was not measured and why, and nothing
  downstream judges the product on what was never read.

The part that takes judgement is telling "could not" from "did, and the answer is bad", because both arrive as a
red. The test: could the thing you are checking have answered differently if it were healthy? A 404 is a fact
about the site - the site does not serve a file its own manifest names, and it would have answered 200 if it
did. A dropped connection is a fact about the connection - the site may be perfectly correct. A hash that
disagrees is a fact about the bytes; a timeout is a fact about the network. So: retry once, and then a transport
failure is exit 3 while a 404 or a hash mismatch stays exit 1. That split, in `orion-android-src/gate/
fetch-web.py`, is the pattern to copy.

Keep the evidence with the verdict. On the fetch case the live site matched 951 of 967 files on the same day the
connection was cut - the site was healthy and the connection was not, and before the split those two were
indistinguishable in the verdict.

## A version number shared by a family is spent once, the moment a tree under it is served. Every commit after a serve needs a new number.

2026-12-22, alhayat-room. The web deploy was refused with the sentence that is the whole lesson:

    FAIL: alhayat-room's web tree derives v55d0c02 and https://alhayat-room.aethongroup.workers.dev already
    serves v74bdae1, and both are labelled 1.5.62. An installed app compares versions, so a payload cut at
    1.5.62 would be refused by its own guard and this release would reach nobody - and 1.5.62 is one number
    for the whole alhayat-room family, so it is burned for the desktop payload and the APK too.

Three facts in one refusal, and each one costs a release if it is missed:

- The number is spent when a tree under it is SERVED, not when it is committed. 1.5.62 went live at 01:17Z;
  the commits after that were correct and could not ship.
- It is spent for the whole FAMILY at once. The room shares one number across the web page, the desktop payload
  and the APK, so a web serve burns the APK's number too - the failure is not local to the surface that served.
- An installed app compares versions, so a payload cut under a spent number is refused by its own guard. The
  release does not fail at the store or at the phone; it fails to reach anyone, and nothing at that end points
  back at the deploy that caused it.

The guard is `tools/release/web-bytes-guard.sh`, it runs at the site's edge because the site is what a payload is
packed against, and it has a fixture that has been seen refusing: `bash tools/release/web-bytes-guard.sh
--self-test` runs 16 cases and one of them is a collision - served 1.5.20/vOTHER01 against tree 1.5.20/v9e0a206 -
which is exactly the shape that fired here. A guard with a planted collision is why this one is worth trusting;
four guards tonight were found with no such case.

The fix is not a new number alone: the family moves together. Bump the web label and the desk package, re-stamp,
then deploy, and report the three readings - what the tree derives, what the host serves, what the APK carries.

## A held deploy is HELD: it names the run it waits for, and the run list says so. Nothing wears the green of a thing that happened.

2026-12-22, 00:31 UTC. The Al-Hayat room web deploy for 1.5.60 ran and reported **success**. The host still
served 1.5.59: `alhayat-web-1.5.59` in the page marker, `/version/web.json` at 1.5.59, `/maktab/app.js`
byte-identical to the pre-fix file. The hold had worked exactly as designed - an Android cut was in flight
(run 50935481520, publish in_progress), so the upload steps were skipped - and the reason existed only inside
the deploy job's log, one line among a hundred:

    WHY=NOT DEPLOYING 1.5.60: a cut for this product is in flight (run 50935481520, publish in_progress/-, age 2m).

A green run means "the guard worked" to the person who wrote the guard, and "the bytes are live" to everybody
else. Two agents read it as the second that night; one of them had already told the owner a fix was coming.

The rule: a deploy that does not deploy ends with its own outcome, in the places a reader actually looks, and
it names the run it is waiting for.

- An annotation on the run: `::warning title=DEPLOY HELD::DEPLOY HELD, NOT DEPLOYED: <version> waits for run <id>`
- A `### DEPLOY HELD` block in the job summary, with the reason and the words "Nothing was uploaded."
- `HELD_RUN=<id>` in `GITHUB_ENV`, so every later step and job can say what it is waiting for instead of
  reporting on a deploy that never happened.

GitHub has no third job conclusion. That is the part worth saying plainly: the platform gives two, so a held run
will lie one way or the other - green says the bytes are live, red says the deploy is broken - and neither is
true. The only fix available is to make the lie visible at the top of what a reader opens, which is why the
summary opens with HELD, the annotation carries it to the run's own page, and HELD_RUN is in the environment for
every step after it. A run-name rewrite through the API was considered and refused: a rewrite that fails leaves a
run named for something it is not, which is a new lie bought for a marginal gain.

This is the same family as COULD-NOT-RUN above: an outcome that is not the outcome being reported will be read
as that outcome by everyone who does not open the log. `tools/release/room-deploy-hold.mjs` carries the rule and
`room-deploy-hold.test.mjs` plants the cases; the same shape belongs in every product's deploy hold.

## A job queued with no runner assigned has not started, so it is COULD-NOT-RUN - and it is waited out, never cancelled and re-dispatched.

2026-12-14, the desktop legs. Three products reported "the mac leg was cancelled and nobody knows why", and it
took four checks to separate two facts that were being read as one.

What a cancelled queue entry looks like: `runner_name` empty, `steps` 0, no annotation, and 0 billable ms on
that runner OS. That job never started. It is not a build that failed and not a runner that gave up - there was
no runner. The check run's own annotation names whoever asked: "The run was canceled by @<account>." When that
account is ours, the cancel came from us - a lane, a script, a console button - and the search is over before it
starts.

Two of ours were doing it:

- A lane cancelling its own queued legs before re-dispatching. `gh run cancel` on a job that has used zero
  minutes buys nothing, and the re-dispatch goes to the back of the same queue.
- A release workflow sitting in a `cancel-in-progress` group keyed on the ref. It cancelled a queued release run
  three seconds after the next dispatch arrived. `cancel-in-progress: false` does not save you: the newest
  pending run still replaces the older pending one. A group unique to the run is the only way to express "wait,
  never cancel", and a workflow that only ever runs by dispatch needs no shared group at all.

Underneath both was a queue that had not moved: no `macos-15-intel` job in the repository had started since
13:20Z, four were queued and none was running. That is GitHub's capacity, and no workflow change fixes it. What
a workflow can do is stop destroying its place in line.

The rule: a job queued with no runner assigned is COULD-NOT-RUN for anything that waits on it. Wait it out. Do
not cancel it, do not re-dispatch it, and do not let a release sit in a group that can cancel it.

Two checks before blaming the pool, because both look the same from a run list: is anything on that label
actually running (0 running rules out your own concurrency limit), and are the repositories public with standard
runners? Per GitHub's billing docs, "Standard GitHub-hosted runners in public repositories" are free and do not
reduce included compute usage, macOS included - so minutes and a spending limit cannot be the explanation, and
nobody should spend the night chasing money that is not the problem.

## A file a script generated must be read back and parsed, never trusted because the write succeeded.

2026-12-14, four workflows in one commit. The concurrency blocks were generated by a Python f-string, and
`${{ github.workflow }}` inside an f-string collapses to `${ github.workflow }` - one brace pair, not two. In a
YAML workflow that is a literal string, not an expression: every run of the workflow would have shared one
concurrency group, and with `cancel-in-progress: false` the newest pending run would have replaced the older
pending one. That is the exact bug the commit existed to remove, reintroduced by the tool that removed it, and
the write reported success both times.

What caught it was parsing each file and printing the parsed value: `yaml.safe_load(...)['concurrency']` showed
`${ github.workflow }` where `${{ github.workflow }}` was intended. Nothing about the edit looked wrong; only
the read-back disagreed.

The rule: when a script writes a file whose syntax has meaning - YAML, JSON, a workflow expression, a Makefile,
a config a program will parse - the tool reads it back with a real parser and prints the parsed value, and the
value is what gets verified. "The write returned 0" is a fact about the disk, not about the meaning. A
generated file that is only ever grepped for the string the generator intended will pass its own check and fail
in production.

## "The read returned nothing" and "the read returned a dump without the thing" are different facts.

2026-12-14, ORION's navigation-bar row: "the window manager gave no readable NavigationBar window". Both of the
things that sentence could mean fit it exactly - the window manager was not asked successfully, or it answered
and its answer did not name a navigation bar - and the row treated them as one. The parser was never broken: run
against the dump that same run kept in its artifact, the gate's own awk prints `true` from line 157
(`Window #6 Window{7cd86c9 u0 NavigationBar0}:`) and line 204 (`isVisible=true`). What came back was an empty
read, and nothing in the log said so.

The two are different verdicts. An empty read is COULD-NOT-RUN - nothing was measured, and the thing may be
perfectly fine. A full answer that does not contain the thing is a fact about the thing. Collapsing them means
every flaky read gets filed as a defect in the product, and every genuine absence gets filed as a flaky read,
and the log cannot tell you which happened.

So a read that can fail carries its own status, and the caller never infers one from emptiness: the helper
returns "I could not read" or "I read this", and only the second one can say the thing is missing. The bars row
now reads three times, names a dump of twenty lines or fewer as a read that did not happen, and prints the lines
that do mention the bar when a full dump names no bar window.

The same shape as the display capture that could not see the splash: the frame was real, the screen it was
supposed to contain was not there yet, and the gate called that "no splash". A read that could not happen is not
evidence of absence, however confidently it is written down.

## `!cancelled()` is not "run this only if the thing before it worked"

`if: inputs.publish == 'true' && !cancelled()` reads like "and do not start if I cancelled the run". It
also drops the implicit `success()` that a job with no `if:` gets, so the job runs when the job it `needs`
failed. On 11 December that is how `verify-routes` - a job that only means anything after a successful
publish - ran after a `finalize` that had never created the release, and reported "nur-desktop-v0.1.6 is
public and at least one route does not serve it" about a tag that did not exist.

The rule: a gate belongs in the job that owns the irreversible step, not in a job that can run after a
failed one. A job that runs with a status function owes a read of the state it assumes - here, whether the
release exists at all and whether it is a draft - before it says anything about the world. Publishing is
now refused by `finalize` itself when any platform leg ended anything but green.

## When two runs disagree, diff what the job ran - not what it concluded

On 2026-12-14 a finalize job was refused 403 by `POST /git/refs` at 09:41Z, and a green run at 07:19Z
looked like the same call working two hours earlier - which reads as a repository or organisation setting
that flipped, and sends everyone to the settings page. It was not: the 07:19 run created its tag with
`git push`, and the API call had been introduced at 08:42Z. The call did not exist at 07:19. Two run
results are not a timeline; the code each run executed is.

The rule: before you believe a regression in a setting, diff the two commits' versions of the step. If the
mechanism changed, there is nothing to find in the settings.

## One refusal is not a dead mechanism

The same POST /git/refs that was refused "Resource not accessible by integration" for EON's finalize at
09:41Z created ferry-v0.1.9 successfully at 10:00Z, with the same token and the same code path. So the
refusal was specific to that call - the tag name, or something transient in that run - and not a statement
about installation tokens on this repository. The first draft of this entry said the API path was dead
here, which would have been a confident rule built on one observation, and the second observation
contradicted it twenty minutes later. State what was refused and what it was refused for; do not generalise
from one call to a mechanism.

## A 403 that arrives with the permission already granted

The same run printed `GITHUB_TOKEN Permissions: Contents: write` in its own log at 09:41:44Z and then had
`POST /git/refs` refused "Resource not accessible by integration" three lines later. That sentence -
granted, and still refused - is the whole finding, and it is worth reading twice before anyone goes looking
at workflow permissions that are already right. It points at the call, not at the grant: an installation
token's permission set is not the same thing as every endpoint accepting it, and a mechanism that has
never run in this repository is not proved by a neighbouring mechanism that has.

## Two gates, each green, and a product with two versions

The rule that came out of it: **a build may not generate content the repository does not hold.** CORTEX on
2026-12-14 derived `vdea9e4c` from the repo and served `vcae0840`, and both of its gates passed - the
invariant compared the repository with its own derivation, the deploy compared the served bytes with the
build it had just made. A gate that compares a thing with its own output cannot see that the thing is not
the one in the repository. The test is in `tools/release/second-tree.sh`: build twice from a clean copy,
compare the two builds with each other, then compare the build with the committed tree, and let only
declared artifact paths differ. Full rule in `BUILD-IDENTITY.md`.

## A check must be triggered by a change to anything it reads

`build-id-invariant.yml` listed `lucid-web/**`, `prism/desk-src/app/**` and `cortex/site-src/public/**` as
its paths - three narrow slices of the five web trees it actually derives ids from. On 2026-12-14 the IDENT
lane pushed a stale id to `ident-web` twice and the check never ran on either push; it ran later, when
something unrelated moved, and by then it was red for a reason that had nothing to do with the push that
caused it. The red sat there for twenty-five minutes because nobody was told to look.

The rule: a check's triggers are the set of files it reads. A path list narrower than the trees under test
turns a check into a report on the last thing that happened to run, which is worse than no check - it reads
as coverage.

## A refusal is not a measurement

The rule this file keeps arriving at, so it goes first. `gh` declining to print a log, a tool exiting 3,
a file that will not open, a page that answers 200 with a shell instead of the app - each is a state of
the reader, not a fact about the subject. Folding it into "the thing I looked for is absent" answers a
question nobody asked, and answers it confidently, which is worse than not answering. Every check that
reads something owes three outcomes: it was there, it was not there, and the reading itself failed - and
the third must never be spelled as the second.

## A close path that ran on an empty set closed three real defects

The red receipt files one issue per file a failing check names. On 2026-12-12, run 48902916362, its
first run in CI, it read the run's log archive with `gh run view --log-failed`, which only answers for
a COMPLETED run - and this reporter runs inside the run it reports on, so that run can never be complete
while it reads. It got nothing. It extracted no file. And then, because the file set was empty, its close
path ran over every open receipt and closed the three it had just filed, each with a comment saying the
run no longer named that file. Three defects that were still red were marked fixed by a reporter that
could not read the thing it was reporting on.

That is the failure mode of every status system, and it is not a bug in one line of shell: the read
failed, the empty set read as "nothing wrong", and the silence looked like health. A close path is a
claim about the world, and it may only run on evidence it actually read. When the read fails, the
reporter now says so and closes nothing.

The second half is the part that made it possible to fix: a `needs:` job's log is finished even when the
run is not. Each failed job has its own log at `actions/jobs/<id>/logs`, one API call away, available
while the run is still going. Read the job's log, not the run's archive.

Two rules:
- A close path, a "fixed" verdict, a "nothing to report" - anything that ends a finding - must be able to
  say which read it is resting on, and must refuse when that read failed.
- When a reporter runs inside the thing it reports on, it cannot use any reader that needs that thing to
  be finished.

## A BlobNotFound log means the job never started

Six datumhq deploy runs on 2026-12-11/12 - 22:54:45, 22:55:56, 22:56:15, 22:56:57, 00:34:46 and
00:36:56 - all failed in under four seconds, and fetching any of their logs answers `BlobNotFound`.
That is not a missing log. It is the absence of a job: the run's one job was refused before a runner
existed, and the annotation on run 48907050290 says why in as many words - "The job was not started
because recent account payments have failed or your spending limit needs to be increased".

Two things to carry: a log that does not exist is a statement about the runner, not about the code, so
read the annotation before the log; and this refusal is per repo. datumhq is private and
aethon-desktop is public, and on the same night aethon-desktop was starting jobs normally while every
datumhq job was refused. The fix was not to chase the billing: datumhq deploys from the workspace with
`sh tools/deploy.sh`, which goes straight to Cloudflare and needs no runner, and that is the path it
uses now.

## "Published" is not a synonym for "built"

Nur desktop 0.1.6, 2026-12-11, run 48730122260. Five of six jobs failed and the release is public
anyway:

    release/linux    died at "gh release create $TAG --draft ..." on "HTTP 403: API rate limit
                     exceeded for installation", so the release could not be created
    release/mac      the same command, the same failure, a minute earlier
    release/windows  20 of 20 attempts exited 0 and left no executable
    release/finalize could not measure, exit 3: "nothing is published"
    verify-routes    "nur-desktop-v0.1.6 is public and at least one route does not serve it"

Every job in a release flow that can publish has to assume the others failed. A step that creates the
release, or uploads an asset to it, or flips it public, is deciding for the whole flow; if it runs
under `always()` or on a condition that does not name the jobs whose output it needs, then "published"
stops meaning "built" and starts meaning "somebody reached the API". A missing release is a gap
somebody can see. A public release with nothing installable is a broken promise on a page people are
looking at, and the only thing that noticed here was the route check.

That is the argument for a check that asks what a person downloading the thing would actually get.
Every other job in that flow asks about its own step: the build compiled, the installer exists, the
probe finished. verify-routes asks the question the user asks - does this URL give me the file, and is
it the file this version says it is - which is why it was the one instrument that could tell that the
run had published a half-built thing.

## An error handler that substitutes a value for an error is a lie about what happened

2026-12-11, two gates, the same shape. `downloads-page.yml` read the newest successful generation with
`gh api ... || true`. The account's installation API budget ran out, gh answered
`API rate limit exceeded for installation ... (HTTP 403)`, `|| true` swallowed it, `newest` came back
empty, and the comparison below fell to `behind=true`: the sweep would have generated and deployed a
whole generation because the budget would not answer. An unrequested deploy, out of a failure.

`feed-freshness.yml` read the previous run with `gh run list ... || echo 0`. A refused read became
"there are no runs", the wait then took the first run newer than 0 - which can be an older run, or
another lane's - and watched it as if it were the one this dispatch created. A failure wearing the
shape of a green.

The rule: an error handler that substitutes a value for an error is a lie about what happened, and the
value it substitutes is always the one that makes the next branch do something. `|| true` produces an
empty string that reads as "nothing there"; `|| echo 0` produces a number that reads as "nothing yet";
both are answers where there was no answer. The third outcome has to stay available all the way down:
a read that fails exits 3 with the reason, and the branches below it never see a fabricated value.

The same afternoon, `dl-route-watch.yml` wrote "no green run of this watch recorded" into an issue when
the read behind that sentence had been refused - a false statement, in a person's inbox, about the
history of their own check. All three now say what could not be read and why.

## A gate that clears the log and then reads it is measuring its own housekeeping

ORION 0.4.8, 2026-12-07. The safe-area check grepped logcat for the app's `insets status=` line, but
the update-check step earlier in the same script ran `adb logcat -c`. The launch line was already
gone, so the run reported NOT MEASURED on a build that had measured 84 px two runs earlier. Worse, it
was intermittent: a later navigation made the app take focus again and the line reappeared, so the
same build measured and did not measure depending on timing.

Fix, in `orion-android-src/gate/run.sh`: the block that needs the line force-stops and cold-starts the
app itself, then reads what that launch logged. Any gate that greps logcat has to own the moment the
line was written.

## Read a single JS round trip until it answers

Same gate, same day. `innerWidth` came back 0 on a cold emulator while the page was still loading, and
the run failed a layout check on a shell that was laying out correctly. The probe now polls for up to
45 seconds. One sample of an asynchronous value is not a measurement.

## The opening screen has to be in the first HTML, and its mark has to be in the document

A splash inserted by JavaScript after the app mounts is always too late, however fast it runs: there
is a frame in which the interface is visible without it, which is exactly what people see as the app
flashing and then an animation on top.

A splash that paints immediately can still show a blank surface while its own logo downloads, when the
mark is `<img src="/icon-512.png">`. Embed the mark as a data URI (256 px, about 5 KB) so it arrives
with the document, and drop entrance animations on the mark: a scale-in from 0.92 reads as hesitation.

The bar, measured on an app that passes: the mark is present on the second painted frame, with at most
one frame of background before it. Prove it with a throttled cold load captured frame by frame; a
screenshot taken after load proves nothing about this.

## A repo that derives versionCode from versionName will refuse a dispatch that disagrees with it

EON, 2026-12-07. A staged tree carried versionCode 11210 with versionName 1.12.7. This repo computes
the code as major*10000 + minor*100 + patch, so 1.12.7 is 11207 and the build refused the pair.

The wrong fix is to bump the tree: `tests/versioncode-floor-regression.mjs` requires the committed
gradle file to sit exactly on `tools/published-versioncode.txt` and to be refused if rebuilt as a
release, so bumping it makes that test fail instead. The right shape, which ORION already uses: the
tree stays on the published number, the dispatch carries the new version and code, and the workflow
stamps them into the build.

## A rule that reads as "nothing left" can exempt the exact case it exists to catch

PRISM Android Arabic gate, 2026-12-09. Three runs, three versions of the same mistake, each one a number
that looked like a measurement and was not.

The first sampled the page as soon as it answered and reported lang=ar with 29 English labels. The sample
still had "Preparing..." in it: the page was mid-load, and a half-built page reads exactly like a
translation defect. A gate that judges a painted language has to wait for a settled page - two identical
reads a second apart - and say NOT MEASURED rather than FAIL when it never settles.

The second counted any line with a Latin letter as untranslated copy, so it failed a correct build on the
timeline's V1 and T1 track labels and the AA+ text size control. A line is English only if it carries a
real word: three or more Latin letters, or a short word that is genuinely copy (OK, NO, ON, OFF), and
never a token touching a digit or a "+".

The third is the one to remember. "A line with Arabic anywhere on it is not English" is right for the
English-painted count and wrong as a total statement, because a line reading Arabic-then-English - an
Arabic label with an English word still inside it - passes that rule silently. That is the half-translated
string the gate exists to find. It now has its own counter, reported as a list before it is allowed to
fail a build: the first version of a new counter is usually wrong somewhere, and a list is easier to judge
than a red run.

`tools/device/arabic_check_test.py` holds the cases that pin all of this down, and it runs in the workflow
before any emulator boots. Writing it forced the checker to stop calling sys.exit at import time: a filter
that cannot be tested on a runner with no device is a filter nobody can trust.

## A gate that reads one moment of a page cannot see the strings that live in the others

PRISM, 2026-12-09. The Arabic, Hebrew and Japanese gates all read a settled page: the app is open, the
first screen has painted, and the counter asks how many of the visible lines are in the script the
locale asks for. All three of them passed. A phone screenshot of the Stream screen the next morning
carried a toast reading "PRISM was updated" in English, on an Arabic page.

That string is real and it is in the shipped page. `index.html` fires it when a new service worker takes
control, which is what an open tab does when a build is deployed underneath it. It was hardcoded, while
every other toast in that file goes through `T()`. No launch-time gate can reach it: at launch there is
no update to announce. The line beside it, "Language pack unavailable, showing English", has the same
shape from the other side - it exists only in the moment a pack fails to load, which is a moment no gate
visits either.

Count what a person can see, not what one screen shows. A gate measures the app at the moment it looks.
Anything that appears only after an update, a network failure, a permission prompt, a first launch or in
a dialog is outside it by construction, and those are exactly the places an untranslated string survives
for months while the gate reports zero English. Walk the states the app can enter, write down the ones no
gate visits, and keep that list next to the gates instead of reading a green as a clean surface.

### The moments this app has

A gate reads one moment. This is the list of moments PRISM has, and which of them anything reads:

| moment | what a person sees | read by a gate |
| --- | --- | --- |
| a settled launch | the first screen | yes - the device gate, per locale |
| a new build replacing an open tab | the update toast | no |
| a language pack failing to load | the fallback toast, then English | no |
| first launch | the intro card | no |
| export running, export failing | the progress panel, the failure toast | no |
| a save failing | the save toast | no |
| sample clip generation failing | the sample toast | no |
| auto-caption upload | progress, then its failure states | no |
| Drive connect, upload, failure | the Drive panel's states | no |
| an update being available | the update dialog | no |
| being offline | the offline banner | no |
| a scheduled marker firing | the marker toast | no |
| the About, Appearance and Projects dialogs | whole screens of text | no |

The key-set check (english-identical) is the only thing that covers a string in those moments, and it
covers it by key, not by paint. A string with no key at all is invisible to every check in the repo,
which is why the update toast survived three green language gates.

### Known gap: strings outside every gate

Five user-visible strings are translated only in the inline tables (`en`, `ar`). The 96 pack files are
keyed by the English source string, so a key a pack does not carry falls back to English.

| key | English | packs |
| --- | --- | --- |
| `t_updated` | PRISM was updated | 96 owed |
| `t_exportFailed` | Export failed | 96 owed |
| `t_saveFailed` | Could not save the file | 96 owed |
| `t_sampleFailed` | Sample failed: | 96 owed |
| `t_packFallback` | Language pack unavailable, showing English | 96 never - dead by construction |

384 pack entries are owed to the contextualised translator pass. The fifth row is not debt and must not
be chased: `t_packFallback` is shown only when a pack failed to load, so the pack that would carry its
translation is the one that is missing. It can only ever be translated from an inline table, and its 96
pack entries would be written, shipped and never read.

## A published release must prove the commit it came from, and the tag is not the proof

9 December. `lucid-android-v1.9.95` was published carrying an APK built from a branch-only experiment,
`07a0541b` on `feat/wifi-panel-1.9.95` ("the task opens the system Wi-Fi panel instead of reading
Settings"), whose engine deliberately does not press the Wi-Fi switch and whose gate asserted that it must
not. The tag itself points at `d30f21bc`, a different commit that does not contain the experiment at all.
Nothing in the release page, the tag, the asset name or the download feed said so. Six hours later that
APK was chosen as the "known-good control" for a pair gate, on the strength of its name and a green run,
and its failure was read as the product's.

The tag is a check that is present, non-empty, plausible, and cannot go red for the thing it names. The
proof has to come from the artifact:

- the APK carries its own build identity, stamped at build time: commit, versionCode, versionName, the
  payload id it was packed from, and the run id that built it;
- the release step reads that identity out of the APK and compares the commit against the commit the tag
  points at, and refuses to publish when they disagree. The comparison is exact: the tag points at the
  commit the artifact was built from, or the release is invalid. Containment is not a pass - a tag that
  names a later commit than the APK's source labels a range, not a file, and a range cannot prove what was
  built. If containment were enough, every release would pass as soon as main had moved once and the check
  would be back to being unable to go red for the thing it names;
- a control build is only a control when its identity is read the same way. "The control passed" is worth
  nothing without saying what the control was.

The same rule applies to every product's APK and desktop package: a tag that names a commit the artifact
does not carry is a claim about provenance that nobody checked.

Sweep of the LUCID Android releases on 9 December, tag commit against the commit the APK was built from:

| release | tag commit | built from | verdict |
| --- | --- | --- | --- |
| `lucid-android-v1.9.95` | `d30f21bc` | `07a0541b` (branch-only experiment) | DISAGREE - the tag does not contain the built commit |
| `lucid-android-v1.9.96` | none (draft, never tagged) | - | never published |
| `lucid-android-v1.9.97` | `c823f9f0` | `4bd8f3e5` | DISAGREE - the tag is a later commit than the APK's source; it contains the build, which labels a range and not a file |
| `lucid-android-v1.9.98` | `db7d72f0` | `e6967894` | DISAGREE - same shape, and this tag was created by the agent writing this note |

## The check that reads it back, and what it read on 10 December

The rule above was written after the sweep and had nothing enforcing it on the publish side: the build
path creates the tag at the APK's own commit, and then the gate published a release whose tag nobody
read again. `tools/release/verify-release-exact.sh` is that read. It takes three facts from the release
itself, never from the build log:

- the commit the tag ref names, peeling an annotated tag to the commit it points at;
- the asset's sha256, against the checksum the release also carries as `<asset>.sha256`;
- the commit and `versionName` in the APK's own `assets/build-identity.json`.

All three must name one commit and one version. A disagreement prints both values and exits 1. A
release or asset that cannot be read exits 3, and 3 is a refusal to publish rather than a pass.
`lucid-control-gate.yml` runs it on the draft before `--draft=false`, so a refusal leaves the release a
draft, and again on the published release.

Two details that cost a measurement to learn:

- a draft has no tag ref on GitHub's side, and `releases/tags/<tag>` answers 404 for it even to a token
  that can see the release. The by-tag read therefore falls back to the release list, because the draft
  is exactly the state the gate publishes from;
- the identity's version field is `versionName`. An earlier version of this check read `.version`, got
  an empty string and skipped the version comparison - a check that could not go red for the thing it
  named. A missing version is now a refusal.

Read on 10 December against the live draft `lucid-android-v1.10.2`: tag commit `fff8f9a9`, asset
sha256 `9a943ecd...548b07d`, identity commit `fff8f9a9` and versionName `1.10.2`, all agreeing. The
published `lucid-android-v1.9.97` cannot be checked this way at all: its APK carries no
`assets/build-identity.json`, so the identity that would prove its commit did not exist yet when it was
built. That is why the sweep above had to be done by hand, and it is the reason the identity lives
inside the APK from 1.10.x onward.

## A duration is only a measurement of where its clock started

On 2026-12-10 three LUCID Island runs on three commits printed the same line and nobody could say what
it meant:

    [pipe] op=state took 599976ms answered=True
    [pipe] step=notify start=14:21:02.245

Read as a measurement it says the app answered the state op after ten minutes and then stopped
answering. Read against the code it says something else. `Invoke-Pipe` in `verify-island.ps1` writes the
request and flushes it, and only then computes `$deadline = now + $timeoutMs`. `Invoke-PipeTimed` starts
its clock before calling it. So the 599976ms was spent inside `WriteLine`/`Flush`, and the reply window -
five seconds, the function's default, because the state, notify and state2 calls pass no timeout - had
not started yet. The reply arrived inside that window, which is why it reported `answered=True`.

Three things follow, and they are the reason this is written down beside the draft-404 note above:

- `answered=True` meant "a line whose id matched arrived inside the window", not "the app replied". The
  window began after the write returned, so the number attached to the op was never the op's reply time.
- The reads were never the suspect: `LinePump.TryRead` is `BlockingCollection.TryTake(out s, timeoutMs)`,
  a bounded wait, and the harness self-test already proves it times out cleanly. A stall in a bounded
  read is not a candidate; an unbounded write is.
- The ten minutes belong to something outside the harness - the app stopped reading the pipe, and the
  write blocked once the buffer filled. A constant that lands twice within 60ms of 600000ms is a
  ten-minute timer somewhere, not weather.

What makes the difference, for anyone writing the next one of these: print the write and the reply
separately and print the window with them (`write=... reply=... window=...`); bound the write the way the
bridge conversation already is, so a write that can hold a run is an outcome rather than a stall; give
each attempt a unique id so a late reply to an earlier attempt cannot match; and count the lines that
will not parse instead of `catch { continue }`, which makes a broken reply look exactly like silence.

The fixes went to the island lane's branch, which already had the write deadline and the `> / <` lines
by the time this was read, and not to main's copy of the file. One harness, one place to change it.

## This rule makes lucid-web-deploy fail on purpose

`tools/release/version-has-release.sh` refuses a deploy whose `version.json` names a version with no
published build behind it. On 10 December the label was moved back to 1.9.97 for exactly this reason,
and until an Android build at a later version passes its own provenance and device checks, every
`lucid-web-deploy` run will stop at that step.

A red there is a refusal, not an outage. The step prints either

    FAIL: there is no lucid-android-v<version> at all, so <version> is advertised with nothing installable behind it.
    The newest published Android release is <tag>. Publish a build at <version>, or move the label back to a version that has one.

or the same with "exists only as a draft". There are two ways out, and no third:

- publish a real build at that version, after `verify-release-exact.sh` passes on the **published**
  release - not on the draft, because the draft is the state the release is in before anything has
  agreed to it; then move the label forward in the same commit that moves the desk package;
- or move the label back to the version whose build is already published, in its own commit, with the
  desk package - which is what 1.9.97 was.

Do not fix it by publishing an untested APK to satisfy the gate. The gate exists to stop a version
claim outrunning what a phone can install, and an untested APK is the claim without the evidence.

## A field that is absent must fail, not pass quietly

The same family as the Al-Mahdi gate's `padTop` grep, which looked for a line the app had never
printed and passed because nothing was found, and as the Windows dump row's empty `sample=`, which
read as a sample of zero. A check that reads a field, gets nothing, and moves on is a check that cannot
go red for the thing it names.

`verify-release-exact.sh` had this in its first version: it read `.version` from the APK's build
identity, the field is `.versionName`, and the version comparison was skipped on an empty string. The
read said "version none" and passed. An absent field is now a refusal, and a missing version is
reported as a refusal in its own words.

The general form: after reading a value you intend to judge, assert it is there before judging with it.
An empty read is a COULD-NOT-MEASURE, never a zero and never a pass.

### jq -e says yes to nothing

The empty read has a mechanical form that hid in plain sight for months. `jq -e` exits 0 when it is given no
input at all: it produced no output, so nothing failed. So every check that pipes a fetched body, a command
substitution or a file into `jq -e` and reads the exit status as a verdict PASSES when the fetch returned
nothing, when the variable was empty and when the file was never written. Measured on 2026-12-16 against a
host that does not resolve:

    printf '' | jq -e '[.. | strings] | index("lucid-desktop-v9.9.9") != null'   # exit 0

which made `ask-feed-rebuild.sh` print "the feed carries lucid-desktop-v9.9.9 after 0s" for a feed it had
never read, and made its own COULD-NOT-RUN branch unreachable. A missing file is safe (jq exits 2); an
EMPTY one is not. The guard lives once, in `tools/release/jqbody.sh`, rather than as a `[ -n ... ]` at each
call site: the next person copies the pipe, not the guard.

### A count of unmeasured things has to name them

`check-download-links.py` printed "76 of 78 door(s) answered; 2 could not be measured" and stopped. That is
a progress bar pretending to be a finding: it took a reader noticing the number, and then a second pass, to
learn that the log could not say which two doors they were. Any check that reports a count of things it
could not measure must print each one with the identifier a person can act on and the reason it gave -
`UNMEASURED lucid/linux -- timed out after 8s` - because the count is the shape of the gap and the names
are the lead. The same rule applies to a count of things that DID fail: the first ten named, never only the
total.

### Two records of one fact need something that compares them

The feed document and the site's pin table are two records of the same fact - what a product's current
release is - and the deploy is the only thing that compares them. On 2026-12-16 LUCID 1.10.65 went public on
every platform, the feed named it on all four rows, and the downloads-site deploy stopped:

    STOP: install/versions.json differs from HEAD.
      lucid/mac: this build lucid-desktop-v1.10.65, HEAD lucid-desktop-v1.10.64
    The feed moved and this build followed it. A pin decides what the store tells a person to install, so it
    goes into a commit before it goes to a site.

That refusal is exactly right - a pin nobody committed must not reach a store - and for three hours it read as
a broken site, because the run was red and the only sentence saying "this is a commit owed" was forty lines
into a deploy log. A correct refusal still has to say what it is asking for, in the run's own verdict, not
only in the evidence above it.

The general rule: when two records describe one fact, name the thing that compares them, and make its refusal
name the commit or the action that would settle it. A comparator that can only say "they differ" leaves every
reader to work out which side is wrong.

### "Did not answer" and "never answered" are different failures with different owners

The door check keeps two buckets, and collapsing them into one "2 failures" is how the wrong person gets
sent. A door that answers an error is a dead link on our own page: our artifact, our fix, and it fails the
run. A door the network never answered is a measurement that did not happen: nobody knows whether that link
works, the fix is another run, and it exits 3. The numbers are the same; the owners are not. Keep the
buckets, and say in the red which one it is.

## Older releases cannot be proven this way

`lucid-android-v1.9.97`'s APK carries no `assets/build-identity.json`. The identity that would prove
which commit a build came from did not exist when it was built, so no read can establish its commit
from the artifact. The historical mismatches in the table above (1.9.95, 1.9.97, 1.9.98) are therefore
**explained and closed, not fixed**: they cannot be re-proven, and rewriting their tags to make them
true would be worse than a tag that says it is wrong. From 1.10.x onward the identity travels inside
the APK and the read is possible; that is the line between the releases that can be checked and the
ones that can only be described.

## A stub the test invents proves the path the test imagined

The press row's notice has ten fields. On 10 December it was measured on two commits, and the pair is
the lesson.

`b653def5` (run 48477175844), the first run carrying the empty-value guard:

    failed | a notice field is not a value ... | pressed=invoke |
    element=(BUG: the case ran and produced nothing for this field) |
    automationId=(BUG: the case ran and produced nothing for this field) |
    label=ولا حاجة -> اتحفظ | ... | presses=5 without_rect=3

Eight fields carried their values, two carried nothing, and the row said so instead of printing a
blank. The cause was in the fields: `ps/uia.ps1`'s invoke path returns the flat Describe object plus
`ok`, `pressed` and `reason`, so `$press.name` and `$press.automationId` exist and `$press.element.name`
does not. Both call sites read the second form, so those two fields had been empty in every run since
they were added, and the row was green through all of them.

The test that shipped beside the row could not catch it, and that is the part to carry: it built its own
stub press object with whatever member names the call sites asked for. A stub the test invents confirms
the property path the test imagined. That is the harness that composed its own output, one level down:
first a test that built the notice itself, then a stub that mirrored the caller's assumptions.

`0cc658bd` (run 48480513150), with the stub built from the members `ps/uia.ps1`'s Describe block
actually returns, read out of that file at test time:

    passed | six cases ... | pressed=invoke | element=احفظ | automationId=saveGood |
    label=ولا حاجة -> اتحفظ | effect_visible=True | not_found=not_found |
    past_end=index_out_of_range count=2 | stale=tree_changed differs=automationId,rect |
    would_have_read=غلط | menu=invoke expand=Expanded | presses=5 without_rect=3

All ten are values. Both directions are held: with `element` put back to `$press.element.name` the node
test fails with "these can only ever be empty: ["$press.element"]", and the PowerShell test fails naming
the members the result does have.

The rule: when a test stands in for a component, build the stand-in from that component's own
definition - read it out of the file, at test time - and make a mismatch name what the component does
have. A stub written by hand from the caller's side is a second copy of the caller's belief.

## A check whose condition is a substring of the thing it proves will be satisfied by something else

10 December. A wake that was meant to hold until the APK-artifact lane reached main tested for that lane
with `grep -c upload-artifact .github/workflows/stash-build.yml`. The lane it waited for was an opt-in
step uploading an artifact called `stash-test-apk`. The test went true the moment a different step landed,
a keep-gated upload of `stash-apk`: a substring match for the same tool, and not the lane. Had the wake
been one step less careful it would have dispatched a build and then hunted an artifact name no run was
producing.

The test is now the exact fact - the input that asks for the upload (`inputs.keep`) and the name the run
has to produce (`stash-apk`) - because those are what the consumer of the artifact reads.

The same day produced two more of this family, and they are the same mistake in different clothes: a
single pixel read out of a screenshot and used as if it were the plate it was being compared against, and
a payload checked against a list taken from that payload, so the only answer it could ever give was
agreement with itself.

The general form: name the fact in the check the way its producer names it, and prefer a value the
producer cannot derive from itself - an artifact name the run must upload, a digest it must match, a field
that must be present. A condition that shares a word with the thing, and not the thing, is a check that
will one day be satisfied by a neighbour.

## A 200 is a fact about a record, not about the site

10 December. datum-dl had single-page-application handling switched on, which answers an unknown path with
`index.html` at status 200. Every existence check that asked "does this route answer?" said yes, including
for routes that did not exist, and the deploy readback was one of them: it counted a 200 as a healthy
route and would have called a deploy that published nothing a success. The readback now parses the JSON
and checks the content-type, because those are facts about the body rather than about the answer.

The same day produced the same mistake one layer up, which is why this rule is written down. The feed
deploy run 48532929786 came back SUCCESS in 36 seconds. Its decide job generated the feed, compared it to
the live one on the seven fields it had always compared, found them equal, printed "the live feed already
names every published build" and skipped the deploy. The generator had just learned to write two new
fields; the comparison could not see them, and the run's own conclusion was that there was nothing to do.
Green, and the fields never reached the file.

The rule: a status, a count or an exit code is evidence about the last thing that ran, not about the thing
you wanted. Ask what the run measured and name the field, the body or the file that proves it - and when a
gate's whole job is to decide whether work is needed, give it a way to notice that the writer changed,
because a comparison built from the writer's old shape cannot see the writer's new one. The feed now
carries `generator`, a hash of the generator's own source, and that is the one field that changes exactly
when the writing changes.

## A floor applied to a file that was never meant to be big

10 December. The pre-deploy check refuses any `.html` below 1000 bytes, because a 0-byte deploy reached
production once and a file that exists and is empty passes every existence check. Pointed at the downloads
directory it refused the deploy: `404.html` is 798 bytes. A 404 page is small by design, so the check
turned "is this a page" into "is this file big" and blocked a correct deploy - and would have blocked
every future one.

The rule: a threshold is a statement about a class, and it is only true of the class it was measured on.
The floor belongs to the entry pages a person lands on (`index.html`, `all.html`, the file the caller
names); every other `.html` is held to the one thing that is true of all of them - it must not be empty -
and its size is printed so a truncated companion file is still visible in the log. `--self-test` proves
all four directions: a 15-byte entry page refused, a 2,215-byte one accepted, an empty 404 refused, a
798-byte 404 accepted.

## A guard is only a guard if it is on every path that can write

10 December. The feed learned to carry `checkedAt` and `checkedSha256` - what the link check actually read
at each row's URL, and when - and the deploy that publishes it was proved end to end: run 48534605930
green, the live URL read back, 63 of 63 rows carrying both fields, and on every row the stated sha256
equal to the hash the fetch produced. Twenty-two minutes later the same URL read 0 of 63.

Nothing was wrong with the proof. It was on the path I had built. Five minutes after it landed, a LUCID
Android release published, and `feed-freshness.yml` - a `*/15` cron whose whole job is to notice that the
live feed is behind - generated the feed with `derive-downloads.mjs` and no `--check-links`, found the live
feed behind (correctly: a release had landed), and deployed its own generation over mine. Every row lost
the two fields, and the run was green.

The rule: before calling a guard done, list every writer of the thing it guards, not the writers you were
thinking about. Here the writers were `downloads-page.yml`, `feed-freshness.yml`, `dl-worker-deploy.yml`
and `feed-on-release.yml`; I had only ever looked at the first. The cheap way to be sure is to put the
guard where the writing happens rather than where the caller remembers to ask: the generator should refuse
to write a feed that drops a field the live feed carries unless the caller says so explicitly, and then no
future publisher - a cron, a lane's script, a workflow written next month - can silently delete a
confirmation the live feed already had.

A second corollary, from the same hour: the freshness cron must not publish at all. It should dispatch the
one workflow that generates with the check and deploys, because "one publisher, one path" is the only shape
in which a guard on that path is a guard on the artifact. The cron stays cheap by asking, not by writing.

## Verdicts withdrawn on 10 December, because the instrument was wrong

A verdict is only worth the instrument that produced it. These were recorded as findings against a
product and they are not: in each case the gate could not see the app, and reported that it was not
there. They are withdrawn here so that nobody spends a week on a defect that never existed. Each one
names the product and the run, so it can be checked rather than taken on trust.

| product | run | what it said | why it is withdrawn |
| --- | --- | --- | --- |
| LUCID (`com.aethon.lucid`) | `47775257757` Opening screen gate, green | `NOT MEASURED: no window frame for 'com.aethon.lucid' and no insets log; nothing about the safe area was read` | the safe-area parser matched a window-dump format that dump no longer uses (`tools/release/safearea.py`); the app's window was there and unread. The green did not certify a safe-area measurement. |
| PRISM (`dev.aethongroup.prism`) | `47775284641` Opening screen gate, red | `NOT MEASURED: no window frame for 'dev.aethongroup.prism'` | same parser, same cause. The red was the instrument, not the app. |
| LUCID (`com.aethon.lucid`) | `48574533808` opening gate re-run, 10 Dec | nine strips, each ending `the strip has no frame of the app's own opening mark`; eight reported `39 of 40 frames are not the app's own window`, one `40 of 40` | `frames.py` decided ownership against an `APP_ACTIVITY` that defaulted to `com.aethon.almahdy/`, so every frame `com.aethon.lucid/.MainActivity` owned was dropped as another app's window and the one frame nobody claimed was judged. Fixed in `e86143c2`: the default is gone, an unset value is a harness fault at rc=3, and `opening.sh` passes the package it is testing. |

What these did not do, which a reader needs next to them or will assume the worse case: none of them
published anything. `47775257757` and `47775284641` are runs of `opening-gate.yml` dispatched on `main`, a
gate with no release step, and on 7 December no release in the repository was published at all - the only
release created that day is an untagged LUCID macOS draft that is still a draft. `48574533808` was a re-run
whose only product was a verdict. The instrument was wrong; nothing shipped on it.

Not withdrawn, because it is a real machine fault and it said so: the same 10 December run's
`COULD-NOT-MEASURE: this strip cannot see a launch: one frame's own shutter was 3460 ms (allowed 2000)`.
That strip could not photograph a launch, which is a fact about the emulator, and the gate classified it
as such.

The lesson these share is one line: a gate that does not know which app it is looking at will report
that the app is missing. A default naming one product, inside a gate every product calls, is not
configuration - it is an assumption that reads as configuration.

## A "not found" from a release lookup is not a verdict about the release

Two workflows hit this on 10 December, independently, and each one read the answer as a fact about the
product.

`alhayat-win-install-check.yml`, first dispatch: the job needed the Windows installer out of
`alhayat-desktop-v2.6.2` to run it, and `gh release download` answered `release not found`. The release
existed - it was a draft, published eleven minutes later - and a draft is invisible to a token without
push access, even inside its own repository. The step then threw "no x64 installer on
alhayat-desktop-v2.6.2", which is a sentence about a release that was sitting right there.

The LUCID device gate hit the same wall the same day: `release not found` for `lucid-android-v1.10.8`
while the release existed.

The rule, so neither has to be relearned: a workflow that reads a release either holds push access or
runs after the release is published. And a release lookup that answers "not found" is a statement about
what the token can see. It is never evidence that the release, or the asset, or the product is missing,
and it must not be reported as one.

## A .sha256 file holds checksum lines and nothing else

10 December 2026. `desktop-release.yml` opened the Windows sidecar with `# built on <image>/<build> at
commit <sha>` so the machine would travel with the hash. Two readers of that file broke on it the same
afternoon: `publish-release-asset.sh` read `built` as the hash and `on` as an asset name, and refused
because no asset called `on` existed; `verify-release-exact.sh` took the first line's first field, which
is `#`, and refused a release whose bytes were right. Both refusals were correct behaviour on a file
that was no longer a checksum file.

The rule: a `.sha256` file holds checksum lines and nothing else. Provenance - the machine, the commit,
which lines are container hashes and which are bundle hashes - goes in a sibling file with the same
stem, `<asset>.build.txt`, which nothing parses as a checksum. Parsers keep their defensive skip for
blank and `#` lines anyway: nothing needs it now, and the next person who puts a header in a sidecar
gets a working release instead of a refused one.

**The audit lesson, which is the bigger one.** The first read of this was "four of five readers tolerate
it, so the header can stay". The list of five came from memory and a narrow grep, and it was missing
`publish-release-asset.sh` - the one reader that was actively blocking a release. An audit of readers is
only as good as the list of readers, so the list comes from a grep for the sidecar filename pattern
across the whole repo (`\.sha256|SHA256SUMS`, every file type, workflows included), never from what
someone remembers writing.

## A check compares two records of the same kind

If one side of a comparison is derived from bytes, the other side must be derived from bytes too, and by
the same tool. A commit, a hand-typed number, a version stamped at deploy time and never committed, and a
version written into a file are four different kinds of record. Comparing any two of them answers a
question nobody asked.

**The failure it prevents is silent in both directions**: a correct tree refused, and a wrong tree passed,
and neither looks like a bug in the gate. The first reads as a flaky gate and gets re-run; the second reads
as a green and never gets looked at again.

LUCID, 10 December. The payload freshness step compared the committed `sw.js` - which carries the id of the
last commit that touched it, because the deploy stamps the tree inside its own runner and never commits the
stamp back - against the live site, which serves the id the tree's bytes derive. Both numbers were real,
they described different things, and the gate refused a correct tree. The fix was not a looser comparison:
the tree's id is now derived from its own bytes with `build-id.py --from-tree`, the same tool that reads
the site, so both sides are byte records and the file-by-file comparison still proves the bytes.

**How to build the list of affected products.** Not by reading workflows and remembering what they compare.
`tools/release/products.json` declares, per product, whether its build id is content-addressed
(`content_addressed`) and whether the committed tree carries it (`stamped_in_tree`), and every comparison
site traces back to those two facts. The first pass at the sidecar rule, an hour before this one, produced a
list from memory that was missing the reader that was blocking a release; the second pass came from the
data and was exhaustive by construction. A list of readers or comparisons is only as good as how it was
built.

## A concurrency group does not cover a ref that predates it

10 December. `lucid-island-verify.yml` was given `concurrency: group: lucid-island-verify,
cancel-in-progress: true` after two island verifications ran at once, both launching the app and driving
the same pipe harness. A third run then appeared that the new rule did not touch: a push-triggered run on
branch `lucid-android-v1.10.10` at a commit older than main, created after the block was pushed and still
outside the group.

GitHub reads the workflow file at the run's own ref to decide the run's concurrency group. A run whose ref
was cut before the block existed has no group at all, so it is never cancelled by anything - not by a newer
run on main, not by a newer run on its own branch. The rule covers `main` and every ref cut after the block
landed. It does not reach work already in flight, and it does not reach an old branch or tag.

So when a group is added to stop two runs competing: the refs that can still compete are the old ones, and
the fix for those is to stop dispatching them, not to widen the group. Do not delete a release branch to
tidy a workflow - an old ref running twice is a nuisance, and a release branch is a real thing.

## An instrument that cannot pass is not an instrument

10 December. `dl-worker-readback.yml` compared the deployed aethon-dl script with `worker.js` by string
literals. It stripped comments from the repo copy only. The deployed script is wrangler's bundle: it keeps
the comments, and it adds a `__name(fn, "fn")` call per function, whose string argument lands in the same
literal list. Both asymmetries are structural, so the two lists could never be equal, and the job reported
DIFFER on every run, including a deploy that was perfectly live. The router was in fact serving the family
it said was missing.

The tell was in the job's own docstring: it explained that comments are stripped and functions are wrapped
in `__name`, and then compared lists that those two facts make incomparable. A comparison whose inputs can
never be equal is as useless as one that can never fail, and it is worse, because it reads like diligence.

So: `compare-programs.py` strips comments on both sides, removes the bundler's `__name` call whole, and
compares the remaining literals in order. It states its allowance in the output - a deployed-only literal
that is a bare identifier is the bundle's own machinery and is counted, not hidden - and it names every
literal that differs. Before it is allowed to judge a real pair, `--self-test` runs six synthetic pairs,
three that must come out SAME (identical, bundle-with-comments-and-__name, multipart-wrapped) and three
that must come out DIFFER (a lost family, an invented family, a family emptied out). A comparator that
fails its own self-test fails the job.

The general rule: before a new check is trusted on real data, make it produce both verdicts on data where
the answer is known. If you cannot construct the SAME case, you do not have a check, you have a red light
wired to its own supply.

## A rollback that reports into an old issue has not reported

10 December. `dl-worker-push-deploy.yml` deployed `9ac6ff66c`, its post-deploy readback failed on six
`/latest/orion/*` routes, and it rolled aethon-dl back to `134aa361`. The report was correct and complete:
commit, run link, the words "the worker is answering, so nothing will look broken, but it is serving an
older version of the router than main". It went out as a comment on issue #3, which had been open since the
day before. The run went red. Three hours later the router's staleness was still unknown.

A rollback is the one event in a deploy pipeline that must not be able to happen quietly, because it leaves
production healthy-looking and old. A comment on an issue someone else opened is invisible to everyone who
was not already watching that issue, and a red run is invisible to everyone who was not watching the run.

So the reporting step now opens a new issue every time, with the reason and both commits in the title, the
readback's own FAIL lines quoted in the body (captured to a file by the readback step, because a log line
dies with the run), a copy in the run's step summary, and a `::error title=` annotation carrying the issue
URL, so the run states the rollback in its own words. If the issue cannot be created, the step fails and
says so, because a rollback with no record is the case this exists to prevent.

## Exit codes: 0 pass, 1 fail, 3 could not measure, and 2 is a state rather than a pass

Every gate in this fleet reads three codes: 0 the thing is right, 1 the thing is wrong, 3 the check
could not look. The third exists because "nothing is stale" and "I could not ask" must never share a
line in a log, and the reason a gate is worth trusting is that it refuses to pass on an answer it did
not get.

On 2026-12-11 a fourth was added, in datumhq's `tools/release/assert-feed-newest.mjs`, and it earns its
place only because it is neither:

    2  behind, but the feed could not have known. The feed was generated before the newer release
       existed, so the row is stale and the row is not wrong.

A caller that reads 2 as a pass is wrong in a specific way: it must print the state and continue, and
that print is the whole difference between "behind" and "fine". datumhq's `tools/deploy.sh` does
exactly that - 2 falls through with a line, 1 and 3 refuse the deploy - because that deploy publishes
the site and not the feed.

Two rules follow, and they are why this is here rather than in one script's header:

- do not reuse 2 for a failure. A code that sometimes means "wrong" and sometimes "slow" gets read as
  whichever one the reader expects, and the reader is usually the one who wrote the caller.
- do not collapse 2 into 0. A gate that reports a state as a pass has stopped being able to report the
  state at all.

The same lesson from the other side: `assert-feed-newest.mjs` used 4 for could-not-ask and 3 for a
wrong feed until that day, which is the reverse of every other gate here. Nothing invoked it, so
nothing broke when it changed - but a log that treats 3 as "could not look" would have read "the feed
is wrong" as "the releases were unreachable", which is a silent misread of exactly the kind these
lessons are made of.

## An exit code is not a verdict: when a tool can refuse in its own words, read its words

Two cases, a day apart, the same shape.

2026-12-13, `guard-published.sh`: it unpacks a published artifact with 7z. On an NSIS installer under
p7zip, `7z x` prints `Type = PE`, extracts no file, and exits 0. A guard that trusted that status would
have passed an installer nobody had unpacked. That one was caught, because the guard looks for the
directory it expects instead of for the status, and the reasoning was written into that script's header.
It stayed in that script's header.

2026-12-14, run 49238199138, CORTEX Full's first proving run. `adb shell am start -W -n
com.aethon.omniverse.full/.MainActivity` answered

    Error type 3
    Error: Activity class {com.aethon.omniverse.full/com.aethon.omniverse.full.MainActivity} does not exist.

and exited 0. The proof had been written to fail when that command returned non-zero, so it believed it had
started the app and spent the next two minutes judging the launcher: no paint signal, the opening never
removed, the launcher in focus, the notification listener not registered, the planted notification never
received. Every one of those reds was the harness. The harness named the wrong component because it
composed the activity name out of the package id instead of reading it out of the APK - the same error the
package id itself had already been fixed for an hour earlier, in the same script.

The rule, and it holds for any tool that can answer in words as well as in a status:

    when a tool can refuse in its own words, read its words and fail on them. Its status says whether it
    ran, not whether it worked.

Both were latent for the same reason: the input happened to be right. The plain package's composed activity
name resolved correctly, so the check could not fire until a flavour with a different applicationId was
proved; the 7z case could not fire until an installer was unpacked on a runner whose extractor behaved
differently from the one it was written on. Neither could have been found by asking the tool whether it had
succeeded.

The repair is the same in both places: grep the output for the refusal the tool actually prints
(`Type = PE` / `no resources directory`; `Error type 3` / `does not exist`), and make that a named failure
with the line quoted, beside the exit code rather than instead of it. The exit code still catches a tool
that never ran; only the words catch one that ran and refused.

## An argument passed as separate words is not the argument you wrote

2026-12-14, run 49240750459, CORTEX Full's second proving run. The proof planted a notification for the app
to read with this, which is the shape it is written in everywhere:

    adb shell cmd notification post -S bigtext -t 'CORTEX proof' cortexproof 'planted so the listener has to read it'

Three shell boundaries, one argument list. The local shell strips the quotes, adb joins what is left with
spaces and hands it to the device shell, and the device shell splits it again: the title became `CORTEX`,
the tag became `proof`, the text became `cortexproof`. The device then did everything right. The listener
logged `received 0|com.android.shell|2020|proof|2000` and the page logged `notif event action=posted
key=0|com.android.shell|2020|proof|2000 shade=closed`, then the same key with `shade=open`.

Three rows went red: the listener never received the notification, the event never reached the page, and
the open panel was never seen. Every one of them was a true statement about a tag that was never sent, and
every one of them was a red on a working feature. The reds read as "the app does not read the shade".

The rule:

    a command that crosses a shell boundary is re-parsed on the far side. Send it as one quoted argument,
    and assert on what the far side says it received, not on the string you meant to send.

The repair has two halves, and the second is the one that matters when it happens again. `post_notification`
sends `adb shell "cmd notification post ... '$1' '$2'"` so the device shell sees the quoting. And
`judge_listener` now prints the keys the listener *did* receive, so a mangled argument appears as
`what it did receive: 0|com.android.shell|2020|proof|2000` instead of as "never received". A failure that
quotes the identifier the tool reported is a diagnosis; one that only repeats the identifier you meant is a
guess wearing a verdict.

Same run, same shape, one layer up: the proof dumped the app's services before anything had allowed the
notification listener, and reported the listener as declared-but-not-registered while it was simply not
permitted to bind yet. `cmd notification allow_listener` exits 0 and can change nothing, so the proof now
grants first, reads `secure:enabled_notification_listeners` back, and fails naming the value it got. The
command's status is about whether it ran, which is the rule above; the setting is what the system binds
from.

The same family, twice in one day, and the same fix both times. The tag arrived as `proof` because the
checker assumed the words it sent would survive a shell; the open-panel row then went red on run 49243549401
while printing the line that satisfied it, because the checker assumed `cortexproof-shade` and `shade=open`
would be adjacent when the key is `userid|pkg|id|tag|uid` and the uid sits between them. Neither string is
the checker's to define.

    assert on the fields, not on the adjacency. When a value comes back inside a record, parse the record or
    match across the fields that separate them; an adjacency is an assumption about a string you do not own.

## When a spacing value looks wrong, count the rules that set it before changing one

2026-12-14, CORTEX's home screen: the lowest link sat under the floating dock. The instinct is to find the
rule and adjust its number. The rule was not the problem. Eight rules in app.css set a bottom padding for
`.home.os`, and they disagreed:

    160px   |   84px + var(--sab) where --sab was unset   |   56px   |   8px 0 0   |   104px

which one won was an accident of the order they happened to sit in, and the one that won computed to 0. Adding
a ninth rule with a better number would have joined the pile.

    when a spacing value looks wrong, count how many rules set it before changing any of them. The fix is
    usually to delete seven, not to adjust one - and the one you adjust is the one you will be wrong about.

The same shape as a stylesheet that wins with `!important` and hides four looks: a property set in many places
with nobody owning it. The count is the diagnosis; the number is the symptom.

## "cancelled" is two states wearing one word

11 December. Run 48667566933 (`lucid-build-win.yml`) ended as `cancelled` at 23:37:37Z after 40m13s. The
run object, the job and the steps all say `cancelled`, and none of them names a person, a cancel request
or a reason. The two states it can be only separate in one place: the check-run's annotations, where
`GET /repos/{owner}/{repo}/check-runs/{job_id}/annotations` returned "The job has exceeded the maximum
execution time of 40m0s" beside "The operation was canceled.", and the job carries `timeout-minutes: 40`.
A person cancelling a run produces the second annotation and not the first.

So a timeout and a person stopping a run are one word in the API and one colour in the UI. Anywhere this
fleet reports a cancelled run, say which of the two it was, because a reader who does not check will
guess, and the guess is "someone stopped it", which is a different incident with a different owner. Two
fields that look like evidence and are not: `run_duration_ms` in `/actions/runs/{id}/timing` corroborates
the elapsed time (40.48 minutes here) but says nothing about the cause, and a cancelled Windows job bills
0 ms, so the timing endpoint cannot be the proof either.

The second lesson is the one that made the first one dangerous: a timeout that prints nothing is not a
diagnosis. The step that died was a wait loop of 90 checks, 30 seconds apart, which is 45 minutes of
budget inside a job allowed 40, with about 21 minutes of build before it. It could never reach its own
FAIL line, so the only record of why the run ended is the platform's generic cancellation. A wait's
budget has to fit inside the job that contains it, with room left to say what happened, or the reason
dies with the run. The fix is in known-issues.md, "A publish that waits for the other platform can only
end as cancelled".

## A tag that resolves to two releases is a key that is not unique

11 December. The asset immutability check reported eight new assets on `eon-desktop-v1.12.11` - a
published release whose bytes had not moved - and one finding it had never printed before: the tag
carried two releases. Ids 474917758 and 474917763, five apart, same name, body, commit and author,
both published at 09:07:35Z, both created at 09:05:32Z. The first holds the eight files; the second
is empty. Two jobs had asked whether the release existed, both were told no, and both created it: the
window between asking and creating is the whole defect, and nothing in the path counted afterwards.

The check was right and its key was wrong. It keyed by tag, the tag answered with the empty twin, and
the eight files it had already recorded then looked like they had appeared on a published release. A
key that is not unique records a guess.

Fix: `publish-release-asset.sh` counts every release carrying the tag before it uploads - drafts
included, because the tag endpoint hides drafts and a duplicate draft is the same second row - and
refuses unless there is exactly one, naming both ids and which one the tag endpoint serves. Zero
releases fails too, and an unreadable listing is COULD-NOT-RUN rather than a count of zero. The empty
twin was deleted, having held no assets, so no download and no link depended on it.

The reading rule: `GET /releases/tags/<tag>` answers about one release and cannot see a twin, so
anything that reasons about "the release for this tag" has to list and count, not resolve and trust.

## The record was the right idea running in the wrong place

11 December. Workflow hygiene runs on every push with `cancel-in-progress`, and the job that wrote the
supersession record - "this commit's run was cancelled, run N covered its tree" - was the last job in
that same workflow. So a push that cancelled a run before that job started left the commit with no
record and no verdict, and nothing said so. Measured with the Actions API: of 98 hygiene runs since
04:00Z, 54 concluded cancelled and 13 success; of the 98 commits after the last completed sweep, 33 had
a completed run of their own, 34 had a record naming one, and 31 had neither.

The thing that produces the evidence lived inside the thing that can destroy it. That is the same shape
as a gate that clears the log before reading it, and as a baseline keyed by a line number: the mechanism
is correct in isolation and placed where its own subject can remove it. The fix is placement, not
logic - the record now lives in `hygiene-coverage.yml`, one job, no cancel-in-progress, its own
concurrency group - and the record says "cancelled before any job ran, nothing measured" when that is
what happened, because an absent record and a record of absence are different facts and only one of them
is usable a week later.

## Three gates that could never pass, in one shared file, found by a release failing

11 December. In one evening the shared publish path produced three defects of the same shape, and none of
them was found by reading the code - each was found by a real release failing:

- a `#` inside a line-continued command commented out the `||` after it, so a fresh version ran a bare
  `gh release view` under `set -e` and every leg died with exit 1 and no output (c1a117db);
- `payload-provenance.sh` derived its release prefix with `sed 's/-v[0-9]*$//'`, which leaves a
  commit-suffixed tag untouched, so the guard compared nothing and passed (41155581);
- `tree-version.sh` refused a product whose entry `products.json` does not have, while its own header
  promised that case as a SKIP, so three products could not publish at all (779b71ef).

What they have in common is not a module: it is that each gate had a path it could not execute, and **a path
that cannot execute reads exactly like a path that passed.** The swallowed `||` only fails on a tag that
does not exist yet. The prefix only misbehaves on the tag shape that lane uses and no other. The refusal only
fires on a product whose entry is missing, and every product tested so far had one.

And the rule that follows, which is how these got found rather than how they got fixed: **each fix lands with
the case that fails against the old code, not merely a case that passes against the new one.** A fixture that
only proves the new path is shaped like the one lane that works - which is exactly how the payload prefix
survived: its self-test exercised numeric counters, the one tag shape that functioned.

## A matcher written against a remembered string, and a refusal that reads like a fact

11 December, building the emulator-provenance check. Two traps, both in the reading of a log, both of
which would have left a green check that never fired.

**The flag.** `gh api .../actions/jobs/<id>/logs` refuses to write a log that contains terminal escape
sequences, and it says so on stderr: `the response contains terminal escape sequences; pass
--allow-escape-sequences to output it anyway`. A check that treats any non-zero read as "the log is
unreadable" exits 3 on a log it could have read, and since job logs always carry colour codes, it exits
3 on every job. The flag is `--allow-escape-sequences`, and it has to be on the read itself.

**The string.** The shared action's success line is `PASS: installed emulator on attempt 2 (version
read: 37.3.10, pinned 37.3.10)` - there is no "of 3" in it. A matcher written for `attempt [0-9]+ of
[0-9]+` never fires, and a check whose matcher never fires reports nothing wrong with anything. Take the
string from the source that writes it, or from a real log, never from memory of what it said.

Both traps are cases of the rule at the top of this file.

## A job cannot read its own log, so a provenance check is a separate job

11 December. The emulator-provenance check has to be a job of its own that `needs:` the publishing job,
not a step inside it: GitHub publishes a job's log when the job completes, so a step reading its own
run's log finds nothing while it is still running. Every lane that wants this check on its publish path
has to add a follow-on job with `needs:` and the publish input as its condition - not a step at the end
of the publish script. The wired example is the `provenance` job in `forge-android.yml`; the check itself
is `tools/release/emulator-provenance-gate.sh`, and its reference case is run 48728965616.

## An assertion between two derived values passes when both derivations fail

11 December. The publisher resolved a sidecar's file with `[ "$(basename "$cand")" = "$(basename "$n")" ]`.
Two empty names are equal to each other, so when the sidecar line named nothing and the upload argument
was empty, the comparison was true, the loop resolved a path that does not exist, and the hash that
followed verified a file against a line that described nothing. The empty-verdict gate found it on the
head of main the same night, next to one carried finding of the same shape.

The general form, because it will come back: a guard between two derived values is not a guard on
either derivation. Both names are now read into variables, each asserted non-empty with its own
message, and only then compared - so a failure in either derivation stops the check instead of making
two failures look like agreement.

The same night, a second lane and a different file found the same shape, which is why this is a habit of
the language rather than one file's mistake. `payload-provenance.sh`'s self-test asserted that the payload
digest moved when a payload byte moved, by comparing two `payload_digest` values read back out of records
the function had just written. An empty record and another empty record have the same digest, so a
`record_core` that wrote nothing, or wrote one with its assets dropped, satisfied the comparison - two
failed derivations looking like a measurement. The case now reads the record itself: the file exists, and
it carries the manifest's own version, tag, web build and asset hash, before any digest is compared
(`ef1b2e6c`).

Two instances in one night, both in checks whose job was to catch a silent pass. The question to ask of
any comparison is not "do these agree" but "what would have to be true for each side to be empty, and does
this comparison notice".

## A workflow that takes a subset of another ref's tree is a list, and the list drifts

11 December. `lucid-build-win.yml` builds the app from `gate-lucid-v58-desktop` and takes the release
tools from `main` with `git checkout origin/main -- tools`. The NSIS template guard landed in
`gate-common/`, so run 48729348774 stopped on the build's own first line: "gate-common/nsis-template-guard.sh
is not in the tree this run checked out, so the NSIS template is unguarded and this build must not
proceed". The guard was right and the plumbing was missing - the third time an edited list has bitten
this step, after a per-file list that had to be edited every time a gate was added.

The fix was `tools gate-common` in both workflows that do this, but the durable form is the rule: when a
workflow takes part of another ref's tree, the set is named in one place and the workflows read that
place. A list of directories written into each workflow drifts the moment a gate lands in a directory
nobody thought to add, and the drift reads as a failed check rather than a missing file.

## A gate that fetches its own rules at runtime fails when the network does

11 December. The red-reporter read `tools/ci/run-verdict.sh` from main on every cancelled subject run,
so the rule it applied was always the current one - and every report depended on a network read. When
the App installation's API budget was exhausted at 06:44Z, that fetch failed, and the reporter turned
the failure into a red of its own: 19 of the 40 reds it produced in an hour were a quota blip wearing a
gate's badge. The path that paid for it was the commonest one it has - the push path cancels most of its
own runs, so cancelled subjects arrive constantly - which means the reporter did the most reads on the
path that mattered least, and spent the budget the publish steps needed twenty minutes later.

A reporter may not manufacture a red out of not being able to read something. The rule now lives in the
workflow as ten inlined lines, the tool keeps the full mapping and its planted self-test for the sweep
and the local gates, and the only ways the reporter ends non-green are a real red in the subject run or
a named inability to read that run's jobs.

## A bound smaller than the data does not fail, it answers

11 December, twice in one night. The reporter read a run's jobs with `per_page=100` and, for a cancelled
run, concluded "nothing to report" when that page held no failed job - so a run with more than a hundred
jobs would let a red sit on page two and the branch would answer nothing. And the asset baseline keyed
by tag answered with the empty twin of a duplicated release and reported eight real files as new. Neither
check failed. Both were confident, and both were answering a question about less data than the question
named.

The rule for every lane that reads a list: compare what you read against the total the API reports, and
when the page does not cover the whole list, say COULD-NOT-RUN naming both numbers. Never draw a
conclusion from what fit. A pagination cap is not a safety limit on effort; it is a silent edit to the
data.

## A 404 from the one endpoint you asked is not the object's absence

11 December. `deploy-version-has-release.sh` asked `releases/tags/lucid-desktop-v1.10.15` and got a
404, so it refused the LUCID web deploy with "the tree says 1.10.15 and no release exists for it". The
release exists. It is a draft, and that endpoint answers 404 for a draft - measured on the same tag
within a minute: `releases/tags/...` returned 404 while `releases` listed the tag with `draft: true`,
and the published `lucid-desktop-v1.10.13` returned 200 from the same endpoint. The refusal was right
in effect, because nothing was deployed, and wrong in its reason. It sent the reader to "publish the
release or move the tree back" when the state was "a drafted build is sitting there unpublished", and
it hid the fact that the check cannot see the one state the lane is usually in.

This is the same shape as the missing-`gh` refusal a week earlier: a source that cannot represent a
state answered, and the answer read as a fact about the object. A draft, a private object and a
rate-limited call all come back as a status the check was not written to interpret.

The rule: a check that reports absence must name what it asked and what came back, and when the only
source it asked cannot represent the state it is asking about, absence is not a finding. The honest
line names both halves - "the tags endpoint answered 404 for `<tag>`; the release list shows it as a
draft". Do not fix this by letting a draft pass: a draft is not a deploy, and the site must not serve
ahead of a downloadable build. Fix it by making the refusal say which of the states it actually saw.

## 11 Dec 2026 - a harness verdict about a process has to consult the process

`lucid-island-verify` reported, for hours, that the app "stopped answering after the handshake". Two lanes
went looking for a listener that was never started and a message loop that ended after the first dispatch.
Neither existed. The workflow had been setting `LUCID_ISLAND_DEBUG=1` and pointing `LUCID_ISLAND_DIAG` at
`verify-out/<sha>/pipe-diag.log` all along, and the uploaded artifact said the app was listening, that its
heartbeat lag never passed 14ms, and that it answered an op with `reply ok=true`. The evidence that settled
it was already uploaded and nobody had printed it.

The real defect was on the harness side: it connected to `\\.\pipe\lucid-island-v1` without proving which
process was on the other end, so an older instance still listening on the same name answered the banner and
was then killed, and every row after it described that dead instance. A client attached to the wrong
process produces the same words as a product that does not read its pipe.

Two rules, both now in the code rather than in this file:

- A verdict that a process stopped answering is not a measurement until that process's own log has been
  read. The verify workflow now prints the diag tail into the run log, because an artifact nothing reads
  is worse than no artifact: its existence makes the team believe the evidence was reviewed.
- A harness that claims a process is silent must be able to name the process it was talking to. The banner
  carries `pid`, the handshake passes only on a match, and a missing pid or a different pid is
  could-not-run with both pids printed - not a pass, and not a claim about the product.

`banner.pid` drives the judge against four planted banners, including the old one with no pid that used to
pass, so the new branch is proven to fail the code it replaced. A check that has only ever passed has the
same shape as the diag log nobody read.

## 11 Dec 2026 - an assertion that has never passed is a suspect, not a verdict

`agent.timer` required `ok=true` **and** `result.accepted=false` for an unknown action. No correct reply can
satisfy both: the app answers an unknown action with `ok=false` and `error=unknown_timer_action`, which is
right. The row was red on every run since it was written, and nobody saw it because it sat next to a pipe
that had a different defect and the row's own output blamed the app.

The tell is always the same: the check has never once passed, and its neighbours are louder. So before
reading such a row as a result, ask whether any correct implementation could satisfy the assertion. If the
answer is no, the check is the defect, and it has been hiding whatever the real state is.

Two shapes of this found in one night: an unsatisfiable assertion (`agent.timer`), and an assertion that
compared the wrong thing and so could only pass by accident (a banner with no pid accepted as proof of which
process answered). Both are now driven by planted cases - `banner.pid` fails the old banner, and the timer
row prints all three replies it compared so the next reader can see the mismatch instead of a verdict.

The companion rule for harnesses: a check that opens its own connection writes through a writer for that
connection. Three checks opened a fresh client and then wrote through the previous check's writer, whose app
had been restarted, so they failed at Flush with "Cannot access a closed pipe" - a red about the harness.

## A build that takes whatever main is cannot be evidence about the commit it names

11 December. Run 48672252433 was dispatched on cd96c973 and could have shipped a tree committed seconds
later: its checkout had no ref, so it took main at the moment the job started. It happened to build the
right tree. Every report in this fleet that says "run N on commit X" leans on the tree being X, and an
unpinned checkout makes that sentence a hope.

Two things, and both are needed. Pin the checkout - `ref: ${{ github.sha }}`, which for a dispatch is the
dispatched commit. And make the build say which tree it built, with tools/ci/assert-tree-sha.sh, so a
reader does not have to trust the pin: the pin makes the tree right, the assertion makes the run say so.
tools/ci/lint-build-checkout-pin.py holds the first half across the fleet, and a workflow that
deliberately builds the newest tree says `# builds-main: <reason>` on the checkout so the difference is
visible rather than accidental.

## A 403 from the installation token is a budget, not a credential problem

On 11 December the supersession step of the hygiene record (run 48765280050) exited 3 with

    gh: API rate limit exceeded for installation. ... (HTTP 403)
    COULD-NOT-RUN: could not read the hygiene runs on main, so no supersession was recorded

The token was valid. The installation's hourly budget was gone. Every job that reads the API through
`github.token` answers the same way when that happens, so a red from one of them means "could not read",
not "found a problem" - and the two send the next person to different places. The step did the right
thing: it refused instead of writing a record it could not check.

The rule: prefer checks whose evidence is the artifact itself. A guard that fetches the APK and the
served build.json cannot be starved by an API budget, which is why the newest checks read bytes rather
than ask the API for a count.

## 11 Dec 2026 - "could not read the published releases" is two different failures

Two things make a gate say it could not read the releases, and they need different fixes. One is the
installation's API quota being spent: `x-ratelimit-remaining=0`, a reset time, and exit 3 - wait, then
run it again. The other is the token in the environment not reaching the script at all: the gate is
running with a token that cannot see the repository it is asking about, so it reads a 404 or an empty
list and describes it as a refusal.

`check-built-not-served` and `assert-feed-newest` read releases across `aethongroup` repositories, and a
repository-scoped `GITHUB_TOKEN` cannot see them. The datumhq job exports
`GITHUB_TOKEN: ${{ secrets.RELEASE_TOKEN }}` for exactly that reason. Before treating a refusal as a
budget, read the header it printed: a 403 with a reset time is the quota, and a 404 or a short list is
the token.

The rule: a refusal owes the evidence that names which of the two it is. An exit 3 that says "the quota"
when the token was the problem sends the next person to wait for a reset that fixes nothing.

## Writing the fixture that proves a rule can fail

Two ways a fixture lies, both found on 11 December while adding the first fixtures to five gates that had none.

**A fixture that fails for a second reason proves nothing about the first.** The NSIS guard refuses a template
that carries the old fixed-size read, and it also refuses one that carries neither form. So a fixture built from
a fixed-only template goes red whether or not the old-read rule itself fires - breaking that rule changed
nothing. The fixture that isolates it is a template carrying *both* forms: with the rule working it is refused,
with the rule broken it passes and the fixture fails. When a plant does not turn a case red, the case is not
testing what its name says.

**A fixture that passes because the code under it never ran is not a fixture.** The vendored-copy self-test was
written above the function it tests, so two of its four cases "passed" with `compare_tree: command not found`
and both counts zero. Nothing was compared and the harness reported agreement. A case that reads two zeroes
cannot tell "they match" from "the comparison never happened" - assert the code ran, or check a count you know
must be non-zero.

Two smaller rules that follow from the same night: a fixture that needs a device, a token or the network is a
fixture that will not run in CI, so extract the decision into a function and feed it values (probe-site.sh,
console-gate.sh); and give every fixture step `if: always()`, because one red that silently skips the rest of the
fixtures is the same shape as a self-test printing 15/15 green while a rule fails every night.

**A guard is proved by the real input that defeated it, not by the shape you imagined.** Decided 2026-12-23,
after two guards written the same night failed on the same distinction. A step that fails without printing was
given a guard testing `-z "$out"`; the run that defeated it handed `out` a newline, `-z` was false, and the red
went out silently for the third time that night - the guard was present, tested, and useless, because "nothing"
and "a newline" look identical to a person reading a log and are different to `test`. The second was a
`2>/dev/null` written into the very gate being taught to distinguish a refusal from a finding, by the same person
in the same evening.

So: every guard ships with the real input that defeated it - byte for byte, from the run, if you have it - and a
guard whose only case is one you constructed is not proved. The constructed case is a description of the failure;
the real one is the failure. Where the real input is a shape rather than a value (empty, whitespace, a 404 page,
a truncated list), name the shape in the case's own label so the next person sees which one was actually fed.

## A mass edit is not finished until every file it touched is re-read by a program

On 11 December I converted 42 workflow files to a different token with a script. It rebuilt each file as
`text[:end_of_jobs] + job_chunk + rest`. The job chunk began one character past the start of the newline that
separated `jobs:` from the first job, so in every file whose flagged job was the first one, that newline was
dropped: `jobs:  android:`. GitHub cannot parse it, so 41 PRISM workflows could not be dispatched, including the
job that makes a PRISM APK public. Nothing in the repository said so; the lanes simply stopped, and another
lane's check found it two minutes later.

Two rules from it:

* The edit and the verification are one step. A script that rewrites structured files is checked by re-parsing
  every file it wrote, in the same pass, and the pass fails if any file does not parse. A spot check of two
  files, or a green `git diff --stat`, is not a check.
* The cheap whole-tree check belongs on the push path, not only in the nightly sweep. `lint-workflow-shape.py`
  already parsed every workflow and would have caught all 41; it ran only in the full hygiene run, which was
  minutes behind the push. It now runs on every push, and its self-test carries the exact shape that broke
  (`jobs:  android:`), with the same file split across two lines as the passing case, so the case cannot be
  satisfied by flagging every workflow.

## A repair that only verifies the file parses has verified nothing about what the edit removed

The same edit, read again. The script rebuilt each file as `text[:end_of_jobs] + job_chunk + rest` and never
carried `body[:start_of_chunk]` - the part of the jobs block before the job it edited. For a file whose edited job
came first, that dropped one newline and the file stopped parsing. For a file whose edited job came later, it
dropped every job before it: `prism-desk-1035.yml` went from four jobs to one, and the survivor was `publish`,
whose `needs: [build, linux, linux-ui]` then named three jobs the file no longer defined. GitHub creates a run
with no jobs for that. 33 workflows were left in that state, and the first repair - split the joined line, confirm
it parses, confirm the job names that remain are unchanged - passed all three checks, because the only job left
was the one that had never been deleted.

So: a well-formed result is not a correct result. Any mass edit compares the structure before and after - the job
names, the keys, the counts - and fails when the difference is not exactly the edit it meant to make. "It parses"
and "the names I can see are unchanged" are both satisfiable by a file that lost most of itself.

The check belongs with the edit, not after it: the same script that writes the files re-reads the pre-image and
asserts `set(jobs_after) == set(jobs_before)`, and it fails the run when they differ.

## A check written inside a template literal arrives with its backslashes eaten

11 December. The contrast sweep evaluates a small collector in the page to list every element that carries
text. Written as a template literal in the Node file, its `\s` became `s` on the way through the outer
parser, so the colour regex matched nothing, the collector returned an empty list, and every surface
reported "0 failures". The run looked clean for four surfaces before anyone noticed that a clean result
with no denominator is not a result.

The fix is structural, not a doubled backslash: the collector now lives in `contrast-sweep-collect.js`,
plain JavaScript read and evaluated as-is, so nothing between the file and the page can rewrite it. Any
expression that crosses a language boundary - a regex, a selector, a shell line, a PowerShell argument -
has the same hazard, and the tell is always the same: it reports zero, or nothing found, or a clean pass,
on every input.

The rule: when a check reports nothing, prove it can report something before believing the nothing. That is
the same failure as a self-test that passes because the function under test was never called.

## A plant that does not apply is indistinguishable from a rule that passes

Proving the fixture-coverage check, I appended a new refusal to `build-lucid-desktop-win.sh` by replacing its
`set -euo pipefail` line. That file starts with `set -e`, so the replace matched nothing, the file was unchanged,
and the check stayed green. That green was indistinguishable from the check working and the tree being clean.

The fix is mechanical and cheap: after planting the fault, read it back - grep for the line, print the count - and
only then run the check. If the plant is not there, the result says nothing about the check in either direction.
The same rule covers a plant that applies somewhere the rule does not look.

## A job id is part of a caller's contract

Renaming a job in a shared workflow is not an internal detail. Anything that names it breaks: `needs:` in another
job of the same file, a `<workflow>:<job>` row in a baseline, a script that reads a run's job names, a dispatch
payload. On 11 December the LUCID lane had a cut building across three legs while `legs` became `dispatch-legs`,
and it survived only because the dispatch step lived inside that job. Had it moved, a run mid-build would have
failed on a name nobody recognised, and it would have read as a pipeline defect rather than a rename.

So before renaming: grep for the old id, and change every reference in the same commit or leave the rename for
another day. `lint-workflow-shape.py` now fails on a `<workflow>:<job>` token whose job that workflow does not
define, which catches both the half-done rename and the plain typo. Its self-test carries the two directions - a
token that resolves passes, the same token with the job removed fails - because a rule that flags every such token
would pass a fixture that only ever sees the failing one.

## A trigger change does not apply retroactively to runs already queued (11 Dec 2026)

Cutting the "Gate red reaches a person" fan-out from `workflow_run` to a job in the failing run took the
queue from 218 runs to 235 in the thirty-five minutes after the push, and the reporter's own queued runs
from 90 to 132. Every push triggers the gates, every gate completion under the *old* file still spawned a
receipt, and a run created before the change runs the file as it was when it was created. So a fan-out fix
always costs one more wave of the thing it fixes. Expect it, measure it, and say so when you make one -
otherwise the next reader sees the queue grow after the fix and concludes the fix failed.

## A receipt is not the record (11 Dec 2026)

132 queued receipt runs were cancelled in one pass, unsorted, because what a receipt would have said is
"some gate went red at some point in the last hour" - and that is not lost: the gate run is still in
Actions with its own red conclusion and its own log, and the new reporter files from the failing run
directly. Cancelling is only safe because the red exists somewhere else. If a reporting mechanism is the
only place a red is visible, losing the receipt loses the red; check which of the two you are looking at
before clearing a queue.

## A green push is not evidence that a file changed (11 Dec 2026)

`tools/ci` sat outside one clone's sparse-checkout. `git add tools/ci/check-reporter-needs.mjs` matched
nothing, the commit was created without the file, the push succeeded, and the report said "pushed". The
file existed on one machine and in no branch. `tools/ci/check-push-landed.mjs` closes it: name the paths
you meant to change, and it checks each one exists in the commit you pushed and differs from that commit's
parent. One line, and it catches a sparse-checkout exclusion, a mistyped path, a `.gitignore` that staged
nothing, and a "commit" that re-recorded identical bytes.

## "It works when I run it by hand" and "the step is red" is usually the invocation, not the machine

The kit-downloads step read `node tools/ci/gate-vs-base.py ...` - node reading a Python file. It died on line 2 with
`SyntaxError: Invalid or unexpected token` on every run since it landed, and I read that as a runner hiccup because
the lint it was meant to run is fine and runs clean by hand. Both halves were true and the conclusion was wrong:
the interpreter was the defect, and the file I ran by hand used the right one.

The general shape: when a step is red and the same command is green in my shell, compare the two invocations before
the machine. The interpreter, the working directory, the environment variable that only exists in CI, the shell.
`lint-workflow-shape.py` now fails a step that runs a file with an interpreter that cannot read it, in both
directions in its self-test, because this one survived a month of runs looking like an infrastructure problem.

## A job that outlasts its timeout is reported as CANCELLED, not failed

GitHub reports a job that exceeds `timeout-minutes` as `cancelled`. So a cancelled release leg has two causes - a
person stopped it, or a clock did - and the only way to tell them apart is `started_at`/`completed_at` against the
job's own `timeout-minutes`. LUCID's leg on 11 December was 40m15s against a 40-minute timeout, and three lanes
went looking for somebody who had intervened. Nobody had: the wait script had silently discarded its own budget.

Read a cancelled job as "this ran out of time" until the timestamps say otherwise, and never as "somebody stopped
it". `lint-workflow-shape.py` now fails a job whose literal waits and counted loops can run past its own
`timeout-minutes`, which is the shape that turns a good publish into a cancellation.

Its own first version measured nothing: the job block was matched with a `$`-anchored pattern and no `re.M`, so it
could never match and the rule was quietly clean on every file. The self-test's second case caught it - a planted
400-second wait against a five-minute timeout went unreported - which is the whole reason a rule carries a fixture
that must fail it.

## A check must be able to produce a positive before its silence counts as a negative

LUCID's self-update proof read `update.log`, found none, and reported "the app never reached the update code". But
LUCID's desktop shell does not write `update.log` at all - the shared shell does. The instrument was absent for
that subject, and the absence was reported as a finding about the product: exit 1 where it should have been exit 3.

The rule: before an empty file, a missing log or a silent grep is a verdict, the check has to be able to produce a
positive for this subject. If the artifact a proof depends on cannot exist here - a different shell, a different
log path, a different output format - the answer is COULD-NOT-MEASURE naming why, not a conclusion drawn from the
empty file.

The same shape is in `tools/release/gate/migration.sh`: it fails with "the update logged no migration line" when the
log carries no line, and nothing in this tree writes that log for that product. That is a check reporting on an
instrument that is not there.

So when auditing a product's checks: for each one that reads an artifact the product produces, ask whether this
product can produce it. The ones that cannot are reporting green or red on nothing, and their colour is noise in
both directions.
## A check that is cancelled on main is indistinguishable from a check that is broken (11 Dec 2026)

`workflow-hygiene-push.yml` runs on every push with `cancel-in-progress` on a group scoped to the ref, which is
what keeps 37 jobs from queueing behind each other on a main that takes a push every thirty seconds. The cost is
that the run a lane is waiting on is cancelled by the next push, and cancelled is not a verdict. On 11 December the
Al-Mahdi lane was red for a dozen runs on a file it had already fixed, and the honest reading from outside was
"the hygiene check is broken" - the thing it was complaining about never changed.

Two ways to ask for a verdict that cannot be reached by a push, both giving the same run:

- dispatch the workflow on any ref: `gh workflow run workflow-hygiene-push.yml --ref <branch>`. There is no base
  commit, so every file is in scope, the same rule as a branch's first push.
- push the same commit to a branch. The concurrency group is per ref, so a branch run cannot be cancelled by
  main's pushes. Run 48806446320 on branch `hygiene-proof` came back green through the lints and measured another
  lane's Worker-host check in CI for the first time.

`cancel-in-progress` stays on main, and the reason is not convenience: this workflow cannot outrun the push rate
there, so a queue grows without bound and a verdict an hour late is worse than a cancelled run plus a dispatch.
When a lane reports "the gate is broken", read the run's conclusion first: CANCELLED is the scheduler, FAILED is
the check, and only one of them is about the file.
## In an emulator `script:` block, every line is its own shell (11 Dec 2026)

`ReactiveCircus/android-emulator-runner` runs each line of `script: |` as a separate `/bin/sh -c`. No variable
survives from one line to the next, and no `set -e` either. The shape that kills a proof is therefore:

    rc=0
    bash proof.sh || rc=$?
    echo "proof exit $rc"
    exit $rc          # $rc is empty here, so this is `exit` -> 0 -> the step goes GREEN

Run 48806892591 is the certainty, not the suspicion. Its emulator step concluded SUCCESS and its own log carries
the app-level verdict `FAIL: the tap on the first surah left the Quran index on screen ... That is a finding about
the app`. Three lines above it the action printed its command: `/usr/bin/sh -c exit $rc`, and the line before that
printed `reciter-proof exit ` with the value missing, so a real finding about the app was reported as a pass.

That file has since been fixed the way this lesson recommends: 0cdbdf82d moved the collection into
`nur-android-src/gate/reciter-proof-run.sh`, called on one line, so the step's exit code is the proof's own. That
lane reached the same diagnosis independently and found a second defect underneath it - the selector matched the
list container rather than a row, so the tap landed at the top of a 9,300px element and the index never changed,
which is why the proof was printing FAIL in the first place.

The fix is to stop relying on shell state across lines: put the collection in a script file and call it on one
line, so the step's exit code is the proof's own. If the block must stay inline, one `sh -c` call holding the whole
body works, because then it is one shell.

Two ways to spot it, both cheap:
- any `exit $SOMETHING` inside a `script:` block is a candidate. Ask where that variable was set, and if it was
  set on another line, it is empty.
- a step whose log contains a FAIL or a NOT MEASURED line and whose status is success is not a candidate, it is
  the defect. Grep the run's log for the verdict words and compare with the step conclusions.

The general rule this belongs to: a verdict must be produced by the same process that ran the proof. Anything
that carries it across a boundary - a variable between shells, a file between steps, a conclusion between jobs -
is a place the verdict can be lost and replaced by a default of zero.

## A verdict line that writes two outcomes cannot be counted (11 Dec 2026)

`tools/ci/lint-fixture-coverage.py` counts assertions per line, because that is the only thing a line-oriented
reader can do. A self-test that prints its pass and its fail on one line - `echo "ok: $a fail: $b"` - is counted
once, so a change that adds cases while adding refusals reports zero new refusals and the gate reads green while
the coverage it is supposed to protect gets worse.

Write one outcome per line, with the verdict word at the start, so both the human reading the log and the counter
reading the file see the same number of assertions.

## A percentage read out of computed styles is not a measurement of what renders (12 Dec 2026)

CORTEX's phone sheet is `color-mix(in srgb, var(--panel-solid) 78%, transparent)` with `blur(30px)`, and its
desktop window is `rgba(6,24,17,.95)`. Read off `getComputedStyle`, that looks like a defect: the phone panel
is 78% where the desktop is 95%, so the page behind must read through it. It was reported as the reason letter
shapes were visible through the sheet in a 360x800 capture. Every part of that was wrong except the two numbers.

Measured properly - a 26px text block planted at a fixed rect behind the sheet, then the same capture with the
text removed, so the difference is exactly how much the backdrop contributes:

- at 78%: edge energy 1.917 with the text behind, 1.915 without. Delta 0.002.
- at 96%: 1.976 with, 1.977 without. Delta -0.001.
- the same text with no sheet over it: 4.039.

The sheet is opaque at 78%; raising it to 96% buys nothing, and a change was written, measured, and reverted.
The letters in the capture were the home screen in the 44px top and 42px bottom bands the sheet does not cover -
which is the safe-area allowance, the same rule that says no app draws under the status bar or the nav bar. In a
browser there is no real status bar, so those bands show the page, and a browser artefact was read as a product
defect.

Two rules:
- A value out of `getComputedStyle` describes a declaration. Whether the panel is see-through is a property of the
  rendered composite - the panel's own children, its stacking context and the backdrop all decide it. Measure the
  pixels, and measure them against a control with the thing behind it removed.
- Do not raise the phone sheet's opacity later on the theory that it will help. It is already opaque, and the
  measurement above is what that claim rests on. The phone inset (`inset: 44px 0 42px`) is the safe area, not a
  floating-panel choice, so it must not be full-bled.

## A check that finds its subject by searching will eventually test something else (12 Dec 2026)

LUCID's Android workflow validated its APK signer by searching the workspace for any `*.apk` newer than three
hours. On a fresh checkout every file is newer than three hours, so the search was free to return a committed
Al-Hayat test APK, and the step checked that file's signer. Every LUCID Android build since that line was written
has been validating the wrong file. It surfaced only because the signer it happened to find was finally rejected;
had the fixture carried the expected certificate, it would have passed for ever.

The repository commits 15 APKs under `gate-input/` and `tools/android/self-update/alhayat/`, so this is not a
theoretical race. A committed fixture in the checkout makes the wrong answer the likely one, and the failure looks
exactly like a pass.

Fifteen committed APKs make this certain rather than likely, and a committed fixture of the same product is the
version that passes silently: `gate-input/CORTEX-5.16.3-release.apk` carries the certificate CORTEX's signer step
expects, so that step could pass on a file nobody built. A fixture from another product at least fails loudly.

Two rules:
- The artifact a step reads is named at the path the build itself writes, explicitly. No glob, no `find`, no
  "newest file" - and the step refuses when that path is absent instead of looking around for a substitute.
- Any check that reads an artifact runs after the step that writes it. A check that runs first measures whatever
  was already there.

The same rule covers the artifact's journey, not only its discovery: an APK that moves between jobs by
`upload-artifact` and `download-artifact` is read from the directory that download wrote, by the name the upload
carried - not from the checkout, which holds files that were never built by this run.

## A permission leaving the manifest needs a recorded reason (12 Dec 2026)

Two rows in CORTEX's workflow disagreed about one fact. `apk-permissions` said a permission the expected
list carries and the APK does not is "not a failure - losing a permission does not put a new capability in
front of the user", and passed. Twenty lines later `manifest-drift` failed the same build for the same lost
permission, POST_NOTIFICATIONS. Neither row was wrong about the rule; they were wrong about the fact, and
only one of them knew the permission had been removed on purpose in the no-notification sweep.

The rule, and it applies to every product: a permission is a capability, so losing one is a decision and a
decision needs a reason written down. The expected-list file is where that reason lives, one line per
removal, naming the commit so the line is checkable:

    # note: removed android.permission.POST_NOTIFICATIONS 725ff4e9 why it left

Both rows read those lines. `apk-permissions` prints the commit and the reason when the list carries a
permission the APK does not, and says "NO REASON RECORDED ... a permission that left without a reason is a
defect, not a note" when it does not. `manifest-drift` names the same record for a loss against the shipped
baseline and still refuses a loss with no record at all.

Without this, every deliberate removal reads as a regression, and the person it blocks "fixes" it by
restoring the permission - which is how a product ends up asking for something nobody decided it should
have.


## A pre-push hook cannot fire in a sandboxed clone

Every git call made from these sandboxes carries
`GIT_CONFIG_PARAMETERS='core.hookspath'='/dev/null'`, so git runs no hooks in any clone, whatever is
installed in `.git/hooks`. Measured 2026-12-12 in both working clones (`aethon-desktop`, `datumhq`):
no `.git/hooks/pre-push`, and `git config --show-origin --get-all core.hooksPath` answers
`command line: /dev/null`.

So `tools/ci/pre-push-consistency.sh` has to be a command a lane runs, not a hook it relies on, and
seven workflows used to print advice ("install it once with tools/ci/install-pre-push-hook.sh") that
cannot take effect for a lane working here. They now say that plainly and name which kind of clone a
person is in. `tools/ci/install-pre-push-hook.sh` already detects the case and refuses by name rather
than installing a hook that would never fire.

The same lesson, one hop over: a hop's opinion is not the fact. A 405 on HEAD says nothing about whether
the file exists, so the freshness check retries a refused HEAD as a one-byte ranged GET before it calls
an edge stale - and a hook that exists in `.git/hooks` says nothing about whether git will run it. Both
mistakes are the same shape: reading a proxy for the fact and reporting it as the fact.

## A local deploy is overwritten by the next deploy from the remote

The site's own job deploys from the repository, not from whatever tree is on the machine that deployed
last. So an unpushed local deploy has a lifetime: the next run of the workflow replaces it, and the
alias goes back to a build made from the remote's head. Measured 2026-12-12 on datumhq - two reads of
/api/install/rows a few seconds apart answered "verified x6" and then "refused x7", because a deploy
made locally had been replaced by one made from a remote that did not carry the fix yet.

The rule that follows, and it is the mirror image of the one about a deploy not being finished until its
commit is on a remote: when a check contradicts itself within seconds, ask which deployment answered,
not which check lied. The alias names whatever the last deploy from the remote produced.
## A preview URL isolates a deployment only while the project is healthy

A Pages deployment's own address answers from that deployment, so it looks like the way to ask "what did
this deploy publish" without the production alias in the way. It is - until the project itself breaks.
Measured 2026-12-12 on cortex-datum: the deployment that answered /api/health 200 application/json at
14:26Z answered 404 text/html at 22:53Z, the same answer as the deployment that failed at 20:42Z and the
same as the one before it. "The 14:26 deploy never had Functions" is wrong, and "the failing deploy was
built without them" is the same error pointing the other way. The rule: a preview URL isolates a
deployment only while the project is healthy. When every address gives the same answer, the thing that
changed is not the deployment - and a reader who has one address to look at will not see that.

## A documented exit code is not an implemented one

`console-clean.mjs` has carried the fleet's contract in its header since it was written - 0 pass, 1 the
console is not quiet, 3 could not measure - and the workflow that runs it repeated the contract in its own
comment. The script implemented two of the three numbers. `puppeteer.launch` sat outside the `try`, so a
browser that never started threw, node exited 1, and `gate-exit.sh` translated that 1 into its own
sentence: "FAIL: the live app's console reported a failure". Measured 2026-12-13 on the first scheduled
run (49078817790, 06:52Z): the runner waited 30 s for Chrome's WS endpoint, gave up, and the run went red
saying the app had failed. The app's console was clean - measured by hand eight minutes later against the
same URL: 0 errors, 0 warnings, `__I18NFAIL` 0, lang `ar`, dir `rtl`.

So a translation step cannot fix a gate that lies about which of the three answers it gave. `gate-exit.sh`
grades the code it is handed; it cannot know the code was borrowed. The lesson is the one this file keeps
repeating in new clothes: the sentence a red prints has to be the sentence the check earned. A check that
never loaded a page has measured nothing and must say so with 3, and the only way to keep it saying so is
a fixture that goes red when the number changes - here `--self-test`, three cases, run with `if: always()`
so it reports even when the live step has already failed.

## A /api read against the alias, taken the second the upload returns, reads the previous generation's routing

Six consecutive PRISM deploys went red between 2026-12-12T15:02:39Z and 19:45:43Z on the same sentence:
"FAIL: the API path answered 404 (text/html; charset=utf-8). On a site whose Functions bundle should serve
it, a 404 means the deploy carried no bundle or uploaded the wrong directory." The sentence is the reason
this cost a night: the deploy had carried its bundle, and the site was never static-only.

What the six runs measured, from the run that failed at 19:45:43Z (49018094770): wrangler printed
"Deployment complete! Take a peek over at https://0322fb60.prism-axd.pages.dev" at 19:46:14.905Z, and the
alias was read at 19:46:15.571Z - 0.67 seconds later - and answered 404 text/html. That deployment answers
https://0322fb60.prism-axd.pages.dev/api/health with 200 application/json today, and the build id in its
body, v23000db, is exactly what that run's tree (28fb40e7) derives. So the Functions shipped, and they
worked. A Pages deployment's static assets answer before its Functions route does, and a /api/* request in
that window gets the static 404 with text/html - the shape the step read as "no bundle".

The rule: read the deployment's own address, not the alias, and give the read a deadline that polls rather
than a single read (deploy-readback.sh). The trap for the next person simplifying something: pointing the
read-back back at the alias brings these 404s back, because the alias is the surface that has the window.
The same one-second read against a deployment's own address is also not proof on the first attempt - what
makes it proof is that it retries until the deadline and says it could not see when it runs out.

## Three guards, three bad publishes, none of them noticed by a person

Measured 2026-12-13, in one hour, on three different paths. The look digest guard refused a deploy whose
served tree differed from the site's own digests. The downloads row check refused a generation that would
have taken `prism/android` back from `prism-android-v1.0.124` to `v1.0.122` on a live page, because the
generation had been dispatched at 07:25:31 and the generation that deployed landed at 07:26:03. The console
gate refused to blame the app for a browser that never started.

Every one of them stopped something a person would have had to notice and undo, and two of them stopped a
mistake made by the agent that had just built them. That is the argument for a red run worth reading rather
than worth retrying, and it is also why a guard must never borrow another check's words: the value is the
specific thing it refused, named, at the moment it refused it.

## actions/checkout cleans the workspace, so a checkout after an artifact download deletes it

Measured 2026-12-13, twice in one night. A build job that stages an app from two `download-artifact` steps
had no repository, and the check that reads the package lives in the repository - so the step died with
"Cannot find module .../tools/desktop/shell/check-package-requires.mjs". Adding `actions/checkout` fixed the
path and broke the job differently: every leg failed with "working directory .../desk. No such file or
directory", because checkout cleans the workspace by default and deleted the two artifact directories it
was placed after.

The rule: in any job that stages artifacts, the checkout goes first and the downloads go after it. Add the
step, then read the job's step order before pushing, not after a runner has told you.

## A check that reads a route only the deploy above it can update must wait for that route

Same night, one layer down. The downloads deploy succeeded and then the step that compares `/version` with
`/latest` read six rows one cache lifetime later that still answered the previous generation, and redded a
deploy that had landed. Two minutes later, by hand, all six agreed. The generator had the same shape an
hour earlier in the other direction: it withheld a row because the site's own route was one generation
behind, and that route could only be regenerated by the deploy the withheld row was blocking. Six
generations died in that loop.

Both are one mistake: a verification reading a value that its own success produces. It has two honest
answers - wait for it, bounded, and name the deadline when it passes; or report could-not-measure and let a
later read decide. What it must never do is report the stale value as a defect while being the thing that
would have refreshed it.

### The third instance, and the audit that followed

Same morning, an hour later, in another lane's file. `cortex-desk-584.yml`'s publish job downloaded the
`setup-CORTEX` artifact into `win/` and then ran `actions/checkout`, which cleaned the workspace and
deleted it; the publish step died on `ls: cannot access 'win'` with exit 2, after a twelve-minute build
that had produced the installer (run 49088151040).

Three in one morning: PRISM's build job with no checkout at all, the first fix for it that placed the
checkout after the artifact downloads, and CORTEX's publish with the checkout in its original position.
That is a missing rule rather than three mistakes, so the rule got an audit rather than another anecdote:

    python3 - <<'PY'   # every workflow, every job: does a download-artifact step precede a checkout step
    ...yaml walk comparing the first 'download-artifact' against the first 'checkout'...
    PY

**Zero jobs remain** in `.github/workflows/` where the artifact download comes before the checkout,
measured after the CORTEX fix. The general form is worth more than the specific one: the first step of a
job should establish the state the job depends on, and no later step may reset state an earlier one
produced. A checkout is the only step in this repository that quietly does the second.
## Two dispatches of one release is two releases of one version, and nothing stops it

Measured 2026-12-13: CORTEX desktop 5.87.2 was dispatched twice within sixty seconds, by two lanes that
had both just found the same publish bug. The first run was still queued when the second arrived, so
cancelling the second cost nothing - and that was luck, not a guard. A queued dispatch is invisible to
everyone except whoever happens to look, and the concurrency group here is per run
(`release-${{ github.workflow }}-${{ github.run_id }}`) on purpose, so nothing cancels or supersedes.

The rule for anyone about to dispatch a desktop or app release: read the workflow's runs first and do not
dispatch while one is queued or running. Two runs of one version do not produce a faster release; they
produce two releases of one version number and a feed that cannot say which one is real, which is the
identical-version-different-build fault the fleet check reports.

The enforcement belongs in the release path - a group keyed on the version rather than the run - and it is
not here yet. Until it is, nothing prevents a second dispatch. A person reading the runs list first is not a
check: it is someone who happens to be awake. The note exists so the next person knows the failure is
possible, rather than concluding they did something wrong when two releases of one version appear.

## A function that cannot say "I do not know" answers zero, and zero is a date (measured 2026-12-13)

EON's `tools/release/wait-for-route.sh` compared route stamps with
`[ "$(epoch "$gen")" -gt "$(epoch "${newest_gen:-1970-01-01T00:00:00Z}")" ]`. The defaulted-inputs lint flagged the
fallback; the hazard is one layer down and the lint's sentence does not reach it. `epoch()` returns 0 for anything
it cannot parse, so a missing stamp and an unparseable stamp were the same value, and both compared as older than
every possible generation. The wait then either returned at once or never returned, and neither of them said which.

The rule: a function that cannot answer must return something that cannot be mistaken for an answer - empty, or a
distinct failure - never a zero that is also a legal value. A date of 1970, a count of 0, a duration of 0 and a
path of "" are all "I do not know" wearing a plausible number, and every comparison downstream will believe them.
`defaulted-inputs` catches the assignment; nothing catches the function that made the wrong answer plausible.

## A change is not finished until the number that pays for it moves (measured 2026-12-13)

A Worker was deployed with `Cloudflare-CDN-Cache-Control: public, s-maxage=60`. `curl -I` showed the header, so it
looked done. `cf-cache-status` appeared on neither of two requests two seconds apart, and the invocation count did
not move: a Worker response does not enter the CDN cache on the strength of that header, and a `caches.default`
hit still costs an invocation because the request has already reached the Worker. The full measurements are in
`tools/release/CACHE-AND-THE-METER.md`.

The rule for anyone writing or reviewing a gate: a header, a log line, a green step and a printed verdict are all
evidence that something ran. None of them is evidence that the thing worked. Ask what number would move if the
change were real, and make the gate read that number. This is the same sentence as every defect in this file
wearing a different coat - the deploy that graded the alias, the freshness check that read its own output, the
lint that counted the wrong word for a case, the seventeen repositories carrying a check nothing calls.

## A gate that cancels in progress cannot be proved on a tree that never goes quiet (measured 2026-12-14)

Between 04:20Z and 06:20Z on 14 December main took 29 commits - one every four minutes on average, but ten of
them inside a single ten-minute window - and those 29 commits created 134 workflow runs, 4.6 per commit.
Hygiene checks alone was 19 of them. Its push job carries `cancel-in-progress: true`, and its run takes longer
than four minutes, so every run it started was cancelled by the next push: eleven in a row, none completed. The
same was true of every other gate that cancels on a hot tree, and the cost was paid by a lane that could not
prove a one-line fix was green for over an hour.

A gate that can never finish is indistinguishable from a gate that never ran, and it buries the next real
defect under itself.

Two rules, and the first is checked by tools/ci/lint-cancel-dispatch.py on every push:

1. A workflow that cancels in progress must have `workflow_dispatch`. A dispatch run is not in the push run's
   concurrency group where the group is keyed on the event name - Hygiene's is - so it cannot be cancelled by
   the next push. One dispatch proved the green that an hour of pushing could not. Of 439 workflows, 133 cancel
   in progress; all 133 already had `workflow_dispatch`, which is why the rule is enforced rather than repaired.
2. A workflow whose run takes longer than the median push interval must not cancel in progress on push. It can
   never finish while the tree is hot. Either drop `cancel-in-progress`, or accept that only a dispatch proves
   it, and say which in the file.

The second rule has a limit worth naming: 44 of the 133 can be dispatched only by supplying inputs, and a
dispatch with invented values is not the proof rule 1 is asking for - it runs a different thing. The lint
reports those by name on every run rather than passing them silently. Closing one means giving it a
no-input path that means the same as the push run, which is a decision about that workflow rather than a
mechanical sweep.

## A known red is named with its count and its date, never with a shrug (measured 2026-12-14)

Two lints were red on main at 06:28Z on 14 December and were deliberately left alone, because the files they
name belong to lanes that were working in them:

- `lint-fixture-coverage.py`: 3 files, 4 FAIL lines - `ferry-desktop-open-check.sh` (12 refusals, was 11, and one
  refusal's message cannot be read mechanically so no case can be credited), `pin-def-guard.mjs` (3 refusals, no
  self-test, not in the record), `publish-web-release.mjs` (22 refusals, was 16, with 9 cases - a rule added
  without a fixture).
- `lint-pipefail-empty.py`: 1 piped assignment that would kill the run on the empty case.

Those counts are a measurement at that time, not a baseline, and they belong in the lints' own records rather
than here - this file is for rules, and a snapshot of debt written into it would go stale in exactly the way
`gates-without-adapter.txt` went stale when a workflow was retired without its line. The rule is: a red that is
someone else's is named to the lane that owns it with its count and the time it was measured, and if it is still
there next week it is a finding about the lane rather than a known red.

## A self-test runs before the requirement it proves (measured 2026-12-14)

A required input declared at the top of a script refuses the script's own `--self-test` when the self-test
names no subject, and then the run that proves the rule is the run the rule refuses. Two files shipped that
way in one commit on 14 December: `console-record-drift.mjs` put its `PAGE_URL` requirement above the
`--self-test` dispatch and its self-test step went red with exit 3 (run 49230283793); `gate-streak.mjs` did
the same to `GATE_STREAK_API`, and its self-test refused to start when run by hand.

The order is: the file's own constants, then `--self-test`, then the requirement. The self-test is about the
comparison, and a comparison is provable on fixtures with no subject at all. Two details worth keeping:

- Prove the new refusal from both sides. With the input unset the real path must exit 3 naming the variable;
  with `--self-test` and the input unset the suite must still run. A case that only ever runs with the input
  set cannot tell the requirement from a script that refuses everything.
- The same defect hides in the lint that flags defaulted inputs: a rule about required values is only
  worth its noise if the tree's own self-tests can still run under it.

Where a caller genuinely has no independent subject, say so with an explicit flag (`--no-control`) rather
than letting a default make that choice silently. An explicit opt-out is a sentence a reader can audit; a
default is not.

## A check must compare a value; the presence of a key is not an answer (measured 2026-12-14)

The screen that found this looked for checks grepping a JSON body instead of reading its field, and the
worst of the 25 were three that only asked whether a key existed: `grep -q '"advertised"'`,
`grep -q '"version"'`, `grep -q '"version"' <<< "$v"`. A check like that cannot be made to fail by any wrong
value - `"advertised": false`, `"version": ""`, a nested object with the same key, or a body about a
different product all pass it. One of the three was worse than weak: the live feed carries no `advertised`
key at all while it is unpinned, so the wait it guarded exited on its first round every time.

Two rules follow. A check reads the field and compares the value it means (`tools/release/feed-pin-count.mjs`
counts pins; the version greps read `.version` and require a non-empty string). And each gets a planted case
where the key is present with a wrong, empty or nested value, because a rule that only ever sees a good body
is a rule nobody has watched fail.

## A wait that never waits is worse than no wait, because its own name says it waited (measured 2026-12-14)

`orion-android.yml` waits up to ten minutes for a pin to leave the downloads feed, and asked
`grep -q '"advertised"'` of the feed body to decide whether the pin was still there. The live feed carries no
`advertised` key at all while it is unpinned, so the grep failed on the first round and the step exited 0
saying "the feed carries no pin any more" - every time, in seconds, including the times a pin was there.
Nothing about the step was red, and its name is the reason nobody looked: a step called "wait for the pin to
clear" reads as a step that waits. A wait must be able to see the state it waits for and the state it waits
against, and both have to be values it reads, not a string it hopes for.

## A debt list proves itself the first time a fix lands without its bookkeeping (measured 2026-12-14)

`tools/ci/worker-host-debt.txt` was created at 07:12Z with five entries. At 07:25Z the download lane fixed the
literal host in `eon-android-build.yml` and did not touch the file - and the lint went red on the entry rather
than quietly carrying a finding that no longer existed: "1 debt entry names a finding that is gone, so the list
would stop shrinking". That red is the whole point of checking the file in both directions. A list that only
fails on new findings decays into a graveyard of entries nobody can tell are real; a list that also fails on a
stale entry is a list whose every line is a fact about the tree today, and the fix is one deletion in the
commit that did the work.

## Valid YAML is not a valid workflow, and the difference is one operand (measured 2026-12-14)

`.github/workflows/orion-android.yml` at e9c7fefe1 carried two conditions written as
`if: steps.from.outputs.from != ` with nothing after the operator. GitHub refused the entire file -
"Invalid workflow file: .github/workflows/orion-android.yml#L1" - and the two ORION Android runs that
followed (49235992700, 49236064294) have 0 jobs and 0.0 seconds. PyYAML parsed the same file happily,
which is why `python3 -c "import yaml; yaml.safe_load(...)"` called it clean and the push went out.

A scalar that ends in an operator is valid YAML and invalid Actions, exactly as a duplicate `run:` key is
valid YAML and a silently-overwritten step. The parser is not the gate; the thing that reads the file is.
So a workflow edit is checked for the shapes the parser cannot catch: an `if:` whose value ends in an
operator, and a mapping key that appears twice in one block. The fixture for this one is
`orion-android.yml` at e9c7fefe1, and the proof that a fix worked is a run with a job count above zero -
never the push, and never the YAML check.

## The signal for a refused workflow is the absence of jobs, and it costs one field (measured 2026-12-14)

The section above names the defect and the two orion-android runs. What it does not carry is the shape that
finds it without reading any YAML, and the other file that had it the same morning.

`build-id-invariant.yml` at f8d0574 carried the same `run:` line twice in one step - valid YAML, last key wins,
GitHub refuses the file. Runs 49226034679 (f8d0574), 49226238236 (d1fc044), 49226299863 (171b08c) and
49226400799 (1f72bb1), 0 jobs each. The gate had last really run at 49225878131 (d9c07d4, 06:17:53Z, two
jobs, success), so across four pushes the whole-fleet id invariant was checked by nothing at all - and every
one of those runs sat in the list looking like a red gate.

So the rule is not "parse the YAML". It is: before classifying any red, ask whether the run has jobs. A refused
file produces no job, so no job can report that it did not run, and the only trace is the run's own shape - a
`name` equal to its `path`, a duration of 0.0 seconds, a job count of zero. That check costs one field and
needs no parser, and it has to run across the repositories rather than the one that alerted: on 14 December a
72-hour scan of four repositories (1,169 runs) found exactly six such runs, in two files, and nothing else.

Both fixes were one line each - the duplicate `run:` deleted, the missing operand supplied. The lesson they
share is that a gate which cannot load must never be allowed to borrow the word "failure": it did not fail, it
did not run, and the report should say which.

## A one-page scan is not a scan (measured 2026-12-14)

The zero-job scanner was written against one page of a hundred runs and looked finished: it found the two
orion-android runs and printed them with their URLs. Over the same 36 hours there were six. The four it missed
were the build-id-invariant ones from three hours earlier, pushed off the first page by a busy morning - and
the failure mode is the one this whole file is about, a check that reports a clean answer to a question it did
not cover.

Two rules. Page until the cutoff, not until the page ends, and stop on the oldest run you have seen rather
than on the page count. And print the denominator: "scanned 568 runs from the last 36h" tells the next reader
whether a clean result is a fact or a short window, where "no zero-job runs" on its own says nothing about how
much was looked at. Every scan in this repository that walks a paginated API should be able to say how many
items it saw and where it stopped.

## A probe that is never invoked is not a probe, and it reads as a clean bill of health (measured 2026-12-14)

`tools/ci/webview-tile-probe.sh` exists, is careful, and measures exactly the thing three releases were
arguing about: whether the WebView command-line file is honoured and what the screen and density actually
are. Nothing invoked it. Not the emulator action, not `orion-android.yml`, not any gate script. So on
2026-12-14 ORION's gate logged `tile memory limits exceeded` 59 times with the flags file in place and
`ro.debuggable=1`, and "the flags were honoured" was read off a property instead of measured - because the
instrument that would have answered it was sitting in the tree unused.

The same sweep found `tools/ci/zero-job-runs.py`, which detects runs GitHub created and never gave a job
to - the exact failure a workflow file with one bad operand produces. It had never run either, and two
ORION runs with 0 jobs went by before a person noticed by eye.

A script in `tools/ci` is not part of the gate until something invokes it, and its presence makes the tree
look more careful than it is. The check is mechanical and cheap: for every script under `tools/ci`, name
the workflow or gate that invokes it, and treat "nothing" as a finding - dead and deleted, or meant to run
and wired in. Fixtures: `webview-tile-probe.sh` (wired in by 3ca098b8d) and `zero-job-runs.py` (still
uninvoked).

## A self-test prints the FAIL it is asserting, so a FAIL line is not a verdict until you know who printed it (measured 2026-12-14)

Reading run 49236071287 (FERRY desktop, release / linux) I quoted two lines as the step's verdict: "FAIL: 0
sampled pixels carry the page's accent and this needs 100" and "FAIL: the frame holds 1 distinct colours and
this needs 2000". Both are in that job's log and neither is a finding. They are the frame checker's own
self-test, which runs its fixtures through the checker and prints the checker's message for each case that must
be rejected - a page with no accent, a frame too flat to be the page - and then reports "self-test: 8/8" and
carries on to the real measurement. The real measurement, later in the same log, is "frame
.../ev/deb/frame.png: 1280x800, 4252 distinct colours" with the window chosen from three candidates: the deb
painted, and what failed was the engine never coming up.

The rule: a FAIL line is evidence about the program that printed it, not about the run. Before quoting one,
find the boundary of the self-test - a harness prints its cases and a summary count - and read the verdict
after it. Grepping a log for "FAIL" without that boundary is the same defect as grepping a file for a key
without comparing its value: it finds the words, not the finding.

The tell is the company a line keeps. A real verdict is followed by the run's own consequence ("nothing was
promoted", "##[error]", a nonzero exit); a self-test case is followed by another case and a summary. Reading
the four lines after a FAIL costs nothing and settles which one it is.

## A check must never be read from the tree it is checking (measured 2026-12-14)

FERRY's desktop linux leg checks out `ref: ferry` for the product and then runs the open check and the frame
checker out of that same workspace. Every fix made to those two tools on main during the morning applied
everywhere except FERRY: three runs still printed `needs 2000` after the floor was recalibrated to 800, and
graded the engine row with a rule that had changed hours earlier. The verdicts read as product findings and
were the harness's own age.

The tool that judges a build belongs to the harness - pinned to a known commit, or taken from the run's own
commit - and never to the workspace the build produced. `desktop-release.yml` now checks this run's commit out
at `path: harness` and copies `harness/tools` over `tools/` before anything runs (65d08f616). The shape to
look for elsewhere: a workflow that checks out a product branch or any ref other than main, and then invokes
`tools/...` out of that same checkout. Every one of those is the same hole, and the proof is the one that
cannot be faked: break the checker on main deliberately and watch the product's run go red.

## A sandbox restart empties ~/.git-credentials, and the failure looks like a revoked token (measured 2026-12-14)

At 09:53Z a push failed with "remote: Invalid username or token. Password authentication is not supported for
Git operations." The token had not been revoked and nothing had been rotated: the agent sandbox had restarted
and `~/.git-credentials` was there, empty, with a fresh mtime. Every lane that hits this will see the same
thing, and the tempting response is to mint a new credential - which is how an account ends up with a token
nobody can account for.

The recovery is one line and needs no new token:

    python3 - <<'PY'
    import os, sys
    f = os.path.expanduser('~/.vault/github-pat-aethon-ci-agent-b4ca71/password')
    # Test the size before trusting the file. A missing file, an empty file and a file in the other
    # sandbox all read the same from here (see "A reported path is not a credential" below), and only
    # one of the three is worth asking about.
    if not os.path.exists(f) or os.path.getsize(f) == 0:
        sys.exit('COULD-NOT-RUN: %s is missing or empty, so there is no token to wire. That is not a '
                 'revoked token and it is not a reason to mint a new one.' % f)
    tok = open(f).read().strip()
    p = os.path.expanduser('~/.git-credentials')
    open(p, 'w').write('https://aethon-ci-agent:%s@github.com\n' % tok)
    os.chmod(p, 0o600)
    PY

The vault entry holds the classic CI token (repo, workflow) and survives the restart; the store helper file does
not. Check the file's size before believing a credential error: zero bytes is a restart, not a revocation. And
if the vault entry is the thing that is missing, that is when to ask - not when the push fails.

## A reported path is not a credential (measured 2026-12-16 04:00:49 EET)

`tools vault write-file` returned, with exit 0 and a clean JSON body:

    {"key":"password","kind":"login","name":"GitHub PAT (AETHON CI agent)",
     "path":"/home/sandbox/.vault/github-pat-aethon-ci-agent-b4ca71/password"}

and the file was not at that path in the sandbox the call ran in. `ls -l` on it: no such file. `ls -la
/home/sandbox/.vault`: no such directory. Six seconds later it was there in the other sandbox, 40 bytes,
mode 0600, mtime 04:00:49 - the second of the call - and a push with it succeeded.

Nothing was broken. The write lands in the sandbox that has /downloads and the repo, and the `tools` CLI
runs in the sandbox that does not. Both have HOME=/home/sandbox, which is what makes the wrong check look
conclusive: `ls`, `find /`, and `find / -name password -newermt '-3 minutes'` all answer "not there"
truthfully and say nothing about the box that has it. `tools workspace put --path` on the same path failed
too, and its own message was the answer - "a file already in the workspace box needs no copy". A lane lost
a task to this and reported a broken vault and a lost credential, when the credential had been there the
whole time and worked.

The rule:

- **A reported path is not a credential.** After `vault write-file`, `test -s` the path in the same call,
  in the sandbox that will consume it, before anything uses it.
- **Absence is a question about which box you are standing in before it is a question about the vault.**
  Name the box in the check, not just the path.
- **Never conclude a credential is gone, or mint a new one, from a file you did not find.** A missing file,
  an empty file and a file in the other sandbox read the same from the wrong side of the fence, and the
  three have three different answers.
- **A caller that takes a path must also test the size**, because a zero-byte credential surfaces three
  layers down as "invalid username or token" - the lesson immediately above this one.

## Check the shape of the file, not the shape of your change

On 2026-12-14 a script inserted the same step into thirteen workflows. The step it wrote was correct, so a
check that asked "is the step I inserted a valid step" answered yes, thirteen times, and the edit went in.
In seven of those files the insertion had landed between a step's `uses:` and that step's `with:`, which left
the neighbouring step with `with` and no `uses` - a step GitHub refuses, in a file PyYAML reads without
complaint. Six zero-job runs on each of the next three pushes.

Two rules come out of it. A scripted edit owes an assertion about the whole file it edited, not about the
text it added: the object that breaks is often the one next to the object you touched, because an insertion
changes what its neighbours mean. And a parse is not a validation - "it loads" answers a question about the
parser, not about the format that consumes the file.
## A composite action inherits the caller's tree, so a check inside one belongs to nobody (measured 2026-12-14)

`.github/actions/android-emu` runs the gate, the renderer flags and the tile probe, and every one of those
paths is relative to the workspace that called it. Fifty workflows call it, so any of them could swap the
checker by checking out a different ref - and none of them would show it in a diff of the workflow, because
the script is not in the workflow. That is how FERRY's desktop leg ran a checker three days behind main and
reported `needs 2000` three runs after the floor moved.

A composite action has no repository context of its own: it cannot know which tree it is in, so a check that
lives inside one is owned by whoever called it. The action now refuses to run unless the caller has the
harness checked out at `path: harness`, copies `harness/tools` over `tools/`, and prints the commit it ran -
so a log says what judged the build instead of leaving it to be reasoned about. The rule for the sweep:
enumerate every composite action and say whether it reads scripts from the calling workspace or carries its
own. `android-emu` and `apk-permissions` did; `gpu-rescue` does not.

## Four exit codes, and the two that get conflated are 3 and 4 (measured 2026-12-14)

The contract was 0 pass, 1 fail, 3 could not measure. It is now four: 4 is not applicable - there is nothing
here to measure, and the ARTIFACT declares it. The packaging check needed it first, for a product that states
it has no web build; STASH's next cut carries the declaration.

3 and 4 are the pair a reader conflates, so they must never print the same sentence. 3 is "we could not look",
4 is "there was nothing here to look at, and the thing being measured says so". Two rules keep them apart: a
gate that cannot quote the artifact's declaration has not earned a 4 and says 3 instead (gate_not_applicable
refuses without one), and the adapter gives them different annotation titles - NOT VERIFIED for 3, NOT
APPLICABLE for 4 - so a log reader can tell which one happened without reading the gate's source.

The fourth code is not a softer third: a not-applicable verdict with no artifact behind it is the checker's
guess wearing a verdict's clothes, which is the fault this whole contract exists to make impossible.

## A duplicated key is valid YAML and invalid Actions - the same morning's lesson, twice

Two fixtures from 2026-12-14, side by side, because they are one lesson.

Morning: a script inserted a step into thirteen workflow files, and in seven of them it landed between a
step's `uses:` and that step's `with:`. The step that broke was the one beside the inserted step, so a check
about the inserted step passed while the file was unloadable. Six zero-job runs on each of the next three
pushes.

Afternoon: the same insertion mistake, by the person who had just written that rule, in two files -
`redline-android-lang.yml` and `alhayat-android-publish.yml`. This time the damage was a step carrying two
`with:` keys. PyYAML reads a duplicate key as the last one and reports nothing; GitHub refuses the file; both
runs came back with zero jobs (49241524924, 49241523414). Every parse-level check passed them, including the
lint written that morning.

The rule, in the form that would have caught both: a parse answers a question about the parser, not about the
format that consumes the file. So a workflow check asserts properties of the whole file - each step is exactly
one of `uses` or `run`, `with` only appears with `uses`, and no key is written twice anywhere - and never
properties of the text that was just added. `tools/ci/lint-step-shape.py` now asserts all three, and runs on
every push rather than in the hourly sweep, because a broken file's zero-job run happens on the push that
causes it and the sweep reads the tree an hour too late.

## A step that names a file it produces is only telling the truth if the artifact glob carries it (measured 2026-12-14)

ORION's gate recorded a contrast baseline, printed "this run recorded baselines: ev/contrast-baseline.json
in the artifact is the file to commit", and uploaded an artifact whose glob listed only ev/fit-*.png,
ev/lit-*.png, ev/bare-*.png and ev/flat-*.png. The file existed, the log said where it was, and the artifact
held 60 PNGs and no JSON - so two emulator runs were spent diagnosing a product that had recorded correctly
both times (runs 49233843248 and 49237566184).

The rule: the log is a claim about the artifact, and the artifact is the delivery. A sentence naming a file
belongs in the same step as the glob that carries it, and the two are read together - a producer that names a
path the uploader does not list is the same family as a probe nobody invokes and a checker reading the wrong
tree: a thing that exists, is referenced, and is not actually in play. When a recorded file cannot be found,
read the artifact's file list before the run's log; the log will insist it is there.

## A report that prints untrusted text can lie about itself (measured 2026-12-14)

LUCID's spend report groups its failures by the text the build path writes into the usage table, and that
text can carry the last forty characters of a model's own answer. The first two runs of the section printed a
header, thirty-two timestamps, and nothing else - no route, no message - which reads exactly like a query that
selected the wrong columns. It was not the query. A carriage return or an escape sequence in a model's answer
moves the terminal cursor when the log is rendered, so the line the report printed and the line a reader sees
are not the same line. Two runs were spent looking at SQL before anyone looked at the data.

The rule: any text a program prints that a third party authored is untrusted output, and it is sanitised and
delimited before it reaches a log - control characters stripped, values labelled, and anything that could
reinterpret the line shown with repr() or its equivalent. A report is evidence, and evidence that can rewrite
its own rendering is worse than no report, because it fails in the direction of looking like a bug somewhere
else. The same rule applies to model output, user input, provider error bodies and anything read back from a
release.

## Where an artifact is pinned by content, the pin decides and the transport is reported beside it (measured 2026-12-14)

The desk cut fetches its setup kit from the download host and pins its sha256. The step also asserted the HTTP
code was 200, and failed on the code alone. Two runs in a row:

- run 49240591370: `kit: HTTP 302 ... 0 bytes` - a redirect with an empty body, so there was nothing to hash.
- run 49242035411: `kit: HTTP 000 ... 85141 bytes` - curl could not report a status because the transfer died
  after the body had arrived. Those 85141 bytes hash to
  `6400dc2837fe51a2f0e185739dd6a8b01bcc18538b8784d9bfccd4b606d936be`, which is exactly the pin the workflow
  holds. The run had the right kit in hand and threw it away because the transport could not vouch for it.

A status code is a proxy for "did I get the right bytes". Where there is a sha256 pin, the pin is the answer
and the status is context: it is printed next to the hash and never gates in front of it. A redirect to a
login page, an HTML error page or a truncated body still fails closed, because none of them hash to the pin.
Retries and redirect-following are what give the pin a fair chance to be checked; they are not a weakening.

This generalises past one workflow: every product fetches its kit through that host and every one of those
steps has the same guard written the same way. When an artifact is pinned by content, the pin decides.

## A run GitHub refused reads as a green run everywhere anyone looks (measured 2026-12-14)

datumhq's two workflows, `deploy-on-push.yml` and `pull-the-pins.yml`, both carry `if: false` because the
account refuses private-repo Actions minutes. Nine recent runs there - eight "Deploy datumhq", one "Pull the
pins" - all read `skipped`, each with a single skipped job. In a run list that column looks like a pass, the
notification email says only "some jobs were not successful" or nothing at all, and a lane reading it
concludes the deploy path is healthy while it has done nothing for a day. The billing block did not only cost
minutes; it made a deploy path report itself as fine.

The tell is never the run's colour. It is the job count and the per-job conclusion: a run with no job of its
own, or a job whose conclusion is `skipped`, never executed, whatever the run says. Valid YAML is not a
workflow GitHub will start, and a run that never started is not a run that passed.

The pins-author gate refuses both shapes now, and the two fixtures carry the names to search for:
`a skipped run with no job - the shape every run in this repository reads today` and
`a success with zero jobs - the same hole wearing the word success`. Look for the same disguise wherever a
workflow can be disabled by something outside the file: a job-level `if: false`, a repository the account
cannot run in, a spending limit, a fork with Actions off.

## A probe that reads one element is evidence about that element, not about the page (measured 2026-12-14)

The language work had a probe that opened the real desktop app, set a stored language, reloaded, and read the
picker: how many options it offered, which one was selected, what the fallback line said. It was green on every
run. In the same builds the Workflows screen was showing "SX_OFFERED is not defined" where the workflow list
belongs, because the console's language list read that variable before its declaration and the page threw at
that line. The probes never looked at the list, so nothing they measured could have caught it.

What found it was a screenshot of the whole screen at 1440, taken for a different reason - a parity comparison.

The rule: a probe is a claim about the elements it reads, and a green probe is not a claim that the page works.
When a change touches a shared script, the check that proves it must assert something on a screen the change
was not about - the list beside the picker, the body text of the screen you did not touch - and the cheapest
version of that is to photograph the screen and look at it. A DOM probe can be written to pass; a screenshot of
a page that died halfway cannot.

## A check run as root deciding a question that happens as a normal user (measured 2026-12-14)

Every .deb we publish ships chrome-sandbox 0755, and the app refuses to start on a current Ubuntu with
"The SUID sandbox helper binary was found, but is not configured correctly... make sure that
/opt/<PRODUCT>/chrome-sandbox is owned by root and has mode 4755." The cause is one line of electron-builder's
postinst:

  if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then chmod 4755 ...; else chmod 0755 ...; fi

That test runs as root during the install, where user namespaces always work, so it always takes the 0755
branch. The sandbox decision it is trying to predict happens later, at runtime, as the ordinary user, where
Ubuntu 24.04+ restricts unprivileged user namespaces for unconfined binaries. So the test passes in the
condition it is made and the answer it produced is wrong in the condition that matters - the same family as a
poll that asks a question once and calls the silence an answer, and a screencap taken before the window exists.

The rule: when a check's answer depends on who runs it or on when it runs, it has to be made in the same
condition as the thing it decides, or it must not be trusted to decide. Where that is impossible, make the safe
choice unconditionally and say so in the script - here, set the helper 4755 always, which is what Chrome's own
.deb does. And verify the artifact rather than the intention: the Linux build now extracts the built package's
own postinst and fails if the chmod is not in it.

## The artifact is not the source file, so its size is not a verdict

Measured 2026-12-14 while looking for shipped desktop apps that could not update. Comparing the packaged
`/main.js` byte count against the tag's `tools/desktop/shell/main.js` showed a difference on every product -
26,386 against 35,849, 32,875 against 35,118, 35,736 against 35,118, and so on. It read as a fleet-wide
defect. It was the assembler doing its job: `tools/desktop/assemble.mjs` builds the shell with each product's
facts injected, so the packaged file is never the source file byte for byte.

The rule: a check that cannot tell "expected difference" from "wrong tree" will be read as a defect by
whoever runs it next, and the cost of that is a lane chasing a product that is fine. Compare content that
only the tree can explain - here, whether the package carries the strings its shell carries - and say in the
check itself what the expected difference is, so the next reader does not have to know the assembler.

The one release that did contradict its tag (EON 1.12.21: a 17,576-byte main.js with no update UI, against a
31,467-byte shell that has one) was found by content, not by size.

## Two frames are a sample, not a range

2026-12-14, CORTEX's theme audit: contrast measured on emerald and amoled - the two themes furthest apart
in feel, both dark - reported a worst ratio of 4.79 and a palette that cleared AA. Measuring all
seventeen on their own backgrounds found three light themes failing AA outright: frost 3.04, lavender
3.52, arctic 3.62. The token had been tuned on a dark field and inherited by paper, and no care with the
two chosen themes could have shown it, because the defect was in the pair that was not measured.

Choosing the two most different samples is still choosing. Where the property is "the worst case across a
set", the only measurement that answers it is the set: a loop over every theme with the floor written into
a tool, not a screenshot of the two an eye reaches for first.

## A rule that expensive to test is a rule that gets tested once (measured 2026-12-14)

contrast.py's "a recording run must say why" check first sat after the fit reading, which meant testing it
needed an emulator, a user agent and matched frames. It was proved by reading and named as unproved in the
commit. Moved to the first thing after argument parsing, it is the cheapest case in the file, and the three
invocations below are the whole test - no device, no frames, nothing on the tree:

    python3 orion-android-src/gate/contrast.py --labels /dev/null --bare /dev/null --record
    # exit 1: "--record needs a reason (--reason, or CONTRAST_RECORD_REASON) ..."
    python3 orion-android-src/gate/contrast.py --labels /dev/null --bare /dev/null --record --reason "a test"
    # prints "recording because: a test", then exit 3 for the empty reading
    python3 orion-android-src/gate/contrast.py --labels /dev/null --bare /dev/null --record-missing
    # exit 1, naming --record-missing

Put a rule where it can be refused with nothing present. A check that needs the whole apparatus before it can
say no is a check whose "no" nobody has heard, and the cost of moving it is one line's position.
## The suite disagreed with itself, and both halves were green about their own half (measured 2026-12-14)

The router deploy required forty or more per-product `/latest` lines in the derived tree. `dl-route-watch.yml`
required zero, because a per-product line beats the splat on the host that serves it. Both assertions were
written by people who could see their own half, both were correct about it, and together they made the deploy
impossible to pass. The red that finally surfaced it was reported as "the post-deploy readback failed without
naming a route" - a third instrument, describing a failure it had never seen, in the vocabulary it happened to
have.

Two rules come out of it. A shape that two jobs assert belongs in one place that both call, so neither job can
write a rule the other forbids; the shape now lives in `tools/release/dl-static-rules.mjs`, with a fixture for
the forty-line tree that used to be demanded. And a job that reports another job's failure must be able to say
which step failed: writing the reason to a file the reporter reads is cheaper than teaching the reporter to
guess. When a red names neither the job nor the rule that produced it, the report is the defect, not just the
run.

## Two artifacts that look alike are not the same artifact (measured 2026-12-14)

The router's static `_redirects` and the site's are both `_redirects`, both derived from the same feed, and
both carry `/latest` rules - and they are different shapes. The router's table is one exact rule per product
and platform, naming the asset, because a client follows it directly. The site's is one splat to the Worker,
because a per-product line would beat it. A check written against the site's shape, pointed at the router's
file, does not fail as a shape mismatch: it fails as three zeros, which reads as "the generation produced
nothing" and sends whoever reads it to the wrong program entirely.

Two assertions in a row were wrong this way - the first demanded forty per-product lines, the second demanded
a splat and no per-product lines - and each was correct about the artifact its author had in mind. The fix was
not a better guess: `tools/release/dl-static-rules.mjs` names the stage, holds one property list per stage, and
every caller says which artifact it is checking. Before pointing a check at a file, say which of the files
that look like it you mean.

## A build whose inputs are not in its trigger has not rebuilt anything (measured 2026-12-14)

The router deploy's path filter was the worker's own directory. The generator that decides what the router's
static table contains lives one level up, so a fix to it landed on main, was green, and deployed nothing -
and the next person to look would have found the same empty table and concluded the fix had failed. The
sentence to keep: the thing that decides what the router serves was not in the list of paths that redeploy
the router.

The filter now names the generator, the modules it imports and the table it derives from. When a pipeline's
inputs move outside its filter, the pipeline believes it has rebuilt something it did not, and nothing in a
green run says otherwise.

## One pending slot per group, and a rule about cancelling runs (measured 2026-12-14)

Between 09:09:13 and 09:10:03Z four runs were cancelled: two "Download page and update feeds", two "Refresh the
feeds when a release is published". Every one reported `jobs: 0` - nothing was ever scheduled - and the two
workflows use different concurrency groups.

The first explanation was wrong, and it was wrong in the direction that flatters the code: lanes were assumed to
be clearing the queue by hand. The wrapper lane's timeline says otherwise. GitHub keeps ONE pending run per
concurrency group: it finishes the started run, keeps one arrival waiting, and a third arrival cancels that
pending one. `downloads-page.yml` carries `cancel-in-progress: false` with a comment explaining exactly that
trade, written for three arrivals an hour. At one arrival every couple of minutes the single pending slot is
always occupied by a run about to be killed, so the page never regenerates. The timeline: 09:00:36 pending then
cancelled, 09:09:13 cancelled 42 seconds after creation with zero jobs, 09:09:54 cancelled, 09:12:30 pending and
cancelled by the next arrival. Nothing overrode the group and no hand touched it.

The tell that separates the two: a deliberate cancellation comes from someone who names the run and says why; a
superseded pending run always has an arrival right behind it, in the same group, seconds later. Look at the
arrivals before concluding an actor exists.

The lesson worth keeping is not "who cancelled it" - it is that the setting was doing exactly what its comment
said, and the comment was written for a rate that no longer happens. A concurrency comment is a measurement
with a date on it, and a busy day retires it.

Three rules about cancelling, because the temptation is real on a saturated account:

1. **No agent cancels a run it did not itself create.** A duplicate queued run is allowed to run. A wasted
   runner is cheaper than a door that is stale for an hour while everyone believes it moved.
2. **A run may be cancelled only by the agent that dispatched it, only before it has jobs, and only with the
   run id and the reason stated in that agent's report.** A cancellation nobody wrote down reads as a failure
   to everyone who finds it later.
3. **A queue a lane thinks is redundant is reported, not cleared.** If the redundancy is real, the workflow's
   own concurrency settings are where that is decided, with a measurement.
A run that is `cancelled` with zero jobs is a run that never started. Before reading it as evidence about the
code, find the arrival behind it.

## A flag added to make a test pass can make the test blind (measured 2026-12-14)

Every check that opened a Linux desktop package did it with `--no-sandbox`. It was there for a good reason -
an Electron app under a bare Xvfb without a session bus is a source of unrelated reds - and it also disabled
exactly the mechanism whose absence was killing the app for every real user. Four published products carried
`chrome-sandbox` at 0755, would not start on a current Ubuntu with "The SUID sandbox helper binary was found,
but is not configured correctly", and every gate in the lane was green because the flag removed the failure
mode the gate existed to catch.

The sentence to keep: the flag that makes a test run is a change to the subject of the test. If a check needs
a flag to get as far as its assertion, the assertion is about the flagged program, not the shipped one. So the
proof of this fix launches the command from the desktop entry with no flags at all, and plants the defect
back (`chmod 0755` on the installed helper) to show the same launch failing - a check that only ever shows
the fixed state working cannot say the fix was needed.

## A header is a fixed width budget, and every element you free takes it from a neighbour (measured 2026-12-14)

EON's header mark had no flex basis, so at 390px the wordmark and the buttons squeezed it to a speck beside
the E - a fragment of a logo, read as a rendering bug. The obvious fix, give the mark its size back, moved
the same squeeze one element to the right: the sign-in button lost its words and became a blue square. Both
frames looked like "the layout is broken", and only the second one also looked like a deliberate change.

What worked was deciding which element leaves: below 430px the mark leaves the header and the wordmark carries
the brand alone. When a row of fixed content does not fit, the question is not "how do I make this fit" but
"which element is redundant here", and the answer is different at different widths. Check the frame at the
width where it broke and at the width where your fix stops applying; the second one is where the new bug is.

## A concurrency key that names only the purpose starves the workflow (measured 2026-12-14)

downloads-page.yml had `cancel-in-progress: false` for a measured reason (nine runs in seventeen minutes, zero
deploys, under supersede) and still stopped regenerating, because the key was one bucket called `deploy` and
GitHub keeps a single pending run per group: with arrivals every couple of minutes the pending slot was always
occupied by a run about to be cancelled. The timeline is four arrivals in twelve minutes, 09:00:36 pending then
cancelled, 09:09:13 cancelled 42 seconds after creation with zero jobs, 09:09:54 and 09:12:30, and the page
named an older build until a run survived by luck.

The key now names the release (`github.event.release.tag_name`, then the candidate run, the restore run, the
full read, the sweep, or `manual`), so a run is superseded only by another run about the same release, and the
deploy jobs keep their own constant groups (`edge-deploy`, `deploy-datumhq`) for the serialisation that
actually matters. tools/ci/concurrency-fixture.mjs holds the properties: the same release shares a group,
different releases do not, a burst of six cancels four arrivals under the old key and none under the new one,
and two releases deploying start only after one another. It reads the key out of the workflow rather than
copying it, so an edit to the key moves the fixture with it.

Two things to carry:
  * **The tell.** A superseded pending run always has an arrival right behind it in the same group. That is how
    you tell it from a run a person cancelled by hand: look for the arrival at the same group key within
    seconds after the cancellation, and read the cancellation as starvation rather than as intent.
  * A queue with one pending slot is a mechanism for absorbing bursts, not for absorbing a steady stream.
    Three arrivals an hour is a burst; one every two minutes is a stream, and a stream needs the key to name
    the thing the runs are about.

## Keeping both sides of a conflict is right for an addition and wrong for a revision (measured 2026-12-14)

A shared file was edited by two lanes at once and the resolution kept both sides. That was correct the first time
- the two sides were separate sections appended to the end of gate-lessons.md - and wrong the second: the
upstream commit had replaced the rule "a zero-job cancellation is a run somebody killed, so find out who" with
"find the arrival behind it", and keeping both left two rules that contradict each other in one file, where the
next reader trusts whichever they read first. The superseded line came out in 42e466b33.

The tell is whether the upstream side changed text that existed or appended to it: a hunk that deletes lines is
a revision, and a revision wins. Two contradicting rules are worse than either rule alone, because a file that
argues with itself teaches a reader to pick.

## A discarded exit status is a gate that can only pass (measured 2026-12-14)

A re-stamp step was run as `node tools/sync-builds.mjs >/dev/null 2>&1` and it failed: the tool refuses a
VERSION.json whose build no longer matches the bytes, and it said so in a message that went to /dev/null. The
next step read the tree as stamped, committed, and the deploy refused the tree for exactly the reason the
discarded message had given. The check was right both times; the only thing that lied was the shell line that
threw away the answer.

This is the same shape as the ones above it, and it is worth writing three times because it is the cheapest
failure in this file to make and the hardest to notice: a command whose output nobody reads is a gate that can
only pass. If a later step depends on a command having worked, its exit status has to reach the shell - `set -e`
or an explicit check - and its output has to be visible, because "it printed nothing" and "I hid what it
printed" look identical afterwards.

## A self-update proof can only start from a build that contains the updater (measured 2026-12-14)

The Windows self-update proof installs a build, presses Update now, and checks the version moved. Run
49251340138 installed EON 1.12.21 and timed out after 240 seconds with "neither the default button nor the
app's own Update control reached the hash check and handoff", and the next step reported "version after:
'1.12.21', expected '1.12.23'". Both read as the app failing to update. Neither is a measurement of the app:
1.12.21 predates the updater, so there was nothing in it to press, and the harness's own log said so - "no
update.log: the app did not reach the update code at all".

The rule: a proof of the update path starts from a build that contains the update path, and the harness asserts
that before it presses anything - the installed build's version against the first version that carries the
updater, or simply the presence of the update log after launch. A timeout against an older build is a harness
that measured nothing and reported a failure of the product, which is the same family as a check pointed at the
wrong file and a run that never started being read as a pass.

To prove an update, cut a build on each side: the version that ships the updater, then the next one, and prove
the move between them.


The general form, and it is the same defect in both directions: **a check that cannot fail and a check whose
input cannot exist are the same defect wearing different clothes.** A gate that discards its exit status can
only pass; a proof that starts from a build without the code under test can only time out; a workflow that names
a secret the repository does not hold can only stop at its own "missing" line. Each one reports something about
the product while measuring nothing, and each one is fixed the same way - assert the precondition before the
measurement, so the failure lands on the harness instead of on the thing it was supposed to be testing.

## The workflow at head is not the workflow a run used

On 2026-12-14 a sweep asked which workflows had ever reached their first row. It compared today's files with
logs from runs up to two weeks old, and the answers were wrong in both directions: two workflows whose files
now pass a literal script block had recent runs that never started, because those runs used an older version of
the file, and two others showed a clean emulator step because their literal block was newer than their last run.

The rule: a verdict about a run is read against the tree at that run's own `head_sha`. `gh api
repos/<owner>/<repo>/contents/<path>?ref=<sha>` is the file the run actually used; the working tree is what the
next run will use. They are different objects and answering for one with the other is a guess wearing a
measurement's clothes.

The same sweep also produced a second lesson worth keeping beside it: the string "android-emu" matches
`reactivecircus/android-emulator-runner@v2` as well as `./.github/actions/android-emu`, so a search for the
composite action's call sites silently included 82 uses of the upstream runner, where a `script:` block is
correct. A grep is an instrument and needs its own control - one call site opened by hand would have shown it.

## Agreement between products is evidence only where both were read

On 2026-12-14 a harvest was meant to fill FORGE's echoed labels from the rest of the fleet: same English key,
another product's pack, take its value. It returned 9 candidates for 68 pairs, and 3 of the 9 were wrong -
Cebuano `Background` read "Ang bag-ong" ("the new") in PRISM, Swedish `Text` was "Texten", the definite form,
and Tagalog `Background` was "ang background", an article plus the English word.

Two machine-written packs agreeing is not two opinions. It is one model's habits reproduced in two places, and
a second product's pack is only a second opinion where somebody read it. So a cross-product value is a lead
until it is read, exactly like a route's answer: the fleet is a corpus, not a reviewer.

## A dispatch-only workflow cannot be dispatched until the default branch carries it (measured 2026-12-14)

`workflow_dispatch` resolves the workflow on the DEFAULT branch, whatever `ref` you dispatch with. A workflow
that exists only on a feature branch answers 404 to the dispatch API, and the 404 reads like a permissions
problem - the same token listed that repository's other workflows perfectly well. So "put the workflow on a
branch and dispatch it" is never a plan: the file goes to main first (it is dispatch-only, so it runs nothing
on its own), and only then can a branch's tree be the thing it runs against.

The narrow version that was actually needed: commit ONLY the workflow file to main, keep the work it is meant
to test on the branch, and dispatch with `ref: <branch>` so the run checks out the branch and uses the code
under test. One file on main is a reviewable change; six files to make one workflow dispatchable is not.

## A zero-step run with a billing annotation looks like every other run that did not start (measured 2026-12-14)

Run 49258459837 in aethongroup/almahdy: conclusion failure, `steps: []`, no log files at all. The only thing
that says why is the job's annotation - "The job was not started because recent account payments have failed or
your spending limit needs to be increased" - and nothing in the run's status, name or conclusion carries it.
That is the account's billing block refusing Actions on a PRIVATE repository; public repositories are unaffected,
which is why the same account runs aethon-desktop's workflows all day.

Two habits: read the annotation before diagnosing a zero-step run, and check the repository's visibility before
blaming a workflow - a private repo and a public one under the same account do not have the same Actions.

A related trap found the same hour: a workflow can reference a secret the repository does not hold. `GEMINI_KEY`
was written into a proof workflow for a repository whose secret list is CLOUDFLARE_ACCOUNT_ID and
CLOUDFLARE_API_TOKEN, so the job would have printed its "secret is missing" line and stopped even with billing
settled. Check that the secret NAMES exist (`GET /repos/{owner}/{repo}/actions/secrets` returns names, never
values) before treating a missing secret as a workflow defect.

## A module that runs on import is a gate that acts as a side effect of being used (measured 2026-12-14)

`tools/release/console-page-digest.mjs` reads its page out of a built bundle. A second tool needed the same
reader, so it imported it - and the import executed the digest tool's command line, which read `--check` as a
filename and exited 3. The library was fine; using it as a library was what failed, and the failure looked like
a broken check rather than a broken module.

The guard is one line (`import.meta.url === new URL('file://' + process.argv[1]).href`), and the reason to
prefer it over copying the reader into the second tool is the same reason this file exists: two copies of a rule
disagree eventually. So the rule is: a tool another tool imports must do nothing until it is asked. Same class
as a gate that mutates the tree - behaviour nobody requested, arriving as a side effect.

## Four generated copies fell behind their source in one day, so the copies are now one command (2026-12-14)

The web tree's id (v7617be7 beside bytes that derived v01ca4b6), the desk's console page (400443 bytes beside a
console that built 403920), the phone page, and CORTEX's pair. Each was found by a person noticing, which is not
a check, and two of them shipped or nearly shipped.

`node tools/release/generated-copies.mjs` asks every one of them by running each generator's own comparison -
never a second opinion about what a copy should contain - and prints the file and both digests when a copy is
stale. It exits 3, not 0, when a check could not run, so a missing generator cannot read as a clean tree.

## A fixture written before its directory existed, and the green that meant "the instrument never ran" (2026-12-14)

The transliteration guard's self-test wrote its fixture list, then created the fixture directory. The list
went into a path that did not exist yet, the guard reported `COULD-NOT-RUN: no transliteration list`, and the
case that was supposed to catch a planted transliteration read that refusal as a pass. Fixing the order made
the case fail, which is what it should have done from the first run: the fixture had never been read.

The rule: a negative control has to prove it saw the thing it is meant to refuse. Exit 3 exists so a check
that read nothing cannot look like a check that found nothing - which means a case asserting "this was
refused" must also assert that the instrument got far enough to have something to refuse. Print the count of
what was read beside the count of what was found, and make the self-test fail when the count is zero.

## A pre-push rule's scope field takes directory prefixes, not file paths (2026-12-14)

The same guard was wired as a rule with its data file in the scope field: `... |lucid-web/ tools/release/i18n-product-transliterations.json`.
The scope is parsed by splitting on `|` and accepting the trailing segment only when every token ends in `/`,
so a file path there made the whole command line - pipes included - the command to run. The rule failed while
the tool it called was passing, and the failure printed nothing about the scope.

The rule: scope a pre-push rule to the directories its inputs live in. A file path belongs inside the command,
not in the scope field. If a rule fails while its tool passes, read the runner's parsing before believing
either result.


## Changing what the page looks like without asking what else reads the page

Twice on 2026-12-14, both found by running rather than by reading, both the same mistake in different clothes.

The first replaced `requestAnimationFrame` to stop an animated wall, which took the page target away from the
fit probe that ran next: the gate stopped before its first contrast row. The second filled the wall canvas
with a neutral colour at the top of the theme block, and the theme check - which reads the wall's own mean
luma - correctly refused: a dark page over #808080 is not a dark wallpaper.

The rule: before changing what the page shows, list what reads the page. A capture, a probe, a theme check
and the next theme's check are four readers, and the fill is only for one of them. Put the change where its
reader is, and undo it before the next reader looks.

The corollary is worth keeping too: an instrument that fails loudly on a change it should not have seen is an
instrument working. The theme check was right both times; the fault was the order.

## A proof that repairs what it measures proves nothing

2026-12-14, the LUCID desktop install proof (run 49286512923). The Linux leg installed the .deb, the package's
own after-install script set `chrome-sandbox` to `root:root 4755` and said so in the log - and the next step
ran `sudo chown root:root` and `sudo chmod 4755` by hand anyway, in a step whose own comment said it existed so
the next cut could be compared against a package that had the fix applied by hand. Every run therefore ended at
4755 whether or not the package did it, and those two lines sat in the log looking like the reason it worked.

The green was not wrong about the app. It was wrong about what it was testing: the parent rule - the Linux leg
must pass without the by-hand sandbox step - could never be demonstrated while the step was in the file.

The rule: a check asserts the state the artifact produced, and never repairs it first. If the artifact is wrong,
the check fails by name and says what it found. This is the same mistake as the entry above seen from the other
end - one instrument changed the thing under test, this one fixed the thing under test - and the tell is the
same in both: a line in the log that explains the result better than the result does.

## Three outcomes, three sentences

When a row can only say "unexplained", the reader learns nothing and the next person re-diagnoses it. On
2026-12-14 the APK install proof reported an unexplainable window shape 40 times out of 40 because the fields
it looked for sat further down the dumpsys record than the eight lines it read. The three facts it should
have been able to tell apart: the app never drew a window; the app drew one and something sits over it; this
image does not expose the field. If it is the third, the screenshot is the primary evidence rather than a
supporting artifact, because dumpsys will never answer it on that image.


## A grep counts strings; only a read counts defects

2026-12-14, the confirm()/alert() sweep across every product. The first inventory was a grep for
`confirm(`, `alert(` and `prompt(` over each product's tree, and it produced a clean, plausible table of
counts. One row was wrong in the most expensive way: nur-web came back with one hit, and that hit was
`bip.prompt()` - the BeforeInstallPrompt API, the call that shows the install prompt. A sweep driven by those
counts would have replaced it and broken the install flow on the one product that had no defect at all, and
the report afterwards would have said the sweep found and fixed something there.

The same shape appeared three more times in the same sweep: `installEvent.prompt()`, `dp.prompt()` and
`eonDP.prompt()` are all the install API; `window.confirm(` is a real dialog while `obj.confirm(` may be a
method named after one; and a page that is deployed as-is (PRISM's app/, byte for byte, no build step) has no
second copy to check while a product with three copies of one file (EON) has three places the fix must land
and a product with a bundle built by a script (cortex, kelmo) has a source and an artifact that can drift.

So a textual hit is a suspect, not a finding, and the inventory that matters sorts each product into one of
three cases before any edit: copies byte-identical (one edit, every platform), copies that have drifted but
both have a build path (edit the source, rebuild, prove the artifact), or an artifact with no build path at
all (the phone cannot be verified today, and hand-patching it produces code nobody can rebuild - a worse state
than the dead button, because at least a dead button is honest about being broken).

The rule for the next sweep: count to find the candidates, then read every call site before changing it, and
report the ones whose intent is not obvious instead of guessing. A number produced by a grep is a map of where
to look, never a measurement of what is there.

## A commit message is a claim; the tree is the fact

2026-12-14, PRISM. The commit said, in its own message, that a new check had been added and what it proved. It
had not. `git commit -a` stages what is already tracked and silently skips what is new, so the check existed in
the working directory and in the message, and nowhere in the tree. The push was green, because a push does not
read the commit message.

This is the same family as the $EVIDENCE_DIR no-op and the fixture list written before its directory existed:
the thing that was supposed to exist did not, and nothing said so. A green push is evidence that bytes moved,
not that the bytes you meant moved.

The habit that caught it, and the one to keep: after a push, read your own tree, not your own push -
`git show --stat <commit>` or `git ls-tree -r <commit> --name-only | grep <the new file>`. A file that is new
must be `git add`ed explicitly; `-a` will never carry it. If a commit message names a file, that commit should
be able to show it.


## Count the matches before you read any of them

Three times on 2026-12-14, one shape. A grep whose output was cut - by `head`, by a range, by an awk field -
was read as an absence of the thing searched for, and each time the absence was reported as a defect in the
instrument. The worst was the fill: `grep 'canvas filled' | head -12` returned twelve lines from the icon
generator, each containing the word "canvas", and the fill's own confirmation line was never printed to me.
I told the shell agent the bridge had returned neither of its two answers. It had returned the right answer
eight times.

The rule: count first, read second. `grep -c` before `grep | head`, and never treat a truncated result as a
negative one. A grep that matched nothing and a grep whose output was cut look identical at the bottom of a
terminal, and only the count separates them.

The corollary is the one that costs trust: "the instrument did not answer" is a claim about the instrument,
so it needs the same evidence as any other finding - the exact command, its match count, and what it
printed - before it goes to anyone.


## A self-test that returns before the code under test is not a test of that code

2026-12-14: contrast.py's `main()` ended at its comment block. An edit had put the parser's tail and the whole
measurement body after `return 0 if ok == total else 1` inside `self_test()`, so main built an ArgumentParser,
added nine arguments, returned None, and `sys.exit(None)` is exit 0. The gate printed nothing, measured
nothing, reported success, and the wrapper copied the committed baseline into the artifact and announced it as
that run's recording. Two runs were read as fresh measurements and both were a file committed hours earlier.

`--self-test` passed the whole time, because its cases run before the return. A green self-test next to a
broken entry point is the most expensive kind of green, because it is the evidence someone points at.

So a change to a tool is proved by invoking the tool the way its callers do, not by its self-test alone. The
cheapest such proof is one line: `--help` must print usage. Here it printed nothing for an hour, and nobody
looked, because the self-test was green.


## A harness that disagrees with itself is not evidence, and saying so is the work

2026-12-14: a local headless render of the page moved a label crop's mean luminance from 225 to 34 with a
proposed scrim, and minutes later the same harness rendered three variants - none, 0.34, 0.62 - with identical
mean luminance. Both results cannot be true. The three frames were thrown away rather than reported, and the
one pair that could be trusted was enough to decide the question.

The rule: when a harness gives two answers that cannot both hold, the harness is the finding. Say that, name
the numbers that disagree, and decide only on what survived. A frame presented as evidence after the harness
has contradicted itself is worse than no frame, because the person deciding cannot see which of the two they
are looking at.


## A run that cancels itself: two causes, and only one of them is benign

2026-12-14, three cancellations in one afternoon. The API says the same thing about all of them -
`conclusion: cancelled`, `cancelled_at: null`, no actor, `run_attempt: 1` - so the conclusion alone cannot
tell a supersede from a run somebody stopped. What tells them apart is a timestamp comparison nobody had made:

  deploy 49319518413  created 15:16:35  cancelled 15:18:35   next push run created 15:18:34  -> superseded
  deploy 49319942472  created 15:18:34  cancelled 15:24:51   next push run created 15:24:49  -> superseded
  gate   49279108053  created 11:47:39  cancelled 13:37:24   next run in its group created 13:43:52  -> NOT superseded

The two deploys are GitHub's own concurrency behaviour: with `cancel-in-progress: false` a group keeps one
running run and one queued run, and a newer arrival cancels the older *queued* one. The deploy workflow's
concurrency comment says "Never cancelled", which is true of a running deploy and false of a queued one. That
is a comment to correct, not a behaviour to change - losing a queued deploy whose successor carries the same
tree is what keeps the queue short.

The third is not that. 49279108053 was a `workflow_dispatch` run that had been executing for 49 minutes when
it stopped, six minutes before anything else entered its group, with no `cancelled_at` and no reason recorded.
The only paths in this repository that can cancel a run with write access are `tools/ci/cancel-run.mjs` (which
refuses the release-critical runs by its own rule) and the console's "Cancel this run" button, which POSTs
`/api/runs/<id>/cancel`. So the provenance of that one is "a holder of write access, not the workflow, and the
API keeps no record of which".

The rule: compare the cancellation's `updated_at` with the `created_at` of the next run in the same group
before calling anything a supersede, and write down which of the two it was. "Cancelled, cause unknown" is the
state that later gets read as a flake when it was not - and for a run that can publish, an unexplained stop is
a hole in the provenance of everything built after it.

## A tolerance is a property of a machine image, not of a number

2026-12-14, the ORION dock contrast row. The tolerance had been 2.9 for dark, derived from how much the
reading moved between runs on a moving wallpaper. Then the backdrop became a deterministic fill and two
recording runs (49312033233, 49321493423) agreed to the hundredth on every dark label at both viewports, on
both rows: drift 0.00. The 2.9 was measuring a backdrop that no longer existed.

The question that decides the new figure is not "how much does it move" once the answer is zero. It is "what is
the smallest real change worth firing on". 1.5 fires on a 1.5-point ink change, four times the observed drift,
and leaves room for the one variable still unmeasured: the runner image. The two runs above did not share a
runner instance - they were different VMs - they shared an image (20261129.15.1, swiftshader_indirect software
GL, so the pixels do not depend on a host GPU). An image rollover can move a label through its font stack
alone.

So the figure is written down with the image it belongs to, and the judge refuses to compare across images:

  COULD-NOT-RUN: this baseline was recorded on runner image 'ubuntu24 20261129.15.1' and this run is on
  'ubuntu24 20261210.2'. ... Record a new baseline on this image and say why in the commit.

A rollover then costs one honest re-baseline instead of a red nobody can explain, and the row never reports a
font change as a design regression. Proved on the run's own frames, all three ways: an unrecorded image is a
note and the row still judges; a different image is exit 3 with both versions named; the same image judges at
1.50.

The same rule applies to the guest, which this row already refused to compare across: anything a reading is
tied to belongs in the baseline beside the reading, and a difference in it is a could-not-run, not drift.

## A cancelled run is a run that did not measure, so the group has to name what the run is about

2026-12-14: run 49333132072 (an EON APK) was cancelled 34 seconds in by run 49333234904 (a PRISM APK)
dispatched 29 seconds later on the same commit. Both were correct on their own. The group was
`${{ github.workflow }}-${{ github.ref }}` with `cancel-in-progress: true`, so any lane's dispatch on main
killed any other lane's in-flight run of that workflow. The cost is not the wasted minutes: a cancelled run
is a run that did not measure, sitting in a list next to runs that did, and it will be read as one of them.

Three things follow, and the first was mine being wrong before it was the code's:

1. The key has to name what the run is about. Ref and sha would not have prevented it - the two runs were on
   the same commit and differed only in which APK they measured. For `apk-smoke-test.yml` the key is now the
   workflow, the commit, and the APK (release_tag, else candidate_run_id, else candidate_asset_id, else
   apk_url). A re-dispatch of the same APK on the same commit still supersedes its own earlier attempt.
2. Superseding is only wanted where the newer run genuinely replaces the older one. For a push-triggered
   build, a newer commit's build does replace the older one, and cancelling it is what keeps the runner pool
   from filling up (that is why these groups were added on 2026-12-12). For a workflow_dispatch, the newer
   run is usually a different question, not a replacement - so the 97 dispatch-only workflows in this tree
   now key on the commit instead of the branch, and the 54 push/schedule-triggered ones were deliberately
   left keyed on the ref.
3. Whatever a reader or a consumer does with the result: cancelled means nothing was measured. Not a pass,
   not a failure. Anything that waits on a verdict must read cancelled as not measured and re-dispatch.

Second pass, same day: a dispatch-only workflow keyed on the commit still let two dispatches of the same
commit cancel each other, which is the smoke case exactly - the commit was the same and only the target
differed. 30 dispatch-only workflows had cancel-in-progress: true and an input naming the target (apk_url,
release_tag, tag, asset, run_id, version, product, target, image) that was not in the key; 29 took it, and
the thirtieth already had its tag there. Each key now ends with the target inputs the workflow declares, so
two dispatches of the same commit about different APKs are two different measurements and neither cancels
the other.

What is still available after both passes, said plainly: two dispatches of the same commit for the same
target still supersede each other. That is deliberate - it is the re-dispatch case, where the second attempt
replaces the first - and it is why cancel-in-progress stays on.
## A permission in the binary manifest is invisible to an ASCII grep, and that is a false red

2026-12-14, checking that LUCID 1.10.41's shipped APK really declares REQUEST_INSTALL_PACKAGES. Two readings
of the same 10,304-byte AndroidManifest.xml inside the APK:

  b'REQUEST_INSTALL_PACKAGES' in manifest            -> False
  b'REQUEST_INSTALL_PACKAGES'.encode('utf-16-le')    -> True

The permission is there. It is invisible to grep, to `strings` without -e, and to any reader that assumes
the file is text, because Android's binary XML keeps its strings in a pool that is UTF-16LE unless the pool's
header sets the UTF-8 flag - and the ASCII name then appears as every other byte being zero. A check written
as `grep -q REQUEST_INSTALL_PACKAGES` on that file reports the permission absent when it is declared, and a
false red on a permission check teaches everyone to stop reading permission checks.

What reads it correctly, both already in this repository:

  python3 tools/release/perm-audit.py <apk>        # decodes the pool, both encodings (lines 38 and 43)
  unzip -p <apk> AndroidManifest.xml | strings -el | grep -q NAME    # the shell equivalent, used by
                                                                     # tools/release/cortex-open-proof.sh

Measured on LUCID-1.10.41-release.apk: perm-audit.py lists 8 declared permissions including
android.permission.REQUEST_INSTALL_PACKAGES, which is the reading the ASCII grep could not produce.

The rule for the sweep: no manifest check greps the file. Read the pool - perm-audit.py for a product APK,
aapt2 dump xmltree where a build-tools tree exists, `strings -el` at worst - and when a permission check goes
red, prove the reader can see a permission that IS declared before believing that one is not.

## A reader is proved by the case it has never met, not by the cases it passes

2026-12-14. The LUCID lane proved that an Android binary manifest keeps its strings in a pool that is UTF-16LE
unless the header sets the UTF-8 flag, and that an ASCII grep therefore reports a declared permission absent.
The rule that came out of it: no manifest check greps the file, read the pool instead, and the named reader was
tools/release/perm-audit.py, which decodes both encodings.

Then a fixture that had to prove the reader sees a permission that IS declared - a minimal binary manifest
built in both encodings - found that this reader's UTF-8 branch skipped one byte before reading the string
length, so every string in a UTF-8 pool decoded from the wrong offset. It had never shown, because nothing in
the tree had ever handed that reader a UTF-8 pool: all four real manifests in the repository are UTF-16LE,
flags 0x0. The reader we had just told the sweep to trust was right about every file anyone had given it and
wrong about the encoding the lesson exists for.

The rule generalises past manifests: a branch that exists for an encoding, a size, a platform or an edition,
and that nothing in the tree exercises, is untested no matter how many real files go through the other one.
Agreement on the files you have is not correctness; it is a coincidence that has not been contradicted yet.
So when a reader gains a branch, the fixture has to be a file that takes that branch - and for a check that
answers "is X present", the fixture has to contain X, because a fixture that only proves refusal cannot prove
the check can see.


## A run that did not measure, reporting about the thing it did not measure

2026-12-14, the APK smoke test. Run 49278901288 printed "adb: device offline" twice while setting the device up,
swallowed both with `|| true` - one of them was the keyguard dismissal - launched the app anyway, captured
16,656 logcat lines, and then reported "no 'Create this EON' control after 40s, so the app did not reach its
first-run gallery". Every word of that is about the app; the run had a device that had told it, twice, that it
was not there.

The same APK on a device whose setup was checked (run 49336248011) reached its gallery and the job passed. So
the red was the harness, and it was indistinguishable from a product failure to everyone who read it.

This is the cancelled-run failure from the other side. A cancelled run did not measure and says so; a run whose
setup failed did not measure and says something else. Both need the same treatment: the step that could not be
done stops the run with a sentence naming what was not measured, and nothing downstream judges the product on
what was never read. A setup call that fails is not setup, and a harness that reports about the app after its
own instrument failed is worse than one that reports nothing.

## A page that cannot parse cannot work, so it must never be at a URL

2026-12-14, ORION's shell. A CSS rule was inserted inside a JavaScript string in the page's inline script. The
whole script stopped parsing, so the shell never built: the page served, and it drew a wallpaper and a clock
and nothing else. It was live at a preview URL for over an hour. What found it was a video that came back black
and a person looking at the frames.

Nothing in the pipeline could have caught it. Every gate that read that page read it as text - the markup was
well formed, the tags were balanced, the file was the file that was meant to ship. A page is not text: it is
markup plus code, and the code has its own parse.

The check is two seconds and needs no browser: extract every inline script from the page and ask node to parse
it (node --check). It names the page line. tools/release/check-inline-scripts.mjs does that, refuses a page
whose script does not parse, reports a page with no inline script as NOT-APPLICABLE rather than as a pass, and
skips the <script> blocks that are data rather than code (JSON, importmap, templates).

Where it belongs: at the deploy, for every web surface, next to the "API answers with the shell" check. Both
are the deploy refusing to publish something that is structurally not what it claims to be - one is the wrong
body, the other is a body that cannot run.

The general rule this is the clearest case of: a deploy gate must parse what it publishes, in the language the
browser will parse it in. Reading the artifact as text is not reading it.

## A tap at a coordinate is not evidence that a control is reachable

2026-12-14, FERRY's lane. Their gate tapped a button at the coordinate the page handed it, and the button was
below the fold - a person could not have pressed it without scrolling. The tap worked anyway, because adb taps
where the page says rather than where a human could, so the row was green about a control nobody could reach.
It would have stayed green forever; it surfaced only because the page was trimmed and the row moved further
down.

The rule: before pressing, prove the control is inside the viewport without scrolling, or scroll and prove it
arrived there. If neither, fail naming the control and the fold. A coordinate that exists is not a control that
can be touched, and a tap that lands is not a control that a person could have tapped.

This belongs with "a cancelled run did not measure": both are a green that does not mean what it looks like.
One reports success from a run that did not happen; the other reports success from an action no person could
take. Anything a harness does with the device's cooperation - tap, swipe, type, screenshot - has to be shown to
be something the person in front of the screen could do, or it is a fact about the harness.

## The first "FAIL:" in a job log is the script's own source, and a run's workflow name is not its product

Two shortcuts in reading a run, both of which produced a confident wrong answer on 2026-12-14, both from
reading a stream and believing what turned up in it.

**The failure line.** GitHub prints a step's script before running it, so a log contains the source text of
every check - `test -f tools/release/icon-png-check.py || { echo "FAIL: ..."; exit 1; }` is printed whether or
not the file exists. Grepping for the first line that contains "FAIL:" finds the source, not the firing, and it
reads exactly like evidence. It was reported to a product's lane as the cause of eleven failures; the lane read
the runs and found the script present and executing on both branches. Re-measured properly, run 49257324762
job `release / finalize` ends:

    every platform's assets are on ferry-v0.1.9
    FAIL: ferry-v0.1.9's body names no shell build, so it cannot be checked against its assets
    ##[error]Process completed with exit code 1.

The rule: a failure line is the last real output before the step's error line, not the first line that looks
like a failure. The step's own `##[error]` usually carries only "Process completed with exit code 1" - the
sentence that explains it is the last line the step printed before that.

**The workflow name.** `desktop-release.yml` is a reusable workflow that five products call, and its runs land
on main with no product identity in the run's name. A run list read by workflow name attributes one product's
failure to another - in that same window, desktop-release.yml runs that were EON's were being counted as
FERRY's.

The rule: a run is identified by what it says about itself - the version string, the product name in the
release note, the tag it created, the artifact names - and never by which workflow file it ran under. Where a
workflow is shared, the name shortcut is not merely imprecise, it is wrong.

Both rules are the same rule as the rest of this file: ask what kind of thing you are reading before you
believe it. A line in a log is not a verdict, and a workflow name is not a product.

## An apostrophe inside `${VAR:?word}` is a quote, and it breaks the step it explains

A refusal message is written to be read by a person, so it reads like a sentence: "DL_WORKER_HOST is not
set on this repository, so the release lane's address is unknown". Inside `${VAR:?word}` that apostrophe
is not protected the way it is inside plain double quotes - bash reads it as opening a quote - so the
step stops parsing and the run fails with "unexpected EOF while looking for matching quote" before the
message is ever printed. Measured both ways on 2026-12-14: the same line with "lane's" fails `bash -n`
at that line, and with "the address of the release lane" it parses.

The rule: a refusal message inside a parameter expansion carries no apostrophes. Write "the address of
the release lane", not "the release lane's address". If the apostrophe is the point, keep the word out of
the expansion and echo it instead.

And the check that catches it before a push: every `run:` block in every workflow, extracted and put
through `bash -n`. A step whose shell does not parse is invisible until something executes it, and in the
meantime it is a red on main for every lane. Two cautions when reading such a sweep - a step that declares
`shell: python` or `shell: pwsh` is not bash and a bash check on it is a false positive of the extractor,
not a defect; and the hygiene gate already makes this distinction, so a sweep's job is to find what the
gate would find, not to out-argue it.

## `X=$(cmd); RC=$?` never runs the second half when `cmd` fails

Under `set -e` a command substitution that fails ends the step at the assignment, so the line that reads
its status never runs, the fallback below it never runs, and the message the command printed is thrown
away with the shell. The step then dies carrying only the runner's generic `##[error]Process completed with
exit code 1` - or, where a trap exists, the script's own source line, which reads like a verdict and is not
one.

Measured 2026-12-14, EON's 1.12.24 desktop cut, run 49344531531, job `release / finalize`:

    tag: the ref read found no ref at 17:31:19Z (it answered: {"message":"Not Found"...})
    FAIL: this step stopped at line 89 (exit 1): PUSH_OUT=$(git push ... "refs/tags/$TAG" 2>&1)
    ##[error]Process completed with exit code 1.

The tag push failed, the API fallback two lines below it - written for exactly this case, with its own
comment explaining which path refused and why - never ran, and the push's own refusal message was never
read by anyone. The guard that was supposed to report the two paths reported neither.

The rule: consume the status on the same line.

    RC=0
    OUT=$(cmd 2>&1) || RC=$?

`|| RC=$?` keeps `set -e` from firing and keeps `OUT` intact, so the fallback runs and the log carries the
reason. This is the same family as `grep -c` exiting 1 on a zero count: a status that is thrown away is a
sentence nobody will read, and the step that died without one costs the next person an hour.

## A version may not be advertised before the thing it names can be installed

Measured twice on 2026-12-14, and the second time is what makes it a rule rather than a fixture.

PRISM's site deploy carries a gate that refuses to publish a page advertising a version with no published
Android release behind it: a version becomes a claim the moment /version.json names it and every download button
on the page is about it, and a claim with nothing installable is a page that lies to the person reading it. On
run 49395804726 the gate fired at 21:23:27Z with "a payload is published carrying version 1.0.130, but there is
no prism-android-v1.0.130 with an APK". `prism-android-v1.0.130` was created at 21:25:35Z and published at
21:37:04Z - fourteen minutes after the refusal. The gate was right when it spoke, the APK lane was right when it
reported at 23:37 local, and the only thing wrong was the order: the payload went out before the installer
existed.

Two things follow, and they are both about reading a refusal.

- A refusal is a statement about the moment it was written. Before treating it as a defect in the gate, check
  whether the fact it named has since become true. Two lanes reporting "there is no release" and "the release is
  published, links answer 206" are not in conflict if one is fourteen minutes older than the other.
- The order itself is the finding. A product's payload and its installer are one release; publishing the payload
  first means the site advertises a version nobody can install, and publishing it second means the site lags its
  payload. The gate's job is to make the first impossible, and it does - by refusing, not by publishing and
  apologising.

Same family as rule 48: prove first, publish second. Here the proof is not of the bytes but of the fact that
what the page will claim can be downloaded.

## A readback of a generated document must read the document's own timestamp

The fourteen-minute case above has a second half, and it is the half that repeats.

A document that is generated - the feed's /version/<product>/<os>.json, a site's version.json, a page stamp -
carries the time it was generated, because it is written by something and not by the act of being read. A
readback that compares such a document against a write it is checking is therefore comparing two different
moments. If the document is older than the write, the answer is "not yet", never "missing".

Measured twice on 2026-12-14, in two different places, both times invisible because the readback looked
authoritative:

- PRISM's payload and its APK: the site deploy's gate read "no prism-android-v1.0.130 with an APK" at 21:23:27Z;
  the release was created at 21:25:35Z and published at 21:37:04Z.
- PRISM's own route: deploy-prism.sh read /version/prism/web at 21:55:16Z, got 1.0.129, and exited 4 with "the
  deploy published vc29e58d and the release behind it did not publish" - while the release had published and
  the feed, whose own generated timestamp is 22:18:58Z, had not regenerated yet. The site was live and correct
  the whole time; the verdict was wrong.

What the rule asks of the code:

- Read the document's own generated timestamp and compare it with the write. `generated` in the feed row,
  `published_at` on the release, the build stamp on the page: whichever the document carries.
- If the document predates the write, wait a bounded time and read again - the way the alias is already waited
  for at 4/6 - and let the log carry the document's timestamp, so a reader can see how stale the read was.
- Only when the document is newer than the write and still disagrees is it a failure. "The thing is missing" and
  "the document that lists things has not been rewritten" are different facts and they must not share a verdict,
  the same way a gap and a drift must not share a sentence.

The tell to look for in a review: a check that reads a generated file and has no notion of when that file was
made. It will be right most of the time and wrong exactly when something has just changed, which is the only
moment anyone reads it.

## A gate that reads focus must run on an image whose HOME is a real launcher

The identity block now in the shared emulator action recorded this on 2026-12-15, run 49413679022
(Android harness smoke, `system-images;android-33;google_apis;x86_64`):

    launcher=com.google.android.sdksetup/.DefaultActivity
    fingerprint=google/sdk_gphone64_x86_64/emu64x:13/TE1A.240213.009/12342917:userdebug/dev-keys

That is the SDK setup stub, not a home screen. A stub draws no home, so there is nothing to hand focus
back to: an app can be resumed, drawn and visible while something else holds focus, and it never becomes
"the window on screen" in the terms a focus-reading gate asks about. That is the mechanism behind IDENT's
three failed runs and the mac-image confusion, and it is why the AOSP image - which resolves a real
Launcher3 - passed every attempt it ran while google_apis guests failed to boot or failed the focus row.

The consequence, plainly: a gate that reads focus must run on an image whose HOME resolves to a real
launcher, and on google_apis it is measuring the setup stub. A caller that declares `expected-launcher`
now fails by name on the stub instead of reporting the app as not on screen - which is the right
outcome, and the reason the check stays as it is.

The tell in a review: a focus row reported on a guest whose launcher nobody recorded. Read `launcher=`
out of the identity artifact before believing a focus verdict, and compare it across the two images
before comparing the products.

## A script: block in a shared action is one line per shell, and a group across lines is a dead step

The third instance of this trap in one file, and the first that cost a whole night's gates. The
reactivecircus runner executes every line of an action's `script: |` block as its own `sh -c`. A brace
group spread over five lines therefore runs its opener alone:

    /usr/bin/sh: 1: Syntax error: end of file unexpected (expecting "}")

On 2026-12-15 that killed seven device-gate runs (LUCID sign-in gate 49407699440, 49408551250,
49409326911, 49411745100, 49412574233; LUCID phone control gate 49407581593; Android harness smoke
49407037749) two seconds after a clean boot, before any gate script ran, and none of them produced an
artifact to show for it. Comments warning about the trap were already in the file twice and did not
prevent it.

What would have caught it in seconds, and is worth running after any edit to such a block: take every
line of the block and syntax-check it on its own, the way the runner will.

    sed -n '/script: |/,/^    - name:/p' .github/actions/android-emu/action.yml \
      | sed '1d;$d' | sed 's/^          //' | grep -v 'script: |' \
      | while IFS= read -r l; do sh -n -c "$l" 2>/dev/null || echo "DOES NOT PARSE: $l"; done

Before the fix that printed 8 lines, the first being the brace opener with the message above; after,
it printed none of 84. A block that records what a machine is must never be able to fail the run it is
recording, and a line that cannot parse is the cheapest possible form of that failure to catch.

## A row's height belongs to the renderer that laid it out

The 12 px that separated two honest measurements of the same launcher, settled on 2026-12-15: the
Android gate read 352 px of grid content and the Chrome harness read 364, both on page v564
(`ef13c88fdd91`, the 1,523,141-byte index.html prod serves), both with 32 tiles. The difference is
one label: "System Monitor" lays out 64 px tall in the Android WebView, one line, and 76 px in
Chrome, two. The WebView's 352 is exactly 5 rows x 64 + 4 gaps x 8; Chrome's 364 is that same 352
plus the 12 the extra line costs.

Neither harness was wrong, and neither was measuring a different page. What made the disagreement
expensive was that neither reading said which renderer laid the row out, so the two numbers read as
a contradiction about the app.

The same night produced a second disagreement from the same omission, and it is the wider lesson: the
ORION lane reported a convergence defect - the same settings giving an 8 px gap one way and 39 px
another - and then withdrew it, because it had compared a live state carrying 32 pinned apps against
sweep rows measured with the 5 default pins. Measured properly, four paths (pins-then-skin,
skin-then-pins, skin only, pins only) each give one stable result, and the 8 against 39 is the pin set
and not the path: the launcher snaps its box down to the last whole row that fits, and only when the
content overflows, so 32 tiles snap to 210 and 5 tiles keep 241.

So a verdict of this kind belongs to four facts, not one: the renderer, the pinned app set, the dock
size and the dock skin. Two disagreements in one night, each of them from an unstated one of the four.

What this asks of a gate:

- A rule that asserts a launcher height, a row height, a fold count, a column count or a reachability
  boundary is asserting what those four decide. Name all four in the reading itself, or the next
  harness that measures the same page somewhere else will disagree and neither number will be
  checkable.
- A reading that omits one of the four is refused as COULD-NOT-RUN, not judged: fit.py does this now,
  and fit-test.sh plants each omission in turn and requires the refusal to name the missing fact.
- The fit reading already carries the user agent; since this it also carries the rects on both sides
  of the scroll and how far the content moved, so a boundary verdict can be recomputed by a reader
  instead of trusted.
- When two harnesses disagree by an amount about the size of a text line, look at text metrics before
  looking for a code difference. The reflex to find a defect in one of them costs a night, and the
  night ends with both being right.

## A check that encodes an assumption about a field's format will eventually refuse a correct thing

Three of them in one morning, 2026-12-15, all the same shape: the check compared two values as though they were
the same kind of value, and the day the field changed kind the check went red on something correct.

- **The `-rN` route check** read a suffix as a counter.
- **The IDENT desktop probe** asked `/version/IDENT/linux` because it took the product segment from the workflow's
  matrix label - a display string - instead of from the artifact's own bytes, which name `sentrix`. The worker
  refused it with `bad_path` and a correct release went red on a route nothing requests.
- **`check-cache-version.mjs`** read the trailing digits of a content id as a counter: `v147e584` became `584`,
  compared against live `8733`, and "a deploy must move forward" refused a legitimate deploy.

What each fix has in common, and what to ask of a new check:

- **Ask what kind of value this is before comparing it.** A bare counter has an order; a content hash does not.
  A display label is not an id. If the answer can be either, the check has to say which it is comparing, and
  compare only when both sides are the same kind.
- **Refusing a correct thing and passing a wrong thing are the same defect**, and the refusing direction is the
  one that gets fixed by loosening, which is how a gate stops existing. Fix the comparison, not the tolerance.
- **Take the value from the artifact that will be judged, not from the caller's label for it.** The IDENT probe
  now reads the product out of the bytes and falls back to `--product` only when the bytes name no id, and it
  prints which of the two it used - so the next wrong answer names its own cause.
- **A comparison whose failure message cannot tell "wrong" from "unreadable" is not finished.** `mainjs-guard`
  said "no working update path and no registry entry" when the registry file was simply absent; it now says the
  registry was not read and names the path.

## A stub can hide the branch it was meant to exercise

Proving a fix for eon-android-build's "the release carries the APK but not its sidecar" branch, the harness came back
green in both directions and was wrong: the stub answered every `--json assets` query with the same list, ignoring the
`-q` selector, so the query for the sidecar returned the APK and the new branch never ran. The test passed because the
code it was testing had not executed - the same shape as the defect, reproduced inside the instrument.

What to do about it:

- **A stub must answer the question it was asked, not the question you had in mind.** If the caller passes a selector,
  the stub applies it, or the case it is meant to exercise is dead.
- **Prove the branch was reached, not that the output looked right.** The third attempt only became trustworthy when
  each case printed which branch it took - "identical bytes ... nothing to upload" against "carries the APK but not its
  sidecar" - rather than a shared exit code.
- **Plant the fault the branch exists for.** The sidecar-absent fixture is what made the first two attempts visibly
  wrong; without it, a stub that always answered "both present" would have passed forever.

## A debt count can jump without a workflow being written, and the jump is the lint working

Hygiene went red on 2026-12-15 with fifteen workflows that run a gate without the adapter and were not in
`tools/ci/gates-without-adapter.txt`. Nothing had been removed from that file: `git log -S` finds none of the fifteen
ever in it. The lint had not gone blind either. Both had one cause, and it was a fix, not a defect.

The lint derives the gate set from the scripts - any script under `tools/` that can exit 3 is a gate - so a workflow
becomes an offender when a step names a gate script, not when the workflow is edited to do something worse. Two batches
of work on the same day put gate scripts into fifteen steps that had previously run something else:

- `85eeed037` replaced eleven hand-written `gh release delete <tag> --cleanup-tag -y ... || true` copies in the numbered
  PRISM workflows with a call to `tools/release/refuse-existing-release.sh`, which can exit 3 because a guard that
  cannot read the release must not guess.
- The clobber fixes (`e75af2f50`, `3cb531a91`, `568c99df6`, `52e78d2ef`, `25d924a0d`) replaced hand-written
  `gh release upload --clobber` steps with `tools/release/publish-release-asset.sh`, same reason.

Both replaced a copy that could not say "could not measure" with a shared tool that can. That is the fix; the fifteen
new debt rows are the bill for it, and the count went 111 -> 126 with no gate converted.

What to do about it:

- **Check the file's history before believing it lost entries.** `git log -S"<name>" -- tools/ci/gates-without-adapter.txt`
  answers "was it ever declared" in one command, and "the debt file was trimmed" is a serious accusation to make without it.
- **A count that jumps when a shared tool gains an exit 3 is the ratchet doing its job.** Declare the new rows and say
  in the commit which commits enrolled them, so the next reader does not spend the evening looking for a deleted line.
- **Declaring is not converting.** These fifteen steps run the publisher or the guard as their action, and the adapter
  turns exit 3 into a passing step. For a publish step that is the wrong translation unless something after it reads the
  published state back - which is why the eon publish step sits before its provenance step. The category is worth naming
  rather than converting in a sweep.

## A release built from a live page must be built in one run

ORION desktop, 2026-12-15. The 0.5.7 draft carried `ORION-0.5.7-amd64.deb` built from shell `80f2ba51706d` and
`ORION-0.5.7-arm64.dmg` built from `86dd0db56ee8`. The mac leg was built hours after the others, and ORION fetches
https://orion-2t5.pages.dev at build time (`orion-android-src/gate/fetch-web.py`), so each leg wrapped whatever that
site was serving when it ran. Both legs were built at the same commit, `30e013db`: the tag was not the disagreement,
and moving it would have hidden one.

The rule: a product that fetches its page at build time has every leg of a release built in ONE run, minutes apart.
Finishing a single leg later is only safe for a product whose shell the tree pins - a committed page, or a payload tag
the caller names - and never for one that reads the live site. If a leg has to be rebuilt, rebuild all of them, and
clear the old assets first, because any survivor carries the old shell and the platform check will count it present.

The guard that caught it is the stamp comparison in the finalize job, and it did its job: one release, one shell. A
dispatch that finishes one platform at a tag ref is exactly the shape that produces two shells, which is why the
refusal named the two stamps rather than the tag.

## A constant where a fact belongs is a harness that says no to a working product

Three times on 2026-12-15, and each one read exactly like a product defect:

- `lucid-android` picked its artifact with find-and-head and then wrote `FLAVOUR=direct` as a literal, so 1.10.52
  shipped the store flavour whose own dex says it does not update itself. The guard read a claim, not the artifact.
- `windows-self-update-proof.yml` compared the starting build against the literal `1.12.23` - EON's first build with
  an updater - inside a workflow twelve products use. On LUCID it refused 1.10.49 as "predates the updater" when
  LUCID has carried one for dozens of builds, which is why LUCID's Windows self-update cell had never been asked.
- `verse-continuity.sh` and the story row read their evidence from a log buffer the harness itself clears
  (`adb logcat -c`), so a page that had painted 111 cards reported "the page never said it painted".

The rule: a shared harness may take a product's fact as an INPUT, never carry one product's value as a constant, and
never read its evidence from a buffer something else empties. When a harness refuses a build, print which fact it
compared and where that fact came from; a refusal that cannot say where its number came from is the same defect one
level up.

## A guard that cannot fail and a guard that cannot run look identical from outside

Both read as green, and neither is a check. Measured on 2026-12-15 in three shapes in one morning: a rule with
no fixture that must fail it, a deploy that went green without deploying, and a step whose `case $? in` was
dead code because the runner's shell is `bash -e` and the command it read exited non-zero first.

The last one is the cheapest to make and the hardest to see, so it gets its own rule. Every GitHub step here
runs as `bash -e {0}`. A `set -uo pipefail` inside the step does not turn `-e` off, and `$?` read after a
command that can fail is dead code: the step has already ended. The two safe forms are

    rc=0; cmd || rc=$?          # the command is in a || list, so -e does not fire
    set +e; cmd; rc=$?          # -e is off for the region, and must be turned back on

and a fix is proved by running the step's own lines under `bash -e` with the command stubbed to fail, before
and after: before, the step ends at the command and nothing after it prints; after, the lines print and the
code arrives where it was meant to go.

When a guard is added, the thing to prove is that it can act, not that it exists.

Debt recorded the same day, read one site at a time rather than batched, because a mechanical fix that reads a
code from the wrong command is worse than the defect it was chasing:

- Class A (a failure could become something else - a branch, a case, an adapter translation, a "nothing to do"
  path): fixed in downloads-page.yml (the regenerate branch and the two ask() reads), gate-verdict.yml,
  hygiene-checks.yml, desk-behind-site.yml (three reads), lucid-spend-report.yml, dl-pages-functions-probe.yml,
  cortex-desk-583-linux.yml, cortex-desk-linux.yml, feed-on-release.yml, console-provenance-record.yml, and the
  fourteen prism-desk-10xx files as one shape.
- Class B (the verdict is right and the evidence is lost - the step exits at the read, so the tail or the log
  below never prints): still open, four sites, each a red step with a blind log rather than a false green -
  cortex-desk-511.yml:392, cortex-desk-512.yml:400, desktop-opening-screen.yml:170, dl-pages-routes-probe.yml:75.
- Class C (read and dismissed, recorded so nobody re-files them): lucid-build-linux.yml:421 and
  lucid-build-win.yml:534 read `$?` after an `if` condition, which is exempt from `-e` and correct;
  lucid-build-linux.yml:211 and lucid-build-win.yml:253 read it inside a `trap` handler, which receives the code
  rather than reading it; downloads-page.yml:2062-2075 sit inside a `case` body, not after a fresh command. A
  scan that looks only at the preceding line calls all five of those defects, which is why the count fell from
  41 to 11 once each one was read.

One commit in that sweep undercounts its own change, recorded here because the message is wrong and the
commit is already on main: 0eb8552f4 says "desk-behind-site: the three gate reads and the fleet run reach the
adapter, instead of dying first" and actually touches four files - desk-behind-site.yml, lucid-spend-report.yml,
dl-pages-functions-probe.yml and cortex-desk-583-linux.yml, all the same class-A shape, 12 insertions and 9
deletions between them. The cause was mechanical: four files were staged and one `git commit` took the index.
Rewriting it would have meant a force-push over a commit already published, so the message stays wrong and the
record is corrected here instead. A wrong message that is documented is a footnote; one that is left silently
is a trap for whoever runs `git log --stat` and trusts the subject.

## An input-dispatch timeout with the main thread in `nSyncAndDrawFrame` is an emulator render stall, not an app ANR.

Measured 2026-12-15. Run 49507790406 reported an ANR on the exact CORTEX candidate: 5,004 ms waiting for
`FocusEvent(hasFocus=true)`, with the Android ANR dialog in the screenshot. It looked like a real regression and
held a publish. The trace said something else:

```
Subject: Input dispatching timed out (... Waited 5004ms for FocusEvent(hasFocus=true))
"main" prio=5 tid=1 Native
  at android.graphics.HardwareRenderer.nSyncAndDrawFrame(Native method)
  at android.view.ThreadedRenderer.draw -> ViewRootImpl.performDraw -> performTraversals -> doTraversal
  at android.view.Choreographer.doFrame
```

The main thread was in the draw path, waiting on the render thread inside libhwui, while a focus event was
dispatched. That is a frame that took five seconds on a guest with a software renderer. It is not a lock, not a
JS deadlock, and not something the app chooses.

The test that settles it is interleaved, not a retry for green: three fresh installs of the candidate and three
of the hash-verified shipped build on one guest, alternating. Run 49509749499 did that - six launches, six PASS,
no ANR on either side - which says the comparison shows neither a candidate regression nor a shipped defect,
and that the earlier ANR was the guest.

  An "Input dispatching timed out waiting for FocusEvent" whose trace shows the main thread in
  `HardwareRenderer.nSyncAndDrawFrame` on a cold API 34 guest is an emulator render stall, not an app ANR.
  Prove it with interleaved baseline launches before treating it as a regression.

Evidence kept with the verdict: `ev-perms/anr/files/anr_2026-12-15-09-29-39-645` in run 49507790406, and the six
PASS lines in 49509749499.
## One string family the instruct reader cannot prove, and how it is written instead (measured 2026-12-15)

The round-trip prover asks two routes to translate a value back to English. On a sentence that reads like a
permission dialog the instruct route answers about permissions instead of translating: for the zh-TW value of
"This build of CORTEX cannot ask for this permission." it returned `translated: 0`, `out: null`,
`raw: "Insufficient Permissions"`, `back: "權限不足"`, while the m2m route returned the correct English in the
same call. `verdictTwo` treats a missing instruct answer as unproven whatever m2m says, so every cell in this
family was held. Retrying the instruct reader does not rescue it: the retry was run on zh-TW, ja, ko, ur and
zh-CN and came back with the same canned sentence each time. Do not spend another pass on retries.

Size at the time of writing: 24 cells held on that one string in CORTEX's site packs alone, in the first 24
priority locales, and the family is every string shaped like a dialog or a permission prompt.

The way out is the pattern the repo already uses for a route that cannot answer, applied with its label intact:
prove a sample with both readers, and if the sample holds, write the rest on the m2m reader's word alone. Those
values are recorded in `tools/release/i18n-single-reader-written.jsonl`, one line each, in words: the m2m route
translated it back and kept the source's sense, the instruct reader did not answer, and the cell was NOT proven
by two readers. The file is append-only because four processes rewriting one JSON object lost an entry on the
day it was introduced. Count the lines before quoting a total.

## A lock on the write is not a lock on the record (measured 2026-12-15)

Two processes appending to one JSON record lost half the entries. The first fix was a lock around the write,
and it still lost them: both processes had already read the same copy, so the second one wrote back a stale
view of a record it thought it owned. The test that proved it is two processes doing forty read-modify-write
rounds through the helper: twenty survived.

tools/release/record-write.mjs now offers the two shapes that do work, and a record must pick one:
- appendRecord(): a log, one JSON object per line. No read-modify-write, so concurrent writers cannot lose
  each other's lines. This is the default for anything several lanes write.
- updateRecordLocked(): one object that has to stay one object. The lock covers the read, the mutation and the
  write, then renames a temp file into place. A stale .lock from a crash fails loudly after the bounded wait
  instead of hanging or clobbering.

The i18n records now in that shape: i18n-single-reader-written.jsonl (append), served-i18n-known.json
(updateRecordLocked, via the gate's --record-keyset), and the ai-spend ledger (append, already). The parity
debt records are rewritten only by a deliberate rebuild, so they are a git conflict rather than a silent loss -
but the same rule applies to anything new.

## The CORTEX build answers about its cwd and its lockfile before it answers about the tree (measured 2026-12-15)

Two attempts at regenerating `cortex/site-src/public/manifest-files.json` after the i18n series landed died
before reaching the tree, and neither failure named the thing that was wrong:

- Run from the repository root, the build dies with a `Cannot find module` that reads like a file missing from
  the repo. It is a wrong working directory: the build is `cortex/site-src/build.mjs`, and it resolves its own
  imports and its `../` reads relative to `cortex/site-src`. Run it from `cortex/site-src`.
- Its dependencies are declared in `cortex/site-src/package.json` as well as the root one, and the build refuses
  to stamp while `package-lock.json` is dirty - a lockfile a previous attempt left modified is enough to stop the
  stamp with a message about the stamp rather than about the lockfile.

Both were paid for once. Neither is a gate defect; both are the shape of the build, and the reason the manifest
is the site lane's document and not something another lane regenerates: an id this lane cannot derive is an id
it must not write. The manifest it produced was vf70cfba, the same id the stamper had written into version.json
from the committed bytes, which is the cross-check that the two documents describe one tree.

## A check that cannot be answered on a platform is not the same as a broken instrument (measured 2026-12-16)

ALMAHDY's API 33 leg spent a morning red on twelve could-not-measure rows, and they were two different things
wearing one word. The distinction is the only thing that decides what to do next, so it is written here:

- **Declared, with the platform's own figure.** The answer exists somewhere; it does not exist here, and the
  reason is a property of the platform. That emulator rasterizes every frame on the CPU and sampled at 1286 ms
  per frame against an 800 ms bound, so no launch timing taken on it means anything - the box is 1.6x outside the
  bound before the app does anything. Such a row is DECLARED with the figure it measured and does not decide the
  job. The same bound stays a real check on a real device, which is where the answer lives.
- **Broken instrument, stays red.** The answer exists and the tool that should produce it cannot: a strip whose
  own reading never settles, a log whose count comes back unreadable, a probe whose clock goes backwards. These
  stay red until the instrument is fixed. Nothing about the app is known from them, and moving them off the
  verdict would be the same defect as a gate whose default is pass.

The test is one question: does the answer exist anywhere? If yes and not here, declare it with its figure and
move it to where it can be answered. If no, fix the instrument.

### The calibration that follows from it

A measurement can also be off because the *path* is off, and that is neither of the above: the answer exists,
the tool works, and it is comparing against the wrong number. On 2026-12-16 ALMAHDY's recording row reported "no
launch surface in 27 frames" while the frames were 15,000-colour pages dominated by (3, 4, 7) - and the app's own
ground is #12161b, which is (18, 22, 27). The screencap path shifted every channel by about 15, and the row's
tolerance is 12, so the app's own ground failed by three levels.

The repair is a calibration, not a wider tolerance: capture a known colour through the same path in the same run,
print the measured delta per channel in the row, and compare against the shifted value. A recalibrated constant
in a script is the same trap as a regex - it describes the world at the moment somebody measured it, and quietly
absorbs the next error. The delta has to be measured and printed every run, so that when the path changes under
it the row says so instead of hiding it.

## "Declares the variable" is not "uses the mechanism" (measured 2026-12-16, corrected 2026-12-17)

AL-HAYAT was read as converted because a grep for the inset variables found them: `--inset-top`,
`--inset-right`, `--inset-bottom`, declared once from `env(safe-area-inset-*)` at app.html:89-91, and applied
as padding inside the box - `.topbar { padding-top: calc(10px + var(--inset-top)) }`,
`#screen-room { padding-top: var(--inset-top) }`. That is the shape the ORION fix replaced, because a box that
starts at the edge and pads inward still draws its background under the status bar.

The description was true of an older tree and was wrong by the time anyone acted on it. When the conversion
was done on 2026-12-17 there was no `--inset-*` variable anywhere in alhayat-room, no `.topbar` and no
`#screen-room`. What was there were three raw reads written straight into the padding they fed, in
`alhayat-room/app/styles.css`:

- `.hd { padding-top: calc(env(safe-area-inset-top,0px) + 8px) }` - the screen header
- `#nav { padding-bottom: calc(env(safe-area-inset-bottom,0px) + 6px) }` - the bottom bar
- `#credit { padding-bottom: calc(env(safe-area-inset-bottom,0px) + 90px) !important }`

The same mechanism, one step worse: with no declared variable the app could not be simulated at all, so the
only way to check it was a phone with a notch. `#nav` is what padding inside a fixed box does at the bottom -
`.nav` is a fixed 64px box at `bottom:12px`, so the inset does not move the bar, it squeezes the labels up
inside a bar still 12px from the edge with 22px of its own height in a 34px gesture area.

Converted the same day: the four insets declared once in `:root` as `--sa-t/--sa-r/--sa-b/--sa-l`; `.sb`, the
strip that draws the app's own clock, offsetting its box with `margin-top`; `.nav` offsetting its box with
`bottom: calc(12px + var(--sa-b))`; `#credit` clearing with `margin-bottom`; and no `env()` read left outside
the `:root` declaration. There is no sticky bar in this app since the black band was removed, so there is no
`top: var(--sa-t)` to set - the bar is a row in the column, not something content runs under.

Measured on the live page at 412x915 with Chrome's `Emulation.setSafeAreaInsetsOverride`, so `env()` resolved
to a real 47/34 rather than a variable being overridden: the strip's own height 44 in all four states with its
top moving 0 to 47; the header's height 85 instead of growing to 132; the bottom bar 64 tall, 12 above the
bottom edge without an inset and 46 with a 34px one, and its gap to the credit line 34.5 either way. At zero
inset six captures of the two builds differed by at most 2 of 255, which is the background's dithering.

A note about a tree is dated. This one named a `.topbar` and a `#screen-room` that had already been replaced,
and it sent the next reader looking for variables that were never there. Re-read the tree before acting on a
note, and correct the note in place when it is wrong.

The rule that follows: a grep answers the question it was asked, and the question here is not "is the variable
there" but "does the box move". The test for the mechanism is a simulated inset that moves the bar and the work
area by exactly the inset with their gaps unchanged, and a bottom control that rises by exactly the gesture
inset - the same measurement ORION was proved with. Anything less is a name, and a name is not a mechanism.

## An asset's timestamp is the present, not the history (measured 2026-12-16)

A release's assets carry `created_at`, and it is tempting to read it as the record of what the release held
and when. It is not. A re-upload replaces the asset: new asset id, new `created_at`, same release. So the
timestamp dates the copy that is there now, and it cannot be read backwards.

What that cost: `assert-feed-newest` refused the site deploy at 07:33 over two rows, and the run's log named
them `lucid/linux` and `lucid/linux-deb`. From outside the log I read the assets of lucid-desktop-v1.10.65,
saw an exe, an AppImage, a deb and no dmg, and concluded the two rows were the mac ones - the release "has no
mac build". The dmgs in that same listing carry `created_at` 07:49:31Z, which is seventeen minutes AFTER the
generation that was being judged: they were uploaded later, to the release that already existed. My reading
was a statement about 09:44Z dressed as a statement about 07:28Z, and a patch was built on it before the log
corrected it.

The rule: an asset timestamp answers "when did this copy arrive", never "what did this release carry then".
To judge a past state, use a record taken at that moment - the generation, the run's own log, the feed as it
was served then. Where no such record exists, the honest answer is that the history is not available from the
API, not an inference from the newest timestamps. A release's asset history has no reader; do not build one
out of `created_at`.

## A single sample of a thing that propagates reads a delay as a failure (measured 2026-12-16)

A Cloudflare Pages upload publishes its assets and its Functions bundle at different moments. On run 49748805137
the log said "Uploading Functions bundle", and one second later `/api/health` answered 404; asked again by hand
a minute after, the same URL answered 200. The check sampled once, so it reported "the deploy dropped Pages
Functions" about a deployment that had them.

The rule: when the thing being measured arrives by propagation - a Functions bundle, a DNS record, a cache, a
rollout - one sample measures the clock, not the thing. Sample until it answers or a bound is reached, and
print how many samples it took. The count is what separates a measurement from a longer sleep: 200 after one
sample says the path works, 200 after nine says the path works and is slow, and 404 after fifteen says it does
not work.

## A harness that reads a generated file reports on the generation step (measured 2026-12-16)

ident-console's language test imports `../dist/worker.mjs`, which `build.mjs` writes. Applied the IDENT lane's
provider-label patch, ran the test, and it failed on `af` with a diff that looked like a wrong pack: the bundle
was the previous build, so the test was comparing a stale worker against the new packs. Rebuilding and running
the same test printed "96 advertised packs answer anonymously and match the source".

The rule: when a harness reads a generated artifact, the red says nothing until the generation step has run in
the same pass. Run it there, or make the harness build what it reads. This is the single-sample lesson one step
earlier: both are the instrument being wrong about a product that was fine, and both cost a false red that
someone has to re-derive by hand.

## --log-failed can return nothing on a run that is visibly red (measured 2026-12-16)

`gh run view <id> --log-failed` printed nothing for run 49753863416 and for run 49753863457, both of which are
red with a printed RESULT line. The working method, and it works on both: `gh run view <id> --log`, strip ANSI
colour (`sed 's/\x1b\[[0-9;]*m//g'`), then grep the RESULT or FAIL line.

Why it matters: an empty diagnostic is not evidence that the step printed nothing. The next reader concludes
"the step failed before it printed anything" and goes looking for a crash that did not happen. If a diagnostic
returns empty on something you can see is broken, say which method worked, and say explicitly whether the step
printed nothing or the log was not retrievable - those are different facts and only one of them is about the job.

A real instance of the other case: in the same run 49753863457, the `half-strings (cortex/desk-src/app/i18n)`
job failed while every other matrix leg passed, and its log carries only the checkout lines - no RESULT, no
FAIL. That one is "the step printed nothing", and it is still unexplained.

## A credential projection that is two days stale looks exactly like a live one

2026-12-16. Two lanes on the same vault path held different values for the same entry. One had the live token
(93 characters, 200 on /user); this sandbox held the value from before the rotation (40 characters, mtime
2026-12-14T21:42, 401 on /user). Nothing in either sandbox could tell the difference until something read it,
and every read looked identical: the file existed, it was mode 600, and `cat` returned a token-shaped string.

The cheap tell is the length and the mtime, and it costs one command:

    TOK=$(cat ~/.vault/github-pat-aethon-ci-agent-b4ca71/password); echo "len=${#TOK}"; ls -l --time-style=long-iso ~/.vault/github-pat-aethon-ci-agent-b4ca71/password

A token whose length and mtime do not match what the lane that minted it reports is a stale projection, not a
wrong request shape - and the two failures look the same from a 401. `tools vault list` is not the check: it
shows which entries are meant to be projected into a sandbox (`sandbox_access`), not whether the copy on disk
is the current value.

Why this matters beyond one token: the vault entry being present and readable is not evidence that a lane holds
the live credential, so "read the vault entry" cannot be the whole rule. A credential probe that runs per
sandbox and never compares across sandboxes will call every stale copy alive.

## A number that disagrees with CI is not evidence of non-determinism (measured 2026-12-16)

Two builds of one IDENT console tree reported different pages: 399,633 bytes / 92c48662 from a clean checkout and
398,660 / 4b2dad30 from the lane that pushed, and the reflex reading was a non-reproducible build - which would
have meant the page digest could never be trusted. It was not. Building the same commit twice from a clean
checkout gave the identical join (3,746,108 bytes / b85dcab030fe) and the identical page both times, and the
record in the commit named a page the tree did not build at all.

The rule: before a disagreement is evidence about the tool, check that both numbers describe the same step. Here
one number was the page a tree builds and the other was a record written from a different tree, and the gate that
should have caught it - console-id-stamp --check - compared the id embedded in the page source against the page
and never opened the record, so a stale record stayed green until the deploy compared it. That check now reads
the record and refuses a declared page the tree does not build.

The second rule is the one that made the difference: a digest is only meaningful with the step that produced it
named. "399,633" was true and "398,660" was true, of different things, and the argument was about which tree each
one described.
## A check that reads a file the host does not serve is not a weak check, it is a check of a different thing (measured 2026-12-16)

IDENT's console host answered 404 for /version.json and two lanes spent a morning treating that as a routing
defect. It was correct: that Worker answers "/" with a page that lives inside its own script as a template
literal and serves no version.json at all, and its service worker says so in its header and reads the build from
`<meta name="build">` instead. The version document belongs to the static web tree on its own host
(ident-web.pages.dev), which is where the readback had to be asked. The 404 was the host answering the question
truthfully.

The rule: before a readback is called broken, establish that the file it reads is a file the host is supposed to
serve. A readback of something that was never published cannot distinguish a broken deploy from a correct
absence, and it will keep reporting the second as the first for as long as nobody asks which it is.

The same morning's second case, same shape at the record: worker.page held a 9 December fetch of the served page
(270,826 bytes / 829a1317) beside the deploy's own readback in .page (401,955 / 20a8aca7), and the argument over
which number was right was really an argument over which file each described. One record, one served pair;
console-id-stamp --check now refuses a record that holds two that disagree, proved by restoring the stale pair
and watching it go red.
## A failure line in a log is not evidence the step failed: the runner echoes the script before running it (measured 2026-12-16)

Four gates were read as failing on "the tree on disk is <sha> and this run was created for <other sha>" at 21:24
on 78bfae698, and a todo was opened to stop the checkout moving under them. None of the four failed on that
assertion. i18n source failed on a missing pack key, i18n half-strings on the CORTEX leg, Hygiene on the new
push-gate lint and the build-id debt rule, and surface provenance on its own read - and the guard step's
conclusion was success in every one of those jobs. The sentence was in the logs because the runner prints the
whole body of a `run: |` step before executing it, and the `echo` that prints the message is part of that body.
Two agents read that echo as the finding in one night, and it is convincing: it looks exactly like a failure line
in a log that is otherwise a list of steps.

The rule: a verdict comes from the step's own conclusion and its exit code, never from a sentence in the log. To
make the distinction mechanical, a gate's failure message now starts with `::error::` (254 messages in 187
workflows, tools/ci/lint-tree-guard-annotation.py enforces it). An `::error::` line becomes an annotation, which
the echoed body cannot produce, so the marker is present exactly when the branch fired. The lint's own fixture
prints the script and then runs it, and asserts the echo carries no annotation line while the executed guard
carries one - the claim is measured, not described.

The second rule is the one that saved the day's work: when a parent message's premise does not match the
artifact, measure the artifact and correct the premise instead of building to it. The four runs' own job and
step data did not support the todo, and the honest answer was to say so before writing a fix for a failure that
had not happened.
## The deploy guard has a fourth exit, and one caller still reads every non-zero as a refusal

`tools/release/refuse-backwards-deploy.mjs` exits 4 (ALREADY COVERED) when the live build is newer AND carries
the same commit: a sibling run of this commit published after this run generated its tree, so the live site
already has the change and this run has nothing to publish. `downloads-page.yml` turns that into a green step
with a notice and `ALREADY_COVERED=1`, and the six steps after it that read a deployment this run did not make
skip on the flag.

`tools/release/deploy-cortex.sh` calls the same guard with `|| fail`, so exit 4 there still reads as a refusal.
That is today's behaviour for any non-zero exit, so nothing regresses and nothing is wrong with the guard: it is
one caller that has not learned the fourth meaning yet. When anyone is next in that file, adopt it the same way
downloads-page.yml does. Recorded here so it is found in a note rather than in a red.

## A cancelled leg is not a verdict, and a gate that cannot pass is not a gate

Two things from the Al-Hayat Room 1.5.25 desktop cut, both worth carrying.

**A cancelled sibling says nothing about itself.** The three desktop legs run with fail-fast, so when linux and
windows failed the mac leg was killed before it started. That cancellation was read for a week as "the mac build
does not exist", and work was planned to add a leg that was already there. The dmg target was in the electron
builder config, the leg ran, and on 2026-12-17 it built two dmgs - x64 and arm64 - and a `-mac.sha256` on the
first cut that got far enough to publish. Read a cancelled job as "not measured", never as a failure of the
thing it would have measured, and check whether a sibling's failure is why it never ran.

**The ORION publish lane's feed wait could never pass on any version.** It polled
`/version/orion/android.json`, which the router answers with `404 bad_path` - the `.json` suffix is not a route -
and its condition read `d["advertised"]["pin"]`, a key the feed does not carry at all. Every round parsed a 404
body, printed `? error`, and twenty rounds failed; the run went red and nobody read the output, because the same
step had been "green" only on runs where the version was already public. A gate whose failure is never read is
the same as a sweep that measures nothing: it is trusted and it measures nothing. When a step has been red for
a while, read what it printed rather than re-running it.

## New bytes take a new version, and nobody has to ask

Three version questions in one night, three different answers, which is two too many. The rule:

**A new build takes a new version, always, and the lane does not stop to ask.** A version number is
bookkeeping about which bytes are which; it is not a product decision. The gates already know this -
"the bytes do not move under a version that did not", "a new build under an unchanged version" - and they
refuse exactly because a number that stays still while the bytes move makes every row, every feed and
every report unable to say which build is live.

**The one case that stops for a person is a version already promised to one.** A release that has been
told to somebody, a number on a page being shown, a build a person has been asked to install: there the
number is a promise, and changing it or moving bytes under it is the user's call. Nothing else is.

Measured on 2026-12-17, in one night: IDENT's web tree derived a new build under an unchanged 2.2.60 and
the deploy refused it; EON's site and feed both carried 1.12.28 with different build ids, so the row could
not say which was live; and PRISM's APK gate names the same fault for a re-cut under an unchanged number.
All three are the same defect, and all three are answered by the same sentence.

## A draft release does not create its tag

Measured twice on 2026-12-17, once on the hub and once on ORION. `gh release create --draft` makes a
release object and no ref: a draft's tag is created when the release is published, not when it is
created. So a workflow that triggers on `push: tags:` fires nothing, and a lane that cuts a draft and
waits for its deploy waits for something that was never going to happen.

What that means in practice: the tag and the release are two different events. The tag is what a deploy
listens for; the release is where the binaries land. Cutting a version means creating the tag - by pushing
it, or by creating the ref at the commit - and a draft release beside it if the binaries are not ready.
Publishing an empty release to make a tag appear is the wrong repair: it is a public release with nothing
in it, and the download gate refuses it within ninety seconds, correctly.

## A commit that says it carries new files has to show them

`git commit -am` stages modified files only. A file that is new is untracked, so it is not staged, not
committed, and the message that names it is describing an intention rather than a change.

Measured twice on 2026-12-17. The second time is the one to remember: a commit titled as carrying two new
updater modules carried only the two edited files, and `main` went out with `main.js` requiring
`./updater.cjs` and no such file in the tree - a package that would fail at load, committed and pushed,
with a green `git commit` and a message saying the opposite.

The check is one line and it belongs before the push, not after: read the `--stat` of the commit you just
made and confirm every file the message names is in it. `git add` the new files by name. A commit message
that describes what moved is the point; a message that describes what was meant is worse than no message,
because the next reader stops looking.

## A tree state is quoted from a command that just ran, never from what the last call believed

`git reset --hard` and `git checkout --` discard uncommitted work silently, and the agent that ran them
in one call and reported in the next has no way to notice. Measured on 2026-12-17: a checker fix was
written, tested in both directions, and then wiped by a `reset --hard` in a later call - and the report
that followed said the fix "is in the tree", because that is what the previous call had left in mind. It
was not, and the sentence was false for two reports.

The rule is the same one the rest of this file keeps arriving at: the thing that reports is not the thing
that knows. Before any sentence about what the tree carries, run `git status --short` and `git log -1` in
the same command that writes the sentence. A commit hash is evidence; "it is in the tree" is a memory.

## Two canvases that look like the same canvas are not the same canvas

A canvas in the page inherits the document's direction; a canvas built with `document.createElement` inherits
nothing and resolves LTR. Measured on 2026-12-17 in PRISM: an Arabic caption was exported with its
sentence-final stop at the wrong end while the preview right beside it, drawn from the same code with the
same clip, was correct. Nothing in the two paths looked different - the difference was which document each
canvas belonged to.

The rule for anything that draws text outside the DOM: set the direction on the drawing context from the
text itself (`ctx.direction`), and restore it afterwards, rather than inheriting from wherever the element
happens to live. The lane reproduced both states in headless Chrome and read the pixels, which is how a
claim about a glyph's position stops being an opinion.

## An effect that renders nothing passes every check that only asks whether it rendered

PRISM's curve effect drew nothing at all at 60 on a real frame, and no gate noticed, because every check
in the path asked whether the effect was applied and none asked what it put on the screen. Measured
2026-12-17 on a real clip, not a swatch.

The rule: an effect's gate has to read the pixels it produced - a count, a position, a shape - rather than
the fact that the branch ran. "The code path executed" and "the frame changed" are different facts, and only
the second one is what a person sees.

## A checksum field is not a URL, and every updater reading that route had the bug

The version route publishes the sha256 as a bare hash. The shared updater fetched that string as though it
were a URL to a checksum file, the fetch failed, the expected hash came back empty, and every update died at
"the download did not match its checksum". Measured 2026-12-17 by the lane that pressed the button in the
real app: the hub's update had never worked, and the same code is in the fleet's updater.cjs, so it is not a
hub bug.

The rule: a field's shape is part of its contract. A 64-character hex string is a value, not an address;
before fetching a string, say what shape it must have and refuse anything else in its own words. And when a
shared file is copied into a product, the fix belongs in the shared file first - otherwise the copy becomes
a fork that only one product benefits from.

## A fallback that depends on how a script is declared fails the day someone wraps it

IDENT's local authoring tries the console's own `api` first and falls back to the device when that throws.
It works, and it works for a reason nobody wrote down: `api` is a top-level function declaration in the
built page, so the bare lookup resolves. Wrap that script in an IIFE - a change no reviewer would call a
behaviour change - and every `New` silently becomes local, with no error, on a build whose test suite is
still green. Found 2026-12-17 by the lane that wrote it, which said the test cannot see it from where it
stands.

The rule: a fallback's trigger has to be the condition it names, not a declaration accident. If the first
branch is "the console is reachable", say so with a lookup that survives a change of scope - a property on
an explicit object, a named export, anything the build cannot quietly relocate - and make the fallback
announce itself in the log when it fires, so a silent switch to local is visible in a run rather than
inferred from a screen.
## A re-fetch is not a fresh read unless the URL changes

Pages hands the runner's edge its own cached copy of a plain path, and `cache-control: no-cache` on the
request does not change that. So a gate that re-reads the same URL to prove something changed is asking
the same question twice and calling the second answer evidence.

Measured 2026-12-17 on the download feed snapshot. The site job's feed-newest gate refused with
REGENERATION DUE, a bounded re-ask waited for the live document's `generated` to move, saw it move -
10:50:58.093Z to 11:02:17.700Z - re-fetched, and the second verdict named the same rows against
`generated 10:50:58.093Z`. The feed was fresh; the runner kept being handed the old copy. A second
client reading the same URL at the same moment saw 11:02:17.700Z. Without the re-ask the conclusion
would have been "the feed is still behind", which was true of the copy in hand and false of the feed.

The fix is one query string: `/versions.json?cb=<epoch>` answers 200 with the same document (checked
live before it was relied on), so every read is a different URL and every read is a miss. The same
shape was already sitting in the same script: the /build.json poll retried six times over a minute
against one path, which is one read six times, and it was added because a static asset lagged the
alias. It polls a different URL per attempt now.

Two things to take from it beyond this file:

- When a check says "still the same", ask what it read and where from before believing it. The
  document, the cache in front of it and the runner's view of it are three different facts.
- Put the measurement in the comment. A query string on a URL looks like noise to the next reader,
  and the only thing that keeps it there is the sentence saying what it cost to learn.

## A `git am` that refuses must abort the script, not fall through

2026-12-17: a stale `.git/rebase-apply` from an earlier aborted `am` made the next `git am` refuse
with `previous rebase directory .git/rebase-apply still exists but mbox given`. The script did not
check its exit code, so it went on to commit what was staged - the revert - and the pin was written
naming that revert. The fix landed and its own undoing in the same push, and only a hand comparison
of the pin against the hub's main sha caught it.

Two habits, both cheap: run every `am`/`apply` under `set -e` so a refusal ends the script, and make
the *state the push leaves behind* the thing that is checked - the pin file against the API's main
sha, not the exit code of the push.

## A guard that answers "invalid variable name" to a typo has not been asked anything

2026-12-17: `require-secret.sh --self-test` was run as `--selftest` and the shell answered
`--selftest: invalid variable name` - a message about the script's internals rather than about the
argument. Read quickly it says the guard is broken; it says the caller was. Two habits: a script that
takes a mode should refuse an unknown one by name (`unknown argument '--selftest', did you mean
--self-test`), and whoever runs it should read the failure before reporting the tool as broken.

The same shape bit the feed re-ask the same day, one level deeper: `feed-reask.sh` passed its ask as a
single escaped word, so `FEED_REASK=1` died with exit 127 the first time it was ever turned on, and its
self-test could not see it because the stub it used was one word. A test built from a stub that differs
from the real caller in the one way that matters tests the stub.

## A converter that validates with a more permissive tool than the one that will judge the output has not validated anything

2026-12-17, in the lane's own words, kept verbatim because it is the most reusable sentence of the day.
The secret-guard converter wrote `- name:` onto the end of a `run:` line in nur-android.yml, PyYAML
accepted it because the line was a plain scalar, and GitHub answered with a run that had no job at all -
which reads as a queue, not as a broken file. The fix validates with the same strict loader that refuses
duplicate keys, refuses a mid-line `- name:`, and requires the step count to move by exactly two.

## Two derivations of one fact agree only by coincidence

2026-12-17 produced this in four different places in one day, and each one cost an hour:

- **The version document.** The hub page authored its own and the release lane authored another, so the page
  said 1.1.11 / not published while the route said 1.1.10 and the release said 1.1.11. The page stopped
  authoring: it carries forward the document the release lane published, and refuses when it cannot read it.
- **The build id.** ORION's served page carried a build id that agreed perfectly with the version file beside
  it - and both were stale together, because neither was compared to the bytes of a named commit.
- **The deploy label.** almahdy's deploy derived `almahdy-<source_commit[:12]>` while the vendored tree was
  stamped with whatever label its builder chose. One tree, two labels, two ids, and the bytes guard refused
  the next deploy at the same version. The label now comes from the committed document, because the commit
  can know it.
- **The feed row.** The row carried the asset's version and the app's version and a `compare: unparsed` field
  that compared the row against the previous feed, so a row that named two disagreeing numbers read as clean.

The rule: one fact, one owner. A second copy is not a convenience, it is a future disagreement with a delay
on it. When two values must agree, make one of them the source and make the other read it - and when they
must be *checked* against each other, check them against the thing that was actually made (the bytes, the
committed tree, the published document), never against each other's claim about themselves.

## A blocked lane must not be able to unblock itself by editing the thing that blocked it

2026-12-17. Every cut in the repository refused at the id-definition ratchet with `alhayat-room is at
id_def 4 and is not in the baseline`. lucid-desktop run 50051115285 died there before dispatching a leg.
`tools/release/id-def-baseline.json` states its own rule - every product that declares id_def in
products.json must appear in it - and alhayat-room had never been recorded, so the record was incomplete
and the guard was right.

The dangerous part is the shape, not the fix: the file that blocked the lane is a file the lane can edit.
The rule that keeps it honest, set by main on the day: **a baseline key may only be added at the value
products.json already declares for that product, never at a value chosen to make a cut pass**, and every
addition is recorded here with its commit and its reason. If a product's declared id_def is itself wrong,
that is a finding against that product's definition and its own lane - not a reason to record a different
number in the baseline.

Added 2026-12-17 in 405224c: `alhayat-room: 4`, the value products.json declares at
alhayat-room/web/build. Nothing else changed, and the ratchet's own cases still refuse a regression, a
store added below 3, a product removed from products.json, and a cut that moved nothing.

## A removal commit shows the whole block it deletes, because the block may carry more than the thing you came for

On 2026-12-17 a sweep removed secret guards from jobs that never read the secret. The reasoning was right in
every case. In one of them - almahdy-site-deploy.yml, commit 3d688b2 - the deleted span also carried the
`actions/checkout` step that sat above the guard, and nothing else in the job put the repository on disk. The
next deploy (run 50055882974) died at "Say which commit of the product this deploys" with nothing checked out.
The site lane restored the checkout and named the cause.

The rule, from that: **a commit that removes a step states what else was in the block it removed**, and a
removal whose diff touches a `uses:`, a `setup-*` or an `env:` line that is not part of the step being removed
is two deletions and needs two justifications. The question is not only "was this guard pointless" but "what
else was standing next to it".

The audit that followed is the reason this is written down as a rule rather than an incident: of the 39 removal
commits in that sweep, exactly one deleted anything besides the guard and its assertion - this one. A rule that
is checked by reading 39 diffs once is worth writing down; a rule that is assumed is worth nothing.

## A patch that will not apply may already be applied

Three times on 2026-12-18 a patch was called missing or needing a rebase while its content was already on main:
stash-phase3-safe-cancel (its cleanupStreams call sits at Engine.java:320 and :330, its assertion at
tests/Tests.java:872), stash-resume-part-name and stash-web-decision, the last two applying to no diff at all.

A patch that conflicts is saying "these lines are not where I expected". It is not saying "this work is not here".
Those are different claims, and only one of them means someone has to do something.

So before deciding a patch needs re-cutting: apply it and look at the diff. If the diff is empty the work is
already in. If it is not empty, grep main for the function or assertion the patch adds - `git grep -n cleanupStreams`
answers in a second and costs nothing. The queue rule follows: order patches by what depends on what, not by which
one happens to apply, because a patch that fits cleanly into lines another patch is queued behind will land first
and leave that one to be re-cut.

## A document that names a build and a digest but not a release makes every ordering check pass

Found 2026-12-19 by sweeping every product's served version document, cache-busted, for a `version` field.
Eight carried one (alhayat-room 1.5.27, lucid 1.10.73, prism 1.0.141, cortex 5.162.6, almahdy 1.0.29,
forge 1.0.47, eon 1.12.29, ident 2.2.70). Two did not:

- nur (`https://nur-bpc.pages.dev/version.json`): apk, build, generated, id, id_def, note, product, reciter,
  stamp, web. It could name the cut (nur-web-v273), the build (eded098a5563472f) and a digest, and not one
  release number. Fixed at the generator, `nur-web/version_json.py`, which now writes `version` (read from
  apk-bundle.json, the package measured against a cut) and `version_source`, so an absent version says "no
  package was measured" rather than implying a match.
- datumhq (`https://datumhq.pages.dev/version.json`): site, build, fingerprint, cache, documents, repinned,
  source_commit, commit_at, pins_at. This one is a deploy record, not a product version document. Do not
  bend it into one: point whatever orders against it at the document that actually names a release.

The rule, next to "no product ships an APK that cannot name its own build": no product serves a version
document that can name a build and a digest but not a release. `apk-vs-site.py` reads `version` or
`site_version` out of the document and compares; when neither is there it has nothing to compare and the
row reads in step. That is worse than a check that fails, because it reads green - the failure mode is
silence, not red.

So the sweep is part of onboarding a product to the ordering check: fetch the served document with a
cache-buster, list its keys, and if no key names a release, the product is not being checked at all.

## A fill of "" is accepted and reported as filled.

Measured 2026-12-19 at 04:50, on a repository secret write: a browser fill was handed an empty string because
the shell that built it read a path that existed in one sandbox and not the other, and the tool answered
`{"filled":true,"mode":"value"}`. A success report on a value that was never there. The only reason it did not
overwrite a working secret with nothing is that GitHub demanded a password confirmation before the submit - an
unrelated wall - and that wall was the instrument's whole safety.

  a tool that reports "filled" reports that it put something in a field, not that the something was a value.
  Before any write of a secret, a token or a number that matters, check the length of what is being written, and
  treat a fill from a computed variable as unverified until it is non-empty. The same rule as everywhere else in
  this file: an operation that cannot distinguish "wrote nothing" from "wrote the value" is not a check, and its
  success is not evidence.

The cost, stated plainly: one near-miss on a live repository secret, caught by a password prompt rather than by
the instrument, and a night's worth of work spent on a deploy path that was never going to be reachable from the
credentials at hand.

## A warm reading is not the reading a person gets, and the seam is the whole number.

Measured 2026-12-19, on the download router `aethon-dl`. After a quiet spell the first read of a route took
14.77s, 15.27s and 16.079s on three separate occasions, and the read immediately after each took 0.07-0.10s.
Every green number we had collected about that host was collected during the warm part: 120 sequential reads
with 0 failures, 12 parallel reads all 200 at ~0.28s, and a "warm 0.07s" that got quoted in reports as if it
were the experience. It was not. A person's first click after a quiet spell is the only reading that stands
for what a person waits, and it was fifteen seconds the whole time.

The second half is the part that cost a night's work: the first explanation was wrong, and it was wrong in a
way that made a useless fix look right. The story was "the host sleeps in about ninety seconds, so one ping
per five-minute cron will keep it awake". A workflow was built to ping it, and the workflow's own run measured
the story out of existence - run 50435979981 pinged four times a minute apart and paid 14.703948, 15.785959,
15.268034 and 14.804586 seconds, every ping, while another client reading every few seconds got 0.07-0.10s at
the same moment. A host that wakes once does not take fifteen seconds on four consecutive pings; an isolate
that is evicted between them does. One measurement from one network generalised into a rule, and the rule was
the reason the fix could not work.

  the number that describes what a person waits is a cold read after real quiet, never a warm one, and it is
  reported with its date, its instrument and the read that followed it; a warm reading offered as "the
  latency" is a claim about a moment that has stopped being true.
  a fix built on one measurement is a hypothesis: make the instrument measure the fix, and if the fix's own
  numbers contradict the story that produced it, believe the numbers and rewrite the story before adding
  another layer to it.

The cost, stated plainly: a workflow that paid fifteen seconds four times in a row to keep a host awake that
was already awake for the client doing the pinging, and a report that quoted 0.07s as the latency of a host
whose first click costs fifteen.


## A publish run rebuilds, so the artifact hash is not the release hash - the stamp is

Measured 2026-12-19 on PRISM 1.0.142. The publish=false build produced an APK of 6,683,373 bytes with
sha256 176de07fa323bbd483f2f9d5c3ca5b4d9be633d75239d23b8c005d0e3a6f4ae5; the published file at
prism-android-v1.0.142 is 6,683,372 bytes with sha256
d8299ba0c2d279af966713335f821d75de59bc728175dc2149e3cd16ca77b2f3. Both carry the same page:
assets/index.html meta build v92cee4a.

So the publish path builds its own package rather than promoting the run artifact. A check that compares
the artifact hash to the release hash reports a mismatch on a correct release - the same trap as a
whole-file hash over a packed asset, which is already a lesson here.

The invariant is the packaged stamp: read assets/index.html out of the published file, compare its build
id with the payload's web_build and with the page the site serves. Do that on the published bytes, not on
the artifact, because the published bytes are what a person installs. The hash in the release's own
.sha256 asset is worth checking against the downloaded file - it proves the download is intact - but it
is not a comparison across runs.

## A read that degrades quietly costs fifteen seconds and looks like nothing.

Measured 2026-12-19 on the download router. `/version/<product>/<os>` reads the release list to cross-check
the document it serves from, and that read carries an 8000ms ceiling. When it hit the ceiling it did not
fail, and that was the defect: it returned a null the route could live with, so the answer was correct, the
status was 200, nothing was logged as an error, and the only trace of it was a person's first click after a
quiet spell taking 14.63 seconds. Traced under control, the read spent 8002ms and reported `outcome: ok`.

  a degradation that succeeds quietly is the most expensive kind: it never appears in a failure count, it
  never turns a gate red, and the only instrument that sees it is the one measuring what a person waits.

The same shape, four times in one night, and it is worth naming as one family: a check that passes its own
plant and therefore measures nothing; a version document that names a build and a digest but no release, so
the comparison reads in step; a fill of "" reported as `{"filled":true}`; and now a slow read that answers
null instead of failing. Each one succeeded, each one was invisible, and each one cost real time - a
workflow that warmed nothing, a product that was never being checked, a near-miss on a live secret, and
fifteen seconds on every first click.

  when a fallback is added, the fallback is a state and has to say so. "It answered anyway" is not the same
  as "it answered": the route now serves the row and names `cross_check: "not_answered"`, because the one
  thing it must never do is quietly decide that an unverified answer is a verified one.


## A translation is part of the page, so it lands before the cut and never after the publish

Measured 2026-12-19 on PRISM. The 1.0.142 APK was cut from prism-payload-v2706 at web build v92cee4a and
published; the site's deploy was then refused by its own served-i18n gate, because 94 locales were short
of four updater strings. Filling those strings changed the page's bytes, and the build id is
content-addressed, so the site now serves 1.0.142 at vb8e5ba7 while the published APK at 1.0.142 carries
v92cee4a. One number, two pages - the fault this fleet has spent the night fixing, created by the fix.

Neither run lied. The APK was correct when it was cut and the deploy was correct when it refused. The two
gates are each right and the ordering between them was missing, which is the same shape as the payload
lane building the served tree before it wrote the version bump.

So: anything that changes the page's bytes - a translation fill, a copy fix, an asset - lands before the
cut. The cut is the last thing that happens. An edit after the cut spends a version number, and the
number it spends is one the app already claimed.

Companion to the rebuild rule above: the artifact hash is not the release hash, and a page edit after a
cut is a new release.

## A fix is landed when the line is on origin/main, not when the commit exists

Measured 2026-12-19, on this fleet, by me. The NUR chrome-language gate patch was committed, reported as
landed, and was not on origin/main: a later rebase discarded the branch that carried it. The page had
already been fixed and marked its dhikr [data-content]; the gate that reads that marker had no marker in
it, so the row kept counting content as chrome and kept failing. The report said "landed". The file that
runs said otherwise.

So a fix is landed when the marker is read back from origin/main, in the file the job checks out - not
"the commit exists", not "my branch has it", not "the push printed nothing". Grep the line:

    gh api repos/<org>/<repo>/contents/<path> --jq '.content' | base64 -d | grep -n '<the marker>'

That is the same discipline as reading the stamp out of the archive instead of trusting the build log,
and the version out of the dmg instead of trusting the release name. It is cheap and it is the only
version of "done" that survives a rebase.

## The record that reports the wrong origin is worse than no record.

Measured 2026-12-19 on nur-web. Its deployment record carried three lines like

  {"surface":"nur-bpc","by":"local","operator":"unknown","workflow":"heads"}

for deploys that ran inside workflow runs. Two defects made that line: deploy.sh passed `--by local`
unconditionally and read the operator from a git config a runner never sets, and the recorder derived the
workflow name by slicing `GITHUB_WORKFLOW_REF` on '/', which takes the branch segment - so every line said
"heads", a value that names nothing.

  a missing line reads as unaccounted for, and a line that says "local" reads as accounted for. The second is
  worse: a reader who finds no record goes looking, and a reader who finds "local by unknown" stops. A record
  must name the run that made it, and refuse to claim a person when the environment says a workflow did it.

The same night produced the same shape three more times, and they are one family with the other four above:
`GET /releases/tags/<tag>` answers 404 for a draft, so two PRISM desktop runs reported "the release is not
there" about a draft holding eight installers - and the first fix for it failed the same way because
`gh release view <tag>` resolves a tag through that same endpoint. The lesson inside the lesson: when a read
is replaced, the replacement has to be proved to read the thing the old one could not, not assumed to.


## 2026-12-19 - the CORTEX desktop 5.87.7 tag was deleted, and why that was not unpublishing

Four lines, recorded before and after the act, because a tag created twice in a reflog with no note beside it
reads as someone covering something up:

  BEFORE  `GET /releases/tags/cortex-desktop-v5.87.7` answered 404, and a scan of 500 releases in every state
          (drafts included, since the token has push access) found no release carrying that tag. The only
          5.87.7 release in the repository was `cortex-android-v5.87.7`, published, a different tag.
          The tag `cortex-desktop-v5.87.7` pointed at d90bea9131ea.
  WHY     Run 50441252597 created that tag at 04:20 and then died at exit 127 on the secret-guard step, before
          the publish job ran; run 50443011319 built and checked its installer and refused to move the tag,
          correctly, because a version tag is a fixed point. So the tag marked a build that never shipped and
          blocked the cut. Deleting it unpublished nothing: there was no release, no asset and no draft.
  AFTER   The ref answered 404. It was recreated by the Windows lane on the commit that produced the artifacts.
  RULE    A published release is never deleted or unpublished to fix an ordering. A tag with no release behind
          it is not that: it is a claim about a build nobody received, and a claim that blocks the honest cut.
          Record the read that proves it before deleting, and the read that proves it after.

## 2026-12-19 - the Al-Mahdy page did not move under 1.0.29, and that was the guard doing its job

  WHAT    After the 1.0.29 publish, its site-deploy dispatch failed on a missing `destination` input. I
          dispatched `almahdy-site-deploy.yml -f destination=production` by hand (run 50451872775) to make
          the page catch up with the release. It refused: "almahdy's web tree derives vfd5ae02 and
          https://almahdy-store.pages.dev already serves v99bc06e, and both are labelled 1.0.29."
  WHY     The tree's id is derived from the whole tree, and the only change since that deploy was
          `almahdy-store-src/deploy.sh` (+11/-3, a CI script). Nothing a reader sees changed, but the
          derived id did - so the deploy was refused rather than allowed to move user bytes under a
          version that had already shipped.
  STATE   The production page serves v99bc06e and the published APK carries v99bc06e in
          assets/build-stamp.json: the app and the page name the same build, which is what 1.0.29 means.
          The committed `almahdy-store-src/version.json` still reads vb09b8e0 and is stale; the next real
          change to the page is what makes it agree, and it must carry a new label when it does.
  RULE    A publish that ends by asking for a deploy is asking on the release's behalf, not on the tree's:
          when the bytes on the page are already the bytes the APK carries, the honest answer to "deploy
          again under the same number" is no. Do not re-dispatch it to turn a red step green. A derived
          build id that covers CI scripts will differ from the deployed one for reasons no reader can see -
          compare the deployed stamp against the artifact's stamp before concluding the page is behind.

## 2026-12-19 - NUR 1.0.14 published red, and the release guard was right both times

  WHAT    Run 50452219716 built and gated NUR 1.0.14 green, created the draft release, uploaded
          Nour.apk and Nour.apk.txt, and stopped: "publish-platforms: on the release so far, missing:
          android ... the platform set on the release says missing: NOBLOCK". The release stayed a draft
          and the tag was finished by hand (digest computed from the release's own bytes, uploaded as
          Nour.apk.sha256, platform set annotated, draft flipped).
  WHY     nur-android.yml wrote the digest as Nour.apk.txt. android's declared pattern is
          <name>.apk.sha256, and a .txt is not that name, so the one file the gate counts was never on
          the release. The other eight lanes that publish an APK already write and upload $NAME.sha256
          with an APK name; this was the only lane whose digest carried the wrong name.
  ALSO    The annotation is a permission, not a label. publish-platforms lets a release go public with a
          platform absent when the release's own block names that platform missing. So a lane that
          annotates before publishing and then loses an asset would publish an empty release carrying a
          note. In a one-platform lane the fix is to read the block back and hold when it says MISSING,
          which is what this lane now does between the annotation and the gate.
  RULE    A publish guard that refuses for a missing file is telling you the lane's output does not
          match the name the family declared. Fix the lane; do not teach the guard the lane's old name.
          And when you add the platform annotation to make the block exist, add the read-back with it -
          an annotation without that check is a rubber stamp.
## 2026-12-19 - CORTEX full android stopped one step short, and the step order was the fault

  WHAT    Run 50463619822 built the full APK, passed the device gate, created cortex-full-android-v5.87.8
          as a draft, uploaded the APK - and then failed with "no tag cortex-full-android-v5.87.8 on the
          remote". The tag check ran one step before "Publish the draft, now that its family's platforms
          are all on it". The release was published by hand after I verified the digest, which is exactly
          the manual step that lets a release out that nothing measured.
  WHY     A draft's tag ref does not exist until the release is published. The lane was asking a draft to
          have a tag it could not have yet, so a build that should have shipped stopped with a red that
          read like a product fault. The gate verdict was green; the sequence was wrong.
  PROOF   After the two steps were swapped (commit a641a09a1), run 50469594242 published on its own:
          "created cortex-android-v5.87.8 as a draft", then "PUBLISHED: cortex-android-v5.87.8 is public
          (release 488947462)", then "tag cortex-android-v5.87.8 names 1138eef1d...; this run built from
          1138eef1d...". No hand work at any point. The route now serves that APK, and its bytes hash to
          the digest in the release's own .sha256.
  RULE    A check that asks a question about a published object runs after the publication, not before it.
          When a red says an object is missing, first ask whether this run has created it yet: a step that
          verifies a ref, a tag or a URL that the next step is what creates will always fail, and the red
          will be read as the product's fault every time.
## A suite that cannot say how many cases it should run cannot tell "all passed" from "none ran"

  MEASURED 2026-12-19, three times in one day, three different checks:
    - the hub check counted a cached verdict as proof, so "73 links serve bytes" included 38 rows nobody
      had read in 24h;
    - the shared stamper's self-test printed PASS while its six new cases sat behind an early return and
      never ran;
    - an early `const expected = ...` line read three arrays declared below it, so the count that was
      meant to catch exactly this died on a temporal dead zone.
  WHY     Every one of those is the same shape: the instrument had no idea what a complete run looks like,
          so a run with cases missing from it was indistinguishable from a run where they all passed. A
          green from such a check is a statement about the code path that happened to execute.
  RULE    A self-test declares how many cases should run, counts the ones that do, prints the number, and
          fails when fewer ran. `stamp-build.mjs --self-test` now ends "22 cases ran and passed (8 version,
          8 authority, 6 build-follows)" and refuses with "FAIL 22 case(s) ran and 23 are declared, so
          'all passed' is not something this run can say" - proved by planting the extra case. The same
          rule for a data check: the output names how many rows were read, how many were assumed, and how
          many were not read at all, and only the read ones are counted as agreement.
## A shared concurrency group protects one write and cancels the third job that wants it

  MEASURED 2026-12-19, twice in one afternoon, on LUCID's desktop family. Every leg of a release held the
  same job-level group, `release-body-lucid`, because every leg appended the same provenance line to the
  release body. GitHub keeps one running and one pending job per group, and a full-family dispatch starts
  three legs at once - so the third was cancelled at the second it was created, with zero steps, no runner
  assigned and no annotation on the job. `lucid-desktop-v1.10.78` and `-v1.10.79` each lost the linux leg
  that way; each built in about ten minutes on a re-run, once the other legs had finished. A release path
  that loses a leg on every dispatch and needs somebody to notice is a release path that depends on luck.

  WHY     The group was right for the write it protected and wrong for the jobs that never wrote. The two
          facts were carried by one mechanism: "these jobs must not write the body at the same time" had been
          implemented as "these jobs must not run at the same time". With two legs that is invisible; with
          three it silently deletes work.

  THE MISDIAGNOSIS, which is the part worth keeping. A job that starts and completes in the same second with
  zero steps is also exactly what a billing block looks like, and that is the first thing anyone will say.
  What ruled it out was not an opinion but two facts: the repository was public, and win and mac were building
  in the same run while linux was cancelled - an account-level block stops every job, not one of three. The
  test that settled it cost one re-run: the same run, the same bytes, and the only variable changed was that
  the other member of the group had finished.

  RULE    A concurrency group belongs on the job that performs the write, and on no other job. Where several
          jobs contribute to one artifact, the contributors publish their parts and one later job composes and
          writes - that job holds the group alone. Check for this shape by asking what the group is protecting
          and whether every member of it performs that write; a member that does not is a job being cancelled
          for someone else's protection.

  NOT PORTABLE AS A PATCH. CORTEX has the same group name across two legs, and the same fix does not apply:
  its legs write *different* sections of the body (`body2.md` from cortex-desk-584, `body.md` from
  cortex-desk-mac), and there is no job that runs after both and publishes - `cortex-desk-publish.yml` is a
  separate workflow keyed on its own sha, not a `needs: [all legs]` publisher. Its fix is a composer that knows
  both sections, designed against those two workflows, not a copy of LUCID's commit. Whoever takes it should
  start by reading what each leg writes and what publishes the release, and should not assume the LUCID shape.

## A frame read for the thing you were looking for is not a frame read

  MEASURED 2026-12-19. Two screenshots were taken of LUCID in Pashto and Bengali at phone width, to prove the
  product name renders in Latin inside a sentence that is otherwise that language. It did, in both. The report
  that went with them said "nothing in the interface is English except the name and Code Canvas" - and in the
  middle of both frames, in English, sat the assistant's failure line: "The answer took too long. Try again."
  It had been in both images the whole time. The reader had found the name, confirmed the name, and stopped.

  WHY     A frame is evidence of what it shows, not of the question it was taken for. Once the eye finds the
          thing it was sent to find, it stops scanning - and the most valuable defect in the image is usually
          the one nobody was looking for, sitting in the middle of it.

  RULE    When a frame is taken to prove something, read it twice: once for the thing you came for, and once
          as a person who has never seen the product, top to bottom, asking what is in the wrong language,
          the wrong place or the wrong state. Say what else was seen. A report that names only the target is
          a claim about the target, never about the frame.

### CORTEX's worker sentences: what the next person needs before touching it

  Added 2026-12-19, after a first pass that stopped short on purpose. Main's instruction for CORTEX is the
  LUCID shape one step further: the code is the truth, the display renders from the code through the pack at
  read time, existing rows are not migrated, and new rows stop carrying the English sentence.

  TWO PREREQUISITES. Both were open when this note was written at 19:22 and both are answered below at
  20:14 - kept in the order they were asked, because the answers are what a reader needs and the questions
  are what show why they mattered:

  1. **Which copy deploys.** The worker exists twice in this repository -
     `cortex/site-src/api-d1/cortex-worker.js` and `api-d1/cortex-worker.js` - and it is not recorded
     anywhere which one is deployed or whether one is generated from the other. A DB-writing change made to
     the wrong copy changes nothing and looks finished.
  2. **Whether anything renders the column.** `cortex_org_risk_alerts.message` is written by the worker and
     the client library exposes `listCloudOrganizationRiskAlerts` in `cortex/site-src/src/cloud-sync.js`,
     but nothing in the monorepo calls it, and a code search of `aethongroup/cortex` returns no hits for
     `riskAlerts` or `risk-alerts`. The only candidate is the auditor portal, a minified bundle - and a
     string search of a minified file is not a read. Run it, or unpack it, and say what it renders.

  WHY IT MATTERS WHICH: if nothing renders the column, the change is the write half alone and is safe. If
  something does, the change is the pair and must land as one unit - writing a bare code like
  `stale_pending_backlog` into a column that a console displays raw is worse than the English it replaces.
  Stopping short and writing this down is the correct outcome; a half change would have made a console
  speak in codes at midnight.

  THE ANSWERS, measured 2026-12-19 20:14:

  1. **`cortex/site-src/api-d1/cortex-worker.js` deploys.** `cortex-worker-deploy.yml` runs wrangler against
     `cortex/site-src/api-d1/cortex-wrangler.toml`, from inside `cortex/site-src`. The other copy that
     prompted the question is in a different repository (`aethongroup/cortex`, `api-d1/cortex-worker.js`),
     not a second copy inside this one - so the question "which copy deploys" is answered for this tree.
     The open half, kept as a question because it is the only way this defect becomes visible without anyone
     building a reader: does the copy in aethongroup/cortex deploy somewhere of its own? Measured at 20:15 on
     2026-12-19: that repository has NO GitHub Actions workflow at all (`.github/` holds no files, the Actions
     workflows endpoint answers 0), so nothing in it deploys by CI. It carries the worker source and two
     wrangler configs (`api-d1/cortex-wrangler.toml`, `api-d1/wrangler.toml`), so a deploy from there would be
     someone running wrangler by hand - which no record here shows and no workflow prevents. Until that is
     answered, "nothing renders the column" is a statement about this tree and about CI, not about the world.
  2. **Nothing in this tree renders the column.** The Worker exposes `GET /v1/security/organizations/:id/risk-alerts`,
     the client library carries `listCloudOrganizationRiskAlerts`, and no file calls it. The auditor portal
     does not fetch it either: it has no mention of `risk-alerts`, and its six occurrences of "risk" are a CSS
     class and `d.risk.sideEffects` from decision data - unrelated.

  SO THE HONEST STATE OF THE DEFECT IS SMALLER THAN IT LOOKED, and this is the correction worth carrying:
  CORTEX writes English sentences into `cortex_org_risk_alerts.message`, and no interface in this tree shows
  them. It is a latent defect, not a visible one - the LUCID shape without the user. The change is therefore
  the write half alone when someone wants it: stop composing the sentence into new rows, keep the column, and
  render from the code if a reader is ever built. Nothing is urgent, and nothing should be migrated: the rows
  that exist are read by nobody, and a migration would be the only way to break something.

## A change that makes one path independent of a dependency can cut the dependency off from the paths that still need it

2026-12-19, the Al-Hayat room, 1.5.36. The student's door froze: press ادخل on a clean install and the screen
does not move. Nothing was slow and nothing was mistyped. The chain, read out of the published APK and the
device's own log:

- 1.5.36 made the door paint before the course, so `index.html` stopped carrying `<script src="content.js">`.
  That was the fix for the door waiting on 158 KB of lessons.
- The bundler inlines only the scripts the DOCUMENT names. So the course stopped travelling: the APK carried
  app.html, classroom.html, content.json, i18n.json and the images, and no content.js at all.
- The door's press calls go("room"), go() needs the course, and the course is fetched at runtime by
  ensureContent() as a script element. The local server answers every unknown path with app.html, so the page
  received HTML as JavaScript: `chromium [INFO:CONSOLE(1)] "Uncaught SyntaxError: Unexpected token '<'", source:
  http://127.0.0.1:8731/content.js`.
- A script that fails to parse still fires `onload`, so ensureContent resolved, go() ran again, still found no
  course, and asked again - an endless retry with nothing on screen. The frozen door was a loop, not a hang.

THE LESSON IS NOT "content.js was missing". It is the shape: the door-first change removed the only thing that had
been carrying content.js into the package, and nothing in the build knew that a second path still needed it. A
dependency that is invisible - one that arrives because something else happens to mention it - disappears
silently when that something stops mentioning it.

So the guard is at the build and it is general: `alhayat-room-android-src/tools/asset-scripts.py` reads the page's
own code for every script it loads (`.src = "<name>.js"`, dynamic import) and refuses the build when one of them
is neither inlined in the packaged page nor present in the assets. It is called by build-apk.sh, before an APK
exists. A walk could have caught this too - and did, on the fifth clean-install run - but a walk catches it after
a release; the build catches it before one.

Two more things came out of the same fault, both kept:
- `assetFor` answered every unknown path with app.html. A missing file now answers 404. A wrong answer that looks
  like a right one is worse than a missing answer: the page could not tell "no such script" from "here is HTML".
- `ensureContent` resolved on `onload` alone, and go() swallowed the failure. The promise is now kept only when
  the course is actually there, and a course that does not arrive opens the room anyway, because the room is
  always open and its lessons section is the part that waits.

## A read taken seconds after a deploy can be a read of the build before it.

Measured 2026-12-20 on the Room lane: the deploy finished, the reader read, and the edge was still answering with
the previous deployment. Ten seconds is a normal propagation gap, and it is long enough for a verify step to
capture the old build, see a page that does not have the change it just published, and report a broken deploy. The
fault was in the reader, not the deploy, and the reading it produced was indistinguishable from a real regression
- same page, same URL, same shape of frame.

The rule that came out of it: a post-deploy read must name the thing it is reading. Compare the build id the page
carries against the commit that was just deployed, and re-read until they agree (bounded, and a read that never
agrees is COULD-NOT-RUN naming the two ids, not a defect). A build id in the page is what makes that comparison
possible; where a surface has none, that is the reason to add one, because a frame that cannot name its deploy is
a picture of nothing in particular.

  this applies to every verification of a publish, not only the Room: a versions.json read straight after a Pages
  deploy, a feed row read straight after a Worker publish, a page read straight after a host update. Read the
  deploy's own build document, compare it to the commit you dispatched, and only then look at the frame.

## A read taken immediately after a write is a read of the state before it, and "not there yet" is never a red.

Three times in one night, 2026-12-19/20, the same mistake in three costumes. Each one red a lane that had done
its work correctly, and each one would have been found by the same sentence.

  1. The Room lane read its page ten seconds after the deploy. The edge was still serving the previous
     deployment, the page had none of the change, and it looked like a broken deploy.
  2. CORTEX desktop 5.87.7 (run 50446101804, 2026-12-19 05:10Z): the publish job uploaded
     CORTEX-Setup-5.87.7-57.exe, read its own asset URL, got 404, asked the API and got nothing yet, and
     reported "not published where the record says it is". The release was complete and downloadable forty
     minutes later.
  3. The same guard on the FORGE cut, and the same class in a feed read straight after a Pages deploy.

The rule, in the words to keep: a read taken immediately after a write is a read of the state before it. The only
safe answer to "not there yet" is a bounded retry - read again, a fixed number of times, a fixed interval, and say
how long you waited - never a red. A red is for a state that persists past the wait, and the refusal then names
both the state and the attempts, so the next person can tell a slow write from a missing artifact.

What this is NOT: a licence to retry until green. The wait must be bounded, the attempts must be counted and
printed, and the failure after the last attempt must be as loud as it was on the first. A retry that can run
forever is the same fault wearing the opposite mask, and an unbounded read is already refused elsewhere in this
tree for that reason.

The sibling fault, found the same night and worth naming here because it hides in the same place: a step that
cannot read its input and passes anyway. release-payload.yml's publish step printed "jq: error: Could not open
file tools/release/products.json: No such file or directory" from a job with no checkout and the run still went
green. A step that cannot read what it needs must fail, or say COULD-NOT-RUN and name the path - silence plus a
green tick is a check reporting on itself.

## A freshness check is only honest if the thing it compares gets deployed

Found 2026-12-20, ALMAHDY. `tools/ci/almahdy-vendor-check.mjs` compares `almahdy-store-src/` against
`aethongroup/almahdy` and went red by six commits. The check was right and its red was still misleading, because
the store it is supposed to protect moves only when a person dispatches `almahdy-gate-store.yml` - that workflow
has no `push:` trigger at all. So the copy in the repository and the bytes on the host were never meant to be in
step, and the check was reporting a drift that nothing in the pipeline would ever close on its own.

The rule: before trusting a freshness check, read the deploy's trigger. If the artifact is published by a manual
dispatch, the check measures the repository, not what people see, and the red says "someone has not pressed the
button" while reading as "the deployed thing is stale". Those are different faults with different owners, and a
check that cannot tell them apart teaches its readers to ignore it.

The second half, same night: the served ALMAHDY page carries no `meta` build tag. Its record
(`version.json`) names the build, and the wrapper pins the page's md5 and stamp, but the served document itself
says nothing about which build it is. A page that disagrees with its own record therefore has nothing on the page
to contradict it. ORBIT and IDENT both put the build in a meta tag on the served document; ALMAHDY should too, in
its own source repository - never in the vendored copy, because the vendor check asserts that copy is the source's
tree and a local edit there makes the gate measure our divergence instead of the product.

## A short sha is not a commit, and checkout says the wrong thing about it

2026-12-21: LUCID's desktop cut was dispatched with `source_sha: 376a39bb`, eight characters. All three legs
died in the shared `actions/checkout`, which was handed the string as a ref:

    ##[error]A branch or tag with the name '376a39bb' could not be found

That message names a missing ref. The fault was a truncated commit, and the reader it sends looking for a branch
is looking in the wrong place - three legs failing together should have been the clue that the break was in the
step they share, not in any build.

The rule: a workflow input that takes a commit validates it before it reaches anything else - forty lowercase hex
characters, or a refusal that names what it was given ("got 8 characters"). An instrument should say what it could
not do in terms of the thing it was handed, not in terms of what it did next.

2026-12-21: LUCID's desktop identity documents named the wrong commit. `desk-identity.mjs` was called with
`--commit "$GITHUB_SHA"` in all three legs, while the tree each leg built was checked out at
`ref: ${{ inputs.source_sha }}`. In a reusable workflow `$GITHUB_SHA` is the commit the CALLER ran from - main's
tip, which is also where `tools/release` is overlaid from - so every published `build-identity-*.json` recorded
the harness commit as `source_commit` while the artifact was built from another sha. The release read:

    source_commit: 8fbca0764101cbdb7049bf6029f964aff5470019   (main tip, the harness)
    (built from)   376a39bbf3efff67f08933219d9ee88caee99c5e   (the tree the dispatch named)

Both are real commits, both are plausible, and nothing failed: PUBLISH-GATE compares the containers to each other,
and they all said the same wrong thing. `BUILD-IDENTITY.md` already says what the field means - "the commit it was
built from" - so the document was wrong against its own spec.

The rule: a field that names the source of an artifact is filled from the tree that was built, never from the
commit the runner happened to be on. Where both are worth keeping, keep both under names that cannot be mistaken
for each other - `source_commit` for the tree, `harness_commit` for the run. And the writer refuses a value that
is not a full 40-character commit, saying what it was given, so a short sha or a branch name cannot be written
down as a source.

The family this belongs to, all found in one night: a fixture read as a verdict, a flag quoted without its value,
a truncated sha reaching checkout, and now a provenance field recording the wrong tree. Each one was a green tick
over a value nobody read.

2026-12-21: the drift guard's memory was a display name, and the platform sets that name late. web-drift asked
`gh run list --workflow release-payload.yml` for a run whose displayTitle was "payload <product> <version>", and a
run that is still waiting for a runner reports the workflow's own name instead. So the LUCID 1.10.101 pack
dispatched at 03:35:54 was invisible to the job that ran at 03:47, which dispatched a second one at 03:48:16.
Nothing had been packed twice yet - both were pending on the same concurrency group - and that was luck.

The rule: a guard that remembers "we already did this" must not key on a field that is filled in after the fact.
Count the unfinished run itself, whatever it is called, and say in the message which state it was in. Fixtures
prove three cases: a queued unnamed run blocks a dispatch, all-completed-nobody-named allows one, and a named
completed run still blocks.

2026-12-21: an exemption that cannot say its own name is how the tenth one arrives. The Arabic register gate
flagged three hard-coded Egyptian literals in app.js. Two of them were UI text and went to fusha. The third,
VOICE_LINE, is Lucid speaking, and the owner's instruction on 2026-12-10 was that the voice talks to him the
way a person talks to him - so fusha would have been correct Arabic and the wrong product. The first shape
offered was an allowlist: a list of strings the gate ignores. That is a decision nobody sees at the place it
applies, and the second and third and tenth entry arrive without anyone deciding them.

The shape used instead, and the one to copy wherever a known violation has to be permitted: the exemption names
itself in code, carries the reason and the date in the same place, and the gate PRINTS it on every run - "allowed
by name: 1 literal where Lucid speaks in his dialect". A green run then says both that nothing else is violating
the rule and exactly which violation was permitted, so a reader never has to know the allowlist exists.

The rule: a permitted violation is part of the output, not part of the configuration. If the exemption cannot be
named in a sentence that includes why, it is not an exemption, it is a hole.

2026-12-21: a check that fails on its own invention. The build lane's download-parity check reported six dead
download rows, and all six were live. It had asked the wrong repository for the tags, then measured the real
addresses against the addresses it had invented from that answer - so the finding was about the check's guess,
and acting on it would have deleted six working downloads.

This is the family the rest of this file is about, in its most expensive direction. A check that cannot fail
hides a defect; a check that fails on its own invention destroys the thing it was pointed at, and it does so
with the authority of a red run. The two look identical in a report: a row, a name, a reason.

The rule: a check reads the address from the artefact it is checking, never constructs one and then measures
against the construction. Where the address is genuinely unknown, the row is unparsable - could-not-run - and
not missing, because "missing" is a claim about the thing and "unparsable" is a claim about the reader. The
cases that pin it: a row that names its own repository resolves; a row whose repository the check had to guess
is unparsable; and a row the check invented an address for cannot produce a finding at all.

2026-12-21: the harness's own guess, three times in a row. The language probe was dispatched at LUCID three times
and came back red every time, and the first two reds were the probe persisting the language in a way the app does
not read: once replacing the whole settings object with {"lang":"de-DE"}, once merging one field into an object
that did not exist. The app rewrites its settings on load and normalises what it does not recognise, so both runs
reported "the pack did not reach the screen" about a product nobody had measured.

This is the same class as a check inventing an address and then measuring against the invention, arriving through
a different door: the instrument's own assumption produced the finding. The distinguishing evidence was in the
output all along - the stored value came back as "en" rather than "de-DE", which says the write did not survive,
not that the pack failed to render.

The rule: when a probe writes state before reading it, the first assertion must be that the state it wrote is the
state that is there afterwards, and a mismatch is a harness finding, not a product one. The third dispatch wrote
the object the app itself writes, read out of the payload and out of what the app wrote back; only then was the
red a fact about the app.

2026-12-21: three reds accused the product and the product was fine. The language probe was dispatched at LUCID
three times. The first two were the harness persisting the language in a way the app does not read. The third
wrote exactly the object the app writes and still came back `en` - and that one was not the app either: v63 is a
stale payload, whose loader document.wrote positional `l/<code>.js` packs, while the live build writes
`i18n/<code>.js` keyed by English source. Driven against the live build's own `#setLang` control, the app answers
`html lang=de-DE` with the picker reading Deutsch. It never discarded a picked language.

The real bug that came out of it is elsewhere and is worth its own case: a hidden page flushes its in-memory
settings on `pagehide`, so a second tab that is hidden can overwrite a language the first tab stored. Nobody was
looking for that, and three runs of a probe pointed at the wrong payload would never have found it.

The rule, which is the same sentence as "a check that fails on its own invention" in a fourth costume: a red is a
claim about the thing being measured, and it is only allowed to be one when the instrument has been checked
against a known-good thing first. For a probe that loads an artefact, that means the artefact must be the one the
product serves now - not the one the harness happened to pin - and the probe must be pointed with a payload whose
own build id says it is current. A pinned payload is a fixture; a fixture that has been superseded measures the
fixture.

2026-12-21: three could-not-runs the harness produced itself, each of which read as a fact about the product. The
language probe's wiring was fixed three times in an hour: the step began with `cd ..` and walked out of the
checkout, so it reported "the probe is not in the checkout"; the runner invokes bash with `-e`, so the first case
that exited non-zero aborted the step before the second case ran, and a run that had passed every assertion of
the pick case ended 3 without ever asking the clobber case; and clobber ran second, after pick had left the store
at de-DE, so it honestly reported "the page starts in de-DE, so the two languages cannot differ".

None of the three was about the app, and all three arrived as words the audit treats as facts about the thing:
COULD-NOT-RUN, and a FAIL about a language that had not been lost. The rule that catches them: a case must start
from a state it can name, and the wiring must not be able to convert its own accident into a verdict. Concretely -
repository-relative paths with no `cd`, every command substitution capturing its own exit code under `-e`, and an
ordering where each case begins from the state the previous one left behind only when that state is the point.

## A build that reads the clock cannot be compared with the next one.

Measured twice on 2026-12-21, in two different archivers, and paid for both times.

The tar: a payload packed twice from one tree produced two different archives. The tar was made from a fresh
checkout, and tar records each member's mtime.

The zip, on eon's web release: four site deploys inside six minutes died on the publisher's own guard -
"eon-web-vd94bfc1b-s2acb5bf records the same (build, server) pair and carries eon-vd94bfc1b-web.zip with sha256
c518a634..., while this deploy would put sha256 ec63731d... under that name; one pair is one promise about bytes,
so both tags cannot stand". The guard was right and the archive was the liar. `zip -qX` strips the extra fields
and `LC_ALL=C sort` fixes the order, but every entry still carries a DOS timestamp taken from the file's mtime on
disk, and a fresh checkout stamps every file with the time it was checked out. The step was correct in every way
except that it hashed the clock.

Proved both directions on that tree, which is the only way this lesson is worth writing: two fresh checkouts built
the way the step builds them gave `fe3cd1820c0bdc7f...` and `16051d9078ca38b9...` for one tree; the same two
checkouts with every mtime set to `1980-01-01 00:00` first gave `714830eb6db49dbd...` twice, and the same hash as
a third build of the original tree.

  a build whose output is meant to be compared must not read the clock: normalise every mtime (and any other
  filesystem or run metadata the archiver records) before the archive is made, and prove it by building the same
  tree twice from two fresh checkouts and comparing the hashes. A digest over an archive built from a checkout is
  a digest of the checkout, not of the tree.

ONE TAG IS UNREPRODUCIBLE BY CONSTRUCTION, AND IT STAYS PUBLISHED. `eon-web-vd94bfc1b-s2acb5bf` carries
`eon-vd94bfc1b-web.zip` with sha256 `c518a634d326bc3126c5f0e022b72b73a7f31a655b6ab89e9d90a6571b95f920`, built
before the fix, so no later build of that tree can reproduce it. A published asset is never replaced. Anyone
comparing that hash and finding a different one from the same tree has found this paragraph, not a discrepancy:
the next eon version is minted from the fixed tooling and the old tag is history.

## A constant that encodes a table's size is a gate with an expiry date.

Measured 2026-12-21 into 2026-12-22, six times in one night, all on the same table.

The download table carried one redirect rule per product-and-platform pair. It reached 106 entries, and every
entry past the 100th stopped being applied: the four newest products were on the install page as builds and
answered 404 on the host, for two and a half hours, while the file that carried their rules was correct. The
table was then cut to sixteen entries with one catch-all, and six gates had to be re-argued because each of them
had a number in it that described the old table:

  "at least 40 rules name a release asset"        -> a count of rules
  "at least one /dl/<product>/<os> rule"          -> a count of rules
  "90 feed row(s) have no /dl rule"               -> a count of rows against rules
  "at least 10 head rule(s) were asked"           -> a count of probes
  "the first twenty plain rules"                  -> a sample size
  and my own checker's "an exact rule per pair"   -> a count of rules again

Every one was right when written and every one was a statement about the size of a thing that later changed size.
The replacement that survives is a coverage relation, because it says what must be true rather than how many:
every pair the feed names resolves to its own release asset; every plain rule in the table was asked; every feed
row is answered by a rule, its own or the catch-all. A relation stays true when the table changes shape; a floor
of ten or forty becomes a floor of sixteen and is wrong again at the next change.

  when a gate's condition is a number, ask what relation the number was standing in for, assert that instead,
  and give the predicate a fixture that hands it both answers - one input that must pass and one that must
  refuse. A coverage relation that has never been seen red is the same as the count it replaced, and the night
  this was learned is also the night a guard fired on a table that was right, because nobody had ever handed it
  the passing case.

## A perf gate may not divide one measurement by another measurement of different work.

Measured 2026-12-22 on Al-Mahdi's Android 11 leg, twice in one night, from both directions.

The page-paint row wanted to answer "is this build slower than the last one" without measuring the runner. Its
first answer was a ratio: page paint divided by the run's own trivial-activity start, compared with the same ratio
from the previous build. That is two different jobs - a WebView painting a page, and an empty Activity appearing -
and they do not scale together. On the night it broke, the baseline moved 1898 -> 1168 ms (1.63x faster machine)
while the page moved 2071 -> 1673 ms (1.24x), so the division turned a build that was 19 percent FASTER, with an app
source byte-identical to the previous one, into "materially slower" and stopped a release.

The correction that suggests itself is to keep the baseline as a covariate and fail when the page moved less than
the machine did. It refuses the same build: the page improved 1.24x while the machine improved 1.63x. The covariate
is wrong in both directions, because it assumes a proportionality between two measurements that was never there.
A correction that only works one way is half a rule, and half a rule is worse than a printed number, because it
carries the authority of a correction.

What removes the machine instead of correcting for it: measure the previous build on this run's own runner. The
previous release's own published APK is already downloadable from the product's route, so the job installs it,
launches it once, reads the same number out of the same log line, and then measures the new build the same way. Two
numbers, one machine, no tolerance and no covariate. It costs one extra install and one launch per release.

  when a perf gate finds itself correcting for the machine, it is usually comparing two measurements that are not
  the same work. Measure the baseline build beside the candidate on the same machine and compare those, or print
  the covariate and let a person decide - but do not let a ratio decide a release. Applies to any row of ours that
  normalises one timing by another: a first-frame check, a cold start, a paint, a scroll.

## A version number is spent when a surface serves it, not when it is committed.

On 2026-12-22 LUCID 1.10.111 went live at build v7d82a02 at 02:11. Three more commits landed under 1.10.111
in the next five minutes - the html/body overflow fix, the chat list's floor on short screens, and the touch
fix that replaced that floor - and every one of them was a tree nobody could serve. The web deploy refused the
third with the sentence that names it:

  FAIL: lucid's web tree derives v09b8e93 and https://lucid-aethon.pages.dev already serves v7d82a02, and both
  are labelled 1.10.111.

That refusal is the rule working. A label belongs to the bytes that carry it; once a surface serves a tree, any
later change to that tree needs the next number, because a person who installed 1.10.111 has bytes that will
never match the ones main calls 1.10.111. It is the same reason a release body records the tree it built.

The second half of the lesson is how the refusal was missed for twenty minutes. The lane reported "three
deploys queued behind each other" twice, from the runs' timestamps, without opening one of them - and two of
the three had already failed. A queue is a story you tell from timestamps; a run has a conclusion. Read the
conclusion.

  when a surface serves a version, that number is spent: the next commit gets the next number, and a guard
  that refuses a second tree under a served label is right. And when several runs for one commit are waiting,
  read each one's conclusion before calling it a queue - "queued" is a guess, and a red sitting inside a guess
  is how a release stalls for an hour with nobody looking at it.

## A fetch that does not name itself is a fetch nobody can find.

Measured 2026-12-22, and it cost an hour of an investigation that one query should have answered.

The download host was spending its free Worker allowance faster than it earns it, and the question was who was
polling `/latest`. The account's analytics group requests by user agent, and the largest row was the bare string
`node`: 112,376 requests in one day, 97,136 of them to `/latest` across 400 distinct paths. Every other row was
also ours. Nothing in that table said which script, because a `fetch` with no `User-Agent` header arrives at the
Worker looking like every other `fetch` with no `User-Agent` header.

Ten scripts in `tools/release/` already named themselves - `aethon-derive-downloads/1.0`, `check-version-docs`,
`aethon-update-route-check`, and others. One file did not, on two of its fetches: the one that asks
`/latest/<product>/<os>` per pair and follows the chain. It was the poller, it ran inside a workflow that fired
a few hundred times a day, and it had a comment beside it since the day it was written saying that a fetch with
no User-Agent arrives as `node`. The anonymity was known, written down, and never acted on.

  every outbound fetch sets a User-Agent naming the script that makes it, from a constant at the top of the file.
  This is not decoration: it is the difference between a quota investigation that takes one query and one that
  takes an hour of arithmetic against analytics. A script that cannot be found in the traffic is a script that
  cannot be blamed for the traffic, and the one that cannot be blamed is the one that keeps spending.

The same lesson applies to the reverse direction: the six requests a day that were a browser were the only ones
that were not ours, and knowing that is what turned "who is using the site" from an assumption into a number.

## A refusal must never be representable as an empty or zero result.

Measured three times on 2026-12-21 into 2026-12-22, in three different files, found by three different lanes,
and every one of them was found the same way: someone read a zero and did not believe it.

  the Android proof printed COULD-NOT-RUN as FAIL, so a harness that never ran read as a verdict on the product;
  the proof script died on its own unbound variable and the run reported "verdict failed" - the same words it uses
  for a product that failed, from a process that had not reached the product;
  ask() in i18n_model_compare.mjs returned `j.results || []`, so a 429 pool_cooling from the door - a whole-request
  refusal with no results key - became "0 same, 0 different, 0 refused" for three locales, which is exactly what a
  run that found no hard cells to ask prints.

The third is the cleanest statement of the defect because its output was not wrong, it was empty: a counter that
can legitimately be zero could not say whether it had measured zero or measured nothing. The run had asked the
route nothing and reported the silence as agreement data.

  a refusal carries its own code and its own clear time out to the caller, and a counter that can be zero says
  whether it measured zero or measured nothing. Never `|| []`, never `|| 0`, never a default that a refusal can
  reach: an empty answer and an unanswered question are different facts, and only one of them is about the thing
  being measured.

Two things to keep in the shape of the fix, both of which came from doing it: the message names the door's code
and the time it clears, so the next reader knows when to come back rather than that something went wrong; and the
refusals go into the JSON as their own list, so a consumer counts them without parsing prose.

Prove it on a live refusal, not a fixture. A fixture that mimics a refusal is a guess about what a refusal looks
like - and the guess is the thing that was wrong in the first place. The day this was written the door was in
pool_cooling, so the fix was proved by running it against the real 429 and reading COULD-NOT-RUN with the clear
time in the output.

## A run id in a report is read back from the API, never remembered from a command you believe you ran.

On 2026-12-22 a dispatch was reported to the parent with a run behind it. The command had been sent to the
wrong environment and failed with "curl: not installed", its output landed under a different command's
result, and the report went out saying the payload was dispatched. For a minute the run id in that report
named nothing at all. The dispatch was re-run and the real run was 50934860970 - a number read from the API
afterwards, not constructed.

This is the same family as a check that cannot fail and a refusal that becomes a zero: the report is
confident and the world is different. A reader cannot tell the difference between a run that exists and a
run someone meant to start, so the rule is mechanical - a run id appears in a report only when it came back
from a read of the runs API in the same breath as the report, and the line that says it is dispatched is
written after that read, not before.

  when a report names a run, a release, a tag or a sha, that identifier was read back from the system that
  owns it in the same breath. A command's exit code proves the command ran; it proves nothing about a
  different command that was supposed to run before it, and nothing at all if it ran in the wrong place.

## Two names for one fact is a transition, not a destination.

On 2026-12-22 the payload packer refused LUCID 1.10.112 with "version.json names no source_commit" against a
site whose version.json says `"commit": "ded66b0b..."`. Both names are honest: LUCID's page is stamped by
tools/release/lucid-stamp.mjs, which writes the fields it owns and calls the tree `commit`; the other
products' pages carry `source_commit`. The reader now takes `.source_commit // .commit` and prints which one
it used, which is the right shape for tonight and the wrong shape to keep.

A consumer that reads two names is a consumer that will one day read three, and the day it reads three it will
pick one and be wrong about the other. So the `//` chain is a transition with an owner and a deadline: one
field name across the fleet, written by whichever tool owns version.json for a product, and the fallbacks
deleted once every page carries it. Until then, a consumer that reads both must print which it read - a
fallback that cannot say which branch it took is the same silence as a check that cannot fail.

## A wrong name, an empty pool and an open breaker all read as "refused".

Measured 2026-12-22, three attempts at one measurement, three different causes, one word.

The question was whether a cheaper model holds quality. Attempt one: the door answered 429 `pool_cooling` and the
tool printed "0 same, 0 different, 0 refused". Attempt two, after the breaker cleared: 41 cells, all
`model_error`, 0 compared - the model id `@cf/meta/llama-4-scout-17b-16-instruct` does not exist and the account
answered 5007 "No such model". The live id is the `16e` variant. Attempt three, with the right name: the account
was out of its daily allocation, 4006, and the door closed again.

Three causes: a name error, an exhausted account, an open circuit breaker. Only the second is a wait. Only the
third is a wait too, and short. The first is a typo that will outlast both, and under a counter that folds them
into "refused" it is indistinguishable from either - which sends the next reader to the wrong fix, and did.

  every model id, host and identifier our tooling names is proved by one call before it is trusted, and the
  outcomes are kept apart: 5007 no-such-model is a name error in our tree, 4006 or 429 account_quota is the pool,
  pool_cooling is the breaker, and only the last two are worth coming back for. A tool that reports "refused" for
  all of them is a tool that hides a typo behind a quota story.

The same shape as the rule above it, one layer up: the counter could say how many, and not why. The why is the part
that decides what to do next, so it is the part that has to survive into the output.

## The first version of a new check will refuse honest work. That is the signal, not the noise.

Measured 2026-12-22, on the check written to stop a declaration going quietly stale.

Seventy call sites of the shared emulator action declare `logcat-declared: none` - the product saying its gate does not
read the gate window's logcat. The declaration is true until a gate starts reading the capture, and then it passes
silently. So a lint was written to compare both halves: the workflows that declare `none`, and the files that name the
capture path.

Its first rule was "the workflow names the file, or names the directory the file lives in". Against this tree it refused
FORTY-THREE declarations, every one of them honest: nearly every workflow mentions `tools/android` (publish destinations)
or `.github/workflows` (dispatch) for something else entirely, and one file in those directories happens to name the
capture. A check that fires on a directory name is a check that gets switched off inside a week, and a check that gets
switched off is worse than no check, because it teaches the next reader that red here means nothing.

The rule that survived is a file reference and nothing wider: the workflow names the capture itself, or names a file that
names it. Against the same tree that is zero refusals, and the six fixtures include the one that matters - "mentions only
the directory, and is not refused".

  when a new check refuses a pile of work that people believe is correct, the first hypothesis is the check, not the
  work. Count the refusals, read three of them, and if they are honest, narrow the rule until they pass and keep the case
  that proves the narrowing - otherwise the fix is a switch somebody flips off, and the real defect it was written for
  outlives it.

The same check was wrong a second time twenty minutes later, and the count is the point: ONE refusal, in the workflow that
runs the check. Its step explains the rule in a comment, so the comment named both the key (`logcat-declared: none`) and the
capture path, and the check read a sentence describing the rule as the rule being broken. A check that refuses itself on its
own description of itself is not a near miss, it is the same defect as the directory name with a smaller blast radius:
matching raw text is wider than the fact. The fix is the same shape - strip comments before matching, skip a declaration
line that starts with a comment marker, and hold it with a case ("a comment that explains the rule is not a declaration and
not a reference").

  two false positives in twenty minutes, forty-three refusals and then one, both from matching wider than the fact. The
  number that matters is not how many were caught but that BOTH were caught by running the check against the repository it
  was written for, before it was trusted. A text check has not been tested until it has been run on the tree and every
  refusal it produces has been read.

## A check that hashes a directory before and after must exclude what the repository has decided not to carry.

Measured 2026-12-22, on the rule that asks whether a generated tree is what its generator produces
(`tools/ci/generator-current.sh`, wrapped by `tools/ci/generated-tree-rule.sh`).

The comparison hashed the directory before running the generator and again after, and counted any difference as drift.
CORTEX's `public/i18n/*.js` are generated from the tracked `*.json` packs and gitignored
(`cortex/site-src/.gitignore:10`), so on a clean checkout the first run reported "changed it" and listed 105 i18n packs
- every one of them a file the repository has decided never to carry - and the second run in the same directory, with
those files now on disk, printed "already carries what its generator produces". The tell is exactly that pair: a first
run that refuses and a second that passes on the same commit is a verdict about the checkout, not about the tree. On a
CI runner the checkout is always fresh, so the rule was red on every run that touched the tree, and the workflow that
carries it would have been red forever and read by nobody.

The second defect was in the reporting, not the comparison. The wrapper treated any non-zero exit from the generator as
"could not run", so a generator that ran perfectly and disagreed was reported as NOT MEASURED with the generator's own
`ERR_MODULE_NOT_FOUND` line above it - sending the reader to `npm ci` when the answer was "the comparison counted files
that are never committed". And the exit code printed in that sentence was `0`, because `if ! cmd; then rc=$?` reads the
status of the negation rather than of the command: a report about the wrong object, produced by the reporting code.

  a check that hashes a directory before and after must compare what a commit would carry - the tracked files the
  generator changed, plus files it created that are not ignored - and must name ignored output as generated rather than
  count it as drift. "It ran and disagreed" and "it could not run" are two sentences and must never be one: the first
  sends a reader to the tree, the second to the machine. And a first run that refuses where the second passes is not a
  flake to retry; it is the check measuring the machine, and it will be green on the machine that has been building all
  week and red on every clean runner.

## A tool that half-completes must not exit looking finished.

On 2026-12-22 the EON safe-area page change moved `web/public`'s bytes and left its stamp describing the old ones, so
the deploy refused the tree. The stamp is derived, and the tools that derive it both work: `derive-build.mjs` reads
the host, refuses to guess one, and steps the release number when the content moved; `sync-builds.mjs` refuses when
the stamp disagrees with the bytes. The defect was that neither is called by the build that moves the bytes, so the
step existed only in someone's memory.

Fixing that exposed a second thing, and it is the one worth remembering. `derive-build.mjs` stepped 1.12.34 to
1.12.35, wrote `VERSION.json`, and then `set-version.mjs` refused - the install floor lives in another repository and
the clone had no copy. The tool exited 1, which was right, and its last line was "Nothing was published", which reads
as a clean stop. It was not one: the tree was half-stamped, and a second run finished only because the number was by
then already ahead. A reader following the message once would have concluded the work was done.

  a tool that does part of its work and then cannot finish must leave the tree exactly as it found it, and must say
  that it did - restoring the file it wrote, and naming the reason as COULD-NOT-RUN rather than as a refusal by the
  tree. "Nothing was published" is true of a half-written tree and is not the sentence a reader needs; "the tree is as
  it was" is. And where a step can be done in one run rather than two, one run is the fix: a second run that exists
  because the first stopped half way is a step a person has to remember, which is where this started.

## A comparison whose inputs are all refusals is not a comparison.

Measured 2026-12-22 on `tools/release/surface-parity.mjs`, on its first run. The script reads three things about a
product - the id its tree derives, the id its host serves, the id inside the APK on its release route - and prints
them side by side. Two products came back with all three readings COULD-NOT-RUN, and it printed `agree : all three
readings name the same build`. Three refusals had been compared with each other, found equal, and reported as the
one thing they were not: a measurement.

  a comparison whose inputs are all refusals is not a comparison, and equality of two unknowns is not agreement.

The same sentence covers the zero, the count without a reason, and this. A zero is a number only when the thing that
counts is known to have looked; a count is evidence only when it says what it counted; two unknowns are equal only
to each other. So the shape of every check here is: each input says whether it was taken, and a product is called
green only when every input was taken and they agree. Anything else is UNMEASURED and is named as such - "2 of 3
readings were taken" is not a pass, and it is the shape the fleet will be in for a while, which is exactly why it
must not be able to look like one.

## A comparison whose inputs are all refusals is not a comparison.

Measured 2026-12-22 on `tools/release/surface-parity.mjs`, on its first run. The script reads three things about a
product - the id its tree derives, the id its host serves, the id inside the APK on its release route - and prints
them side by side. Two products came back with all three readings COULD-NOT-RUN, and it printed `agree : all three
readings name the same build`. Three refusals had been compared with each other, found equal, and reported as the
one thing they were not: a measurement.

  a comparison whose inputs are all refusals is not a comparison, and equality of two unknowns is not agreement.

The same sentence covers the zero, the count without a reason, and this. A zero is a number only when the thing that
counts is known to have looked; a count is evidence only when it says what it counted; two unknowns are equal only
to each other. So the shape of every check here is: each input says whether it was taken, and a product is called
green only when every input was taken and they agree. Anything else is UNMEASURED and is named as such - "2 of 3
readings were taken" is not a pass, and it is the shape the fleet will be in for a while, which is exactly why it
must not be able to look like one.

## Before trusting a comparison, say what each side is.

Same script, same first run. It compared the APK's version number with whatever the host's marker said, so LUCID's
1.10.115 was compared with `vf3c3f40` and the difference was printed as a disagreement. The host's marker is a
release number on the products that ship one (`alhayat-room-web-1.5.63`) and a content id on the products that do
not (`vf3c3f40`); a version and a content id are not two readings of one fact, and their difference means nothing.

  if the two sides are not the same kind of thing, the comparison is a refusal, not a result.

This is the same family as the check that counted commits and printed "a deploy may be running", and as the digest
that was right at the last release: a ruler answering a slightly different question, plausibly. Name what each side
is before comparing them; where a product does not offer the kind of name the comparison needs, that is a reading
the product does not offer, not a defect it has.

## Drift is the expected consequence of a cut that only happens when a person remembers.

Measured 2026-12-22 across the fleet: LUCID's package carried `v1b1e885` while its site served `vf3c3f40`, PRISM's
`vc7d738d` against `v76e9376`, IDENT's `veac6a49` against `vbb69319`, EON's `1.12.34+948361e8` against `6eca25e7`.
Four products where the thing on the phone is not the thing on the web, and none of them was a mistake anybody made:
a cut that waits for a person drifts by exactly as much as the time since the last person.

  every one of these - the version spread, the stale APK, the digest that was right at the last release - is the
  same defect: a rule that was enforced by memory.

The remedy is never a reminder. It is a mechanism: the payload deploy dispatches the cut, the cut carries the
payload it was built from, and a check reads all three afterwards and says which disagree.

## A product missing from the matrix is not a product without drift, it is a product nobody looked at.

PRISM and IDENT were absent from `web-drift.yml`'s matrix until 2026-12-22. Their packages had drifted and no run
had ever measured them, and the absence read as quiet rather than as blindness - the verdict line said "4 clean, 2
drifted, 6 not measured, of 12 rows", and nothing in it pointed at the two products that had no row at all. A
matrix is a list of what is watched; what is not on it is not covered, and coverage that is never counted is
indistinguishable from coverage that is passing.

## Every workflow that has a gate must watch the inputs the gate reads.

CORTEX's site deploy refuses when `cortex/desk-src/app` is out of step with `cortex/site-src/public`, and
`cortex/desk-src/app/**` was not in that workflow's push paths. Measured 2026-12-22: two deploys failed on the
gate, the site served `v3f52d30` while its tree derived `v20819c7` for over eight hours, and the commit that put the
two back in step triggered nothing at all. The fix waited for a person to dispatch, which is the same defect as the
gate itself.

  a gate whose input is not watched by its own workflow turns a five-minute fix into a remembered step.

## A pattern that cannot match the value is indistinguishable from a value that is not there.

Measured 2026-12-22, twice in one night and from opposite directions.

`web-drift.yml` read the page inside each APK for its build id with `<meta name="build" content="[0-9]+">`. CORTEX
ships `<meta name="build" content="v3f52d30">`. Run against the same file the old pattern returns nothing and the
widened one returns the id, so the leg reported "NO PACKAGED BUILD NUMBER in CORTEX-Android-5.162.21-release.apk -
recorded as NOT MEASURED, not as a pass" on every run, and CORTEX's drift was therefore never dispatched. The product
was naming its own build the whole time.

`tools/release/cut-repackage.mjs` read one page of a hundred releases and asked whether PRISM's Android family
existed. It did not appear there, because PRISM's newest Android release is older than a hundred releases. The
script answered "the family is empty" for a product that has a family. It now pages, and stops after five.

  a reader that cannot reach the value reports the same thing as a reader that reached it and found nothing.

That is why every check here states what it read, where it read it, and how far it looked - and why "not found" is
only allowed to mean not found when the reach is proven. The same sentence covers a glob that misses a tree, a
pattern that cannot match an id shape, a page of a list taken for the list, and a matrix row that was never added.

## Where a package names its build.

Written down because two readers disagreed about it and the disagreement cost three hours of a product's drift.

The build id is in the page the package carries: `assets/index.html` for CORTEX, LUCID, PRISM, IDENT, EON and
DATUM-TV, `assets/app.html` for AL-HAYAT ROOM, as `<meta name="build" content="...">`. The value is either digits or
a `v`-prefixed hex id, and both shapes are legal. Where a product also ships `assets/*/version.json`, that file
carries the same id in its `build` field, and it is a convenience rather than the source: not every package ships
one. A reader that needs the packaged build reads the page, accepts both id shapes, and falls back to version.json
only when the page is absent. A reader that reads version.json first will call a package unmeasurable the first time
a product stops shipping it.

## A step whose name is broader than its work is a step someone will trust for the wrong thing.

`sync-builds.mjs` regenerates the derived copies of a build - the pages, the service worker, the version documents -
and it does not write the copies of the *release number*: `version.js`, `health.js`, the app's `RELEASE` literal, the
two `package.json` files, the gradle `versionName`. Those belong to `set-version.mjs`, which is a different step with a
different precondition (the install floor, which lives in another repository).

On 2026-12-22 a release number moved to 1.12.35 and every one of those six copies stayed at 1.12.34, because
`derive-build` stepped the number, `set-version` refused for want of the floor, and the job was finished with
`sync-builds` - whose name says it synced the builds. EON's own `version-single-source` job caught it on main.

  a step whose name is broader than what it does will be trusted for the part it does not do. Either it syncs every
  copy of the version or its name says which copies it syncs. The same shape as a gate whose paths omit its subject:
  the name is the contract, and a reader who trusts the name learns the defect only from a red downstream.

## A site deploy is not a device update.

On 2026-12-22 EON's site began serving build 6eca25e7 (release 1.12.35) while the download feed still named
`eon-desktop-v1.12.34` for windows, linux, linux-deb and mac. Both were right. The page had moved and no release had
been cut, so the feed was describing the last release exactly as it should.

  a feed that names the previous release while the site serves the new build is not stale, and "fixing" it writes a
  row for a release that does not exist. What reaches a phone or a desktop is a release; what reaches a browser is a
  deploy. Say which one moved before calling anything behind.

## A test whose instrument does not do what the real one does proves the test, not the rule.

Measured 2026-12-22, in `draft-janitor.sh`'s self-test, on a branch added the same night. The janitor read a run's
conclusion with `gh api ... --jq '.conclusion // ""'`. Its self-test runs a stub `gh`, and the stub cannot honour
`--jq`, so the branch that was supposed to say "the sign-in gate is green and nothing is going to publish it" printed
"every sign-in gate run for this tag concluded without success" - for a green run. The test for the rule reproduced
the exact bug the rule exists to catch, and reported PASS for the neighbouring case.

  a test whose instrument does not do what the real one does proves the test, not the rule.
  a stub must differ from the real tool in exactly one way: the one it is simulating.

The fix is not in the fixture, it is in the subject: both conclusion reads now pipe `gh` into `jq` rather than asking
`gh` to run `jq`, so the stub and the real tool execute the same program. That is the general form of the repair -
move the work out of the tool that is stubbed, or teach the stub the flag. What must not happen is a fixture that
passes because its instrument is weaker than the real one.

This is the tenth instance tonight of a check answering a slightly different question from the one it prints, and the
only one that undermines the others: every guard with a planted case is worth nothing if its case runs through a stub
that cannot express what the real tool does. OPEN, for a deliberate pass rather than a sweep at 4am: every other
fixture written this night that shells out to a stubbed tool, checked for a flag the stub silently ignores.

## When a step can fail for reasons that call for different actions, the message must say which reason.

Measured 2026-12-22, in the wrapper written the same night to stop a generated tree going unjudged
(`tools/ci/generated-tree-rule.sh`).

Every non-zero exit from the generator was reported as one thing: "could not start ... install what it needs". A dirty
tree then came out as a missing dependency. CORTEX's build refuses a dirty tree on purpose - an id stamped over
uncommitted bytes names bytes no commit describes, and it says so: "this tree is not its commit (52ad28dc2), so it
cannot carry that commit's id: package.json". The wrapper turned that into advice to run `npm ci`, and the reader would
have installed a dependency that was already there while the real instruction was "commit the tree the generator
produces". Two refusals, opposite actions, one sentence.

The fix is a split by cause, and it is only worth anything if both branches are proved: the dirty tree with its
dependencies present, and the same tree with none. A message tested on one branch is a message that is wrong on the
other, and the branch nobody tests is the one that will be read at 2am.

  a failure that calls for different actions must not be reported as one failure. Say which reason, quote the tool's
  own last line, and keep "it ran and refused" apart from "it could not start" - the first sends a reader to the tree,
  the second to the machine. "It failed" is not a message; the exit code and the tool's own words are.

## A refusal that says what not to do is worth as much as one that says what to do, and it is rarer.

Two messages from 2026-12-22, both worth keeping word for word.

The payload guard, refusing PRISM's pack: "the payload moved and the version did not: version 1.0.153 carries payload
6da1f01d..., and the release before it at version 1.0.153 carried adaac9d8... (web build vc7d738d -> v76e9376). An
installed phone compares versions, so this payload would never reach it. Bump the version, or publish the payload
under the version it belongs to." It names the consequence - a payload nobody would ever receive - and not only the
rule that was broken. A reader who knows the consequence can tell whether the rule applies to them.

PRISM's deploy, refusing its own release half: "FAIL: the deploy published v76e9376 but the release-and-route proof
behind it did not pass ... if the release is missing, rerun prism-web-release.yml for v76e9376; if the route serves a
different tag or version, the route check is what to read. That is not a failed deploy - do not redeploy to fix it."
The last sentence is the one to copy. The site is live and correct; a person reading "FAIL" will redeploy, and
redeploying is the one action that cannot help. A refusal that names the wrong repair is a refusal that causes the
damage it exists to prevent.

  a refusal that names the consequence, the repair, and the repair that must not be attempted is worth more than one
  that names only the rule.

## A check with no way to fail is not a check, and the tree does not say which ones have one

The strongest proof a measurement works is that it fails when the rule it measures is removed. Four checks in this
tree can do that today - ident-button-depth, lift-alhayath-shell, lift-forge and lift-prism, all through the shared
lift-press harness, where `--plant-failure` strips the rule and the run must then report its measurements failing
("7 of 12 measurements failed without the rule").

  a measurement that cannot be shown to fail is a tautology with a green light.

What the tree holds, counted 2026-12-22: 59 files matching *.test.mjs, *.test.sh or *.test.js, of which 4 have a
plant mode. The other 55 are NOT thereby tautologies - a fixture can prove it can fail by running against the code
before the change, or by carrying a negative case as a different input rather than a removed rule, which is what
the rule fixtures do. But nothing in the tree records which of the two a given suite is, so the honest state is:

  four checks are proved to fail, fifty-five are open, and none of the fifty-five is thereby accused.

Two things follow. A suite added with a plant mode says so in its own header, so the count can grow. And a report
that says "N checks cannot be shown to fail" must not be written from this count: the count says only which ones
have a mode, and the distinction between "has no mode" and "cannot fail" is the whole point.

## A dispatch proved by an accepted request, and a claim read as if it were a row

Two defects found the same morning on the feed path, both of the same family: a value that answers one question
being read as the answer to another.

**The dispatch.** `gh workflow run` exits 0 when GitHub accepts the request. It names no run. A run it creates can
then be dropped in the pending slot before it ever executes - the concurrency key that queues rather than supersedes
still lets a burst cancel arrivals in the pending slot, which is the starvation its own comment describes. Measured
2026-12-22: a dispatch of downloads-page.yml at 05:05:03Z on cd20b9e produced run 3169, cancelled before it ran,
while the step that dispatched it printed "dispatched the feed regeneration". True about the request, false about the
effect, in one sentence.

  a dispatch counts when a run exists for it and has not been cancelled before it started; an accepted request is not
  a run, and the step that cannot name the run says so and tries once more.

**The claim.** The feed document carries `freshness.measured`, the newest release the generator saw across every
product, and `products.<product>.platforms.<os>.tag`, the row a person's download link is built from. Reading the
claim as the row's state passes a stale row whenever some other lane published later: a cortex release a minute
after prism's would make prism's stale row look fresh.

  provenance answers "what did the generator see", the row answers "what will this person download", and a check
  about the row must read the row.

The first version of `tools/release/feed-row-names.mjs` read the claim. Its own self-test failed it on the
cross-product case before the file was committed - the checker's first run was the test of the checker, which is the
only reason this is a lesson rather than an incident.

## A gate that loads nothing measures a page nobody styled

2026-12-22. `tools/android/inset-zero-proof.mjs` exists to answer one question as layout rather than as source
text: with the WebView reporting no inset, does the top row still start below the status bar? It runs the real
page in headless Chrome, pushes a known number the way the shell does, and reads the computed box.

Three ways the harness loaded a page with none of its styles, each of which would have made the gate report a
number about a page it never styled:

  a root-absolute link - `href="/app.css"` - resolves to the filesystem root under `file://`, so it fetches
    nothing and every rule it carries is missing;
  a cache-busting query - `app.css?v=5262-6b3ccec6` - is not fetched from `file://` at all;
  a Content-Security-Policy is enforced against `file://` as an opaque origin, so `style-src 'self'` refuses
    every stylesheet the page links.

The tell was in the measurement, not in the code: a variable the stylesheet defines (`--gold`) read back empty
as well as the variable under test. A gate whose subject is styling must first prove the styling arrived - read
one value the stylesheet is known to define and refuse the run if it is absent. Otherwise the page measures as
unpadded, the gate prints a number, and the number is about an unstyled document.

Two more from the same file, both about measuring the wrong element rather than the wrong stylesheet:

  the element has to be one that carries the rule in the state the page STARTS in. CORTEX's `#screen` rule is
    scoped to `body[data-ui="phone"]`, and the page boots with `data-ui` unset - the one moment the defect can
    hurt - so measuring `#screen` reports zero for a page whose other rule is correct.
  the winning declaration is what to fix. CORTEX's `app.css:1390` set `padding-top: var(--sat)`, and
    `cortex-mix.css:46` - same specificity, later, and `!important` on `padding:0 18px` - reset it. The number
    arrived at `--native-sat` and `--sat` and stopped there. Compute the cascade, name the winner, fix the
    winner; a fourth rule added to a fight between three makes the result depend on source order.

## A look change carries its names in the commit that changes the path

2026-12-22. The install page's cards drew empty boxes where their product marks belong, and the fix changed
install/app.js and five icon files. The look guard refused the deploy - "6 of 230 covered path(s) differ and
are not named for this deploy" - and it was right, but not for the reason it first looked like.

`tools/look-digest-guard.mjs` counts a Look-Change line only when the commit carrying it ALSO changes that
path, and it asks which commit is the NEWEST one that changed the path. So:

  a change and its names belong in ONE commit. Pushing the change and naming it in a follow-up covers nothing;
  an empty commit that carries the trailers covers nothing at all, because it changes no path;
  and a later commit cannot name a path it does not touch - which is the rule working, since the reason is
    meant to travel with the change it justifies.

The wrong repair is the one that was tried first: re-encoding the five images with a metadata chunk so their
path became the newest commit, and then naming them there. It satisfies the digest and satisfies nothing else -
the bytes changed for a reason that has nothing to do with the page, and the next reader sees five re-encoded
assets and no reason for them. A digest is not the thing being protected; the history a person reads is.

What to do instead, in this order: put the change and its Look-Change lines in the same commit before the
first push; if it has already been pushed, make a new commit that really changes those paths for a real
reason and carries their names. Never touch an asset to satisfy a digest.

## A patch built with `git diff` silently omits every new file

2026-12-22. Three rounds of the same patch went out with the CORTEX desk work, and the second round added a new
tool, `tools/release/desk-expect.mjs`. The patch reported eleven files and applied clean, and the tool was not
in it: `git diff` shows changes to TRACKED files only, and a file that has never been added is not tracked, so
it is invisible to the diff and absent from the patch. Everything the patch did touch was right, which is
exactly why nothing looked wrong - the new file simply was not there.

Two things made it visible. The file count was read off the patch rather than off the working tree, and the
tools the patch adds were run from the patched copy. Neither is a habit yet.

What to do, in this order: run `git add -N <new file>` (intent-to-add) before `git diff`, so a new file appears
as a diff that creates it; then count `^diff --git` in the patch and compare it with `git status --short`; then
apply the patch to a clean checkout of the target branch and run whatever it added. A patch that has never been
applied to a clean tree has not been tested, however clean its `--check` looked.

## A publish never cancels, and the key under the paragraph must say so.

The rule, in the words every publishing and release-cutting workflow now carries:

> A publish never cancels, because a cancelled publish leaves the previous bytes live while every
> check downstream reads the new tree. A release cut is never superseded, and one version has one
> owner: a second dispatch queues behind the first instead of replacing it.

Two measurements produced it.

2026-12-14: a queued release run was cancelled two seconds after the next dispatch arrived. Its mac
leg never existed, so the release sat waiting on an asset nobody had built, and nothing was red - a
cancelled run is not a failed run. A group keyed on the ref cannot express "wait, never cancel" on
its own; the key has to say it too.

2026-12-17: two dispatches for Al-Hayat Room 1.5.25 each built every leg and published their assets,
and the second died at the tag guard with "alhayat-room-desktop-v1.5.25 already names 6017f39968d1...,
and this job built 205219e1cb47...". The guard refusing to move was right and should never have been
reached. That is why the rule is two sentences and not one: never cancel, and one owner per version.
Serialising gives both - the second dispatch waits and then finds the version already named.

2026-12-22: cortex-web-deploy carried a paragraph explaining that this run must never be cancelled,
and then set `cancel-in-progress: true`. It cancelled a real deploy of the regenerated manifest
(run 51035784493) when the next push arrived. The paragraph had been pasted into nine other
workflows with the same key.

  a comment that states a rule the code next to it does not implement is worse than no comment: a
  reader trusts it, so the contradiction is a trap wearing a guarantee's clothes. The check is
  `tools/ci/lint-concurrency-claim.py`, and it matches phrases about cancelling rather than the bare
  word "never" - a detector that flags every honest sentence about a rule is ignored within a week,
  and then the two real findings go with it.

A check may still cancel itself: a run that has been overtaken is measuring a tree nobody will ship,
and seventeen hygiene runs queued in seventy minutes measured the same tree seventeen times. The
distinction is not "check or publish" in the abstract, it is whether a cancelled run can leave a
surface or a version in a state someone else will read.

## A guard must know whether a file is written by the build or carried by the repository.

The two absences mean opposite things. A missing file that the build writes means nothing was built. A
missing file the repository carries means something was lost. Reporting the first as the second sends a
reader to inspect a file that never existed, and reporting the second as the first lets a lost file sit
there looking like a build that has not run yet.

  before deciding what an absence means, say which kind of file it is. The guard in
  cortex/site-src/tools/guard-build-stamp.mjs asks it in its own header, and the same question belongs
  in every guard that reads a path: is this path produced here, or does the repository carry it?

This is the shape of most of the reds read on 2026-12-22, in different clothes: a manifest compared
against files beside it rather than against what the build emits; a namespace gate that reported "not
measured" for a product whose loader it could not see; a tag read that said "not on the remote" for a
remote it never asked; a deploy that failed on a tool refusing to start while every gate above it was
green. Each one was a fact about the instrument reported as a fact about the world.

## The live worker's vars are the truth, and `--keep-vars` makes the config file a liar.

`wrangler deploy --keep-vars` keeps every var that is no longer in the config. Measured 2026-12-22 on
Al-Hayat's rooms worker: a var deleted from `wrangler.jsonc` stayed live on the worker, and a route the
config said was off was still open. Deleting the line closed nothing, and nothing in the repository
could have said so - the repository is the side that drifted.

  an artefact and an intent that are compared by nobody will disagree, and this one is worse than the
  others because the drift is invisible from the tree: you have to ask the live worker. Declaring the
  var with an explicit off value ("AH_MAKTAB": "0") works, because a declared var is applied while
  keep-vars will not delete one - but that is a workaround, not the check.

tools/release/worker-vars-drift.py is the check: it reads the declared vars and bindings from the config,
reads the worker's own settings from the Cloudflare API, and names the difference in both directions - a
var live and not declared (survived its own removal, or set by hand) and a var declared and not live
(what runs now is not what the tree says). Either side unreadable is COULD-NOT-RUN naming which; it never
reports "no difference" from a side it did not read.

## Nothing waits without a ceiling. Either wait bounded and fail loudly, or build and check afterwards.

Two releases deadlocked on 2026-12-22 because each was waiting for the other: the web deploy refused to
upload while an Android cut was in flight, and every deploy triggers the cut of the version it just
served, so each release waited about ten minutes for a build it did not depend on. The rule was made to
stop a cut building from a tree that moved under it, and it was applied to the object that cannot move:
a Worker deploy ships a fixed payload from its own commit and reads nothing from a cut.

The direction that does protect something is the other one - a package wraps a page, so the page has to be
live before the wrapper is built - and it has to be bounded:

  the Al-Hayat Android cut waits for /version.json to name the version it is about to wrap, for ten
  minutes, and then fails saying what the site actually answered. The desktop cut does not wait at all:
  it builds and then checks that the page inside the package is the version being served.

Both are correct, and they are correct for different reasons: waiting is right when the tool cannot verify
afterwards, failing fast is right when it can. An open wait is neither - it is the shape in which two
things stop each other for ever and neither of them says why.

## A step that reports after its verdict can still fail the run, and the annotation will read like a refusal.

Measured 2026-12-22 on the download page, twice (runs 51042745173 and 51044589831). Every gate in the step
printed PASS, including "held /dl paths: 6 answered by a static rule onto a release asset, none of them by
the Worker", and then the step died on `line 103: dl: unbound variable` - a name that was never assigned,
sitting inside a sentence that reported on `/dl/ferry/windows`. Under `set -u` the report itself is a
command, so the last line of a green step killed it, and the annotation carried only "Process completed
with exit code 1".

Two things follow, and they are different lessons:

  - the verdict is not the end of the step. Everything after it runs too, and it is judged the same way,
    so a report either measures what it prints or prints that it could not;
  - an exit code with no sentence reads as a check refusing. When the only thing wrong was a report, that
    is the wrong lesson for everyone who reads the red - they go looking for the gate that said no, and
    every gate said yes.

## A placeholder cannot fake its size

2026-12-22. 148 asset paths across four faces of the ORION tree were replaced by 338-byte placeholders in
one bulk commit. Every check we had passed: the names were right, the files were present, the deploy
shipped them, and the counts balanced. The site then answered 200 with a grey glyph at 146 of those paths
and a re-vendor was about to copy them into the image - the only thing that stopped it was noticing that a
file had gone from 826,625 bytes to 338.

The lesson is not "check sizes". It is that a count of files, a list of names and a green deploy are all
statements about the shape of a tree, and none of them is a statement about what is in it. The instrument
that sees it is the file's own history: `tools/check-asset-shrink.mjs` names every file now under 2 KB
whose own history holds a blob over 20 KB, one by one, with both numbers.

Two things this cost, worth writing down so they are not paid twice:

  a shallow clone makes the check pass by construction - every file's "was" is its "now". The guard now
  refuses to measure a shallow clone rather than reporting it clean, and the first three repositories it
  was pointed at had to be cloned again with --filter=blob:none.

  a declaration is not a silence. tools/asset-shrink-declared.json exempts a shrink only with a reason, and
  a declaration that matches nothing is reported as STALE - an exemption nobody is looking at is how a real
  placeholder gets a permanent pass.

## The result check sees the tree; the change check sees the act

2026-12-22. `tools/check-asset-shrink.mjs` finds a placeholder after it exists. The commit that created 146 of
them - 9c83cc808..fff149cb5 on orion-web, "windows and mac windows read caption, menu row, then the app's
rows" - changed 168 assets and lost 14,008,044 bytes of artwork across four faces (android 32, linux 40, mac
36, win 38). Nothing in the fleet looked at a change as a change, so it went in.

`tools/check-asset-collapse.mjs --base <sha> --head <sha>` reads a range and names every asset it touched,
before -> after, and fails when three or more collapsed in one commit. Run against that commit it says:

  9c83cc808..fff149cb5: 168 asset(s) changed, 146 collapsed, 14008044 bytes of artwork lost

Two limits, said here so nobody trusts it for more than it does. A real redraw can be small - the FORGE
launcher went from 21,801 bytes to a flat 1,878-byte mark and that was correct - so the threshold is a
count, not a size, and a single deliberate replacement passes with its sizes printed. And a partial clone
has the history without the bytes: every size reads missing, so both guards now refuse to measure one
rather than reporting it clean. The orion-web clone that first read "1,545 assets clean" was a
--filter=blob:none clone of a tree with 154 placeholders in it.

A bounded wait is the same shape as a check that cannot look. When a workflow waits for something, compare
the ceiling against the job's own timeout: a finalize wait whose ceiling equals the job timeout can never
report, because the job is killed at the moment the wait would have spoken. That is the second one of those
found in a day (desktop-release.yml, rooms lane).

## The instrument lied about its own reach and reported a clean tree

2026-12-22, four faults found in one afternoon by running a new guard instead of reading it. They are one
class, and the class is not about assets:

  a shallow clone passes by construction - every file's "was" is its "now", so the check cannot fail;
  a partial clone has the history without the bytes, so every size reads "missing" and 154 placeholders
  came back as 1,545 assets clean;
  git log --raw needs the blobs to decide what changed, and a blobless clone answers with FEWER LINES
  rather than an error, so a file with 58,357 bytes in its history was invisible;
  a declaration that does not name its tree silences the same relative path in another product's tree.

None of the four raised anything. Each one returned the most reassuring possible answer, and the answer was
about the instrument rather than about the tree.

So this is a standing requirement, not a lesson about one guard: **a check proves it could read what it
measures before it reports anything.** The shape is the one already used for feeds and for runs - if the
history is unreadable, the pack will not parse, the picker index is missing, the answer is COULD-NOT-RUN
naming the instrument, and never a pass. Both asset guards now do this: they refuse to measure a shallow
clone, and they refuse to measure one whose historical blobs they cannot read.

The same rule applied to a different instrument, the same day: a re-vendor run exited 1 with nothing
printed after its last line, and the reason was invisible until the script printed its own exit code. An
instrument that cannot say what it found has not found nothing.

## A refusal names a cause it measured, or it says only what it saw

2026-12-22. The re-vendor refused a build with "families: 26 of 798 icon files the picker can ask for are
not in the image (assets/1/sec-l.svg, ...); a user who picks that family sees blank tiles". The count was
measured. The cause was invented: the module says a family with no mark for an app falls back to the default
pack, so the tile is drawn. And the gap itself was our reading - the picker's numbered rows declare no ids,
and the fetch read "declares none" as "carries the global list", so it demanded 26 files those packs were
never supposed to have.

Two people then spent a while looking at artwork for a defect that was in the reader. A wrong reason on a
real failure is more expensive than the failure: it aims the next hour at the wrong object and it survives
in the log as if it were evidence.

The rule: a refusal prints the numbers it measured and, where it has not measured a cause, says only what it
saw. "26 files are named here and 26 are absent" is a finding. "So a user sees blank tiles" is a claim about
the runtime, and unless the runtime was read, it does not go in the message.

## Known, open: the numbered icon packs have no mark for every app the shell carries

The thirteen numbered families (1, 2, 3, 4, 4b, 5-10, w6, w18) carry their own set of twenty-eight ids and
have no mark for 'sec', which is an app id this build has a window for. The four face packs do carry one
(face-mac 343 bytes, face-android 362, face-linux 278, face-win 278), and no commit in orion-web or in the
vendored tree has ever held assets/1/sec-l.svg; the live site answers 404 for it.

This is not a hole to fill with an invented mark. It belongs to the icon-set work: thirteen packs, each in
its own hand, need a mark for every app id the shell carries. Until then the fetch prints it as a FINDING
naming the packs and the ids, and the finding line is the evidence that the set is still short.

## The instrument had become the thing it was measuring

2026-12-22, an hour after the guard was written. The fetch demanded 26 icon files the numbered packs had
never had and refused the build over them. The first fix measured each pack against the ids its own
directory held - which stopped the refusal and would have stopped the fetch too: what a pack lacks is
exactly what that measurement refuses to ask for, so the four face packs that do carry a mark for 'sec',
and whose file the site serves, would have been left without it. The run's own FINDING named those four as
the packs that lack it. The instrument had become the thing it was measuring.

The rule: a check may use what it finds to decide what is absent, but the work it drives must still ask for
everything the product can ask for. Absence is reported, never inferred into the request.

## A gate prints the revision it measured; a verdict that does not name its revision is not a verdict

2026-12-22, four instances in one day, and they are one family. Each answered a question about itself
rather than about the thing it is named for, and each returned the most reassuring answer available:

  the placeholder guard passed on a shallow clone - every file's "was" was its "now";
  a stub answered for the module in a deploy-lineage test, so the vocabulary defect it was meant to catch
  came back clean;
  a self-test agreed with the code it was testing instead of with the contract, which is how `lineage()`
  returning 'no' while `order()` reads 'backwards' survived its own fixtures;
  the ISO language gate passed over the shell from before the change it was meant to judge - "PASS: every
  drawn key is in every pack, or on the frozen list", over 852 drawn keys, while the live shell asks for
  874 and 22 of them are missing from every pack.

None of the four printed which revision it measured. The only way to catch the fourth was to compare the
run's head against the re-vendor commit by hand, which is not a thing a reader of a verdict should have to do.

The rule: a gate prints the revision it measured, and a verdict that does not name its revision is not a
verdict. A green that names its revision is caught by anyone reading it; a red that names its revision cannot
be blamed on the wrong tree. Measured on the re-vendored shell (874 drawn keys), the same gate says:

  reference: 874 drawn keys of the 1168 lang/en.json holds
  FAIL: 2112 drawn key(s) are not in their pack
  tr  22 new missing key(s): a_sec, ab_boot_none, ab_disk_note, ab_measuring, qs_batpct, qs_game, sec_boot,
      sec_clean, sec_found, sec_fw, sec_host_none, sec_no_firmware ...

## A test whose expected output is two mutually exclusive strings can never pass.

Measured 2026-12-22 on `tools/release/refuse-backwards-deploy.selftest.sh`, on commit 816ecc281. The fixture
looped over a list of strings and demanded every one of them in the harness's output:

  for want in 'SELF-TEST PASSED: 7 case(s)' 'SELF-TEST PASSED: 6 case(s)' 'a short sha resolves...'; do
    grep -qF "$want" || fail

The guard prints one count line. So the fixture required the guard to print both "7 case(s)" and "6 case(s)",
which cannot both be true, and it went red on a guard that was passing the moment a seventh case was added -
the red was in the expectation, and it would have said "the guard did not print: SELF-TEST PASSED: 6 case(s)"
about a guard that printed the true number.

Two rules come out of it:

  - a count assertion asserts that a count is PRESENT, not that a particular total is present. A total written
    into a test is a fact that has to be kept in step by hand, and the first person to add a case is punished
    for it;
  - when a test accepts more than one shape of answer, it accepts any one of them. A list that means "any of
    these" and a list that means "all of these" look identical in a shell loop, and this one was read the wrong
    way round.

## A release list is a page, not a family

Measured twice in one hour on 2026-12-22, both times by the same lane and both times about Al-Hayat.

The phone: a `GET /releases?per_page=100` slice was filtered for `alhayat-android` and its first four rows were
all drafts, so the lane reported that the family had never published. `alhayat-android-v2.7.14` had been public
since 2026-12-18; it is older than those drafts, so it sat past the page the lane had read.

The desktop: the same slice showed `alhayat-desktop-v2.6.23` as the newest tag, so 2.6.24 was taken to be the
next number and a cut was dispatched under it. `alhayat-desktop-v2.6.24` was already public, published
2026-12-18T19:07:29Z, and the run died at finalize with "alhayat-desktop-v2.6.24 already names 2022d1ac..., and
this job built c5eb060...".

The rule, with the command, because a resolution is not a check:

    # before saying a version is next, or that a family never published
    gh api "repos/$REPO/releases/tags/$TAG" --jq '{tag:.tag_name,draft,published_at}' \
      || echo "the tag does not exist - this is the next number"

    # and to see a family rather than a page, ask for the tag, not the list:
    gh api "repos/$REPO/git/refs/tags" --paginate --jq '.[].ref' | grep -F "$FAMILY-v"

A 404 from the tag endpoint is a fact; the absence of a row from one page of a list is not. Ordering is by
created_at, so a published release from an earlier day is always behind the newer drafts and will never appear
on the page a reader looks at first.

## A shallow clone answers blame about a window it never read (2026-12-22)

Asking "which commit added these lines" on a shallow clone gets a confident answer, and it is wrong in the
most believable possible way: every line older than the clone's boundary is attributed to the boundary
commit itself, so a long history reads as one enormous commit. Measured on aethon-desktop: the clone held
349 commits, and blame put 492 of 499 lines across 93 of 97 files on `38247c437`, the oldest commit present -
which reads exactly like "one commit tonight broke ninety-three files". Unshallowed to 13397 commits, the
same question gave 240 commits, the largest carrying 13 lines, 141 of them carrying one line each.

The numbers to remember: 349 commits shallow, 13397 unshallowed. Check `git rev-parse --is-shallow-repository`
before any blame-based count, and if it says true, `git fetch --unshallow` first. `git blame` prefixes a
boundary commit with `^`; that caret is the instrument saying it does not know, and a count built on those
lines is a count of the clone, not of the tree.

This is the same family as the two that came before it tonight: a checker that reported a tree it had not
read, and a step that exited without saying what it ran. An instrument that answers confidently about a
window it did not read is indistinguishable from a finding until somebody asks it what it looked at.

## Before adding a workflow, list the workflows and read the ones whose names mention the product (2026-12-23)

A file that already exists is the cheapest thing to find and the most expensive thing to overwrite. On
2026-12-23 the nur-web publisher was reported missing because `nur-web/.github/workflows` is a 404 - and a
working 140-line publisher already sat in aethon-desktop at `.github/workflows/nur-web-deploy.yml`, added in
cc85863ab, green at 19:45:24Z that evening. A new file was written at that same path, the working one went
with it, and the replacement failed on its first run. It was restored in bd19e81e9, but the run it cost and
the deploy it put at risk were both avoidable by `ls .github/workflows | grep -i <product>` and reading what
came back.

"Where would this live?" is a search, not a decision. The absence of a thing in the repository that owns the
*product* says nothing about the repository that owns the *deploy* - and a deploy workflow belongs where the
credential is, which is not always where the code is.

## A red that repeats identically for days is a broken instrument until proven otherwise (2026-12-23)

A red is evidence that somebody looked and the thing was wrong. A red that says the same sentence every run,
while the thing it describes demonstrably works, is evidence that the instrument cannot see - and it will sit
there for days because everybody reads it as a known problem rather than as a question.

Measured on 2026-12-22/23, three shapes of the same mistake:

- **The success ending was the only one that did not exit by name.** windows-self-update-proof.yml's last step
  printed "PASS: a person pressed Update now on a one-click install and the app came back on 1.0.57" and then
  GitHub reported "Process completed with exit code 1", because a pwsh step that falls off the end exits with
  $LASTEXITCODE. Every failure path in that step exited by name; the pass path did not. Run 51183985244.
- **A probe that could not see a dialog the next step pressed.** The accessibility row printed "COULD-NOT-RUN:
  no update dialog appeared within 150s, so nothing was read" and six seconds later the press step pressed
  Update now in that same dialog and the update completed. The row was not unmeasurable; the instrument was
  blind. Labelling it unmeasurable is how it stays blind.
- **A could-not-measure read as a disagreement.** datumhq's tools/deploy.sh ran verify-clients, which exits 2
  when it cannot read the live oauth_clients registry, and treated every non-zero exit as "the provider and
  apps.js disagree". The site did not ship; nothing had been compared. Runs 51178912751 and 51180140740.

The rule that follows, and it is the fleet's, not one lane's:

- **Exit 3 stays red on the job.** An unmeasured thing must be impossible to ignore; a green run that quietly
  did not check something is how a fleet rots. What changes is the words: the step's name and its annotation
  must say COULD NOT MEASURE and name what was not measured. Red for visibility, could-not-measure for
  diagnosis - both, never one.
- **Inside a gate that is not the verdict, a could-not-measure warns and lets the work continue.** The deploy
  is not what verify-clients was measuring, so the deploy proceeds and prints the unknown by name.
- **An instrument that cannot measure a thing that demonstrably exists gets repaired, not relabelled.**

## A screen test that cannot find the element it is testing for is not a passing test (2026-12-23)

Three times in one night, one instrument, three disguises. A run measured `.subj` while the rows on the screen
were `.srow`, so every count was zero and the zero went out as a finding. A render directory held a page with
no build stamp, the stamp compared as `0.0.0`, lost against `1.5.133`, and printed an "update ready" notice
over 1.5.136 code. A run throttled the connection to make the course slow, which made `app.js` slow too: an
empty document, zero blocks, nothing to measure, one line away from being reported as "the state does not
render".

The fix is not care, it is refusal. The harness at `tools/harness/` voids a run rather than reporting a screen
it cannot vouch for: the render page's stamp must agree with `version.json`, the bytes served must equal the
files on disk, and the selector named by `HEXPECT` must be on the screen - otherwise `harness: VOID` and exit
2. It also serves one chosen file with a chosen body and delay, so a slow, empty or broken course is a state
to prove rather than a condition to catch.

Use that harness rather than a second one. The README there carries the env, the two recipes proved on
1.5.138, and the two things it still cannot do. When a state turns out to be unreachable - as the room's own
slow block was, because a cold landing on a course route is taken over by the door at 700 ms - delete the
block; `ABSENT` from the harness is the instrument doing its job, and an unproved block shipped anyway is the
defect this rule exists to stop.

## A guard whose failure mode is an early exit must be called in a form that cannot abort the step (2026-12-23)

`tools/release/compare-mirror.sh` exits 3 for COULD-NOT-MEASURE - the mirror host answered 429 quota, so the
comparison says nothing and is not drift. The step in `downloads-page.yml` that calls it has a case for 3 that
turns it into a warning, written on 2026-12-22 after run 51128131409 for exactly this reason. It still failed
every generation from 21:05Z that evening, because the call above it read `bash tools/release/compare-mirror.sh;
rc=$?` and the step's shell runs with `-e`: the script's 3 ended the step at that line, and the case written to
honour it never ran. The fix that made the script honest was defeated one line above the case that honours it,
and the visible result was a red generator with the feed still advancing - the deploy lands before this check,
so the cost was every readback step after it, skipped each time.

`rc=0; bash ... || rc=$?` keeps the status without tripping `-e`. The general rule: when a command's exit code is
a value to be classified rather than a verdict, never let the shell decide what it means. Read it in a form the
shell cannot abort on, then classify it, and print the class. A gate that can only say "failed" about a command
that was trying to say "unmeasured" is a gate that reports the wrong thing in a tidy way.

## A handle is only valid for the document that issued it - re-read before every query (2026-12-23)

A DOM node id, a window handle, a row id: the identifier is a promise from the thing that issued it, and it
expires when that thing goes away. Holding one across a page navigation asks a document that no longer exists
and answers "no such element" for ever - which reads exactly like the element not being there.

Measured in run 51190716343: the accessibility row resolved the control from update-controls.json correctly
("page control for FORGE ... '#aethonOtaCard [data-now]'"), then waited the full 150 s and reported the control
was not offered, while the press step pressed it seconds later. It held one document id from the first
DOM.getDocument; a desktop app opens on its own splash and navigates to the app a moment later, so every query
after the navigation was asking a page that had stopped existing. Fixed in 18ef45ba9: the loop re-reads the
document each time round. The same rule covers a Win32 window handle across a relaunch and a release row across
a regeneration.

## A commit that replaces an entire file it does not mention in its title is how a fleet loses a fix (2026-12-23)

A workflow file is the most expensive file to rewrite, because nothing in it looks broken until a run goes red,
and a run that goes red three runs later has already cost three runs of somebody's attention. On 2026-12-22
cd77c6f19, titled "lucid: the lift is measured against the box the CSS lays out against", added 555 lines to
windows-self-update-proof.yml - a whole-file replacement of a workflow its title never mentions - and the
exit-by-name fix landed twenty minutes earlier in 78e79774a went with the rest of the old file. The next run
printed "PASS: a person pressed Update now ..." and reported the job as a failure.

Two rules follow. A commit that rewrites a file wholesale says so in its title, and the pull request lists it.
And a fix that lives inside such a file gets a marker with the commit that introduced it and a test that reads
the file and fails when the marker is gone - tools/desktop/proof/workflow-fixes.test.mjs is that test, run on
every push to main, and it names the commit and the reason on each line so the next reader restores the fix
instead of deleting the check.

## Two things every cut does before it dispatches (2026-12-23)

Both learned the same night, both from a dispatch that was refused for a reason the dispatcher should have
handled first.

**The version order moves before the dispatch.** ferry-desktop.yml and ferry-android-release.yml both refuse a
dispatch whose number the tree has not recorded - "FAIL: this dispatch says 0.1.20 but ferry/VERSION-ORDER says
0.1.19. The file is the order" - and they are right to. So accepting a handoff means: land the commits, bump the
order in the branch the cut builds from, push, and only then dispatch. A refusal is a check doing its job, not
the way to discover the step.

**An Android release is dispatched from main, with the commit named through the workflow's own ref input.** The
phone leg's job runs in the `signing` environment, whose deployment branch policy allows exactly one branch:
main. A dispatch from a product branch (ferry) is refused before a single step runs - the job fails two seconds
after it starts, the log blob does not exist, and the only thing GitHub says is "BlobNotFound". Nothing is wrong
with the workflow and the policy should not be loosened; the input exists for this. If the commit you want
predates a bump, re-dispatch against the bumped commit rather than editing anything.

## A tag freezes the tree, and a build record must name the tree it built (2026-12-23)

Two more ways for a release to describe a tree it did not build, both found on one cut of FERRY 0.1.20 - and
both are facts about the release rather than steps to remember.

**A tag minted by one leg freezes the tree for that version.** The phone leg published into the draft and minted
`ferry-v0.1.20` at `966c5d069`. Twenty minutes later a commit landed on the ferry branch, and every later
desktop dispatch built the branch tip `630228cad` while the tag still named `966c5d069`. Finalize refused,
correctly: "FAIL: ferry-v0.1.20 already names 966c5d069..., and this job built 630228cad.... The release would
publish a package built from one tree under a tag that names another." Nothing was published, and nothing should
have been. So: once a tag exists, nothing may push to the product branch for that version, and the leg that
mints it should refuse when the branch tip is not the commit the release will build. When the tag is already
minted and the branch has moved, the release is cut from the tagged commit - the workflow's own tree check says
so: source_ref "may also be a commit, which is how a release is cut from the exact commit a previous run
measured after the branch has moved on."

**A build record that names the caller's commit is a lie that only shows when the two differ.** The windows leg
writes `<stem>-windows.build.txt` with the commit it was built from, and it wrote `$GITHUB_SHA` - which inside a
reusable workflow is the CALLER's commit, not the tree the leg checked out. Every earlier cut was dispatched from
the product's own branch, where the two are the same commit, so the defect was invisible until a dispatch from
main (which is what makes the harness main's). It said "at commit f3909f3e" about bytes built from 966c5d069,
and the provenance step refused the release. Each leg already resolves its own HEAD for the source-commit
artifact; it exports it as `BUILT_SHA` now, and `tools/desktop/proof/workflow-fixes.test.mjs` fails on the push
that puts `$GITHUB_SHA` back into a build record.

With the stale tool (a leg reading its checks out of the tree it checks) that is three shapes of one mistake: a
release describing a tree that is not the one it built. The test for all three is the same question - which
commit is this artefact's own account of itself, and is it the one the tag names?

## A gate's documentation is part of the gate (2026-12-23)

publish-platforms.sh carried a header saying "A release MAY go public while a platform is missing ... only when
the release's own platform-set block names exactly the platforms that are missing", and the workflow step that
calls it said the same thing. The body had removed that route on 2026-12-19 for a good reason, and nobody
corrected the two descriptions. So a cut made on the platforms that can build - which, with no Intel runner
offered, is every desktop cut - had nowhere to go, and the lane spent a night rebuilding a release that could
never publish. The route exists now as one flag, `--allow-missing`, taken from the dispatcher's own input and
published only when it names exactly the gap the assets show. The rule: when a gate stops accepting something,
the sentence that says it accepts it is part of the change, or the next reader will rebuild a release against a
door that is not there.

## A check that compares a fresh answer against a cached document must know the document's vintage before it judges (2026-12-23)

This one has a rule inside it rather than a bug, so it is written as the rule.

Measured 2026-12-23 02:55 EET. `page-version-check.py` failed five rows in one run:

    FAIL version ALHAYAT-ROOM/android: the updater is told 1.5.141 while the feed carries 1.5.138
    FAIL version FERRY/android:       the updater is told 0.1.20 while the feed carries 0.1.19
    FAIL version FERRY/linux:         the updater is told 0.1.20 while the feed carries 0.1.19
    FAIL version FERRY/linux-deb:     the updater is told 0.1.20 while the feed carries 0.1.19
    FAIL version FERRY/windows:       the updater is told 0.1.20 while the feed carries 0.1.19

Every one was false. Both releases had published before the generation the check was judging -
`alhayat-room-android-v1.5.141` at 23:45:06Z and `ferry-v0.1.20` at 00:31:46Z - and the live feed, read fresh,
carries both at generation 00:42:19.584Z. The body in hand was a `versions.json` generated 23:26:43.799Z, served
by the shared route sweep, which keeps an answer for up to 45 minutes. The routes were live, the feed was a
generation old, and the disagreement was the difference between the two clocks rather than anything about a
product.

The same shape hit `pin-guard.py` twenty minutes earlier, in the other direction: a route answer read at ~16:58
(alhayat-room 1.5.77) against a feed body generated 16:35:59.312Z, reported as "the sidecar names
AlHayat-Room-1.5.77.apk, the feed row names AlHayat-Room-1.5.76.apk". Also false; the live feed agreed with the
route.

  a cached body is only safe to compare against if the thing it is compared with carries a stamp on the same
  clock, and the check that the two vintages agree belongs in the consumer, because only the consumer knows
  what it is comparing. A cache that hands out a document without its stamp is an invitation to write this
  defect again; a consumer that ignores the stamp it was handed is visibly ignoring something.

What the three fixes look like, so the next person has a pattern rather than a principle:

- the source: `route-sweep.py` stamps every entry with the document's own stamp and the field that carried it
  (`generated`, `published`, `checkedAt`, `built_at`), returns it with the payload and the age, and refuses to
  hand out an entry that has no stamp metadata at all. An unstamped body costs one re-read, once.
- the consumer that compares two documents: `page-version-check.py` checks that `versions.json`'s stamp equals
  `build.json`'s, because one generator writes both, and re-reads past the cache when they differ. A body that
  is not this generation's feed is not evidence about this generation's routes.
- the consumer that compares a document against a route: `pin-guard.py` checks that the feed's generation is
  not older than the build's own `published` stamp, re-reads the feed when it is, and answers
  COULD-NOT-MEASURE naming both stamps if it still cannot tell.

Both fixes were proved by planting the real numbers as self-test cases - the 16:54:42Z route against the
16:35:59.312Z feed, and the 23:26:43.799Z feed against the 00:42:19.584Z build - so the case that would
otherwise come back is the case that is now a test.

The sweep of every other reader, done the same night: `dl-hub-route-check.py` and `route-freshness.py` fetch
their feed directly with a cache-buster and never touch the sweep; `check-version-docs.mjs`,
`check-version-agreement.mjs`, `page-vs-feed.mjs`, `dl-three-ways.mjs` and `apk-vs-site.py` all send
`cache-control: no-cache` or a cache-buster; `latest-vs-version.mjs` carries pairs forward keyed on the feed's
own generation, which is the same rule stated as a cache key. One gap found and closed: `apk-behind-coverage.py`
read the feed with no cache-buster and decided which families publish an APK from that body - the ninth shape,
caught before it fired.

## A default that is safe for the caller is not safe for the product (2026-12-23)

The shared assembler writes `engine: none configured` when the caller passes no engine input, and that default
is right for every caller that has no engine: nothing breaks, nothing has to be supplied, and a product that
serves a remote page never notices it. FERRY is not that caller. It runs a server on the phone and serves its
own page from it, so its packages need an engine and a page outside the asar - and because the caller said
nothing, all three of FERRY 0.1.20's packages shipped with `resources/app.asar` and nothing beside it. The app
opened a window onto nothing on Windows, on the .deb and in the AppImage, and the release went out.

The check made the same mistake in the same shape: the engine rows ran only when the DISPATCHER passed an
`engine` input. So coverage was decided by the person dispatching, the person dispatching had no reason to pass
one, and the linux leg reported `engine: yes, api: yes` over a package that carried no engine at all - a pass
that measured something other than the package it installed. A default is safe for the caller when the caller
can leave it empty and nothing in the run goes red; that is exactly the condition under which it is dangerous
for the product, because the run's silence is then indistinguishable from the product's health.

What the fix looks like:

- the caller that needs the thing declares it (`ferry-desktop.yml` passes `engine: ferry/engine` and
  `engine_entry: node/ferry-server.js`), so the default is never the only thing that knows;
- the check derives its coverage from the ARTEFACT, not from the dispatch: a package that carries an engine
  directory, or whose main process asks for a path outside the asar, is asked about its engine whether or not
  anybody passed an input, and skipping takes a named reason;
- and the tree is asserted before anything is launched, so a package missing its engine fails on its own
  contents rather than on a timeout thirty seconds later.

The fleet question that followed - "if FERRY's Windows leg lost extraResources, does every desktop app open
onto nothing?" - was answered by unpacking the installers rather than by reading the builder config. Only FERRY
declares an engine. Al-Hayat Room 1.5.76's installer carries `resources/app.asar` and `elevate.exe`, and the
page is inside the asar (`renderer/`: app.js 146086 bytes, classroom.html, build-identity.json and the rest), so
its window opens onto its own page with nothing outside the asar to lose. FORGE 1.0.57 carries
`resources/app/app/...`. The defect was one product's missing declaration, not the fleet's builder.

## A job that got a runner and wrote nothing is invisible (2026-12-23)

Two ORION runs sat with a runner assigned and nothing to show for it. Run 51181853565, job `build`, runner
`GitHub Actions 1000156129`, started 22:05:04Z: eight hours. Run 51209383317, job `proof`, runner
`GitHub Actions 1000157304`, started 00:36:36Z: three and a half hours. Both still reported `in_progress`.

What a person can see: a run in progress. What they cannot see from it is that it stopped writing minutes after it
started, because nothing ages a run out and no gate looks at one. `in_progress` reads the same whether the job is
working or hung, and the only way to learn which is to ask the API for the job's `started_at` and compare it with
the run's own last update - which is what this note did.

The cost is not only the dead run. A hung job holds a runner for the whole day, and every dispatch behind it
queues against a corpse: the same shape as the eon and almahdy jobs that failed before a runner was assigned, in
the opposite direction. One says "no machine ever came"; this one says "a machine came and nothing happened", and
neither says so on the page.

The fix this lane would build, named as the next step rather than done tonight: a watchdog that fails or cancels
a job which has written nothing for N minutes, with its own sentence naming the runner and the last line it
wrote - `COULD-NOT-RUN: job <name> has written nothing since <stamp> on runner <runner>, so it is hung rather than
slow; cancelled` - and that reports the runner it released. The instrument has to be the job's own last output,
not its status, because the status is exactly the thing that lies here.

Until then, the manual rule, and it belongs in every lane's sweep: when a run has been in progress longer than
the work can take, read its job's `started_at` and the runner name. If it has a runner and no output, it is hung,
and it needs a cancel before the next dispatch - not after.

## HEAD is not "my work", it is whatever this clone is standing on (2026-12-23)

A lane pushed `HEAD:main` from a clone that was standing on sixteen commits of another lane's series. The push
fast-forwarded, main gained work nobody had announced, and the one commit the operator meant to land was not on
main at all. Nothing was destroyed and nothing was rewritten - the tree was coherent and the commits were real -
and it was still the defect of the night in its purest form: the instrument was not the thing the operator
thought it was.

The honest part, which is why this entry exists rather than a private apology: the check that was skipped is the
one this lane had been running all night on other people's work - read what the thing actually contains before
trusting what it is called. `git log --oneline FETCH_HEAD..HEAD` takes two seconds and would have printed sixteen
lines that were not mine.

The guard, `tools/release/pre-push-guard.sh`, prints both lists before a push and refuses on either:

- **behind** - commits the target has and this branch does not. This clone is standing on a stale view of main,
  and a push from it is a push from a tree nobody has looked at. Refused unless `--allow-behind`, which is a
  separate sentence from the next one because it is a separate fact.
- **ahead** - commits this branch would add. More than one, or one that was not named, is refused by name, with
  the incident in the sentence. `--carry-all` is how an operator says the extra commits are theirs.

`--install` writes it as the clone's `pre-push` hook, so the default is that it runs; `DATUM_PUSH_ANYWAY=1` is the
bypass, and a bypass has to be said out loud when the push is reported. Five self-test cases, and the one that
matters plants a clone carrying three foreign commits and requires the refusal to name them.

Run against the real case before it was committed: `pre-push-guard.sh --branch lane/shell-pin-verdict --target
main` printed `this push would carry 1 commit(s) and this clone is 0 commit(s) behind main` and named the one
commit - which is what the push should have looked like the first time.

## When a rule matches on a name, ask what the object with two names does (2026-12-23)

Three shapes of one mistake arrived in the same night, and the fix was never a stricter match.

**A path filter cannot tell the image from the instruments that check it.** ORION's ISO workflow builds on a
push that touches `build/**`, because `build/` is the image: `build/live/` is 77 MB of chroot content and
`build/build.sh` runs the checks as it builds. But `build/` also holds 72 Python files, 39 of them `check-*.py`,
and most never reach the disc. A one-line print change in `build/check-shell-tip.py` therefore started a
nineteen-minute build and a two-and-a-half-hour harness run, on a run that could not publish, while the Android
proof queued behind it. The narrowing that suggests itself - list the paths that compose the image - is the wrong
fix: an allowlist goes stale, and a stale allowlist here ships no build for a real change, silently. The fix is to
put the instruments where they belong (`tools/proof/`), so `build/**` means the image again.

**A resolution rule that requires one name is wrong about an object that legitimately carries two.** The downloads
feed's latest-versus-version check compared a `/latest` rule against the row it resolved to, and failed a retired
product's rule for naming the successor's build - three runs of "the link a person taps hands them another file"
about a link that was doing exactly what the retirement says. A retired row answers two questions at once: its own
last build, because that is the no-op the installed copy needs, and the successor's, because that is the app that
exists. The fix was to name both (`retired_of`) and compare against the right one, not to loosen the match.

**A comparison that reads a field from the wrong object finds nothing and says nothing.** The same check's branch
for a retired product could never fire, because the loop handed it the platform row and `retired_of` lives on the
product row. It had been written, reviewed and never executed. A branch that cannot run is not coverage.

The general form, worth carrying: when a rule matches on a name, the question is not "is the match strict enough",
it is "what does the object that carries two names do, and where does the name it is being matched on actually
live".

## A name that resolves to something other than what it means (2026-12-23)

Two instances in one night, both about work that never lands rather than about a gate being wrong.

**The branch ref pointed three commits behind its own head.** ORION's proof lane worked on
`android-shell-and-link`. The ref pointed at `a38e19a1`; the commits it had cut six patches against were
`fc1bab71d`, three commits further on, and those three existed in **no remote ref at all**. Everyone who fetched
the branch got a tree without the patches, the patches "did not apply", and the lane's last three commits - the
work that made the patches make sense - could not be reached by anybody. The rule that catches it costs one line:
after a commit, `HEAD` must equal `origin/<branch>`. If it does not, the work exists in exactly one place.

**Main's proof harness was 308 lines while the branch's was 915, and nobody could see it.** The whole proof
apparatus - `CLAIMS_FILE`, `harness_guard`, `write_verdict`, the summary, `check-proof-publication.py`, a
1519-line daemon against main's 429 - lived only on that branch, for weeks. Every proof row the fleet read was
produced by a harness that only existed there, and a row from main's harness and a row from the branch's harness
look identical in a report. That is the same shape as the stamp that covers two bodies and the retired row that
carries two names: a name - here "the proof" - that resolves to something other than what it means.

The check that would have caught it, to build next: **fail when main's proof harness is older than the newest
harness in any ref in the repository** - compare `build/android-proof.sh` and `check-proof-publication.py` by
content across every remote branch, and name the branch that is ahead. If that had existed, the merge would have
happened weeks ago and none of tonight's confusing proof rows would have been read as product facts.

Neither is built yet. Both are written down here with the incident as the evidence, and they are picked up after
the post-merge proof run reports - the order matters, because a check that compares harnesses is only worth
trusting once the merged harness has produced a row of its own.

## A comment between backslash continuations ends the command (2026-12-23)

A merge resolution put four comment lines after `sudo env GITHUB_TOKEN="$GITHUB_TOKEN" \` in ORION's
`android-proof.yml`. The build then failed with `E: Root privileges needed!` (run 51229028013, step 10) - a red
that read like the harness still not working on main and was in fact the merge: the backslash-newline was removed,
the rest of the line became a comment, `sudo env GITHUB_TOKEN=...` ran as a command with nothing to run, the three
assignments executed as the plain user, and `bash build/build.sh` was never elevated.

The lint, to build with the other two checks: flag a comment line immediately following a line whose last
non-space character is a backslash, in any shell script or workflow `run:` block. It would have caught this before
the push. A second shape belongs in the same lint because it fails just as silently: **a continuation whose
following line is blank** ends the command the same way, and nothing about the file looks wrong.

Two things to remember about why it survived review: the YAML parsed (it is a valid string), `bash -n` passed (a
command ending early is not a syntax error), and the diff read correctly to a person looking at a conflict. Only a
run that needed root could see it.

And the sentence worth keeping from the same night: the shell-pin row read **current** on the merged tree for the
first time - "the deployment still says b8f03990e3d2, which is what this tree carries". The pin was never wrong;
the tree it was being compared against had never been merged.

## A check on a format string passes a broken call (2026-12-23)

ORION's proof publish step wrote its verdict stub as `"verdict": "%s"` with the argument list left as it was, so
the extra hole pulled the next argument in and the verdict field recorded the run id. `proof/last-run.json` shows
it plainly: run 51229028013 carries `"verdict": "51209383317"`, the previous run's id sitting where a verdict
belongs.

The fix is one `write_stub()` for both cases, arguments in field order, and three outcome words - **cancelled**,
**not run**, **crashed** - because a run that never started its proof is not a crash, and calling it one is the
same mistake in the other direction.

What matters for the next check written in this fleet: **the new check runs the publish block with each outcome
rather than matching its text.** A check that greps a format string passes a call with the wrong number of
fillings, because the string is exactly what it was before the bug. Only executing the block with a known outcome
and reading the field back catches an argument in the wrong place. That is the same rule as the gate that checks
whether its own instrument is present, one level down: a check must exercise the thing, not describe it.

And the honest part, which belongs in the record: the lane that wrote this found it within the hour, on its own
output, and reported it before anyone asked. A defect caught that way costs a dispatch; the same defect caught by
a reader of the feed costs a night.

## A bounded read that silently truncates answers "nothing to compare" in the voice of a pass (2026-12-23)

`assert-version-forward.mjs` read the release list with `gh release list --limit 300`. aethon-desktop has more
than 300 releases, so `nur-desktop-v0.1.12` - published four days earlier, public, ten assets - was not in the
list. The filter for the product's siblings came back empty, and the check printed:

    version-forward: nur-desktop-v1.0.16 is the first published release of nur-desktop, so there is nothing to
    move backwards from

Every word of that was true about the list it had read, and false about the repository. The guard whose entire
job is "never relabel a product downward" had compared against nothing, and reported it as a pass. It was at its
most confident exactly when it had read least.

The rule, and it will be in other checks: **any check that reads "the newest N" of something must prove it read
the whole list, or say it did not.** A bounded read that truncates is indistinguishable from an empty one, and
both answer "nothing to compare" in the voice of a pass. So:

- read every page (`gh api --paginate`), not a capped list, and treat "the list came back empty" as
  COULD-NOT-MEASURE rather than as a fact about the world;
- when a cap is unavoidable, compare what came back against the cap and refuse to conclude when they are equal;
- and say which source answered, so a reader can audit the number rather than trust the sentence.

The same shape was found the same hour in `check-package-page.mjs`, whose default `--version-file` was
`alhayat-room/app/version.json`: every other product's age of gap was being read out of AL-HAYAT ROOM's history,
or read as nothing. A default that names one product's file is a check that answers about that product whatever
it was pointed at.

Both are fixed: the release list is read page by page and an empty read is COULD-NOT-MEASURE, the age has two
named sources (git when a version file is given, otherwise the served document's own `source_commit`), and the
default version file is gone.

## A cache-buster may not change the answer, and a refusal is not an empty answer (2026-12-23)

Two rules from one false green, and they are the pair that cost the most tonight. `pin-guard` went green on a
retired row whose `/sha256` still served the old digest, and it went green because of two faults that each look
harmless alone.

The reader appended a cache-buster to every URL: `?cb=<epoch>`. On the live host, `/sha256/alhayat/android`
answers 200 with the digest, and the same path with any query string answers 404. So the document that was there
read as nothing. Live products answer 200 to both forms; only the retired path 404s on a query, which is exactly
the path whose "nothing" answer is the one the rule wants.

Then the read's exception was recorded as an empty string. On a retired row, "answers nothing" is the correct
answer, so a read that failed became a pass. The one document that cannot disagree with itself was the one
nobody looked at.

The rules, and they belong in every checker that reads a served document:

- **When a cache-buster changes the answer, that IS the finding.** A query string is a cache miss, so the two
  answers are the origin and the edge. Measured 2026-12-23: every path that still exists answers with no `age`
  at all (not held), while two withdrawn `/sha256` paths answered `HIT` with `Age` 28686 s and 195537 s against
  their own `max-age=60`. The verdict is STALE-EDGE with both numbers, and the action is purge - never a shrug
  and never a pass.
- **A refusal is not an empty answer.** An unreadable document is COULD-NOT-MEASURE, never "nothing". Keep the
  three states three: proven, unread, absent. Where "absent" is a passing answer, an unread that is recorded as
  absent is a false green by construction.
- **Time the read, not the log.** The same row's digest route on the Worker answered 502 twice and then hung for
  twelve seconds with zero bytes while a live product answered in 0.49 s in the same minute. A route that hangs
  has no answer, and only a duration shows it; a log line saying "no digest" reads identically to a route that
  said none.

Which route belongs to which layer is written down in `route-layers.md`, so a checker author can see whether the
question they are asking belongs to `/version` or to `/sha256` before they write the reader.

## A page is not a population

Measured 2026-12-23, three times in one night, each one a check or a report that answered a question about a set
from a single bounded read:

- the releases API returns the latest hundred. A tag that was not in that page was reported as "PRISM has no
  desktop release at all", while the feed's own row named prism-desktop-v1.0.155 and a published file. The
  product was published; the list was one page.
- the feed build's field comparison was read as if it named every field a row carries, when it names the ones
  this generation dropped.
- a stylesheet sweep over the first eighty files was read as "the fleet's positional debt is one entry", when the
  sweep had not walked the rest of the tree.

The rule: before reporting an absence, name the bound on the read that produced it, and say whether the bound is
the population. "Not in the first hundred" is a fact about a hundred. "No release" is a fact about all of them,
and it needs a read that could have found one: the feed row for that product, the tag, or the API's own total.

Where a bounded list is the only instrument, the answer is "not found in the first N", with N in the sentence.

## A run's output is evidence about the run, not about the world

Measured 2026-12-23, three times in one night, each one a report that answered a question about the world from
the last artifact the reporter happened to hold:

- `ident-desktop-release.yml` set `TAGINPUT: $TAG` in a step's `env:`. GitHub does not expand a bare `$TAG` in a
  YAML value; it passes the five characters. The step asked gh for a release named `$TAG`, gh truthfully answered
  "release not found", the step exited 3, and the step that tells the feed never ran - so ident-v2.2.85 published
  with all six assets and the feed kept naming 2.2.81. The log line said `the release record for $TAG could not be
  read`, and it was read as a formatting slip in the message rather than as the message being right: there was no
  release by that name, because the name was the variable.
- A drift check reported that seven copies of `updatelog.cjs` held two versions. The obvious resolution - copy
  the six over the one - would have restored a comment that a payload check had already refused once. A drift
  check names which copies differ and never which one is correct; the resolution has to read the difference.
- A dispatched generation failed, and that failure was reported as "the page still does not carry 2.2.85". The
  page did: its own stamp read `generated 2026-12-23T05:20:16.631Z`, one minute after the release, and its rows
  named `ident-v2.2.85`. The failing run was evidence about that run. Nobody had fetched the page.

  an artifact answers a question about the artifact. Before saying what the world is, read the thing the artifact
  is about - the page, the release, the feed - and when an artifact names a variable, a count, or a difference
  rather than a value, treat the naming as the finding. A message that prints `$TAG` is not a message that needs
  tidying; it is a message telling you the tag was never expanded.

## A commit whose subject names one thing can carry another, and the log will not say so.

Measured 2026-12-23. Commit `62e2c8ab3` is titled "i18n: the meaning check is calibrated, and this narrows what
our checks may claim rather than widening what they accept". What it actually carried: `forge-desk-src/main.js`
with the `update:apply` join (an `applyInFlight` promise, so a second press joins the running install instead of
starting a second one), the 480-line archived workflows under `.github/workflows-archive/forge-desk-*.yml`, and
`.github/android-permissions/forge.txt`. Those files were already in the working tree from patches that had been
applied and not committed, and `git add -A` put them in with the i18n change.

Two consequences, both worth knowing before reading this history. The fix for a user-visible bug - two installers
over one directory from one press - reached main inside an i18n commit, so the commit that the FORGE release notes
would look for does not exist on main under its own name (`79dba33f5` carries that subject and is on no remote
branch). And the archive sweep is recorded against a change it has nothing to do with, so `git log` on those paths
names the wrong author and the wrong reason.

The rule: stage paths, never `-A`, on this tree. A patch that arrives in the working tree is a change nobody has
reviewed yet, and `git add -A` is what turns "I applied a patch" into "I landed it" without either of us saying so.

## A force-update can keep the tree and lose the history, and a green tree will not tell you.

Measured 2026-12-23. Main was force-updated to `cbba02d` in the morning. The six commits that put every Android
adaptive foreground inside the 33dp safe circle - `8886501a0` (alhayat), `4d7832bc9` (alhayat-room), `c6a2ddb85`
(cortex), `fdc8440ca` (forge), `f59d48bd9` (ident/sentrix), `c6007d683` (orion) - are no longer ancestors of main.
They were reported as lost work, and a rebuild from main would regenerate clipped foregrounds.

The tree had not lost anything. All 30 files those commits touch (5 PNGs each) are byte-identical on main to the
cut commit's version, and `tools/release/icon-safe-circle.py` measures the xxxhdpi foreground of all six inside the
safe circle: alhayat 32.42dp, alhayat-room 32.40dp, cortex 32.71dp, forge 32.42dp, ident 32.61dp, orion 32.47dp,
against a 33dp bound. The content came through the rewrite folded into other commits - `62e2c8ab3` is one of them.

What was lost is the record of which change did it. `git log` on those paths now names commits whose subjects are
about something else, so the next person asking "why is this foreground cut like this" gets an answer that does not
mention the safe circle, and the next person asking "was this ever fixed" gets "no commit says so".

The rule: a force-update has to be judged on two things, not one. The tree surviving is not the history surviving,
and a green build after a rewrite proves only the first. If the rewrite is unavoidable, the changes it orphans need
their own record - a note naming the original commits and what they did - or the same class of work will be
rediscovered and redone as if it had never happened.

## A check that cannot read must not publish a verdict about what it did not read (2026-12-23)

Three reds in one morning, none of them a thing that was wrong.

FORGE site deploy run 51290751441 published, then failed its readback: the step's own comment says a verdict
read once, immediately after the write it judges, is a coin flip - and then it read the deployment history
seven times over seventy seconds and, when the newest deployment was still someone else's, printed "foreign -
a build this run did not make". The deploy had landed; the served documents were verifiable from outside
minutes later. The sentence was a claim about the world, made from a read that did not cover it.

The hub pin check (run 51290253938) called a six-commit lag "ahead: 6 ahead, 0 behind", because it read
GitHub's compare document from the pin's side when the document is written from main's side. Every case was
inverted, and it read every field correctly while meaning the opposite.

The pre-push gate scored three rules red with "this change broke it" on a push that changed one line of a pin
file: the rule lines carry a scope directory, the commands were run from inside it, and rc=127 - command not
found - was reported as a broken rule. The commands pass at the repo root in both the pushed tree and a clean
main worktree.

  a check has three answers, not two: it passed, it failed, or it could not see. The third is its own exit
  code and its own words, and it never borrows the words of the other two. "The host serves something else"
  is a fact about a read that covered the host; "the newest deployment is not mine" is not that fact. Name
  what was read, how long it waited, and what remains unknown - a reader can act on that, and nobody learns
  to ignore a red that was only a blindfold.

## A re-gate that refuses what a fresh gate accepts is not measuring the commit (2026-12-24)

One push, three attempts, two different verdicts about the same content.

09:02Z, the reader fix (a change to one shell script, no tree touched) was refused by push.sh's own re-gate
with two reds it attributed to the change:

  NEW RED: build-id - build lane (tree stamps) - this change broke it:  a tree that must carry its id
  carries the id its own bytes derive
  NEW RED: build-id - build lane (tree stamps) - this change broke it:  no tree a lane edited describes
  bytes it no longer has

Nothing was pushed. The clone was rebased onto the same base the re-gate had used (13dbbac75a), gated again,
and the same content passed: "RESULT: all 13 cheap consistency rule(s) in this push passed (29 skipped by
scope, 0 could not run)". The push then went through on the next attempt.

Two build-id rules, the expensive tree-stamp ones, disagreed with a fresh gate about a tree neither of them
had been asked to change. The likeliest explanation is the one this file already carries in another form: the
re-gate runs in its own worktree at the fetched tip, and a tree-stamp rule reads artifacts a worktree that
has not built does not hold - so the verdict is a property of the worktree, not of the commit. That is a
hypothesis, not a measurement: nobody has yet reproduced it, and it is recorded here so the next occurrence
is a fixture rather than a shrug.

  a gate that refuses content a fresh gate accepts has told you about its worktree, not about the commit.
  When it happens: rebase, gate again, and record both verdicts with their times and bases. If it happens
  twice, the rule is the suspect and the fixture is the fix - a rule whose subject is a built artifact must
  either build it or say COULD-NOT-RUN.

The same evening carried a second, plainer lesson from the same script: push.sh says in its own words that
"a caller must not wrap this script in a timeout shorter than 900s", and a 115-second wrapper stopped a push
mid-attempt at 09:07Z. The script reported "NO VERDICT ... must not be read as one - and must not be bypassed
as one", which is exactly right, and the fix was to stop wrapping it rather than to read the partial output.

## A gate that can only fail is as useless as one that can only pass, and harder to notice because it looks strict (2026-12-24)

The hygiene full run measured lint-finding-shape red on one gate:

  forge-desk-source/forge-desk-source-gate.mjs: exited 1 with no finding findings.parse can read, so a defect
  it found can never be called pre-existing

The gate was innocent. It prints its findings through the shared formatFinding, in the shared shape, and the
shared parser could not read them: the shape's extension list was sh|bash|py|mjs|js|yml|yaml|json|md|txt, and
FORGE's desk source is app/index.html. A shared parser's extension list and a gate's subject had stopped
overlapping, so every finding the gate printed was invisible and no defect it found could ever be called
pre-existing. A gate in that state can only ever be red, which reads as strict and is indistinguishable from
broken until somebody reads the parser.

  when a gate is red and its output looks right, read the thing that reads the output. A check pointed at a
  subject it cannot see has the same defect as one that answers nothing: both report a verdict about a tree
  they never measured, and the strict-looking one survives longer because nobody questions a red.

## A receipt-writing process cannot outlive its caller in every sandbox, so a lane without a long window hands the work over (2026-12-24)

push.sh documents the right way to run a slow gate: "Run it detached and poll it: setsid nohup bash
tools/ci/push.sh origin main > /tmp/push.log 2>&1 < /dev/null & then tail /tmp/push.log". That works where a
detached process survives the caller. In one sandbox it does not: the runtime printed "detached child
processes were terminated after bash returned" after a setsid+nohup gate had already reached its twelfth
rule, and the command ceiling was 120 seconds against a gate that now takes over two minutes on a tools/ci
diff (the fixture suite alone is about 104s).

  three attempts, then stop. The work was handed to a lane with a longer window as a git format-patch series,
  one commit per rule so a refusal names which one. A lane that cannot push must say so with the runtime's own
  line and produce the patches, rather than improvising a fourth route or reading a killed attempt as a
  verdict - push.sh's own "NO VERDICT ... must not be read as one" is the reason the last two attempts were
  neither a pass nor a fail.

## A check that reads a site must read it the way the product does, or it measures its own user agent (2026-12-24)

The one comparison between the page a desktop cut fetched and the page the site names now was moved out of
three copies of one step into `tools/release/page-vs-site.py`, and made kind-aware: a content-id product
compares the page's `<meta name="build">` against version.json's build or buildDigest, every other product keeps
the substring rule the linux copy carried. The first version of that script fetched version.json itself, with
python's urllib. Cloudflare answered it with 403. The same URL, a minute apart, returned the document to curl:
build e58977f81e2d, buildDigest e58977f81e2d, version 0.6.15, stamp orion-web-v838. The script did the correct
thing and refused - COULD-NOT-RUN, exit 3, naming the read that failed - and the cost was two red legs on a
healthy site: linux, which had failed before the change for the opposite reason, and windows, which had passed
until then by never asking the question at all (run 51617263380).

The document is read with curl now, which is how every leg already read it, and the script only compares. The
step also prints the script's first line as `::error::` and exits with the script's own code, because the
job-log endpoint answers 401 to the lane's token and an annotation is the only place a red's reason is readable
without one.

  a check that reads a live site reads it with the client the product or the fleet already uses, never with a
  language's default user agent - otherwise it measures its own user agent and calls the result the site's.
  Refusing on an unreadable input stays right; it is also indistinguishable from a defect until the sentence
  names which read failed, so a refusal must be quotable where a red is read, not only in a log.

## A frozen updated_at and a dead job look identical on the runs page; the heartbeat is the instrument that tells them apart (2026-12-24)

Both ORION ISO discs sat in_progress for over three hours with step 52 failed and the API's `updated_at` frozen
at 12:48:39Z and 12:48:44Z - the minute they started. That reads as a hung job, and a hung job reads as a reason
to cancel and start again. It was not hung: the run publishes its phase to a heartbeat branch, and on the same
day the ORBIT lane read `install-start 15:46:22Z` and `install-write 15:47:16Z` off it while `updated_at` had
not moved, with the install inside the installed system and advancing. Its INSTALL_TIMEOUT of 5400s from 14:34Z
meant it would end on its own at about 16:04Z and free the slot for the next run.

  for a run whose log page is truncated or whose status has not moved, read the heartbeat branch before drawing
  any conclusion - and before proposing a cancel. `updated_at` is not a liveness instrument: it says when the
  API last changed the row, not when the job last did anything. A run with a dead-looking row and a moving
  heartbeat is working; a run with both still is dead. Cancelling on the row alone throws away the work the
  heartbeat was reporting.

## A 401 on one endpoint is not a credential gap until the other endpoints have been asked (2026-12-24)

An ISO disc's failing steps were reported to the parent as unquotable because "the job-log endpoint answers 401
to this token", and that sentence stood for two hours and started a task about a dead credential. It was wrong.
The same token downloads the run's log archive with HTTP 200 - 762,824 bytes, every failing step's own words
inside. What answers 401 is the ARTIFACT zip, and only because the API answers with a redirect to a signed blob
host while the request carries the Authorization header through the redirect: the blob host rejects a request
that presents GitHub's token to it ("InvalidAuthenticationInfo"), and the right download drops the header on the
redirect. The credential was never the problem.

  before reporting an endpoint as unreadable, ask every sibling endpoint with the same credential and record the
  status of each: runs, jobs, annotations, logs, artifacts, contents. A 401 on one path is a statement about
  that path's authentication, not about the credential - and "the logs are unreadable" is a claim that stops
  other people working, so it needs the same evidence as any other.

## A failure you can read is a failure you must read; the log archive is one redirect away (2026-12-25)

For most of a day the room's lane reported every red desktop run as "the logs answer 403 for this token", and named
causes from step names and inference. The logs were never unreadable. `GET /actions/runs/<id>/logs` answers 302 to a
blob host, and the 403 comes from carrying the Authorization header through that redirect - the same shape this file
already records for the artifact zip. Following the redirect with no header returns the whole archive at 200.

  the first red line inside it was "FAIL: --lang is "" and a product has to name its own language" - a half-applied
  patch of the reporter's own, on the linux leg only, while the windows leg passed because it was the one that had been
  given the flag. The race it had been reported as was a real defect seen an hour earlier, and it was not this one.

  before naming a cause from a step name, download the run's log archive: request the logs endpoint, take the Location,
  and fetch it WITHOUT the token. Two minutes of reading beat an afternoon of plausible inference, and a wrong cause
  costs more than a slow one - it sends the fix to the wrong file.

## A retry that hides the evidence is worse than the flake: ask again and print both readings (2026-12-25)

Two races in one day, both cured the same way. A desktop leg fetched the page from the edge while another leg, started at
the same second, was answered by the previous deployment; and earlier the desktop release was dispatched four minutes after
a cut, while the site still served the old build. In both cases the first reading was honest and the second reading was the
answer.

  when a check's verdict depends on a remote that changes under you, measure again rather than choosing between trusting
  the reading and ignoring it - and print every reading, with what the remote said each time. A silent retry turns a real
  outage into a slow pass; a printed retry keeps the evidence and still gives the remote its few seconds.

## A guard whose measurement comes from somewhere other than the thing it guards (2026-12-25)

Two of these in one night, on one product, and they are the same fault wearing different clothes: the number the
guard judges by is declared by something other than the thing it is guarding.

The first is the ceiling. `hygiene-checks.yml` refuses a run that is still going past the ceiling its own workflow
declares, and it reads that ceiling as the largest `timeout-minutes` in the *caller* file. For
`alhayat-room-desktop.yml` that was this follow-on job's 10 minutes, while the release itself runs in
`desktop-release.yml` under its own timeouts. So the gate measured a two-minute job and called it the bound on an
eleven-minute cut: run 51848025965 was green on every leg it ran and filed "ran 11m24s ... past the 10m ceiling".
Raising the number satisfied the gate, and it also made the number a declaration about a run that no job in that
file makes. The honest fix is the gate reading the ceiling from the reusable workflow that does the releasing.

The second is the queue. `alhayat-room-web-deploy.yml` holds `group: alhayat-room-web` with
`cancel-in-progress: false`, which is right for a deploy - nothing should cancel one half-way. But run 51845968296
sat inside "Commit the line" for thirteen minutes after it had already deployed the Worker and recorded the
deployment, and every later deploy of that product queued behind it: the 1.5.237 deploy could not start, the site
kept serving 1.5.235, and the only way out was a person deciding to cancel a running job. A queue with no drain is
not a queue.

  before trusting a guard, read where its number comes from: a ceiling declared by a different job than the one it
  bounds, a group that serialises work nobody is watching, a status read from a proxy. Then ask the question the
  guard cannot: what does a correct run have to do to pass, and is there a state a correct run can be stuck in
  where nothing it can do will clear the way. A guard that can be satisfied by editing its input is measuring its
  input, not the product - and one that needs a human to unblock a machine is a red waiting to be ignored.

## The gate asks whether anything was published; the routers ask whether the document has aged out (2026-12-26)

`feed-freshness.yml` runs every half hour to keep the update feeds alive, and its gate asks one question: has
anything downloadable been published since the live document's `generated` stamp? If not, it sets `skip=true`
and dispatches nothing. That was read as "the feed is fresh", and the routers disagree: they refuse a document
past its own `staleAfter` whatever the releases say. On the night of 2026-12-25 the document was generated
`23:50:23.799Z` with `staleAfter` `01:20:23.799Z`; the 00:36Z run was still inside the window and skipped, the
document crossed 01:20Z with nothing to trigger a regeneration, and from then every aggregate route answered
`503 document_stale` - `/version/forge` and `/version/redline` included - so no installed app could ask for an
update until a generation landed at 01:25Z. The fleet could not update itself precisely when nothing was
happening, which is the one time a quiet gate has to work.

The document's own lifetime was raised to six hours the same morning (`STALE_AFTER_MINUTES`, with the two
measurements at the constant), which makes the window rarer and does not remove it: a six-hour quiet stretch still
ends with a document the routers refuse, and this gate still skipped every half hour on the way there.

  a document has two clocks, and a guard that reads only one of them is measuring something else: "nothing was
  published" and "the document is still inside its own lifetime" are different facts, and only the second one
  is what the routers judge by. Where a gate decides whether to act on a document, it has to read the document's
  own expiry as well as its content, or it will keep skipping exactly while the thing it guards goes stale.

## A version may be re-cut under the same number until it reaches a host, and never after (2026-12-26)

Two products produced the same defect on the same morning, in opposite directions.

LUCID 1.10.169 named build `vf7eb57b` for a few minutes and then build `v294accd`: the second cut carried the same
theme fix plus a change the first did not, and the lane cut it as the same version. Nothing was wrong with the
bytes - the first cut never reached a host, so no person could see two trees under one number. IDENT 2.2.97 was
the other direction: two builds shipped under that number, one after the other, with nothing able to order them,
and the APK-behind gate can only report `order unreadable, version not bumped` because the number is the only
thing a reader has.

So the rule is about where the number has been, not about what anyone intended:

  a version may be re-cut under the same number until it reaches a host or a release; once any host serves it or
  any release carries it, the number is spent and the next tree takes the next number.

It is enforceable because the question is a fact, not a judgement: does this version appear on a host or in a
release? A cut that has not been deployed and has no published tag may be replaced. A cut that has either may not,
and the remedy is the next number - not a re-upload, not a re-cut, not a note explaining that the first one did
not count.

Two corollaries, both learned the hard way:

- "It did not reach a host" is only knowable by someone who checks. The cut that replaces one must say which host
  and which tag it looked at, or the replacement is a guess that happens to be right.
- A number that names two trees is worse than a number that names none: every downstream reader - the APK-behind
  gate, the feed, the router, a person comparing two screens - is built to compare versions, and none of them can
  recover an order the numbering threw away.

## A self-test must name how many cases it ran (2026-12-26)

Written after a self-test passed having run nothing. tools/release/lucid-open-app-probe.ps1 builds its case list,
runs each case through the real verdict function and prints a PASS line per case. Its first version threw while
building the list - a hashtable merge on a duplicate key - so the list was empty, the loop ran zero times, no case
was called wrong, and the script printed "PASS: every planted case was called correctly" and exited 0. The one
thing it existed to catch was itself.

The rule: a self-test asserts how many cases it ran against a named number, and fails when the two disagree. The
count is the test's own subject - a fixture set that shrinks silently is a test that gets greener as it covers
less. In the probe it is `$expectCases = 11`, a refusal to build fewer (a thrown case is a failure, not a skip),
and a final line that names the number: "PASS: all 11 planted cases were called correctly".

Measured on 2026-12-26 with the file-name pattern and a grep for a count token, which is a proxy for the property
and not the property itself: 93 files in this repository are named as tests (.test.sh, .test.mjs, -test.sh,
-self-test, selftest), 13 of them name a case count, and 80 do not. The 80 are not 80 broken tests - a linear
script whose steps must each run is not the same as a case list that can come back empty - but none of the 80 can
show a reader that it ran what it claims to run, and the one that failed today was in that set.

Where this belongs next: the hygiene check, not a grep over prose. A test-named file must end with a line naming
the number of cases it ran, and the check requires that line; a file that has no case list says so in that line
("one path, no case list") rather than being exempt by silence.

## An instrument that reports absence as a value is not measuring (2026-12-26)

Three instruments in one day, all the same defect in different clothes.

The frame sidecars: 71 pictures with no tree, no layout width, no build id - a picture that cannot say what it
is a picture of, reported as a frame.

The signer record: a workflow wrote its comparison as `if [ -n "$REC" ] && ...`, so a missing record read as
agreement, and two published Al-Hayat builds went out under different keys thirty-six minutes apart.

The AI spend reader: at 05:48 on 2026-12-26 it wrote `totalNeurons: 0` for a day the account had already spent
1,819 neurons on the 70B model alone. The read had failed; the row said nothing happened, and the next reader
sees a spend spike from nowhere.

The rule: an instrument that cannot see must say so, and a zero, an empty list, a missing file and a blank
field are all "cannot see" until something proves otherwise. The refusal is the measurement - a tool that
returns a value when its read failed has replaced a fact with a number, and numbers get quoted.

Two shapes to look for, because both look green:

- **A default standing in for a reading.** `|| 0`, `|| ''`, a `?? 'unknown'`, an empty array as the fallback.
  The fallback is the bug, not the guard around it.
- **A condition that passes when its input is missing.** `if [ -n "$X" ] && check` passes when X is empty. The
  missing case has to be its own branch with its own sentence, or absence becomes consent.

The fixes that held, for the next one: ai-day-total.mjs now refuses a response with no groups and prints the
response it got, with a self-test that plants a 200 carrying an empty list; the signer record makes "not
recorded" a refusal rather than a could-not-check; and every frame carries a sidecar or it is not a frame.

## A queued cut loses the race with a page that deploys several times an hour

Measured twice on 2026-12-27, on Al-Hayat Room. The desktop package wraps the page that is live when the
fetcher reads it, and the finalize job refuses a package whose page stamp and version disagree:

  FAIL: the package carries alhayat-room-web-1.5.314 but publishes under 1.5.313 - the page inside it
  came from a different tree than the package it was put in

Run 52147744776 queued behind an earlier cut of the same version while the site deployed 1.5.314, and its
package carried the newer page under the older version. The refusal was right: a package should publish as
what it carries. But the red looked like a package defect, and the two things that actually failed - the
package's contents and the page's identity - were both fine.

The rule, in two halves:

- **Read the live page's stamp immediately before dispatching, not when the cut was planned.** The version
  the cut publishes under is the page's version at fetch time, so the dispatch names the page's current
  stamp or it names a version the payload will contradict minutes later.
- **A queued cut is a lost cut.** When a dispatch sits pending behind another run in the same concurrency
  group, cancel it and re-dispatch against the current stamp. Waiting on it buys the same red: the payload
  it will fetch has already moved.

## Adoption only helps inside a window, and the window is measured in minutes

Measured 2026-12-27 on LUCID. A publisher refuses to re-run a version whose draft its own earlier attempt left
behind; the third answer, adoptable, was written so a retry is not blocked by its own failure. It matches the
draft's payload and source commit, then asks whether the harness diff between the two attempts could change a
byte of the artifact.

On three real LUCID drafts - 1.10.178, 1.10.176, 1.10.174 - the answer was BUILD-TIME every time. Repository-
wide that was 283 paths for 1.10.178; scoped to the product it was 21, and those 21 included
lucid-desk-src/package.json, lucid-web/app.js and desktop-release.yml. So the refusal was right, and adoption
would not have saved a rebuild once.

The finding is not that adoption is clever enough or not. It is that adoption can only ever help while the
product's own tree and the shared shell are unchanged, and with several lanes pushing to one repository that
window is minutes. A release cut that takes its identity from whatever main is when a leg starts will therefore
almost always be un-adoptable an hour later.

The rule that follows: a cut's identity should come from a commit that is already fixed when the cut is
dispatched - the publisher pins source_sha for the app tree already, and the harness commit is the one that
moves - so that "the same version, the same bytes" is a property of the dispatch rather than a hope about the
clock.

## A tracked copy of a generated file is a second source, and it lags

Measured 2026-12-27 on the room. `alhayat-room/deploy/room-server.js` is tracked, and `build.sh` rewrites it with
`cp server/room-server.js deploy/room-server.js` on every build, so the committed copy is whatever the last build
happened to leave: it was ten lines behind its source, missing the `/ws` route that answers 401 before it looks at
the Upgrade header. A deploy is not affected, because the build rewrites the file first, but anyone reading the
tree instead of the build sees a route that is not there. A generated file belongs out of the tree or out of the
build's way, never in both.

## A check that must observe a deploy has a waiting problem, not a truth problem

Written 2026-12-29, after three checks in one morning redded work that was correct because each read once and
immediately:

- the feed checks waited inside a publish for a row that a generation takes 25 to 40 minutes to write (room's
  Android 1.5.335 read 1.5.329 forty-five times for 884s; the room's mac-only finish looked for a release event on
  a re-publish that causes none). Fixed by proving the ask and the queue instead of the arrival -
  tools/release/feed-ask-verify.sh.
- the console deploy read the host at 07:36:53Z, got the previous page (425378 bytes, b06edf74...), and failed;
  three minutes later the host served the declared page (425836 bytes, 0f1e933f...) byte for byte. The deploy was
  atomic and correct; the read was early. Fixed by asking again for a short bound -
  .github/workflows/ident-console-deploy.yml, "The host serves the page the commit declared".

The rule: **a check that must observe a deploy waits a bounded time or reports could-not-measure. It never calls
"not yet" a mismatch.**

What that means in practice:

- A single read cannot tell "wrong" from "not yet". If the check's subject is something a deploy or a generation
  produces, the first read is a sample, not a verdict.
- The wait is short and it says what it is doing: "the host answered the previous bytes; asking again for up to N
  seconds". A reader must be able to see that the check is waiting rather than failing.
- The bound is a judgement about the world, not a way to make a red go away: a deploy that has not landed in a few
  minutes is a real finding, and raising N only moves the red.
- Better than waiting: prove the thing the caller can actually establish. A publish can prove it asked and that a
  generation which can carry its release is queued; it cannot prove the row arrived. Say which of the two the check
  proves, in the sentence it prints.
- A check that could not look has not passed: exit 3, COULD-NOT-RUN, never a silent green.

## A proof run against a reverted file looks exactly like a proof that failed.

Measured 2026-12-29 while proving a new refusal message in orion-web's `tools/check-tree.mjs`. The edit was
parked with `git stash` so the tree could be made clean for two planted fixtures. A later `git reset --hard`
discarded the stash with the edit inside it, and the next two fixture runs executed the **unpatched** file.

Both runs printed the old message. Read as evidence, that says "the new branch did not fire" - and the natural
next move is to debug the branch. The branch was fine; the file under test did not contain it. The only thing
that caught it was noticing the sentence I expected was absent *entirely* rather than wrong, then grepping the
file for it. It was re-applied from a saved copy and both branches proved properly.

  a fixture that runs against a reverted file is silent, and its output is plausible: the old behaviour, in the
  old words, with a clean exit. Before debugging a proof that did not fire, confirm the file under test still
  contains the change - grep for the new sentence, diff the file, or run the tool's own self-test - and only
  then read the result.

  park an edit as a patch file (`git diff > /tmp/name.patch`) when the tree has to be clean for a fixture, not as
  a stash. A stash is invisible state that a reset can eat, and when it goes the loss is silent; a patch file is
  a thing you can see, re-apply, and check by line count. A proof is only about the code if the code is there.

## A commit that moves a content-addressed file must move the record that names it

The commit was titled "a pack keeps its own serialisation, so a fill no longer moves bytes it did not touch". It
moved 8,678 bytes, by re-serialising `lang/ar.json` from one line to pretty-printed indent 1: 1,329 keys in both
files, 0 added, 0 removed, 0 values changed. Nothing was wrong with the pack and nothing was wrong with the
intent - the record was the part it forgot.

`SHELL-PROVENANCE.json` went on naming `c0dcbbec...` at 86,668 bytes while the file was `7c9e6a76...` at 95,346,
so the ISO build refused with "SHELL PROVENANCE FAILED: lang/ar.json is 7c9e6a7669ff4bbd, recorded
c0dcbbec70824e6b" - a red that reads as a broken translation and is a stale receipt. The same file stopped the
re-vendor for the same reason on the same day, which is what a forgotten record looks like from the outside: two
unrelated failures with one cause.

Two rules follow, and the second is the one that keeps being missed:
- a commit that touches a file whose hash is recorded must touch the record in the same commit; and
- a refusal that prints two hashes must print the path, both sizes, and which of the two is the file on disk, or
  the reader has to guess which of 1,746 files moved.

## A red about a host must name the file:line it read the host from, or it is a guess wearing a red's clothes.

Measured 2026-12-30. A standing red said "EON'S SERVED PAGE CARRIES NO BUILD META", and named two hosts:
`aethoneon.pages.dev` and `eon.aethongroup.com`. Neither is EON's address. The first does not resolve at all
(`curl: (6) Could not resolve host`). The second answers 302 and lands on `https://www.aethonenergy.com/`, which
titles itself "Aethon Energy" and describes "a private investment firm focused on asymmetric opportunities in the
energy industry" - a different company that owns a different domain. The host the workflow actually reads is
`aethon-eon.pages.dev`, named at six places in `eon-android-build.yml` (lines 201, 255, 278, 373, 752, 779), and
it serves `<meta name="build" content="a76bb431204e">` with a `version.json` naming version 1.12.38 and
source_commit 72e89302. The page the red said carried no build stamp had carried one all along.

Neither invented name appears in this repository, in `aethongroup/eon`, or in the user's memory. They were not
carried from a stale table - they were made up by the measurement, most likely by the pattern
`<product>pages.dev` and `<product>.aethongroup.com`, and then written down as if they had been read. A red is an
instrument reading; an instrument that invents the name of the thing it measured is not measuring. The cost is
concrete: the red blocked EON's plant proof run for hours, and it took one `curl` of the host the workflow names
to dissolve it.

  a red about a host, a page, a URL or a version quotes the file:line or the run id it read that fact from. If it
  cannot, it is reported as a guess and never as a red. A hostname that appears nowhere in the tree is not
  evidence about the tree, and one that does not resolve is a measurement of the resolver, not of the product.

The same sweep found a second, quieter defect in the same family: `aethongroup.com` is not ours either. It resolves
to porkbun hosting and redirects to the investment firm above, and `aethon.group` belongs to a construction
consultancy. Our surfaces are `*.pages.dev`. Thirty-six user-agent strings in `tools/` still name
`+https://datumhq.pages.dev` as our contact URL, and two committer identities use an address at that domain
(`orion-android.yml:1316`, `nur-web/deploy.sh:642`). None of them is a link a visitor follows - checked the live
pages, the install page and every release body in six repositories, and none carries the domain - but a contact
URL that lands on someone else's business is a fact worth fixing on purpose rather than by accident.

## A dispatch's exit code answers a request, not a run (2027-01-02)

Measured in the release chain's preflight, run 53272753402. It printed `LEG windows: cortex-desk-584.yml -f
publish=true -f expected_app_md5=` and 236 ms later refused with `LEG windows: it concluded success, and
cortex-desktop-v5.162.46 could not be read back, so the asset it claims to have attached was not seen`. Nothing
had been dispatched: the job was a dry run, and `cortex-desk-584.yml`'s three most recent runs were all from the
day before. The sentence named a missing release, and the missing thing was the run, so a reader went looking in
the wrong place - which is what a false red costs even when nobody acts on it.

The chain's real path was already right: `dispatch_leg` takes the run id the dispatch creates, refuses when no run
appears within 60s, and reads that run's own conclusion. The dry run skipped the dispatch and then called the
read-back anyway, which is the whole defect - it graded a release against a run that did not exist.

  a dispatch's exit code says the request was accepted and nothing about whether anything ran. A check whose
  answer is about the request has to go and read the thing: take the id, read that id's own verdict, and make a
  dispatch that produced no run a could-not-run naming the workflow and the reason. The same rule decides what a
  plan may assume: a plan may name what a leg will create, and only a read-back after that leg may treat it as
  existing.

The record half of the same lesson, kept because it gets re-learned otherwise: `tools/ci/surface-deployments.jsonl`
is written by the deploy itself through `tools/ci/commit-record.sh`, which pushes its line to
`refs/records/<surface>` and not to main - `tools/ci/fold-records.sh` is the only writer of the file on main.
That is why a release could never fetch the record commit: it lives on a ref, not a branch, so a deploy that read
`HEAD` after the record commit named a sha the release's checkout answered 422 for. The commit a release is cut
from is taken once, from the environment the workflow sets for the commit it checked out
(`tools/release/dispatch-sha.sh`), and never re-read after anything has committed into the same tree.

## Ancestry is a fact about the repository; fetchability is not (2027-01-02)

The contrast case to the rule above, written down because the rule is easy to over-apply. `deploy-prism.sh` asks
two commit questions and only one of them was wrong:

  - "is the published commit an ancestor of this tree" (line 875) is answered from local history with
    `git merge-base --is-ancestor`, and that is right. A commit that is in the clone came from origin, so its
    ancestry is a fact about the repository. The API is asked only when one of the two commits is not local, and a
    shallow clone reports `unknown` rather than `older`, because a missing connecting path is not a verdict.
  - "can the release fetch this sha" was answered with `git cat-file -e` in the clone, and that was wrong: a
    commit made minutes earlier by `commit-record.sh` always passes it, while the release's own checkout cannot
    use a commit that sits on `refs/records/<surface>`. It is answered by asking the repository through the API,
    the same question the release asks, before anything is dispatched.

  a local answer is the right one when the question is about history the clone shares with the repository, and
  the wrong one when the question is about what the repository can hand to somebody else. Before applying the
  "ask the repository" rule to a guard, ask which of the two it is - applying it to an ancestry check replaces a
  fact with a network call and a guess.

## Which credential holds which verb (2027-01-02)

Every press on 2 January needed another lane's token: this lane can read a run, read a release and land a commit, and cannot dispatch a workflow. That is not an accident of one token - it is the fleet's credential map, and the map had to be rebuilt from memory three times in one morning. So here it is, measured rather than remembered, with the probe beside each line.

  what was asked                                    land-lane token      how it was measured
  ------------------------------------------------- -------------------- ------------------------------------------
  push a commit to aethon-desktop                   yes                  land_patch.py landed 15 commits today
  push a commit to orion-os                         yes                  0086 and 0087 landed
  read releases / read action runs                  yes                  200 on aethon-desktop, orion-os, orion-web
  DISPATCH a workflow                               NO - 403             POST /actions/workflows/<wf>/dispatches
                                                                         "Resource not accessible by personal access token"
  list a repository's Actions secrets               NO - 403             GET /actions/secrets
  read maktab-library, almahdy, site-datum,         NO - 404             GET /repos/aethongroup/<repo>/actions/workflows
    majlis, nur-web

Two facts in that table are worth more than the rest. The first is the 403 on dispatch: it is the verb this lane needs most and does not have, so every release press in this fleet is somebody else's keystroke - the Rooms lane holds a token that can dispatch, and that is the only reason today's chain runs at all. The second is the 404s: tools/release/lane-credentials.md says this token carries "Contents, Workflows and Actions read and write on eight repositories", and the measured set is three. A documented grant and a measured grant are two different things, and only the second one can be relied on.

  a refusal that is about permission names the verb and the credential it asked with - "403 on workflow dispatch with the land-lane token", not "could not press". A map of which credential holds which verb belongs in this file, updated by probing it, because the alternative is what happened today: five separate lanes each discovering the same wall as a separate accident.

What this file cannot answer, stated so nobody assumes it did: which credential holds the deploy key. Nothing in aethon-desktop's workflows reads a deploy key - the key-shaped secrets there are Android keystores (FORGE_*, MAJLIS_*, AH_*, SENTRIX_*) - and the fleet publisher is `secrets.RELEASE_TOKEN`, referenced 502 times, whose value no lane can read and whose grant no lane can list (GET /actions/secrets is 403). That question is for the owner, and this paragraph is the reason to ask it once rather than five times.

## A reusable workflow's input can exist on one entry path and not the other (2027-01-02)

The page-stamp patch declared `page_stamp_from` under `on.workflow_dispatch.inputs`, and the caller that needed
it - alhayat-desktop.yml - calls the shared workflow with `uses:`. A caller's `with:` is checked against
`on.workflow_call.inputs`, so that call was a `startup_failure` before any job existed, with the sentence this
file already records for `credit` ("credit is not defined in the referenced workflow", run 48682674732). The
input was also pasted inside the neighbouring input's declaration, which is a different fault and the one
`workflows-can-run` caught by name: "found a duplicate key 'required' ... GitHub refuses the workflow".

Both faults are in the same 7 lines and only one of them has a check. `tools/ci/check-workflows.py` parses a
workflow file; it does not resolve the callers that call it. So the class is open across every `uses:` in the
repository: an input declared on the dispatch path only, or a `with:` key that names nothing on the call path,
is a startup_failure that no current check reads. The check to build is one pass over every `uses: ./.github/
workflows/<file>` caller, comparing each `with:` key against the called file's `on.workflow_call.inputs`. On the
list, not built.

  a workflow with two entry paths has two input lists, and the file that parses is not the file that is called.
  When a patch adds an input, the question is not "does the file parse" but "which block does the caller read".

## A commit can reference a file it does not contain (2027-01-02)

`git apply` writes a new file as untracked and `git diff` does not show an untracked file, so a patch whose diff
includes new files lands half of itself: the workflow that calls the script, and not the script. That is what
happened to `tools/release/pack-desktop-version.sh` - 04ac08a19 landed the payload step that runs it, and the
file did not exist on main until 2327f02dd a minute later. The workflow was parseable, the step looked complete,
and the next press would have failed on "No such file or directory" in the step that exists to unblock a press.

The read-back caught it (the commit's own file list is the check), but a read-back is a person remembering to
look. The landing procedure should refuse instead: after `git apply`, every path the resulting commit adds or
modifies must be tracked and present, or nothing is committed. `git add -N` before `git diff` is the workaround,
and it is exactly the kind of step a lane forgets under time pressure.

  a patch that adds a file is two things to get right - the bytes and the index - and the index is the half that
  fails silently. Read the commit's file list back, and make the land path compare it with the patch's.

## A run's reason now outlives its log, and where the proof of that lives (2027-01-02)

Logs expire and the reason goes with them: run 52503758134's own page says its logs have expired and its
artifact list is empty, and a 1 January artifact expires on 4 January. `tools/ci/failure-summary.sh` runs a
gate and writes its own sentence into the run summary, which never expires - the label, the exit code, the
first line that reads like a refusal, and the last 40 lines. It keeps the gate's exit code, and it says so
when a gate printed nothing or when there is no summary file to write, because both of those are the cases
that would otherwise pass silently.

Three things measured while proving it, which the next person will hit:

  - the summary is not in the API. A job's check-run `output.summary` is empty and the run page fetched
    without a session carries none of it; it has to be read in a browser. Run 53280047358 (branch
    `proof-failure-summary`) is the proof: the step failed with exit 3 and its rendered summary reads
    "the proof gate failed (exit 3)" and "First refusal: FAIL: this is the sentence that must survive the
    log expiring".
  - a design that would carry the sentence is not a proof that it did. The first attempt at that proof
    never queued a job at all: `run: echo "FAIL: ..."` is a YAML mapping error, and check-workflows.py
    refused the file first - a gate answering a question about the file, which in that case was the right
    question.
  - retention is not a per-workflow setting. Checks, runs, logs and artifacts are retained per repository
    (or per organization) under Settings, and the only per-workflow knob is `retention-days` on an
    `upload-artifact` step. If longer retention is ever needed it is an admin change on the repository or
    the organization - there is no workflow knob to go looking for, and the summary is the durable copy
    until somebody makes that change.

## A bite has to revert the behaviour and keep the test (2027-01-02)

Proving that a new case can go red is not the same as running it without the fix, because the usual way to
remove a fix - `git stash` - removes the test that came in the same patch. The suite then passes, the exit code
is 0, and the proof reads as a green when nothing was ever asked. Measured on the feed's rebuild comparison:
stashing the whole patch left the self-test green, and reverting only `payload-ahead-of-site.mjs` while keeping
`derive-downloads.mjs` (which carries the case) made it exit 1 with "THE PLANTED CASE: a row level with the site
but built from another build did not say so".

  a test cannot fail while it is stashed beside the code it tests. To see it bite, revert the behaviour and
  keep the test - `git stash push <the file that decides>` - and if the two live in one file, the case belongs
  in a file the fix does not touch, or it cannot be shown red at all.

## A tracked document may carry only what the tree decides (2027-01-02)

The rule that generated the day's last three fixes, stated once so the next field it meets is recognised.
A committed document is compared with a fresh build of the same tree - by the deploy's "the tree is the build
of its own source" step, by tools/ci/generated-tree-rule.sh, by every lane that regenerates a carrier. Anything
in it that moves with the RUN instead of with the tree makes that comparison refuse, and the refusal is
correct: the document a second build produces is not the document the commit carries.

Measured three times in one afternoon on CORTEX's manifest and version:

  - `source_commit` in manifest-files.json was carried forward whenever the id did not move, so the host served
    a document naming a commit that had not deployed it (e864c77e under a deploy of de6d39e9).
  - `built_at` in the same file broke the deploy outright: the manifest regenerated at a landing commit carried
    a local commit's date, the runner's build carried the checkout's date, and run 53282010403 refused with one
    line different.
  - `version.json` gets away with both only because the deploy's check excludes exactly those two fields - which
    is the same rule, applied by hand, and the reason tools/ci/generated-tree-rule.sh needs
    `--mask-key version.json:source_commit`.

  what a committed document may carry is what the tree decides: ids, hashes, counts, lists, versions. A commit
  and a clock are facts about the run; they belong in the document the deploy writes, and nowhere a commit has
  to reproduce.

## The API answers a question about the person; the push answers about the token (2027-01-02)

Asked which repositories this lane can push to, `GET /user/repos` answers `permissions: {push: true, admin: true}`
for all thirteen in the org - because that field reports the authenticated user's role, not what the credential
may do. A lane that answered from it would have said yes to every repository and been wrong eleven times. The
measurement that counts is a dry-run push per remote:

  git push --dry-run "https://x-access-token:$TOKEN@github.com/$ORG/$repo.git" HEAD:refs/heads/lane-probe

which answers two and refuses eleven with "Permission to aethongroup/<repo>.git denied to aethongroup" - a
repository-selection refusal, not a scope error, because the token is fine-grained and scoped to named repos.

  when the question is what a credential may do, ask the credential with the operation it would perform. An API
  field about the user's role is a different question wearing the same name, and the vault is a third: a stored
  PAT is real and unusable by an agent, because the vault fills website logins and never shows a value.

## An exception instead of a fix

`tools/ci/lint-host-construction.py` exists because a host built by joining a product name to a suffix is a host
that appears in no file: a red about `aethoneon.pages.dev` cannot be checked by reading the tree, and a
construction that goes stale fails in every reader at once. The allowlist beside it is for the cases where the
construction IS the subject - a workflow that retires a host by name, a deploy guard whose address carries the
deployment id it is checking.

Two entries were not that. `datum-tr-deploy-from-source.yml` called `https://$WORKER.aethongroup.workers.dev` in
two probes, and `almahdy-gate-store.yml` called `https://$PROJECT.pages.dev/api/fresh` and `/api/login` while two
reads further down the same file already named `https://almahdy-store-gate.pages.dev` in full - one address in
two shapes. Both entries carried a careful sentence explaining the construction and both were wrong in the same
way: **an allowlist entry with a good reason is still an exception instead of a fix.** The reason described what
the file did; it did not make what the file did right. Both are now written addresses, and both entries are
deleted, which is the only proof an allowlist entry ever retires.

Where the address went, and the rule that decides it: `datum-tr`'s is in the workflow's own `env`, not in
`tools/release/product-hosts.json`, because that lane checks out `aethongroup/majlis` and not this repository, so
reading the host from a file would cost a 562 MB checkout to read one string. **A host read from a file is only
better than a host written in a file if reading it is cheap.** `product-hosts.json`'s own note already records a
workflow's env as a committed place for a host, which is where datum-hub's two live.

Read the lint's verdict line, not its silence: `0 files build a host by hand, 9 of 9 sites allowlisted, 0 entries
stale` is a clean read. A count that stays the same while the reasons grow is a list of intentions.

## Deleting a declaration is only half a change; the other half is the consequence

`f51087b8` deleted `allow_missing` on 2027-01-02, so no dispatch could name macOS absent before anything was
tried. That is the declaration gone. What makes the deletion safe is the consequence, and it is worth writing down
where it lives because it is four steps in one step's script and none of them is visible from the input's absence:

- `desktop-release.yml`'s mac job is `if: (inputs.platforms == 'all' || inputs.platforms == 'mac')`, so on a
  release it is always attempted. `platforms` is a choice of `all|linux|windows|mac|none`, never a list, so no
  caller can spell "everything except mac".
- finalize reads `needs.mac.result` and decides with no input: `success|skipped` means nothing is missing,
  `cancelled|timed_out|abandoned` means no runner ran our code and the release names macOS as the one platform it
  does not carry, and any other value (a leg that ran and failed) publishes nothing.
- a `cancelled` or `abandoned` leg is then asked whether a runner was ever assigned; if none was, `MAC_RESULT`
  becomes `queued and never got a runner`, and the retry guard fires: the FIRST refusal is a red that says
  dispatch again with `mac_retry=true`, and only the SECOND earns the waiver, with the note saying it was tried
  twice.
- `publish-gate.sh` refuses a mac that was never dispatched at all, because a platform that was never built
  cannot be declared absent as if a runner had been refused.

The lesson is not "the consequence is written". It is that **an input's absence reads as safety while the
consequence is four branches away in another file**, and only reading the branches tells you which of the two you
have. The one branch worth watching: `timed_out` is waived on its first occurrence, because it is grouped with
`cancelled` as "the machine, not the app" - but a leg that held a runner for sixty minutes is not obviously the
machine, and nothing distinguishes a hung runner from a hung build there.

## A product with its own workflow is not covered by a fix to the shared one

IDENT's mac feed row said "no hosted macOS runner was assigned" while every other product's mac was explained by
the declaration. The answer is that IDENT does not go through the shared release: it has
`.github/workflows/ident-mac-release.yml` and `ident-desktop-release.yml` of its own. So nothing done to
`desktop-release.yml` - the deletion, the retry guard, the missing-platform sentence - reaches it, and its cause is
its own to find. A fleet-wide rule holds for the lanes that read the shared file, and "every product" is a claim
about which files a product runs, not about which products exist.
