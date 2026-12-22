# Which wrapper lets its page speak

2026-12-22. LUCID's Android gate had been asking the page "did you see the click" and getting nothing back,
and reading that nothing as a fact about the tap. The wrapper installed no WebChromeClient, so every
`console.log` the page made went nowhere and had never reached logcat. A probe that cannot speak is not a
probe that answered "no".

Measured in source, across every Android wrapper in this repository - an org-wide code search for
`setWebChromeClient` returns nothing outside it.

| product | wrapper | console to logcat | note |
| --- | --- | --- | --- |
| ORION | `orion-android-src` MainActivity | yes | `Log.i(TAG, "console ...")` with source:line |
| NUR | `nur-android-src` MainActivity | yes | as above |
| PRISM | `prism-android-src` MainActivity | yes | as above |
| FORGE | `forge-android-src` MainActivity | yes | tag `FORGE` |
| CORTEX | `cortex-android-src` MainActivity | yes | tag `CORTEX` |
| ALMAHDY | `almahdy-android-src` MainActivity | yes | as above |
| SENTRIX | `android/sentrix` MainActivity | yes | tag `SENTRIX` |
| AL-HAYAT | `alhayat-android-src` MainActivity | **fixed 2026-12-22** | had no WebChromeClient at all |
| AL-HAYAT ROOM | `alhayat-room-android-src` MainActivity | **fixed 2026-12-22** | chrome client existed for permissions only |
| DATUM-TV | `datum-tv` MainActivity and BrowserActivity | **fixed 2026-12-22** | custom view and progress bar only |
| CORTEX | `cortex-android-src` BrowserActivity | **fixed 2026-12-22** | progress bar only; MainActivity was fine |
| EON | `eon-android-src` (Capacitor 6) | open | Capacitor's own bridge installs the client and logs under its own tag; not verified from this tree |
| LUCID | `lucid-android-src` (Capacitor 6) | open | the case that started this. Do not close it by adding a second client that logs under our tag while Capacitor's still swallows the page: read what the bridge does first |
| STASH | `stash-android-src` | not applicable | no WebView at all (`AudioService`, `Dedupe`). That is a fact, not a gap: there is no console question |
| REDLINE, IDENT, FERRY | none | unknown | no Android wrapper source in this repository, and `tools/release/ferry-open-check.sh` exists with no wrapper to check |

The five fixed wrappers carry the same six lines the working ones already carried, with their own tags:
`AlHayat`, `AlHayatRoom`, `DATUMTV`, `CORTEX`. They are unbuilt here - there is no Android SDK in this
environment - so the first real build is the proof, and the console gate below is how it gets checked.

## The gates that read a wrapper's own line are not affected

Checked by reading, not assumed:

* `tools/release/alhayat-open-proof.sh` reads the `AlHayatInsets` tag, and that line is the wrapper's own
  `Log.i` (`alhayat-android-src` MainActivity:138), not a page console line.
* `tools/release/cortex-open-proof.sh` reads "page signalled its first painted frame" from the `CORTEX` tag,
  which is also the wrapper's own `Log.i` (cortex MainActivity:670).

A probe that reads the wrapper's own line is measuring something real. A probe that reads the page's console
is measuring the wrapper's forwarding, and where there is none it measures silence.

## How to check one, on a device

`wrapper-console-gate.yml` takes `pkg` and `tag` and runs `tools/release/console-gate.sh`: it launches the
app, asks the page for a probe line, and fails when no console line from that package reached logcat. Run it
per wrapper; the ones in the table above that say "yes" or "fixed" should pass, and any that does not is
either not forwarding or not being launched.
