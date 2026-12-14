# The label and the release: one invariant, enforced once

2026-12-12. Written the night LUCID's 1.10.25 could not be cut, from the five guards that refused in
turn. This is a design note, not a change: it is meant to be read once in daylight before anything in it
runs.

## What happened

A wrapper-only fix (the Capacitor hostname, so the sign-in sheet stops refusing the app's own origin)
needed a new APK. It touched no web content at all. It still could not be built, because a version bump
and a release are coupled in a loop that has no entry point:

1. **The site may not deploy a label ahead of a published release.** `lucid-web-deploy.yml`, step "The
   version this site advertises has a published build behind it", via
   `tools/release/version-has-release.sh`. Its reason is sound: a label is a claim, and a claim about a
   release nobody can install is worse than an old label.
2. **A payload must pack what the site serves, file for file.** `release-payload.yml`, "What this
   payload packs must be what the site serves".
3. **An APK's payload must be the build the site serves, by identity.** `tools/release/stamp-fresh.mjs`:
   for a content-addressed id the property is identity, not ordering.
4. **An APK's payload must be the tree it is cut from** — ancestry of `packed_by_commit`, plus the web
   build id this checkout derives. Added tonight; it is the one link that does not fight the others.
5. **A version bump moves the build id**, because definition 3 in `tools/release/build-id.py` hashes the
   product version into the id. That was added on 2026-12-11 for a real defect: LUCID's newest web
   release and its live site carried one build id under two versions (1.10.15 in the zip, 1.10.16
   served), so "the label moved and no release was cut" was the only thing that could happen.

Together: a bump changes the id, so the site must deploy before an APK can exist; the site may not
deploy before a release exists; and a release needs the APK. **This is true for every product and every
version bump with a wrapper-only change, not only for LUCID tonight.** The guards are not wrong
individually. They are the same invariant enforced at both ends of a chain, and at the deploy end it is
guaranteed to be false at the only moment it can be checked.

## The invariant, stated once

> A label a site advertises always has a published, installable build behind it.

Both existing guards are attempts to enforce that sentence. Definition 3 forces a release when the label
moves. The deploy guard forbids the label moving first. Neither is the sentence itself.

## The change

Enforce it once, at the end, by the run that moves the label:

1. Deploy the tree at the new label. Allowed, because from here the deploy is not a claim made alone: it
   is step one of a run that will either publish the release or put the label back.
2. Pack the payload from what the site now serves, and cut the APK from that payload. Every existing
   guard still applies unchanged: the payload packs the site's own files, and the APK's payload must be
   the build the site serves, by identity.
3. Publish the release through the gates that already exist.
4. **Verify from outside** that the label the site advertises has a published release behind it - the
   same check `version-has-release.sh` already performs, run at the end instead of the start.
5. If step 4 fails, the run fails **and redeploys the previous label in the same run**. The site is
   never left advertising a label with no build behind it, because the run that put it there is the run
   that takes it back.

What this keeps: definition 3 exactly as written; the payload-packs-the-site rule; the APK-ships-the-
site's-build rule; the payload-is-this-tree rule; and the invariant itself, now verified rather than
assumed.

What it changes: the deploy's label check becomes a precondition the pipeline owns rather than a
standalone refusal, and a label rollback becomes part of the pipeline rather than a person's memory.

## What has to be true before it lands

- The rollback path is proven, not described. A run that deploys a label, fails the verification, and
  restores the previous label, observed end to end on a product where that is cheap.
- The verification step reads the release list through a token that can see drafts, and exits 3 rather
  than passing when the list cannot be read - the same rule as everywhere else: an unmeasured case is
  not a pass.
- No product's deploy loses its standalone check until its pipeline carries the end check. The two
  must overlap for one release before the early one is removed.
- A wrapper-only change is a first-class case: it moves no web content, so its payload is the site's
  own build, and the only thing that changes is the APK's versionCode.

## Why not tonight

Deploys are blocked until 00:00 UTC by the Worker quota, and this changes the release pipeline for every
product. It is read-once-in-daylight work. 1.10.25 ships with it if it is ready and safe, and through
the normal order tomorrow if it is not.

## Where the fifth line lives

The finding itself - that the guards are mutually exclusive for every version bump, not just this one -
is also recorded in `tools/release/known-issues.md` so it cannot be rediscovered from scratch.
