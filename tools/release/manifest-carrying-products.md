# Which products publish an updater manifest, and which workflow publishes it

Measured 2026-12-17 against the releases themselves, because the tree cannot answer this question.

## Why the tree cannot answer it

Only `.github/workflows/desktop-release.yml` mentions `latest*.yml` anywhere in the tree - and it does not
produce it. The manifest is written by electron-builder inside the build leg, so the workflow that publishes it
never names it. Grepping release-publishing workflows for a manifest gives about 180 files, which is a superset
and not a fact; grepping the six `desk-src/package.json` files for a publish provider gives NONE for all six,
because the provider is not declared there either. The fact lives on the releases, so it was read from them.

That distinction - a superset from a text search versus a fact from the thing itself - is the same one that
turned 167 workflow files into three products on 2026-12-17.

## The measurement

`GET /repos/aethongroup/aethon-desktop/releases?per_page=100&page=1..3`, read-only and anonymous, and every
asset name checked for `latest*.yml`. Bound: the 300 most recent releases, so a product whose last manifest is
older than that is not in this list.

Twelve releases across five products carry a manifest:

| product | release | manifest | published |
| --- | --- | --- | --- |
| eon-desktop | eon-desktop-v1.12.29 | latest.yml | 2026-12-17T12:38:05Z |
| alhayat-room-desktop | alhayat-room-desktop-v1.5.25 | latest.yml | 2026-12-17T07:57:00Z |
| eon-desktop | eon-desktop-v1.12.28 | latest.yml | 2026-12-16T17:43:26Z |
| alhayat-room-desktop | alhayat-room-desktop-v1.5.24 | latest.yml | 2026-12-16T21:10:40Z |
| alhayat-room-desktop | alhayat-room-desktop-v1.5.23 | latest.yml | 2026-12-16T08:26:49Z |
| ferry | ferry-v0.1.14 | latest.yml | 2026-12-15T13:54:50Z |
| ferry | ferry-v0.1.13 | latest.yml | 2026-12-15T07:33:31Z |
| eon-desktop | eon-desktop-v1.12.27 | latest.yml | 2026-12-15T13:50:14Z |
| eon-desktop | eon-desktop-v1.12.26 | latest.yml | 2026-12-15T06:19:50Z |
| alhayat-room-desktop | alhayat-room-desktop-v1.5.22 | latest.yml | 2026-12-15T19:42:11Z |
| alhayat-desktop | alhayat-desktop-v2.6.21 | latest.yml | 2026-12-15T17:11:28Z |
| orion-desktop | orion-desktop-v0.5.7 | latest.yml | 2026-12-15T09:11:30Z |

Five products: eon-desktop, alhayat-room-desktop, alhayat-desktop, orion-desktop, ferry.

## Which workflow publishes the manifest

All five ship through `desktop-release.yml`, whose finalize job writes the release. The dispatchers are
`eon-desktop.yml`, `alhayat-room-desktop.yml`, `alhayat-desktop.yml`, `orion-desktop.yml` and
`ferry-desktop.yml`, and each of them appears in the tree's list of workflows that dispatch desktop-release.

So the ordering gate in finalize reaches every product that publishes a manifest today. Nothing else needs
wiring for the manifest half.

## The caveat this measurement forces

The version-document check that found the seven disagreeing rows on 2026-12-17 reported five EON rows and two
LUCID rows. EON's are release-asset manifests and are covered by the gate. LUCID's desktop releases carry no
`latest*.yml` at all - none of its eleven releases in this window has one - so the two LUCID rows are a served
document rather than a release asset, and the ordering gate cannot see them. That check (step 14, which stays
as it is) is the only thing that reads them, which is the honest reason it stays.

## Using the check from a lane that does not use desktop-release

The gate is a script, not a workflow step, so a lane that publishes its own release calls it immediately before
its publish step:

    bash tools/release/manifest-after-feed.sh \
      --assets "$GITHUB_WORKSPACE/assets" \
      --product "$SLUG" --version "$VERSION" \
      --feed-readback --retries 6 --retry-sleep 20

and maps this script's own exit 4 to a pass that prints NOT-APPLICABLE, keeping it distinct from feed-readback's
4 (behind), which is a refusal. desktop-release.yml's finalize is the worked example.

## The gap this leaves, named so the next product does not assume coverage

**The ordering gate cannot see a row that is a served document rather than a release asset, so any product whose
feed is generated rather than attached needs its own read-back.** LUCID is that product today: none of its eleven
desktop releases in this window carries a `latest*.yml`, and the two LUCID rows that disagreed on 2026-12-17 are a
served document. Step 14 in downloads-page.yml reads those, and it is the only thing that does.

What a generated-feed lane would need is the same ordering, read from its own document: the document that names a
version must not be served before the feed row that resolves it. That needs a reader for that document's schema,
which this gate deliberately does not invent - a second parser of the feed is how two readers of one fact start
disagreeing, and the whole day was that defect in five shapes.

## If a product ever does both

The two readers are separate on purpose and the split holds only while no product both attaches an updater
manifest and serves a generated feed row. None does today, measured on the releases rather than assumed: the five
manifest-carrying products are all desktop-release families, and LUCID - the one generated-feed product - carries no
manifest in any of its releases.

A reader will know this has changed by re-running the measurement in the section above, which is one anonymous call
over the most recent releases and every asset name checked for `latest*.yml`. If a product appears in both lists -
a `latest*.yml` on its release and a served `/version/<product>/<os>` row - then its lane calls
`manifest-after-feed.sh` before it makes the release public and `served-doc-after-release.sh` against each row it
serves, because the first orders a manifest against the feed and the second checks that a row names bytes that exist.
Neither call covers the other's half.
