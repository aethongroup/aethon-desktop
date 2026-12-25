# Every host we serve, and what a missing path does there

Measured 2026-12-09 between 05:19 and 05:22 EET, from the route table and the Pages and Workers APIs,
not from memory.

**The rule this file follows.** A host is shell-serving only for the path shapes actually measured, and
every verdict carries its shape. Every host gets two probes: one asset-shaped (a path with an extension,
`/__aethon_probe_missing.js`) and one extension-less (`/__aethon_probe_route`). Redirects are not
followed, so a 301 or 302 is reported as a redirect rather than as the root it points at. An earlier
survey of these hosts followed redirects and counted five redirects as shell hosts; that is the mistake
this shape column exists to prevent.

49 hosts: 34 Pages projects, 15 Workers. Three requests each (root, asset shape, route shape), 0.25s
apart. The asset shape is the one that matters: a request for a `.js` or `.png` that comes back as the
document is how a browser or an APK ends up parsing HTML as code.

**Sizes are bytes, measured 2026-12-09 at 05:30 EET**, one request per host. An earlier version of this
file carried character counts - the length of the decoded document - which understate any page with
Arabic or other non-ASCII text: aethonforge read 478,871 characters and is 498,574 bytes, and the look
variants are 15 KB larger than the numbers first reported. Its owner caught the difference. Same page,
correct unit.

## Shell for both shapes - 18

200 with the root document byte for byte, for an asset path and for a route path.

    aethon-look1 .. aethon-look12   (12)
    aethonforge.pages.dev
    astra-0705b83f.pages.dev
    datum-button-sheet.pages.dev
    datum-marks.pages.dev
    lucid-aethon.pages.dev
    prism-axd.pages.dev

## Shell for the asset shape only - 1

    aethon-eon.pages.dev    200 + shell for a .js path; 404 application/json for a route path

This is the shape every host should have once it has a 404.html: the asset miss is a real 404.

## Honest 404 for both shapes - 22

    almahdy-store.pages.dev          cortex-datum.pages.dev (JSON for assets, a page for routes)
    datum-dl.pages.dev               datum-legal.pages.dev
    datum-policies.pages.dev         datumhq.pages.dev
    mishkatquran.pages.dev           nur-bpc.pages.dev
    orion-2t5.pages.dev              redline-monitor.pages.dev
    aethon-api, aethon-dl, datum-dl, datum-tr, forge-publish, omniverse-api,
    orion-setup, sentrix (Workers)   damp-field-971d, polished-mountain-6826,
                                     rapid-poetry-9def, weathered-heart-1448 (the four bods AI)

## Redirect - 5

    301: aethongroup, datumgroup, getdatum, overdrive-aethon
    302: orion-setup.pages.dev

## API-gated - 3

    aethon-translate, aethon-translate-lab   405 on GET
    cortex-cloud-api                         401 unauthenticated

## Addresses that moved - do not re-add the old one

- **CORTEX**: live at `cortex-datum.pages.dev`. `omniverse-6av.pages.dev` was its old project; it does
  not resolve at all (checked 2026-12-12, DNS failure) and the project is deleted. It is still named in
  `functions/api/auth/_lib.js`'s origin allowlist and in `tools/clients/verify-clients.mjs`'s header as
  the deleted project a stale client row pointed at. Nothing on the live site links to it; the only
  remaining references are docs. If you are about to type it, type `cortex-datum.pages.dev`.
  What still trusted it, which the note above did not say: the deployed `cortex-cloud-api` Worker held
  `omniverse-6av.pages.dev` as its **only** allowed origin (found 2026-12-17 by live probe: it answered
  403 `origin_not_allowed` to `cortex-datum.pages.dev` and 200 to the dead host), so the auditor portal on
  the live site could not sign in at all - the origin gate runs before auth. A deletion note that names a
  dead address but not what still depended on it leaves the dependency live. The Worker config in this
  repo now takes a comma-separated `ALLOWED_ORIGINS` covering the web, desktop and Android origins; check
  the deployed var, not just the repo value, whenever this project is touched.
- **What a deletion note has to carry** (2026-12-17): the CORTEX move was recorded here on 2026-12-12, and the
  dead address still had three live dependents. The deployed `cortex-cloud-api` Worker trusted it as its only
  allowed origin. The `sentrix` Worker's program directory hands the CORTEX tile `https://omniverse-6av.pages.dev/`
  on the public page at `sentrix.aethongroup.workers.dev`, so a shipped app linked a host that does not resolve;
  that copy lives only in the deployed bundle, so the fix is a patch entry in
  `tools/release/sentrix-site/patch-site-worker.py`, which patches the live script at deploy time. And
  `tools/ci/surfaces.json` carried a second entry under the dead project's name, marked `not_on_this_account: true`
  with a note that the check cannot see it, so the fleet inventory declared a surface nothing serves next to the
  `cortex-datum` entry that had been correct all along; the dead entry is removed. When an address moves, the same
  note lists what still points at it.
- **The site's legal pages**: `datumhq.pages.dev/privacy` and `/terms` serve them. The old addresses
  `datum-legal.pages.dev/datum-site/privacy` and `/datum-site/terms` still answer, but only as a 301 to
  the site (followed on 2026-12-12). `datum-legal.pages.dev` still serves the IDENT product's own pages
  at `/ident/privacy` and `/ident/terms`, so the host is live - it is the `datum-site/` paths that moved.

## Notes that must survive a tidy-up

**The twelve aethon-look projects are a published video's link targets.** They are not experiments
anyone forgot. A task agent called "Site redesign options video"
(`agent-01M8SZC524XR570RD3H4KV1A7C`, created 2026-12-02 01:34:54 EET) created and deployed them in
three batches of four, minutes apart, as the live URLs a comparison video points at:

    2026-12-01 23:38:52-23:39:46 UTC   01:38-01:39 EET on 12-02
    2026-12-02 01:28:22-01:28:32 UTC   03:28 EET
    2026-12-02 11:40:21-11:40:36 UTC   13:40 EET

Their source is gone with that agent's working copy, and there is no reproducible build. **Do not
delete them and do not republish them.** If the video is published, those URLs are links in a public
post; removing a project breaks a link a person may still click. No source is not the same as no
owner, and here tidying up is the damage.

**Resolved 2026-12-12: all twelve were retired to a 301.** Every one of them still answered 200 with
the old title and between 121 and 126 visible "aethon" strings, so the choice had stopped being "keep
the video's previews" and become "keep twelve indexable pages carrying the old company name as the
first thing a search can find". A 301 answers the worry this note was written for - the video's links
still resolve, to the current product instead of a stale preview - and it is not a deletion, so
nothing a person saved answers 404. The retirement is `.github/workflows/retire-pages-host.yml`, one
rule per project: everything answers 301 to https://datumhq.pages.dev, with an index.html saying where
the address went for anything that does not follow a redirect. Nothing was reused from the old
projects; their source is still gone, and this is the one change that does not need it.

**astra-0705b83f.pages.dev is an orphan, and it has no reachable source.** 629 bytes, the "DATUM ASTRA"
wordmark, created 2026-11-29 09:51:23 UTC (11:51 EET), 21 deployments, the last at 2026-12-06 10:33:24
UTC. Nothing links to it, the site agent is not its owner, and ASTRA is not a product. It carries an old
brand. Left alone deliberately: removing it is the owner's decision, not ours.

**Re-read 2026-12-25, because an orphan nobody re-measures is an assumption.** The host still answers:
200, 629 bytes, `<title>DATUM ASTRA</title>`, `noindex,nofollow`, and no build stamp of any kind - so
nothing has rebuilt it since the last deployment above, and what it serves is the wordmark and nothing a
reader could use. Its source is not reachable from this repository or from anywhere the fleet can see: no
page tree, no deploy workflow of its own, and `aethongroup/astra` is not a repository that exists. The 27
references to the name in this tree are all release tooling that lists hosts, never a tree that builds
one. The product itself was stopped on 2026-11-29. So this is a host with no source, no lane that owns
it and no route pointing at it: a candidate for taking down rather than for rebuilding. Taking it down is
a Cloudflare-side action on the owner's account, so it waits for main to decide it with him - nothing in
this repository deletes it, and this note is the record a reader meets first.

**aethonforge.pages.dev is live, not an artifact.** 498,574 bytes, build `forge-v137`, md5
`3d9adda485c648aabd0d3e369702ff74`, 25 deployments, the most recent at 2026-12-09 01:39:29 UTC. It is
the only one of the twelve non-product hosts with a Pages Function, and the Function is not the cause
of its shell: its `functions/` holds API routes only (`api/ai`, `api/chat`, `api/code`, `api/forge`,
`api/health`, `api/ai-status`, `api/translate`, `api/_forms`, `api/_middleware`, `_llm.js`) with no
root `_middleware` and no catch-all, per its owner. The shell on every path is the same Pages SPA
fallback as the other sixteen, and a top-level `404.html` would end it there too.

It is also the example of what good looks like, and worth naming as one: aethonforge is deployed from
a committed repository - a `wrangler.toml` that names the project, a `scripts/ship.sh` that deploys
it, two gate sets in front - so its live bytes can be rebuilt from source. It is the only host found
tonight whose live bytes come from a repository rather than from somebody's working copy.

**aethon-eon.pages.dev cannot be attributed by time.** Created 2026-11-30 09:28:23 UTC but
undeployed until 2026-12-08 03:24:48 UTC, then 25 deployments in two days, the last at
2026-12-09 03:08:39 UTC (commit 52504b95, "1.12.9"). Every other host in this file can be named by
the minute it was made; this one cannot, because the project sat empty for eight days and there is no
creation-minute to read.

It is also the site that disagrees with its own product: EON shipped 1.12.9 on all five platforms
while aethon-eon.pages.dev serves build 0.84, and the repo holds only its Android bundle (1.12.11),
not the tree the site was deployed from. Recorded here rather than assumed; the owner is being asked
what the site claims.

**datum-button-sheet and datum-marks are single-sitting design pages.** The button sheet: 10,704
bytes, created 2026-12-06 23:59:06 UTC, six deployments in eighteen minutes, nothing since. The marks
page: 409,114 bytes, created 2026-12-05 18:07:15 UTC, two deployments, one file with no scripts and
261 in-page anchors, so it cannot serve an asset and cannot produce the HTML-as-code defect.

**The look variants are 400,500 to 405,777 bytes each**, all within 5 KB of one another, which is what
twelve variants of one page look like when a script walks a list.

## Where the 404.html goes

On a Pages project the route-shape shell is not a decision anyone made: it is what the asset server
does when the project has no `404.html`. The rule is one line and it has no exceptions: **a top-level
`404.html` makes every unmatched path a real 404, whether the project has a Pages Function or not.**
No policy file, no per-host reason.

None of the 19 shell-serving hosts has client-side routes. Checked for each: no `pushState`, no
`replaceState` used to navigate, no `popstate`, no `location.pathname` choosing content. The look
variants do route, but in the fragment (`#p/<page>`), which never reaches the server. So no host earns
an exception, and there is no reason file to write.

Staged, to ship with each product's next release rather than as a standalone deploy:

    prism/desk-src/app/404.html     in the tree the prism payload builds from
    lucid-web/404.html              in the tree the lucid payload builds from

The other 17 have no web tree in this repository. Deploying a tree assembled from the live file list
would drop `_worker.js` and `_headers`, which is the failure the deploy notes in both READMEs already
warn about, so they stay as they are until each has a committed source.

The build-side half of this is `tools/release/asset-refs.mjs`, called from `make-payload.mjs`: a payload
is refused if any reference in the web tree resolves to nothing, or to an HTML document where a script,
stylesheet, image, font or media file was asked for.

**CORTEX's source is in the tree, and its deploy path has no build step.** The site source is
`cortex/site-src/public` (157 files: the 154 served ones plus `_headers` and `_routes.json`), with
`cortex/site-src/functions` beside it and `tools/gen-routes.mjs` deciding routes. `tools/release/deploy-cortex.sh`
checks the tree, generates and checks `_routes.json`, uploads `public/` with wrangler, then reads the bytes
back off the host and compares them to what it uploaded. It does not build: the served bytes are
reproducible from the tree **by upload with a read-back proof**, not by build. Do not assume a build exists
for this host, and do not add one to satisfy a checklist.

**Two commits on this file's history are no-ops that say otherwise.** `8f306a05` and `17d086b2` claim to
reconstruct the CORTEX source from deployed bytes. They did not: `cortex/site-src/public` already held the
served tree byte for byte, and the net diff of those two commits is empty. The claim was made from a
directory listing of the tree root that found only CHANGELOG docs. Reverting the pair produces no change at
all, so the correction is this note rather than a revert. Read `git log` for them and know that their message
is wrong.

**A sync prints what would change before it changes anything.** Both directions, with counts, produced by
comparing the two trees rather than by reasoning about which side is newer. On 2026-12-10 the desk copy of
CORTEX carried 383 translations the source did not; a sync that pulled the source down over the desk tree
would have deleted all 383 and reported a clean sync. The comparison found it; care would not have.

## The hosts a person deploys by hand

Measured 2026-12-11 at 03:41Z, from the Pages API on account 958e5017e0e74e6858938ea978382ae9, one
deployments query per project, newest production record only. Five of these have no workflow at all and
a sixth has one that publishes only when a human dispatches it.

    host                          Pages project      newest production deploy   commit     trigger
    alhayat-789.pages.dev         alhayat            2026-12-11T03:38:27Z       fd117ed2   ad_hoc
    nur-bpc.pages.dev             nur                2026-12-11T03:38:35Z       22d955e8   ad_hoc
    almahdy-store.pages.dev       almahdy-store      2026-12-11T00:42:10Z       5cb6ef56   ad_hoc
    datum-legal.pages.dev         datum-legal        2026-12-11T01:35:09Z       5330cd16   ad_hoc
    redline-monitor.pages.dev     redline-monitor    2026-12-21T18:56:23Z       47964558   push:redline-site-deploy
    aethonforge.pages.dev         aethonforge        2026-12-11T00:31:50Z       a61374e2   ad_hoc

Three things this table says that the hostnames do not.

**Two project names are not their hostnames.** alhayat-789.pages.dev is the Pages project `alhayat`,
and nur-bpc.pages.dev is `nur`. A query against the hostname answers "project not found", which reads
as "this host is on an account this token cannot see" and is not: it is the wrong project name on the
same account. Every row above was read with the aethon-pages-deploy token, the one every deploy script
in this repository already uses.

**Every deployment in the fleet records trigger=ad_hoc.** No Pages project here has a git integration,
so a push never deploys a site by itself; each of these was uploaded by wrangler from a working copy on
somebody's machine. That is the structural fact behind "every new version ships without asking": it is
a property of workflow triggers, not of git. A hand-deployed host is a host that stops when the person
stops, which is why these five have rows here rather than workflows tonight.

**A deploy time is a measurement and it moves.** An earlier reading ten minutes before this one carried
alhayat at 03:31:12Z and nur at 03:31:40Z. Both were true when read and both had moved by 03:38Z. Read
the row, not a memory of the row.

**aethonforge's two records disagree, and the disagreement is the row.** Its newest deployment is
2026-12-11T00:31:50Z from commit a61374e2, whose own message is "build: forge-vab8b440 deployed to
aethonforge.pages.dev". Its workflow, aethongroup/forge's forge-ship.yml, last ran at 2026-12-09T06:09:57Z
(dispatch, success) and is dispatch-only by its own header: "CI is a parity check, not a second
deployer." So the live bytes came from a hand-run scripts/ship.sh in a sandbox, not from the recorded
workflow path. Both numbers belong in the row. The workflow's last run says when the recorded path was
used; the deployment's time says when the host actually changed. When they diverge, something published
outside the path that records it.

**redline-monitor has two deployment records with no commit at all** (2026-12-09T23:49:18Z and
2026-12-08T14:17:55Z, commit field empty), which is the anonymous-deploy shape tools/ship.sh in the
ORION tree was changed to refuse: a build id anyone can wear is not an id. The newest one carries
cf749f64, so the practice improved; the older two are still unattributable.

**Closed 2026-12-21**: redline-monitor now deploys from a committed source. The page as it served was
fetched into `redline-site/` in aethon-desktop, byte for byte, and `.github/workflows/redline-site-deploy.yml`
publishes it and writes the site's own version document from the bytes it uploads and the commit they came
from, then reads the host back and refuses unless it serves that commit. The row above is that deploy:
commit 47964558, and https://redline-monitor.pages.dev/version.json answers `source_commit` with it. The two
empty-commit records stay as they are - history, not a state to correct. The card's six platforms now point
at the hub's own file routes (`https://datum-dl.pages.dev/dl/redline/<os>`, each answering 302 to the current
file for that platform) with the releases listing kept as the secondary link.
