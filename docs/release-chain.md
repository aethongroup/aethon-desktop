# The release chain: a release becomes a served download in four steps

**Where the EON lane stands, 2026-12-17 16:25 EET: tree 1.12.30, site 1.12.29, shipped APK 1.12.28 - three
numbers that move together or not at all.** They are stopped here because the site deploy refuses at its
credential step before it builds anything (`secrets.AETHON_DESKTOP_TOKEN` answers HTTP 401), so the site
cannot promote, the desktop cut's own guard refuses a version the site is not serving, and the APK gate
holds its payload to that same live stamp. Nothing downstream of the site can move until it does, and
nothing here is touched by hand to get around it.

Written 2026-12-14, after a release published ninety seconds after a feed generation blocked a site
deploy for an hour while looking like four unrelated gate failures.

A release is not served when it is published. It is served when four things have happened, in this
order, each in its own workflow, each reading what the one before it wrote. Doing any of them by hand
breaks the receipt that makes the next one legitimate.

## 1. The feed

`downloads-page.yml` (dispatch or push to its paths) runs `tools/release/derive-downloads.mjs` and
publishes the download page, `versions.json`, the per-product `/version` documents, and the router's
static `/latest` table. It reads the GitHub releases, so a release published one minute after it runs
is not in it.

The feed carries the moment it was generated. Everything downstream compares against that moment, so
the timestamp is the thing to read first when a row looks stale.

## 2. The router

`dl-worker-push-deploy.yml` deploys the Worker and its static table, then proves it: every `/latest`
row must hand back the tag and file `/version` names for the same product and platform. Its own
readback is what turns a deploy into evidence - and a failed readback rolls the Worker back to the
version that was serving.

The deploy builds a PINNED commit: it waits for main to go quiet and pins the newest commit, so the
tree it builds carries the push that triggered it plus anything that landed while it waited. It
refuses if the triggering commit is not in the pinned commit's history, which is the one case where
that property breaks.

## 3. The pins

`pins-follow-releases.yml` compares the site's pin table against what the ROUTES answer and moves a
pin only when they disagree. It commits as the CI identity and writes a receipt into the site's
`tools/pins-at.json`: `{pins_at, run, source_sha}` - when it resolved, which run did it, and which
site tree that run judged.

That receipt is what lets a hand-written pin file through the site's author gate, and the gate proves
it rather than believing it: the run is queried and must be completed and green, `source_sha` must be
an ancestor of the tree being deployed, and `install/versions.json` must be byte-identical between
them. A run that reports success with no job of its own is refused - a run that never started is not
a run that passed.

## 4. The site

`tools/deploy.sh` in the site repository runs the gates and publishes. Two of them decide whether a
release that exists can be served:

- **built not served** compares the site's feed against the RELEASES. A row behind a build that exists
  and that the baseline does not name is a stop, with the row named and the reason: usually "the next
  generation carries it, and this is not a row the feed could have known".
- **look digest** compares the built tree against the live site and refuses a look change. A change a
  person has decided is right goes through a CLASS - `LOOK_ALLOW_CLASS=i18n` - which names what
  changed and refuses everything outside it. It is never a path and never a free-text reason.

## What this means when a deploy will not go

Read the timestamps before the gates. If the newest release was published after the feed's
`generated` moment, the answer is not a gate fix: it is step 1, then 2, then 3, then 4.

Do not regenerate the feed by hand to skip the wait. A hand-moved pin has no receipt for the tree it
creates, and the site's author gate will refuse it - correctly, because a pin decides what the store
tells a person to install.

## Two things that cost an hour each, so the next person does not pay again

**A run that measures early and acts late races itself.** Twice on 2026-12-14. The route watch measured the deployed router before its own deploy of the same commit finished, and went red on a router that was already right. The site job generated its feed at 23:46:53Z, a publish landed at 23:48:03Z, and the deploy ran at 23:57:26Z on the tree from eleven minutes earlier - the built-not-served gate then stopped it, correctly, for a race the run created. Both are the same shape: the reading was true when it was taken and false by the time it was acted on. The fix is not a longer timeout, it is to re-read the fact at the moment of acting - the site job now asks the releases again immediately before it deploys, and regenerates rather than deploying a tree a publish has overtaken.

**A guard called from two places drifts.** The site deploy and the downloads page both run the site's
`tools/deploy.sh`, which carries the look digest guard. One call site passed the class and the other
passed nothing, so the same 66 locale files were allowed in one place and refused in the other, and the
refusal named no class because none was given. The guard was never wrong. When a guard takes an argument,
give it one entry point - a script or a composite action both call sites use - so the arguments cannot
differ. A guard called correctly in one place and incorrectly in another fails wordlessly in the second,
because the second is the one nobody reads.

**A local publish cannot finish on the task harness.** Four runs reached the last gate green and then the
process was reaped when the shell call that launched it ended; `setsid` does not save it. Nothing after
the final gate is ever logged, so a local run is good for the gates and the byte checks and not for the
publish. Publish from the CI job, and use the local run to find out what the gates think.

**Clearing a queue cancels other lanes' work.** On 2026-12-14 four download-page runs were cancelled
because they could only fail on a guard with no class. One of them was the feed rebuild the EON site
deploy was waiting on by run id, so EON's own release went red with a correct `COULD-NOT-RUN` naming a
cancel it had nothing to do with. Before cancelling anything shared, list what waits on it. A run other
runs wait on - the feed rebuild, the pins - is infrastructure and is refused by
`tools/ci/cancel-run.mjs`, which cancels nothing without `--yes` and never cancels those two at all.

**Wait for the feed, not for the run that writes it.** A lane that cuts a release needs one fact: the
feed names that release for that platform. Watching the run id it was handed borrows another
workflow's identity, and that run can be replaced in a serialised queue - on 2026-12-14 the EON deploy
watched a run that had been evicted while queued and reported a could-not-run about work that was
never going to happen. `tools/release/wait-for-feed.mjs --product <p> --os <o> --expect-tag <tag>`
waits on the served bytes with a ceiling, and when it gives up it says what the feed still names.

## A value read once is stale by the time it is used

Read it again at the moment of use, and refuse if it moved.

This is the same defect wearing four different coats on 2026-12-14, and each one looked like its own bug
until they were put side by side:

* **A certificate compared as a formatted string rather than as a digest.** The bytes were right and the
  comparison was about the printing, so a correct certificate failed and a wrong one could have passed.
* **A version carried across a dispatch while the site moved.** `web-drift.yml` read the live version once
  at the top of the job and used that reading at the bottom, so run 49269670811 was created with
  version=1.10.36 while the site served 1.10.37. The receiving gate caught it; a near-miss is not a save.
* **A packaging path resolved from a directory the tool does not resolve from.** The path was correct
  where it was written and wrong where it was read.
* **A version read at the top of a job and used at the bottom.** The same shape as the second, in a
  different workflow, which is how you know the shape is the class and not the file.

None of these is about workflows, and all of them are about a fact captured earlier than the decision it
feeds. The repair is the same each time: take the reading where the decision is made, and when it has
moved, say both numbers and stop - `COULD-NOT-RUN` when the reading itself failed, `NOT APPLICABLE` when
the reading says the work is already done by someone else. A stale value does not fail loudly; it fails
somewhere else, later, in a lane that has to work out why.

**And "not applicable" is a fourth answer, not a synonym for either of the other three.** A gate that
stands down because the artifact says there is nothing left to do - a tag already published, a baseline
already carrying this build - has not passed and has not been skipped. It exits 4, `gate-exit.sh` turns
that into a notice, and the word stops the next reader treating it as a pass or a silent skip.

**The router and the document are two answers to the same question.** `/latest/<product>/<os>` is a
static rule regenerated when the rules deploy; `/version/<product>/<os>` is a document the Worker serves
from its own store. On 2026-12-14 they separated for ident/windows and the window check caught it:

    0s, 60s, 120s   version=ident-v2.2.45  latest=ident-v2.2.45  agree
    300s, 360s      version=ident-v2.2.45  latest=ident-v2.2.46  DISAGREE
      tag: /version names ident-v2.2.45, /latest names ident-v2.2.46
      bytes: the first 4 MB hashes 0b66117fe6d5131a from /version and 90a6cbb3704e2321 from /latest

An updater following `/version` fetched the older installer while the download page's button gave the
newer one, and nothing said so. The other seven products agreed at every step, which is what made it a
finding rather than noise.

The fix is not a second mechanism that refreshes the second copy - that is how two answers came to exist.
`/version` should read the same source the rules are cut from, so there is one source and two
presentations of it.

Related, and it makes a stale answer last longer: the static `/latest` rules are answered by the edge
before the Worker's code runs, so they carry no cache-control at all - "no cache-control on 5 of 5
step(s)" in that same run. A stale `/latest` can therefore also be cached downstream for its own
lifetime, and the 2026-12-11 defect was exactly that: a 300-second cached redirect.

## A ref is 40 hex characters, and gh prints the error body on stdout

Met four times now, in four files, each time as if it were new. `gh api .../git/ref/tags/<tag>` answers a
missing tag with 404 and prints `{"message":"Not Found",...}` **on stdout**, so any code that captures
that output and tests it for emptiness gets a value where there is no ref. Measured 2026-12-14 on EON's
1.12.24 desktop cut: `desktop-release.yml` read the 404 body into `TAG_REF_SHA`, the guard below it
concluded the tag already named another tree, and refused a tag that did not exist yet - windows and
linux had built green in that run and nothing was published. The same shape had already cost LUCID
1.10.20 a build (the body was "deleted", answered 422, and killed a good release), and `lucid-desktop.yml`
tested the tip of main with `-z` alone, which accepts any non-empty body as a sha.

The rule, and it belongs in every file that reads a ref:

    RAW=$(gh api ".../git/ref/..." --jq '.object.sha' 2>/dev/null || true)
    SHA="$RAW"; case "$SHA" in *[!0-9a-f]*) SHA="";; esac
    [ "${#SHA}" -eq 40 ] || SHA=""
    [ -n "$SHA" ] || { echo "FAIL: no ref ... (the read answered: $RAW)"; exit 1; }

Two habits come with it. A failed read has to say so in a sentence the log carries, because `set -e` on
a command substitution stops the step with no message and leaves the reader reverse-engineering a red
step. And a check has to be the same kind of thing as what it measures: a body is not a sha, an emptiness
test is not a shape test, and a static JSON route is not a Function.

## Records carry no digest, and installables must

Decided 2026-12-17, when a release audit asked why `build-identity-<container>.json` and the Windows
first-install probe log had no `.sha256` beside them while every installer did.

Every installable - the APK, the AppImage, the deb, both dmgs, the Windows installer - carries a
`.sha256` asset that names the file it digests, and the feed row repeats that digest. A record does not:
a build identity or a probe log is evidence about a build, read by a person or by a script that opens
it, and it is never the thing a client downloads and runs. Digesting it would imply it is an artifact
whose bytes must be preserved, which is not what it is for - and a digest that nobody verifies is a
claim, not a check.

So: no digest on records, and that is deliberate rather than an omission. If a record ever becomes
something a machine fetches and trusts, it becomes an installable for this purpose and gets a digest
in the same commit that makes it one.
