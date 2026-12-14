# This directory is not the tree aethon-eon.pages.dev serves

Read this before changing anything here.

EON's web source of truth is `eon-android-src/www`. That is the tree the host serves and the tree the
Android payload packages: on 12 December 2026 the live `eon.css` was byte-identical to that tree's
`eon.css`, the 1.12.21 commit (`44c271ce`) put the two-looks feature there, and this directory still
had neither - it said version 1.12.20, build 0.90, and carried no two-looks styles at all.

This directory is a **reconstruction**: a copy of the host pulled back down by
`tools/release/eon-web-recover.py` and checked by `tools/release/eon-web-verify.py`. That is what it is
for - comparing what the host actually serves against what the repository says - and it stopped being a
description of the deployed source the moment the payload tree moved ahead of it.

What follows from that:

- Do not stamp this directory to prove a deploy. A build id written here names bytes nobody serves.
- Do not treat a difference between this directory and the host as a defect in the host until you have
  compared the payload tree first.
- The build id stamped into it (`vde98a06`, commit `e8065247`) is correct for these bytes and inert for
  the site. It is left as it is rather than reverted, so nothing reads as a half-finished edit.

Thirteen files in `tools/` still name `eon-web` - the recovery and verification pair above, the i18n
readers, the oauth single-source surface list, the deploy guard and `web-tree-stamp.mjs`. Deleting the
directory means moving those readers to `eon-android-src/www` first, which is its own change and not a
side effect of a stamp.

## The same confusion one layer down, worth knowing before you touch either tree

When the served tree was re-stamped on 12 December its `index.html` carried the build meta
`1.12.21+9c842ad0` - the **APK's** identity, written by `tools/sync-builds.mjs --build`, which the Android
build passes and the site does not. The host was serving `0.91` at the time, so that value was never
served; nobody saw it. But it is the same defect as this directory: a tree naming one thing while the
bytes behind it are another. A site tree carrying the payload's identity is how a host ends up serving a
name that describes different bytes.

If you stamp either tree, ask which identity you are writing - the site's content id, or the APK's
`<version>+<hash8>` - and make sure the file you are writing it into is the one that answers for it.
