# Phase 1b: the two pins and the silent failures, 2026-12-17

Follow-up to `PHASE-1-BUILD-SAFETY.md`. Phase 1 closed the build's own premises; this closes three
things it left open, all of them found in the Phase 0 audit.

## 1. The engine archives are pinned now, not only their jars

`deps.sha256` pins the ten jars that go on the classpath. It cannot see the rest of an AAR: the
native payload under `jni/` is most of what the engine archive is, and a jar digest says nothing
about it.

- `aar.sha256` (new): sha256 and byte size for `library-0.18.1.aar`, `ffmpeg-0.18.1.aar` and
  `common-0.18.1.aar`. Digests taken by downloading the three from `repo1.maven.org` on 2026-12-17
  and hashing them here.
- `tools/verify-aar.py` (new): checks each archive against the pin, size first and then the hash, and
  refuses a file that is not pinned at all. Prints `aar: 3 of 3 match their pinned sha256 and size`.
- `stash-build.yml`: runs it right after the three downloads and **before the first unzip**, so an
  archive that is not the tested one never reaches javac.
- `tests/verify-aar-selftest.py` (new): six cases, each breaking the input on purpose.

Proved by hand as well: a byte bent in a copy of `common-0.18.1.aar` is refused with both digests
named; the real three pass.

## 2. Every empty catch block is accounted for

There were 65 `catch (Throwable t) { }` blocks in the app. Most were right (releasing a muxer,
dismissing a sheet that is already gone). Some were hiding a write, a queue restore, a locale file,
or the screen that allows installs, and those told the person nothing.

- `Diag` (new): the one place that talks to `android.util.Log`, with its own failure ignored on
  purpose. The unit tests run the same classes on a JVM with no Android runtime, which is part of why
  these paths were silent in the first place: a log call there would have thrown.
- Ten sites now report their failure instead of swallowing it: theme and language init, the saved
  queue (read and write), a locale file that is missing, the install-permission screen, the update
  dialog, the download service not starting for tasks already queued (twice), and one status file
  that could not be saved.
- `tools/catch-audit.py` (new) and `tools/catch-allowlist.txt` (new): the remaining 55 empty catches
  are listed with a reason each, keyed by the file and the code the catch wraps, not by line number.
  The audit fails on a new empty catch that is not listed, and on a listed entry that no longer
  matches anything.
- `tests/catch-audit-selftest.py` (new): six cases, including a planted silent swallow.

Proved by hand: a planted `catch (Throwable t) { }` in a new class fails the audit with its file and
line, and removing it passes again.

## 3. The queue's own fields survive the trip to disk

`Store.Task` is written as JSON and read back on the next launch. A field added to the class and not
to `toJson` is invisible until a phone restarts mid-queue, which is exactly when the queue matters.

Ten assertions now cover the round trip: id, url, format, base, error, state, the audio flag,
attempts and retryAt. Proved they bite: with `attempts` removed from `toJson` the suite reported
`pass=289 fail=1` with `FAIL store-keeps-attempts -> attempts came back as 0`; restored, `pass=290
fail=0`.

## Measured

    dependencies: 10 jars match their pinned sha256
    aar: 3 of 3 match their pinned sha256 and size
    dex: 5628612 bytes, 8777 classes
    GATE OK: 3208 jar references, no unresolved classes, payloads present
    RESULT pass=290 fail=0
    GATE KEY: signed with a throwaway key, not the shipping key

Two consecutive builds of this tree produced the same dex sha256,
`101517189c0a8b78aebfb5747c6af1fa0309121fd16035ccad6cce56d5c3b477`.

## What this does not prove

Nothing here was run on a phone. The build compiles, the static gates pass, the unit suite passes,
and the two new guards were shown to fail when broken. Whether the app opens is still a question for
the emulator gate, which this environment cannot dispatch.
