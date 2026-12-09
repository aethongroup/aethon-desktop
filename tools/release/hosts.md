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

**astra-0705b83f.pages.dev is an orphan.** 629 bytes, the "DATUM ASTRA" wordmark, created
2026-11-29 09:51:23 UTC (11:51 EET), 21 deployments, the last at 2026-12-06 10:33:24 UTC. Nothing links
to it, the site agent is not its owner, and ASTRA is not a product. It carries an old brand. Left alone
deliberately: removing it is the owner's decision, not ours.

**aethonforge.pages.dev is live, not an artifact.** 478,871 bytes, 25 deployments, the most recent at
2026-12-09 01:39:29 UTC, and the only one of the twelve non-product hosts with a Pages Function. Its
shell is therefore code somebody wrote, not the asset server's default, and it is worth reading before
anyone routes it.

**aethon-eon.pages.dev cannot be attributed by time.** Created 2026-11-30 09:28:23 UTC but
undeployed until 2026-12-08 03:24:48 UTC, then 25 deployments in two days, the last at
2026-12-09 03:08:39 UTC (commit 52504b95, "1.12.9"). Every other host in this file can be named by
the minute it was made; this one cannot, because the project sat empty for eight days and there is no
creation-minute to read.

It is also the site that disagrees with its own product: EON shipped 1.12.9 on all five platforms
while aethon-eon.pages.dev serves build 0.84, and the repo holds only its Android bundle (1.12.11),
not the tree the site was deployed from. Recorded here rather than assumed; the owner is being asked
what the site claims.

**datum-button-sheet and datum-marks are single-sitting design pages.** The button sheet: created
2026-12-06 23:59:06 UTC, six deployments in eighteen minutes, nothing since. The marks page: created
2026-12-05 18:07:15 UTC, two deployments, one file of 409,114 bytes with no scripts and 261 in-page
anchors, so it cannot serve an asset and cannot produce the HTML-as-code defect.

## Where the 404.html goes

On a Pages project the route-shape shell is not a decision anyone made: it is what the asset server
does when the project has no `404.html`. One file per project makes both shapes an honest 404.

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
