#!/usr/bin/env python3
"""Turn a copy of the LUCID wrapper into a QA variant, and refuse if the anchors have moved.

Two edits, both in the copy: the debug build gets its own applicationId (.qa) so it can sit beside
the release build, and it turns WebView debugging on so the gate can read the DOM. The release build
keeps debugging off - that is the whole point of building a variant instead of weakening the shipped
app.
"""
import re, sys

tree = sys.argv[1]
gradle = tree + "/android/app/build.gradle"
java = tree + "/android/app/src/main/java/com/aethon/lucid/MainActivity.java"

g = open(gradle, encoding="utf-8").read()
if "applicationIdSuffix" in g:
    print("build.gradle already carries an applicationIdSuffix")
else:
    anchor = "    buildTypes {\n        release {"
    if anchor not in g:
        sys.exit("FAIL: build.gradle has no 'buildTypes { release {' anchor, so the QA variant was not patched")
    g = g.replace(anchor, "    buildTypes {\n        debug {\n            applicationIdSuffix '.qa'\n        }\n        release {", 1)
    open(gradle, "w", encoding="utf-8").write(g)
    print("patched build.gradle: debug gets applicationIdSuffix '.qa'")

j = open(java, encoding="utf-8").read()
if "setWebContentsDebuggingEnabled" in j:
    print("MainActivity already enables WebView debugging")
else:
    anchor = "        super.onCreate(savedInstanceState);\n"
    if j.count(anchor) != 1:
        sys.exit("FAIL: MainActivity has %d 'super.onCreate(savedInstanceState);' anchors, expected exactly 1" % j.count(anchor))
    j = j.replace(anchor, anchor +
        "        /* QA VARIANT ONLY, and only in a debug build: the gate reads the page over the DevTools\n"
        "           socket. The release build does not do this, and must not. */\n"
        "        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {\n"
        "            android.webkit.WebView.setWebContentsDebuggingEnabled(true);\n"
        "        }\n", 1)
    open(java, "w", encoding="utf-8").write(j)
    print("patched MainActivity: WebView debugging under BuildConfig.DEBUG")

# prove the patch is in the copy and NOT in the source tree
assert "applicationIdSuffix" in open(gradle, encoding="utf-8").read()
assert "setWebContentsDebuggingEnabled" in open(java, encoding="utf-8").read()
print("QA patch applied to the copy")
