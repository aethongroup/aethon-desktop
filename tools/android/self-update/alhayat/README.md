# BENCH self-update fixtures (Al-Hayat)

Two builds of `com.datum.alhayat` from the BENCH agent on 2026-12-09, for the shared self-update proof.
They are here because the proof needs an older build to install and a newer one to serve, and both have
to be the real signed artifacts: a rebuild would prove a different binary.

| file | versionCode | versionName | bytes | sha256 |
| --- | --- | --- | --- | --- |
| AlHayat-v1-vc2.apk | 2 | 1.1 | 1,333,342 | 060cb7144ee765257c84af698742dc0d420e5999872a334dddf214ea6931b050 |
| AlHayat-v2-vc3.apk | 3 | 1.2 | 1,333,347 | a9497ce964c0b67e36f5ffb5804f2b297d2fcb40be4bea479e014722637ba1da |

Both signed with CN=DATUM Al-Hayat, SHA-256 1bd0ecc5018714e5be4de4c0655d4ca6b873071bc11ad132bea0b987fb69d697,
and both declare REQUEST_INSTALL_PACKAGES.

`version.json` is the feed document verbatim as the BENCH agent specified it. Do not point it at another
host or port without BENCH rebuilding: the app's url check accepts only 127.0.0.1, localhost and 10.0.2.2
and silently ignores anything else, so a wrong host looks like "no update" rather than like an error.
The proof validates the document against those rules before it serves it.

Run it with the shared workflow. No activity is named: the proof lets the launcher start the app,
which avoids inventing a component name:

    gh workflow run apk-self-update.yml \
      -f package=com.datum.alhayat \
      -f install_apk=tools/android/self-update/alhayat/AlHayat-v1-vc2.apk \
      -f update_apk=tools/android/self-update/alhayat/AlHayat-v2-vc3.apk \
      -f feed_json=tools/android/self-update/alhayat/version.json \
      -f expect_vcode=3 -f expect_vname=1.2 \
      -f logcat_tag=AlHayatFileCheck \
      -f offer_path='Room|غرفة>menu>App update|تحديث التطبيق' \
      -f persist_log_expect='kept=0'

The app's own persistence line says `kept=0` on a fresh install, because it has nothing to keep, and
that is the assertion for these fixtures: an unreadable data directory logs a different line. Without
`persist_log_expect` the proof looks for the first product's `readable=true kept=1` and fails here for a
reason that is about the expectation, not the app. Run 48314463654 failed this check with the line
`I AlHayatFileCheck: kept=0` in the log.

## The route to the offer, because this app does not put it on the first screen

A fresh install opens on the join screen, which has no menu button at all. Read out of
`assets/app.html` inside the APK (read only, nothing repacked): `#btn-menu` exists only in the in-room
header; on a feed hit the page sets phase `available` and paints a dot on that button
(`#btn-menu.has-upd::after`); the offer is the menu row `#m-update`, labelled "App update" /
"تحديث التطبيق", which opens a sheet whose button is "Download and install" / "نزّل وثبّت".

So the harness has to enter a room, open the menu, and take the row before the offer exists. That is
`offer_path`, three label sets separated by `>`:

| step | labels | what it taps |
| --- | --- | --- |
| 1 | `Room|غرفة` | any room row in the list, which enters it with a generated guest name |
| 2 | `menu` | the `⋯` header button, whose content-desc is "menu" |
| 3 | `App update|تحديث التطبيق` | the menu row that opens the update sheet |

The sheet's own button matches the default offer labels, because "Download and install" contains
"install", so `offer_labels` is not needed for this app.

Run 48309576135 (2026-12-09) is why this exists: without the path the proof waited 90 s on the join
screen, found nothing, and reported FAIL for a reason that was about the harness, not the app. The app
had read the feed itself (a second `GET /version.json` 2.5 s after the activity displayed) and had not
fetched the package, because the offer was two taps away.
