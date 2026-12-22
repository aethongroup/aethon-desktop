# Withdrawn: forge-web-vfd7cc80 (2026-12-21)

Published 14:45:44Z by run 50825521754 of `forge-web-release.yml`, withdrawn at 14:47:32Z the same day and
re-cut under the same tag after the packer was fixed. This note is here rather than left on the releases page
because the release itself could not be deployed by any correct path, and a record of a broken artifact on the
releases page is a thing the next person has to investigate rather than learn from.

## What was wrong with it

The packed tree named three different builds in the three places the id lives:

    public/version.json          build vfd7cc80     (stamped by the packer)
    public/sw.js                 const C="forge-vffaa3cb"   (the previous ship's id, packed as committed)
    public/index.html            <meta name="build" content="vffaa3cb">   (the same leftover)

`forge-web-release.yml` stamped only `version.json`. The other two are stamped at *deploy* in the site's own
pipeline, and the pack is taken before that deploy, so every `forge-web-` release so far carried the previous
ship's id in two of the three places. The site's own deploy refuses exactly this:

    REFUSED: the manifest says web_build vfd7cc80 and the tree's sw.js carries forge-vffaa3cb.

which it printed on a dry run of `scripts/deploy-from-payload.sh --tag forge-web-vfd7cc80` at 14:46Z. So the
release was never deployable, and no site ever served it.

## The digests it had

    c4814e1bdc6af6230c4089cab853f8dfdc45feb18975d3a079361711824a4673  forge-web-vfd7cc80.json
    3e001782382830ab7eb11daa46fe47064adb1541edd6568ea6b49cc1cbe989cb  forge-web-vfd7cc80.tar.gz
    682c01ead9d8761e3790e74c3b6ec4e843f2f7cb5289fc363f1814d4123ef8dd  forge-web-vfd7cc80.zip

They are recorded here because the bytes are gone; nothing else about them was kept.

## The fix that makes it impossible

`forge-web-release.yml`'s stamp step now writes the derived id into all three files and fails the run if any of
them does not read back (commit `ff84e6b07`). A pack whose `version.json`, `sw.js` and page meta disagree can no
longer be published.

## What else this exposed

The site had no deploy path with a producer in the tree: `scripts/deploy-from-payload.sh` resolved a
`forge-payload-v<version>` family that nothing in either repository creates. It now resolves `forge-web-v<build>`,
verifies the tarball against `SHA256SUMS.txt`, checks the descriptor's build against the tree's own three copies
and re-derives the id from the descriptor's `source_commit`, and refuses by name when any of those is missing or
disagrees. There is no fallback to the old family (aethongroup/forge `3a86597`).

## A commit body that still describes the withdrawn step

Commit `07f560a47` ("FORGE: the chat top row clears the status bar and the cutout") ends by saying the
`forge-payload-v` release has to be re-cut before the next FORGE APK build, or the phone keeps the old page. That
sentence describes a step with no producer: `forge-payload-v<version>` has consumers and no creator in either
repository, the family was withdrawn in favour of `forge-web-v<build>`, and the workflow that writes the new family
is `forge-web-release.yml`. The APK pins to the newest of those (`forge-android.yml` selects the newest published
`forge-payload-` tag, which is the remaining consumer to move).

The page change itself is correct and shipped; only the landing step in its body is wrong. What the phone actually
needs is the next `forge-web-v<build>`, not a re-cut of a family nothing creates.

A commit body is history and history is closed, so this note is the correction rather than a rewrite.
