# Release writes that do not draft

The concurrency rule (tools/ci/concurrency-rule.md) allows a run-scoped publish to cancel its own predecessor on one
condition: the release is created as a draft and published only at the end, so a cancelled run leaves a draft nobody
can fetch and no later run has to repair it.

These workflows create or upload release assets without creating the release as a draft. The table is the record and
it holds 119 rows today, every one of them marked drafts=no; that number is counted from the table, not from a tool.
They are NOT a flip list: setting cancel-in-progress: true on any of them lets a superseded run die mid-upload, and
with the refuse-by-name guards now in place a release left behind its assets would refuse its own repair.

THE 121 THAT STOOD HERE WAS A FAMILY TALLY, AND THE INSTRUMENT IT NAMED CANNOT PRODUCE IT. The sentence read
"These 121 workflows ... measured with tools/ci/concurrency-audit.py"; re-run on this tree, that audit prints
"615 workflow(s): 286 follow the rule, 329 do not". It counts workflows against concurrency-rule.md and has never
counted drafts (`git log -S'draft' -- tools/ci/concurrency-audit.py` is empty). The 121 was the sum of the per-family
counts below, and that sum has drifted because two rows left the table: one styled-* row before this change, and
pub-sentrix-android.yml on 2026-12-29 with the SENTRIX Android line it belonged to (it could still create the tag
sentrix-android-v1.2.0; app.sentrix is cut by ident-android.yml now). The per-family counts below are recounted from
the table in this change, so the page adds up to its own table. A hand-counted total still drifts by construction, so
the table carries the count; a tool should own it eventually, and the one to write reads each workflow's release step
for a --draft.

Read from the workflow files at 292f97bee, one row per workflow, by reading each workflow's own release step - not by
tools/ci/concurrency-audit.py, which measures the concurrency rule rather than drafting (see above). The tag column is
the expression the create names (or "upload only" where the workflow never creates the release); the target is where
the assets land; the last column is the smallest change that would make the workflow safe to cancel, not a decision
about whether it should be public at all.

Counts by family, recounted from the table on 2026-12-29 (119 rows, and the counts add to 119): omniverse 48, prism 20, sentrix 19, release 7, cortex 5, styled 5, ident 3, nur 2, almahdy 1, android 1, desktop 1, eon 1, ferry 1, msix 1, pub 1, redline 1, retired 1, stash 1.

| workflow | family | tag expression | drafts | assets land in | smallest change |
|---|---|---|---|---|---|
| almahdy-android.yml | almahdy | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| android-icons-1.yml | android | `"$tag"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| cortex-android-build.yml | cortex | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| cortex-desk-578.yml | cortex | `cortex-desktop-v5.79.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| cortex-desk-579.yml | cortex | `cortex-desktop-v5.80.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| cortex-desk-581.yml | cortex | `cortex-desktop-v5.81.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| cortex-desk-584.yml | cortex | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| desktop-release.yml | desktop | upload only (no create here) | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| eon-android-build.yml | eon | `eon-android-v$VERSION` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| ferry-android-release.yml | ferry | `"$TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| ident-android.yml | ident | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| ident-desktop-release.yml | ident | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| ident-mac-release.yml | ident | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| msix.yml | msix | `"${{` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| nur-android.yml | nur | `"$TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| nur-publish-from-build.yml | nur | `"$TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| omniverse-apk.yml | omniverse | `omniverse-v1.3` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk10.yml | omniverse | `omniverse-v2.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk11.yml | omniverse | `omniverse-v2.2` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk12.yml | omniverse | `omniverse-v2.3` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk13.yml | omniverse | `omniverse-v2.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk14.yml | omniverse | `omniverse-v2.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk15.yml | omniverse | `omniverse-v2.6` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk16.yml | omniverse | `omniverse-v2.7` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk17.yml | omniverse | `omniverse-desktop-v2.8` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk18.yml | omniverse | `omniverse-v2.9` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk19.yml | omniverse | `omniverse-v3.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk2.yml | omniverse | `omniverse-v1.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk20.yml | omniverse | `omniverse-v3.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk21.yml | omniverse | `omniverse-v3.1.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk22.yml | omniverse | `omniverse-v3.2.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk3.yml | omniverse | upload only (no create here) | no | this repository | find the create that makes this release, draft it there, and publish it once at the end |
| omniverse-apk4.yml | omniverse | `omniverse-v1.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk5.yml | omniverse | `omniverse-v1.6` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk6.yml | omniverse | `omniverse-v1.7` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk7.yml | omniverse | `omniverse-v1.8` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk8.yml | omniverse | `omniverse-v1.9` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-apk9.yml | omniverse | `omniverse-v2.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop.yml | omniverse | `omniverse-desktop-v1.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop10.yml | omniverse | `omniverse-desktop-v2.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop11.yml | omniverse | `omniverse-desktop-v2.6` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop12.yml | omniverse | `omniverse-desktop-v2.7` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop13.yml | omniverse | `omniverse-desktop-v2.8` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop14.yml | omniverse | `omniverse-desktop-v2.9` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop15.yml | omniverse | `omniverse-desktop-v3.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop16.yml | omniverse | `omniverse-desktop-v3.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop17.yml | omniverse | `omniverse-desktop-v3.1.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop18.yml | omniverse | `omniverse-desktop-v3.2.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop19.yml | omniverse | `omniverse-desktop-v3.2.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop2.yml | omniverse | `omniverse-desktop-v1.7` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop20.yml | omniverse | upload only (no create here) | no | this repository | find the create that makes this release, draft it there, and publish it once at the end |
| omniverse-desktop3.yml | omniverse | `omniverse-desktop-v1.8` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop4.yml | omniverse | `omniverse-desktop-v1.9` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop5.yml | omniverse | `omniverse-desktop-v2.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop6.yml | omniverse | `omniverse-desktop-v2.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop7.yml | omniverse | `omniverse-desktop-v2.2` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop8.yml | omniverse | `omniverse-desktop-v2.3` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-desktop9.yml | omniverse | `omniverse-desktop-v2.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-pub461.yml | omniverse | `omniverse-v4.6.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-v330.yml | omniverse | `omniverse-desktop-v3.3.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-v340.yml | omniverse | `omniverse-desktop-v3.4.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-v370.yml | omniverse | `omniverse-desktop-v3.7.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| omniverse-v380.yml | omniverse | `omniverse-desktop-v3.8.0` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| omniverse-v390.yml | omniverse | upload only (no create here) | no | this repository | find the create that makes this release, draft it there, and publish it once at the end |
| prism-apk.yml | prism | upload only (no create here) | no | this repository | find the create that makes this release, draft it there, and publish it once at the end |
| prism-build-desktop.yml | prism | `"$RELTAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| prism-build-mac.yml | prism | `"$REL_TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| prism-v1014.yml | prism | `prism-v1.0.14` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism-v1015.yml | prism | `prism-v1.0.15` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism-v1016.yml | prism | `prism-v1.0.16` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism.yml | prism | `prism-v1.0.3` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism10.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism11.yml | prism | `prism-v1.0.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism13.yml | prism | `prism-v1.0.7` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism14.yml | prism | `prism-v1.0.8` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism15.yml | prism | `prism-v1.0.9` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism16.yml | prism | `prism-v1.0.10` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism17.yml | prism | `prism-v1.0.11` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism18.yml | prism | `prism-v1.0.12` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism5.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism6.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism7.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism8.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| prism9.yml | prism | `prism-v1.0.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| pub-eon-android.yml | pub | `"$TAG"` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| redline-android-release.yml | redline | `"$TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| release.yml | release | `v1.8.0` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release10.yml | release | `v1.8.1` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release11.yml | release | `v1.8.2` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release12.yml | release | `v1.8.3` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release13.yml | release | `v1.8.4` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release14.yml | release | `v1.8.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| release15.yml | release | `v1.8.5` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| retired-eon-android-1125-gate.yml | retired | `eon-android-v1.12.5` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| sentrix-215.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-216.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-220.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-221.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-222.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-223.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-224.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-225.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-226.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-227.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-228.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-213.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-214.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-2210.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-2211.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-2212.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-2213.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| sentrix-desk-2216.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| sentrix-desk-229.yml | sentrix | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| stash-release.yml | stash | `"$TAG"` | no | this repository | create with --draft, upload, then one final `gh release edit --draft=false` |
| styled-aethon.yml | styled | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| styled-prism-1018.yml | styled | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| styled-prism-1019.yml | styled | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| styled-release.yml | styled | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |
| styled-release2.yml | styled | `${{ matrix.tag }}` | no | this repository | create with --draft, then one final `gh release edit --draft=false` |

## Two rows taken off this list, with the reason

`lucid-build-linux.yml` and `lucid-build-win.yml` were on it and are not findings. Neither creates a release: both take
`TAG` from their `inputs.tag` and upload into a release that `lucid-build-mac.yml` creates **as a draft** for the same
tag, then flip it once at the end. So the draft condition is met, by a different workflow in the same family.

What that does mean: the ordering is load-bearing. The mac leg must run before the other two, or they upload into a
release that does not exist yet. That is a fact about the family's sequencing, not about drafting, and it is why the
row was wrong rather than the workflow.

## Clobber sites found while drafting these

The drafting work touches the same release steps that upload assets, and two of them replace bytes with `--clobber`:

| workflow | what it does | why it is on this list rather than fixed here |
|---|---|---|
| nur-publish-from-build.yml | `gh release upload "$TAG" Nour.apk Nour.apk.txt --clobber` | Inside a draft this is a retry: nobody can fetch a draft. If the release is ever published and the step runs again it replaces bytes a person may already have. The refuse-by-name shape belongs there in its own change, not folded into the drafting one. |

Fixed already, for the record: aethon-desktop's redline android and desktop publish paths, almahdy's build-proof APK
publish, and overdrive's build.yml (which uploads to aethongroup/redline-downloads) all refuse by name now, exit 3 when
the asset-name read fails, and name the file in the refusal.

## Clobber sites across the org, counted

A `gh release upload ... --clobber` replaces whatever a person may already have downloaded under that name. Six were
found by hand this morning - the redline android and desktop paths, almahdy's build-proof publish, overdrive's
build.yml, nur-publish-from-build, ferry-android-release - and five of those six now refuse by name instead. The
remaining two are on this list rather than fixed: nur and, until 45684570d, ferry.

The count, measured on main with a grep over every workflow and script:

- **aethon-desktop: 23 clobber sites in 21 workflow files.** alhayat-android-publish.yml, forge-desktop2.yml, lucid-build-android.yml, lucid-build-linux.yml, lucid-build-mac.yml, lucid-build-win.yml (2), nur-android.yml, nur-publish-from-build.yml, omniverse-apk3.yml, omniverse-desktop20.yml, omniverse-v380.yml, omniverse-v390.yml, prism-apk.yml, prism-build-desktop.yml (2), prism-desk-1054.yml, prism-desk-1055.yml, redline-android-lang.yml, retired-eon-android-1125-gate.yml, sentrix-desk-2216.yml, stash-android-emu.yml, stash-release.yml
- **prism: 8 sites** in its own workflows.
- **forge: 1 site.**
- **tools/: 8 sites**, of which `publish-release-asset.sh` is the deliberate one - it clobbers only a draft, which is
  what a draft is for, and refuses a published release whose bytes differ.

Not every site is a defect: a clobber inside a draft path is a retry nobody can fetch. What makes a site a defect is
the release being published when the clobber runs, and that is per-file judgement, not a count. Six found by hand in
one morning is the argument for the count being larger than six; this is the list to work from, one row per file, with
the same rule each time - refuse by name, exit 3 when the asset-name read fails, prove both directions with a stub.

## The clobber sites, classified

Same grep as above, one row per site, with the two questions that decide it: where the assets land, and whether the
step reads a draft before it uploads. 23 sites in aethon-desktop's workflows; all of them write to this repository's
own releases, which are public, so "public downloads repository" does not separate them - the draft guard does.

| workflow | line | assets land in | draft guard in the same step | verdict |
|---|---|---|---|---|
| lucid-build-linux.yml | 267 | aethongroup/aethon-desktop | no | can hit a published release - fix |
| lucid-build-mac.yml | 398 | aethongroup/aethon-desktop | no | can hit a published release - fix |
| lucid-build-win.yml | 312 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| lucid-build-win.yml | 358 | aethongroup/aethon-desktop | no | can hit a published release - fix |
| nur-android.yml | 1226 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| omniverse-apk3.yml | 26 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| omniverse-desktop20.yml | 51 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| omniverse-v380.yml | 90 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| omniverse-v390.yml | 118 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| prism-apk.yml | 26 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| prism-build-desktop.yml | 591 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| prism-build-desktop.yml | 680 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| prism-desk-1054.yml | 548 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| prism-desk-1055.yml | 565 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| redline-android-lang.yml | 226 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| retired-eon-android-1125-gate.yml | 90 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| sentrix-desk-2216.yml | 1524 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| stash-android-emu.yml | 287 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| stash-release.yml | 289 | aethongroup/aethon-desktop (this repo) | no | can hit a published release - fix |
| alhayat-android-publish.yml | 355 | aethongroup/aethon-desktop (this repo) | yes | deliberate draft retry - record, do not change |
| forge-desktop2.yml | 570 | aethongroup/aethon-desktop (this repo) | yes | deliberate draft retry - record, do not change |
| lucid-build-android.yml | 967 | aethongroup/aethon-desktop (this repo) | yes | deliberate draft retry - record, do not change |
| nur-publish-from-build.yml | 165 | aethongroup/aethon-desktop (this repo) | yes | deliberate draft retry - record, do not change |

What this classification is not: a verdict about the file. A "fix" row may turn out to be a draft retry once someone
reads the step in full, and a "record" row may be a guard that does not cover the branch the clobber is on. It is the
order to read them in, and it is cheaper than reading 23 files to find out which four need nothing.

## Where the clobber list stands (end of the 2026-12-15 pass)

Of the 23 sites in aethon-desktop's workflows: **13 fixed, 10 recorded as deliberate.** Fixed ones now go through
tools/release/publish-release-asset.sh, which is the one copy of the immutability rule:

  stash-release.yml, omniverse-apk3.yml, omniverse-desktop20.yml, omniverse-v380.yml, omniverse-v390.yml,
  prism-apk.yml, nur-android.yml, prism-build-desktop.yml (two sites), prism-desk-1054.yml, prism-desk-1055.yml,
  retired-eon-android-1125-gate.yml, sentrix-desk-2216.yml

Recorded as deliberate, with the reason:

  alhayat-android-publish.yml, forge-desktop2.yml, lucid-build-android.yml, nur-publish-from-build.yml - the step
    reads isDraft or creates the release as a draft before the upload, so the clobber is a retry inside a draft.
  lucid-build-linux.yml, lucid-build-mac.yml, lucid-build-win.yml (three sites) - these upload into the release that
    lucid-build-mac.yml creates as a draft; the draft is in another workflow, which is why the guard is not visible
    in the file that clobbers.
  redline-android-lang.yml, stash-android-emu.yml - the tag is run-scoped (redline-lang-$GITHUB_RUN_ID,
    stash-captures-$GITHUB_RUN_ID), so a clobber can only replace this run's own upload.

prism's 8 and forge's 1 are untouched: both repositories are private and blocked on billing, so a change there can be
proved locally only and should say so when it is reported.

## How to work this list

One product per change, not one sweep. For each: make the create a draft, keep every upload inside the draft, and add
the single publish step at the end that flips it - the shape `lucid-build-android.yml` and the redline release lanes
already use. Then the workflow may set cancel-in-progress: true, and a superseded run costs a draft nobody can fetch
instead of a tag behind its assets.

Two things this list does not answer, and each one is a decision rather than an edit:

- Whether the release should be public at all. Several of these are build proofs (an icon set, a retired lane's
  artefact) and belong as workflow artifacts rather than as releases people can fetch.
- Whether the tag should be run-scoped. A tag that embeds the run number can only ever be superseded by a newer run;
  a tag that names a version is a fixed target and must never cancel, drafting or not.


