# The order a PRISM release moves in, and why

Measured on 17 December 2026, when 1.0.138 was cut and every gate refused in turn, each naming exactly the
next thing to make. Written down because the order is not guessable and a chain whose order lives only in a
conversation gets rediscovered by somebody with less patience, usually by reordering it to save a run.

    payload  ->  the APK  ->  the site  ->  the desktop builds

## Why each step precedes the next

**The source before the APK.** The build refuses when `prism-android-src/app/build.gradle` and the dispatch
disagree, and it is right to: a version typed at dispatch and a version compiled into the package are two
different facts, and only the second one ends up inside the APK. So `build.gradle` carries the new
versionName and versionCode before the build is dispatched - 10138 for 1.0.138, read from the published APK's
own manifest rather than incremented from a note.

**The payload before the APK.** The Android build refuses to stamp a version the payload does not carry:
"the payload is version 1.0.137 and this run would stamp 1.0.138. A number that moves without a payload is a
repackage; declare repackage=true, or cut a payload tag." A repackage keeps the old version, so a new number
needs new payload bytes.

**The APK before the site.** The site deploy refuses to advertise a version with nothing installable behind
it: "this deploy would advertise PRISM 1.0.138 with no published Android release carrying an APK behind it, so
the site would claim a build nobody can install." A payload carrying the version satisfies half of that; the
APK satisfies the other half.

**The site before the desktop builds.** A desktop build compares the live page's build id against the payload's
assets and refuses when they differ: "the live page is build v747b4fa and the payload's assets are vc92c1c2.
This package would wrap one build's page over another's assets." So the page must be serving the payload's
build before a package wraps it.

## The side effect nobody asks for

**Cutting a payload dispatches a desktop build.** `release-payload.yml` ends by dispatching
`prism-desktop-v<version>` with `publish=true`. That is not a side effect to work around; it is the chain
starting, and it is why a desktop run appears that nobody asked for. If you cut a payload at a version the
live page does not serve yet, that dispatched build will refuse at the live-page comparison above - which is
the chain telling you the order, not a build defect.

## What this means in practice

A PRISM version bump is four runs, and the first three can refuse for reasons that are all "not yet":

1. `release-payload.yml` with the product and the new version;
2. `prism-build-android.yml` with the payload tag it produced, the version, and a versionCode read from the
   published APK's own manifest rather than incremented from a note;
3. `prism-web-deploy.yml`, once the APK exists;
4. the desktop build the payload dispatched, re-run if it refused at step 3's boundary.

## A desktop package wraps the page the site names now, not the one its edge was holding

Measured 2026-12-23: desktop 1.5.80 wrapped the room page 1.5.146 (2,559 bytes) while the site served 1.5.147
(2,463 bytes). The cut was dispatched four minutes after the web deploy was queued, and its fetch read the edge's
older copy; the parity check then refused the release after it had published, as a disagreement nobody could act
on.

So the web deploy precedes the desktop cut, and the cut proves it rather than assuming it: after fetching, the cut
reads the site's own `version.json` with `cache-control: no-cache` and requires the page it fetched to carry that
version. A page older than the version the site names is a race, and a race fails at the cut - exit 1 with both
stamps - rather than shipping a package that shows what the deployment has already replaced. An unreadable
`version.json` is COULD-NOT-RUN (exit 3), never a pass.

This is the same shape as the cache-buster rule in `gate-lessons.md`: a document read once, immediately after the
write it judges, is a coin flip reported as a fact. The verification owns the wait.

## A parity check compares the document, after undoing the rewrites the cut applies on purpose

Corrected 2026-12-23, same night as the section above. The 2,559-versus-2,463 reading was not a stale page: the
fetcher injects one line into `index.html` before packaging,

    <script>window.AH_ROOM_BASE="https://alhayat-room.aethongroup.workers.dev/room/hayat";</script>

96 bytes, and `c48d62e6` is the served page plus that line. So 1.5.80 and 1.5.81 each wrapped exactly the page the
site was serving, and the parity check called the rewrite drift. The row that proved it was the manifest beside it:
byte-identical in the same run, because the rewrite does not touch it. A file the rewrite does not touch is the
control; a file it does touch can only be compared with the rewrite undone.

So a parity check must undo each rewrite the cut applies on purpose before it compares, print what it removed, and
return COULD-NOT-RUN when it cannot tell which copy carries the rewrite - never pass or fail on a guess. After the
rewrites are undone the comparison is still byte for byte, which is the whole point: a stamp survives a stale copy
and a sha256 of the right document does not.

The fetch itself sends `Cache-Control: no-cache`, and a page whose stamp does not name the site's `version.json` is
read once more with a buster before the cut refuses, naming both stamps. A single stale read is a cache; two in a
row is the fetch path.
