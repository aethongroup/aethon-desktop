# Phase 1 — build system and release safety

Base commit: `e93d64bfd52e195573d565e5cab7513094241ff6`.
Everything below was run here, from this tree, with JDK 17 and Android SDK 34 (build-tools 34.0.0), engine
jars from Maven Central at the coordinates `stash-build.yml` names. Nothing is described from memory.

## Why this phase is mostly about what a build may destroy

The build already required a version, a keystore and the shipping certificate, and it already refused to
sign a test build as a release. What it did not do was check the two inputs it acts on irreversibly: the
directory it deletes, and the passphrase it hands to a signer. Both are unrecoverable when the caller is
wrong, so both are checked before anything is deleted or compiled.

## The changes

### 1. The output directory is a checked input (`tools/build-inputs.py`)

`build.sh` ran `rm -rf "$OUT"` on whatever path it was given. `build.sh app "$HOME"` deletes a home
directory; `build.sh app /` deletes a filesystem. The only guard was one hard-coded old path, and it applied
to test builds only.

Now `OUT` must be absolute, at least two components deep, not a filesystem root, not a system directory, not
a home directory, not the source tree, not an ancestor of it, not inside a git repository other than
`<tree>/out`, and - if it already exists and holds files - it must carry the `.stash-out` marker a build
writes. A directory of somebody else's work is refused, not emptied. `APP`, `AAR` and `KS` are checked in
the same pass, including "a keystore inside the source tree is a keystore that gets committed".

### 2. The passphrase never reaches an argument list

`--ks-pass "pass:$KS_PASS"` became `--ks-pass env:STASH_KS_PASS`, and the variable is unset after the signer
exits. `/proc/<pid>/cmdline` is world-readable for the life of the process, and CI logs command lines.

### 3. Dependencies are bytes, not version numbers (`deps.sha256`)

The workflow fetched ten jars by coordinate and the build linked whatever arrived. `deps.sha256` records the
sha256 of each, `build.sh` verifies all ten before `javac` runs, and a mismatch stops the build naming the
file. The real build prints `dependencies: 10 jars match their pinned sha256`.

### 4. The build is reproducible

Two builds of one tree used to produce identical `classes.dex` and identical `base.apk` but two different
APKs: the only difference was the mtime `zip` recorded for the entries it added. `SOURCE_DATE_EPOCH` now
comes from the commit, entry timestamps are fixed before the first entry is written, and `lib/` entries are
added in sorted order. Two consecutive builds produced the same bytes, signature included:
`c87080ed32919566893e3502cdd5855c164a15c26206d9819e5c906e878eb7cf`.

### 5. The artifact states what it is, and the build checks it

The signed APK's package name is read back from `aapt2 dump badging` and must be `com.aethon.stash` - the
one change that would silently turn every installed copy into an app that never updates. `zipalign -c -p 4`
confirms signing did not undo alignment. A `stash.apk.sha256` file is written from the bytes that were just
signed, instead of a digest typed into a release body later.

### 6. A shipping build's two numbers must agree

`tools/make-update-json.sh` derives the feed's versionCode as `major*10000+minor*100+patch`; the updater
compares the feed's number with the installed one and the APK's own with both. A shipping build whose
`VCODE` disagrees with its `VNAME` can never be offered, so it is refused before compiling. Test builds are
exempt. Checked against reality: 1.1.5 is 10105 in the published feed, which is what the rule computes.

### 7. An archive can say what it was built from

`STASH_COMMIT` is the explicit input, `GITHUB_SHA` is CI's, a git checkout is the fallback. When none is
available the build says so by name instead of failing inside `git rev-parse`. The stamp tool's path is
checked too, because it lives in the repository root and an archive of `stash-android-src` alone does not
carry it.

### 8. Static release checks (`tools/release-checks.py`, 36 checks)

Nothing in it builds anything; it answers what a green build cannot. Package name, minSdk/targetSdk, no
`android:debuggable` in the source manifest, `allowBackup=false`, cleartext off, `MANAGE_EXTERNAL_STORAGE`
present (the recorded AppGallery/direct-install decision), provider not exported, services and receivers not
exported, required permissions present, `set -euo pipefail`, no `pass:$`, the OUT guard wired in, `GATE_ABIS`
derived from the packed set, `--min-api` from the manifest, the pinned shipping certificate, dependency
pinning, no key material or APK in the tree, no path from the machine this project used to be built on,
`out/` ignored.

`tests/release-checks-selftest.py` breaks one thing at a time in a copy of the real manifest and build script
and asserts the checker refuses it by name (13 cases), plus the untouched copy passes.

### 9. The refusal harness works again (`tests/negative-build.sh`)

It was entirely written against `$HOME/mavix` - the machine this project used to be built on - so none of it
could run here. A harness that cannot run is a gate that is silently not a gate. It now finds the tree from
its own path, generates a throwaway keystore, and covers 11 cases in 44 assertions:

A a compile error stops before signing - B an engine directory missing one ABI's ffmpeg libraries -
C no versionName - D no keystore - E a versionCode that is not a number - F an OUT that is a home directory
(nothing deleted) - G an OUT that is the source tree - H an OUT full of somebody else's files - I a keystore
inside the source tree - J a shipping versionCode that disagrees with its name - K no commit to stamp -
K2 an archive with no stamp tool. All 44 pass.

### 10. CI

`stash-build.yml` gained two steps: "The tree is safe to build and to ship" (the static checks plus their
selftest, before the 40-minute build) and "The build refuses broken input" (the harness, after it). The
workflow's own `GATE_ABIS` input is now redundant - `build.sh` exports the ABIs it actually packed, which is
the artifact's own claim rather than the dispatch's - and is left in place because it is harmless and
documents the intent.

## Measured result, this tree

    === stage: dependencies (pinned digests)
    dependencies: 10 jars match their pinned sha256
    compile: 210 classes
    dex: 5625588 bytes, sha256 45ab7109d132e7e2036451a94c081b93494fa7919ffb9b20ea19aa910351334b
    GATE OK: 8776 dex classes, 3208 jar references, no unresolved classes, payloads present
    RESULT pass=266 fail=0
    package: com.aethon.stash (unchanged, so an update installs over the app on people's phones)
    TEST BUILD OK -> stash-test-1.1.6-test.apk (99,252,256 bytes)
    GATE KEY: signed with c802a92b..., not the shipping key 6d1a0123...

Two consecutive builds: `c87080ed32919566893e3502cdd5855c164a15c26206d9819e5c906e878eb7cf`, identical.
`tests/negative-build.sh`: `NEGATIVE BUILD RESULT: all checks passed`.
`tools/release-checks.py`: `RESULT 36 checks, 0 failed`.
`tests/release-checks-selftest.py`: `SELFTEST RESULT 0 case(s) failed`.

## What this phase does not prove, and the one change to watch

**The app was not run.** No device and no emulator in this environment. The build, the signature, the gate
and the 266 JVM assertions are measured; runtime behaviour is not.

**`--min-api` moved from 24 to 26** to match the manifest's `minSdkVersion`. That is the correct value and
it changes the dex: 8,785 classes before, 8,776 after, because d8 no longer desugars what API 26 provides.
The emulator gate must confirm the app still starts before this ships. If it does not, revert that one line
and the rest of this phase stands.

## Left for the next phase, in order

1. Emulator gate on this build.
2. `Library.delete()` deletes directories recursively and is reached from the library's own delete button over
   a list that includes directories: a folder of the user's own files inside `Download/STASH` would go with
   one name-only confirmation.
3. `DownloadService.work()` sets `DONE` after its last `t.stop` check: a stop that lands in that window turns
   a stopped task into a finished one.
4. The 52 empty `catch (Throwable t) { }` blocks need classifying: most are UI guards, some hide failed writes.
5. `Engine.java` read end to end, then the six cancellation cases the specification lists.
