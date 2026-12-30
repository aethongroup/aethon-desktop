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
| 6 | Favorites | The flag is the person's, it is stored with the row, and a rescan of an unchanged file keeps it. | unit; the screen does not offer it yet (NOT DONE) |
| 7 | Recent files | "Recent" means new to the library (`addedAt`), not newly touched on disk, so a backup tool touching every file does not reorder the screen. | unit |
| 8 | Recent playback | Opening a file records when, and the library can order by it. | NOT DONE (the field exists, nothing sets it) |
| 9 | Search | Words match a name in the letters people type: ta marbuta and ha are the same, the alef forms are one, vowel marks and tatweel are ignored, Latin is case-insensitive. Every word must appear. | unit; not on the screen yet |
| 10 | Filters | Kind, favourite, size window, modified-time window, and they combine. | unit; not on the screen yet |
| 11 | Sorting | Size, name, kind, added, recent, each with a direction. Ties always fall back to path, ascending, whichever way the column is sorted. | unit; the screen still uses the old four chips |
| 12 | Categories | The kind filter is a bitmask over the five kinds, so any combination is one query. | unit; no category UI yet |
| 13 | Metadata | Duration, picture size and rotation for video and audio, read once per new file, never for an unchanged one. | NOT MEASURED (needs a device to read a real file) |
| 14 | Duplicate detection | Files of different sizes are never compared. Same-size files are hashed within a budget; only byte-confirmed groups are marked confirmed, and the group keeps the favourite. | unit for the grouping; NOT DONE for the hasher (nothing computes a digest yet) and no UI |
| 15 | File details | A screen that shows path, size, kind, duration, where it came from and when it was added. | NOT DONE |
| 16 | Storage analysis | Bytes and counts per kind, the largest files, and what deleting the duplicate groups would free. | unit; no screen |

## The requirements

| Requirement | What done means | Status |
|-------------|-----------------|--------|
| Efficient scanning | A rescan reads nothing again for a file whose path, size and modified time are unchanged, and the probe does not run for it. | unit |
| Safe indexing | The record is written to a temporary file and moved into place, so a crash mid-write leaves the previous record; a record from another version is rebuilt rather than half-read; a row with no path is refused. | unit for the row rules; the atomic move is code, NOT MEASURED |
| No unnecessary rescanning | Same fingerprint, same row, including what the person set on it. | unit |
| Correct permission handling | The library reads only what it can open, and a folder it cannot list produces an empty result rather than a crash. Reading files outside the app's own folder needs a media permission on Android 13 and up. | NOT DONE (no permission request yet; the library reads the app folder and the public STASH folder) |
| Large library performance | A thousand rows scan, sort and filter in a time a person would accept. | NOT MEASURED (no large-library row) |
| Safe deletion | A delete removes one file, refuses a folder, and removes the row. | partial: the old screen refuses a folder; there is no policy that refuses a file outside the library's roots, and no row for it |
| No accidental user file removal | Nothing the library did not index can be deleted through it. | NOT DONE (this is the one to build before deletion is offered anywhere) |

## What this phase does not claim

- No screen is wired to the index yet. The library screen still lists the folder. That is the next patch.
- No device row has run. Everything above marked unit was measured on a plain JVM with real files in a
  temporary folder, which is why the scan rules could be proven at all without an emulator.
- The metadata reader compiles and is not measured. A phase that called that "done" would be lying about the
  one thing a person would notice first: a duration that never appears.

## Measured on this tree

- `PREMISES: 8 passed, 0 failed, 0 not measured`
- `GATE OK: 8815 dex classes, 3208 jar references, no unresolved classes, payloads present`
- `RESULT pass=528 fail=0` (462 before this phase; 66 new checks)
