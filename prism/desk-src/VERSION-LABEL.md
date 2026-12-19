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
