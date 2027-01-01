## prism-web-va660efe carries a 1.0.143 document, and that is recorded rather than fixed

prism-web-va660efe was published at 2026-12-19 05:17 UTC, when the push-triggered deploy promoted that
build while the site's label was still 1.0.143. The payload cut then moved package.json to 1.0.144, so the
tree at that same build says 1.0.144 while the release's own bundled version.json says 1.0.143.

Nothing is wrong with what a person touches: prism-axd serves 1.0.144 at build va660efe, and
prism-android-v1.0.144 carries va660efe. What disagrees is the release record's document.

The release lane refuses to upload different bytes under a published name, which is the rule and is why
this was not repaired by a re-publish - and deleting a published tag to re-publish it is the same act with
a step in between, so it is not an option either. The next real change to this page produces a new build
id and records 1.0.144 cleanly. A rebuild for the record's sake would spend a deploy to make a document
look tidier than the thing it documents.

# Why the site advertises 1.0.144

Site advertises PRISM 1.0.144 on 2026-12-19 07:45 EET. prism-android-v1.0.144 (release 488810306) and
prism-desktop-v1.0.144 (release 488808998, eleven assets) are both published, and both carry web build
va660efe - the same build the site serves. One number, one page, one app.

# The eight minutes when one number carried two builds

Measured 2026-12-19 between 05:06Z and 05:14Z, and kept because the first instinct was wrong.

The 1.0.143 APK was built at 05:06Z from payload prism-payload-v2707 and carries web build vb8e5ba7
(source commit 50ac0c26f). The site was deployed at 05:14Z from commit 3cc3a7d7 - "the timecode pair is
isolated left-to-right in every language" - and serves va660efe. For eight minutes the number 1.0.143 named
two different pages, and the APK in a person's hand was the older of them.

The obvious repair was to redeploy the site from vb8e5ba7 so the numbers agreed. That was refused, and
rightly: it would have made the numbers agree by taking the timecode fix off the page he reads. The rule
that settled it - one number, one page, one app is satisfied by the app catching up to the page, not the
page going back to the app - is the one to apply the next time two builds share a version.

The app caught up: 1.0.144 was cut from payload prism-payload-v2708, which contains 3cc3a7d7, and the
Android APK and all three desktop containers now carry va660efe.

# Why the site advertises 1.0.142

Site advertises PRISM 1.0.142 on 2026-12-19 05:50 EET. prism-android-v1.0.142 is
published and the route serves it (sha256 d8299ba0c2d279af966713335f821d75de59bc728175dc2149e3cd16ca77b2f3),
so the site's claim has an installable package behind it. The packaged page, read
out of the archive after publication, is v92cee4a - the same build this deploy
publishes. One number, one page, one app.

Read this before "correcting" the number in package.json. The deploy gate refuses
a site that advertises a version with no published APK behind it. Moving the label
up without that release moves the site to a claim nobody can install.

# Why the site advertises 1.0.141 while the tree carries 1.0.142's fixes

Site advertises PRISM 1.0.141 on 2026-12-19 04:15 EET. 1.0.142 is cut, proven and
waiting - it carries the Lift specificity fix and the caption quota message without
the midnight-UTC claim - and cannot be advertised until an installable APK exists at
1.0.142, which needs the preview route in release-payload.yml that is not yet
written. The label is behind the fix; it does not mean the fix was never made.

Read this before "correcting" the number in package.json. The deploy gate refuses a
site that advertises a version with no published APK behind it - measured 2026-12-19
on run 50429779657, where the tree said 1.0.142 and the newest installable PRISM was
prism-android-v1.0.141. Moving the label up without that release moves the site back
to a claim nobody can install. When prism-android-v1.0.142 publishes, set the label
to 1.0.142 in the same change and deploy.

# The page moves first and the apps follow, and the gap is measured in tens of minutes

Measured 2027-01-01. The web deploy published build va74e51cd643a at 13:29:45Z and
/version.json on prism-axd began advertising 1.0.160 at that moment. At 13:39Z the
download router still answered 1.0.159 for both apps - prism-android-v1.0.159
published 2026-12-28T23:53:20Z, prism-desktop-v1.0.159 published 2026-12-28T18:44:02Z -
and the newest installable PRISM was 1.0.159.

So the two numbers are not one number for a while, on purpose and in this direction:
the page carries the fix first, the installers follow from a payload release, and the
window closes when prism-android-v1.0.160 and prism-desktop-v1.0.160 publish. Tens of
minutes, not a fault, unless it does not close.

What is worth reading twice: this file's 1.0.141 and 1.0.142 entries record a deploy
gate that refuses a site advertising a version with no published APK behind it. The
1.0.160 deploy served that claim with the newest APK at 1.0.159. Either the gate no
longer covers this case or the promote path did not exercise it, and the difference
matters: a gate that is documented here and not enforced is the same shape as a build
id that does not move with its bytes. Whoever owns the deploy should say which it is
before the next version is cut.

# Answered 2027-01-01, the same afternoon

The gate described above is not on the deploy path. The only check in this repository that compares a
published package to a site is `tools/release/apk-behind-fleet.sh`, and it answers a different question:
the APK's packaged web build against the build the site serves, not the advertised version against a
published package. It runs on a schedule, from `.github/workflows/apk-behind-site.yml`, and nowhere near
this deploy. `prism-web-deploy.yml`'s own guard is `tools/release/web-bytes-guard.sh`, which compares the
tree's build and version to what the site serves and knows nothing about published packages.

So the 1.0.160 promote exercised no such gate because there is none there to exercise. The 2026-12-19
measurement of run 50429779657 was real, but whatever refused that deploy is not in today's promote path,
and this file now describes the repository rather than a hope.

# The page moves first and the apps follow, and the gap is measured in tens of minutes

Measured 2027-01-01. The web deploy published build va74e51cd643a at 13:29:45Z and
/version.json on prism-axd began advertising 1.0.160 at that moment. At 13:39Z the
download router still answered 1.0.159 for both apps - prism-android-v1.0.159
published 2026-12-28T23:53:20Z, prism-desktop-v1.0.159 published 2026-12-28T18:44:02Z -
and the newest installable PRISM was 1.0.159. The web release prism-web-va74e51cd643a
did not exist at 16:40 EET and was published at 14:44:23Z; the feed regenerated at
14:48Z and every product moved to 1.0.160 in that one read.

So the two numbers are not one number for a while, on purpose and in this direction:
the page carries the fix first, the installers follow from a payload release, and the
window closes when prism-android-v1.0.160 and prism-desktop-v1.0.160 publish. Tens of
minutes, not a fault, unless it does not close.

What is worth reading twice: this file's 1.0.141 and 1.0.142 entries record a deploy
gate that refuses a site advertising a version with no published APK behind it. The
1.0.160 deploy served that claim - the site said 1.0.160 while the newest APK was
1.0.159 for about an hour. Either the gate no longer covers this case or the promote
path did not exercise it, and the difference matters: a gate that is documented here
and not enforced is the same shape as a build id that does not move with its bytes.
Whoever owns the deploy should say which it is before the next version is cut.
