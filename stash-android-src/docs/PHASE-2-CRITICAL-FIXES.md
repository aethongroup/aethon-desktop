# Phase 2 — the two Critical/High items that were open from the audit

Base: the phase-1 commit. Four files, no new dependencies, no new locale keys.

## 1. Deleting from the library could take a folder of the person's own files

`Library.delete(File)` walked a directory recursively and then deleted it. The library's delete button is
offered over `Library.files(root)`, which lists everything in the download folder that is not a dotfile, a
`.part`, a `.ytdl` or a `.temp` - **including directories**. So a folder sitting inside `Download/STASH` was
recursively deleted after one confirmation that named a single item.

    public static boolean delete(File f) {
        if (f == null || !f.isFile()) return false;
        return f.delete();
    }

A directory is refused, and `LibraryScreen` now reports the refusal instead of saying "Deleted" over a folder
that is still there. Nothing of the app's own is refused: STASH creates no folder in the library (`Statuses`
is created by the status saver and is not what this list deletes).

Six assertions in `tests/Tests.java` section 15 cover it: a file is deleted, a folder is refused, the folder
and its contents survive, `null` is refused, and a missing file does not report success.

**Proved to be load-bearing:** with the old recursive body put back, the suite fails -
`FAIL delete-refuses-a-folder -> a folder was deleted`, `FAIL delete-left-the-folder-alone -> the folder or its
contents went with it`, `RESULT pass=270 fail=2`. With the fix: `RESULT pass=272 fail=0`.

## 2. A stopped download could still be marked Done

`DownloadService.work()` checks `t.stop` after the engine call, then does the audio check, then sets
`t.state = Store.DONE`. A stop that landed between the check and that line - the person pressing stop, or
`netChanged()` setting a task aside when the connection leaves Wi-Fi - turned a stopped task into a finished
one, and the queue then reported a file that was never written. The specification names this case directly.

The check is repeated immediately before the state change, so the only way to reach `DONE` is to be
unstopped at the moment the task is marked done. A stop that wins leaves the state the stopper set, which is
what the existing `catch` branch already does with `t.stop`.

## What is proved, and what is not

Proved: it compiles, the gate passes, 272 JVM assertions pass, and the six new ones fail against the old
code. The build is reproducible and signed as before.

Not proved: the app was not run. Neither change can be exercised without a device or an emulator - deleting a
folder through the UI, and stopping a download inside that window. The emulator gate says nothing about
either; these need a hand on a phone, and the honest status until then is "compiles, tested as far as a JVM
can, unverified on a device".

## Still open from the audit

`M7` the 52 empty `catch (Throwable t) { }` blocks need classifying file by file, and `Engine.java` has not
been read end to end yet - that is Phase 3, and the six cancellation cases the specification lists live there.
