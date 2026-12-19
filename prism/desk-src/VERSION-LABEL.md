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
