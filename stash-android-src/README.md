# STASH, built from this tree

STASH's APKs used to come from a machine nobody could check. This directory is the source they are
built from, and `.github/workflows/stash-build.yml` builds it here, from a checkout, with no
`$HOME/mavix` layout to recreate.

## Releases, and which of them is real

There are two STASH test releases on `aethongroup/aethon-desktop`, and only one of them ever carried
a real asset:

| release | state | asset |
| --- | --- | --- |
| `stash-test-x86_64-1.0.3` | published 2026-12-07T17:46:26Z | `STASH-1.0.3-x86_64-test-90168440.apk`, 58,366,431 B, sha256 `90168440ca3cdcbe5f7701fef764736efda5b2a8b61f6471d8fba471a99636bd` |
| `stash-test-x86_64-1.0.4` | draft (release id 474641167) | `STASH-1.0.4-x86_64-test-f02996e1.apk`, 58,386,911 B, sha256 `f02996e116d3c03db298190e746e42412325fc6a65ed72067ead0eee1c9219b0` |

The 1.0.3 asset is the one the shipping signing key was checked against. Its digest above was read by
downloading the file and hashing it, not from the API's own listing. A draft release does not answer
at `/releases/tags/<tag>` and does not appear in the public list, so a tag lookup saying 1.0.4 does
not exist is expected.

A 1.0.5 test build was never published. The number `58,403,295 B / 6e5264a6...` that circulated for it
belongs to no asset that exists.

## The gate

`check-links.sh` is six lines that exec `check_links.py`. It is a static gate over the packaged dex
and the bundled jars: every class a jar references must exist in the dex or in `android.jar`, and the
APK must carry `res/raw/ytdlp` and native libraries for each ABI. Exit 1 means do not sign. It is what
caught the missing `youtubedl-common` classes in 1.0.0, which is why that jar is fetched by name.

It is not a test. It proves the build is not obviously broken at runtime; it does not run the app.

## What in `tests/` runs, and what does not

`Tests.java` is the only suite the build runs: 102 assertions, pure JVM, no network, no device.

The rest is by hand, and none of it is dressed up as CI coverage:

- `Harness.java` needs the network and the engine present.
- `PlanReal.java` and `ParseLog.java` are scratch tools.
- `negative-build.sh` is the deliberate-breakage proof: it builds a tree that must fail and checks
  that it did.

## What the build needs from outside this tree

The engine jars are not in the archive. `stash-build.yml` fetches them from Maven Central by
coordinate into `/tmp/aar`, and the set is written down there rather than remembered:
`youtubedl-android` library, ffmpeg and common 0.18.1 (the `common` artifact's `classes.jar` is what
`build.sh` calls `youtubedl-common.jar`), kotlin-stdlib 1.9.24, jackson databind/core/annotations
2.15.2, commons-io 2.11.0, commons-compress 1.21, and org.json 20231013.

## Signing

The keystore passphrase is not in this tree and must not be: `build.sh` reads it from `KS_PASS_FILE`
or `KS_PASS`. A shipping build is held to the recorded certificate
`6d1a0123f59c6dd0b1e7075ce2269e92b830992e04ec5a7aafe9131b0221d1fb` and exits 1 if it was signed with
anything else, because an APK signed with another key installs on a fresh phone and refuses to
install over an existing one.

CI generates a throwaway keystore per run, so the APK it produces is signed by a different key, prints
`GATE KEY: signed with <digest>, not the shipping key`, and cannot install over a published build.
That build is for the emulator gate and it publishes nothing.
