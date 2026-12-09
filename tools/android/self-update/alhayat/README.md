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
      -f logcat_tag=AlHayatFileCheck
