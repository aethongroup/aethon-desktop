# Phase 5, the library

The master prompt asks for a central media library with sixteen features and seven requirements. This page
says, for each one, what done means in terms that can be checked, and what is true of this tree today.

Three statuses, and only three:

- **unit** means a JVM check in `tests/Tests.java` proves the rule and can fail.
- **gate** means an emulator row proves it on a device.
- **NOT MEASURED** means no row exists. It is not a softer word for done.
- **NOT DONE** means the code for it does not exist yet. This is the status that matters most, because a
  phase document that only lists successes is a document nobody can plan from.

## What was wrong before this phase

The library was a folder listing: `File.listFiles()` on one directory, sorted four ways, re-read on every
open. It forgot everything between opens, so there were no favourites, no recents, no search, no filters and
no idea what a file was beyond a five-extension video test. Two different tests decided "is this a video", one
for the icon and one for the player, so a `.mkv` could be a video to one and a folder to the other.

## The features

| # | Feature | What done means | Status |
|---|---------|-----------------|--------|
| 1 | Videos | A file is classed video from its mime type when the type is specific, otherwise from its name, by one function used everywhere. | unit |
| 2 | Audio | Same rule, audio. `.m4a`, `.opus`, `.mka` are audio even though the old test called them files. | unit |
| 3 | Images | Same rule, image. | unit |
| 4 | Documents | Same rule, document, including subtitles: a `.srt` next to a film is a document, not a stray. | unit |
| 5 | Downloads | Every row that came through the downloader is marked with its source URL and counted as a download. | NOT DONE (the field is stored, nothing writes it yet) |
| 6 | Favorites | The flag is the person's, it is stored with the row, and a rescan of an unchanged file keeps it. | unit, and the screen offers it: the menu toggles it, the row marks it, and a chip filters to favourites |
| 7 | Recent files | "Recent" means new to the library (`addedAt`), not newly touched on disk, so a backup tool touching every file does not reorder the screen. | unit |
| 8 | Recent playback | Opening a file records when, and the library can order by it. | unit, and the screen sets it on open and offers the order (Played) |
| 9 | Search | Words match a name in the letters people type: ta marbuta and ha are the same, the alef forms are one, vowel marks and tatweel are ignored, Latin is case-insensitive. Every word must appear. | unit, and the search field on the screen runs it |
| 10 | Filters | Kind, favourite, size window, modified-time window, and they combine. | unit, and the screen offers all four: kind chips, a favourites chip, and a filters sheet with a size window and an added-in window. The added window is its own dimension rather than the modified window, because a backup tool that rewrites every file must not make the library look new |
| 11 | Sorting | Size, name, kind, added, recent, each with a direction. Ties always fall back to path, ascending, whichever way the column is sorted. | unit, and the screen offers all six with a direction that turns round when the chosen order is tapped again |
| 12 | Categories | The kind filter is a bitmask over the five kinds, so any combination is one query. | unit; the screen offers one kind at a time through the bitmask, not yet a combination |
| 13 | Metadata | Duration, picture size and rotation for video and audio, read once per new file, never for an unchanged one. | NOT MEASURED (needs a device to read a real file) |
| 14 | Duplicate detection | Files of different sizes are never compared. Same-size files are hashed within a budget; only byte-confirmed groups are marked confirmed, and the group keeps the favourite. | unit for the grouping and now for the hasher: FileDigest reads a whole file and digests it, refuses a file over the byte budget rather than sampling it, and refuses a file it cannot read - so a refused read leaves the group a suspicion instead of turning it into something a screen would offer to delete. The vector is pinned against the published SHA-256 of "abc". No UI yet (NOT DONE) |
| 15 | File details | A screen that shows path, size, kind, duration, where it came from and when it was added. | unit for the rows, and the screen shows them in a details sheet; a value the index does not know is shown as unknown rather than as a zero |
| 16 | Storage analysis | Bytes and counts per kind, the largest files, and what deleting the duplicate groups would free. | unit, and the screen prints bytes and counts per kind and names the three largest files once there are two to compare. What deleting the duplicate groups would free is not on the screen (NOT DONE: there is no confirmed group to price) |

## The requirements

| Requirement | What done means | Status |
|-------------|-----------------|--------|
| Efficient scanning | A rescan reads nothing again for a file whose path, size and modified time are unchanged, and the probe does not run for it. | unit |
| Safe indexing | The record is written to a temporary file and moved into place, so a crash mid-write leaves the previous record; a record from another version is rebuilt rather than half-read; a row with no path is refused. | unit for the row rules; the atomic move is code, NOT MEASURED |
| No unnecessary rescanning | Same fingerprint, same row, including what the person set on it. | unit |
| Correct permission handling | The library reads only what it can open, and a folder it cannot list produces an empty result rather than a crash. Reading files outside the app's own folder needs access the app asks for, at the point the library is used: all-files on Android 11 and up, a storage dialog on 6 to 10, and nothing at all below 6. A refusal is a sentence with one control, not an empty list. | unit for the state machine, including the mistake that made the screen empty (a media grant read as folder access); the card and the ask are on the library screen and the home card, and the state is re-read on resume so a return from Settings redraws it. Not measured on a device: no phone is attached to this lane |
| Large library performance | A thousand rows scan, sort and filter in a time a person would accept. | NOT MEASURED (no large-library row) |
| Safe deletion | A delete removes one file, refuses a folder, and removes the row. | unit: the screen asks the guard first, the guard refuses a folder, a path outside the roots, the root itself, a sibling folder whose name starts the same, and a path that climbs with `..`; then the delete runs and the row goes |
| No accidental user file removal | Nothing the library did not index can be deleted through it. | unit: rows come from the index and the guard refuses anything outside the library's own folder, so the delete button is only ever offered over a row the library owns |

## What this phase does not claim

- The screen reads the index now. Duplicate detection has a hasher and a tested grouping, but no UI: nothing on the screen offers to delete a group or says what deleting it would free, and the phase does not claim otherwise. Reading files outside the app's own folder now has a request and a refusal that says why: the library screen carries the card, the ask is recorded before it happens so a return without the grant is read as an answer, and a build that does not declare the permission says so instead of offering a button that cannot work. What no test here can prove is the screen on a phone: the state machine is unit-tested, the drawing is not.
- No group has been confirmed on a device, and nothing on the screen offers to delete one, so the phase claims the digest and the grouping and nothing about a library being cleaned.
- No device row has run. Everything above marked unit was measured on a plain JVM with real files in a
  temporary folder, which is why the scan rules could be proven at all without an emulator.
- The metadata reader compiles and is not measured. A phase that called that "done" would be lying about the
  one thing a person would notice first: a duration that never appears.

## Measured on this tree

- `PREMISES: 8 passed, 0 failed, 0 not measured`
- `GATE OK: 8815 dex classes, 3208 jar references, no unresolved classes, payloads present`
- `RESULT pass=603 fail=0` (528 before the screen patches; 59 for the controls, the favourite, the played time, the delete guard, the details rows, the storage line and the two new orders, then 16 for the size and added-in windows)
