# Phase 3 — Download Engine

His words (2026-12-17, section 05 of the STASH 2.0 prompt): *"Develop the existing downloader into a highly
reliable download engine."* Sixteen capabilities, six download profiles, nine requirements, four constraints.

**Status: PARTIAL.** All sixteen capabilities now have an implementation. What is missing is measurement: the
ones that matter most to a person — an audio download, a playlist, a batch, and a scheduled download actually
firing — have code and unit tests and no measured run on a device or emulator. This document exists because the phase had no definition of done, which is how a
phase becomes unclosable: every status below names the measurement that would close it, so "done" is a thing
someone can check rather than a thing someone remembers.

Evidence conventions used here: **unit** means the JVM suite (`RESULT pass=450 fail=0` on 2026-12-29), **gate**
means a row from the emulator gate, and a row that does not exist is written as NOT MEASURED rather than
assumed from the code.

---

## The sixteen capabilities

| # | Capability | What done means, measurably | Status | Where |
|---|---|---|---|---|
| 1 | Multiple supported sources | One measured download per claimed source, each with its run id; a source with no measurement is not claimed | PARTIAL — four hosts recognised (YouTube, TikTok, Instagram, Facebook), zero per-source measurements | `Site.java` |
| 2 | Video downloads | A measured download whose file opens and plays | MET (gate, release bytes: "the file opens and plays" — read from run 52587165304 by the push lane, not by this lane, whose access to job logs is admin-only) | `Engine`, `DownloadService` |
| 3 | Audio downloads | A measured audio download whose file plays, with its container named | NOT MEASURED — the plan asks for `bestaudio[ext=m4a]/bestaudio`; no green audio row exists | `Plan.java:85` |
| 4 | Playlist processing | A measured playlist of at least two items, both landing, with per-item state | PARTIAL — logic unit-tested, never run end to end | `PlaylistLogic.java` (5 test refs) |
| 5 | Batch processing | A measured batch of at least two, with a visible failure for any item that fails | PARTIAL — the sheet exists, no test refs, no run | `BatchSheet.java` (318 lines) |
| 6 | Metadata extraction | Title, duration and size read from the source and shown before the download starts, in a measured row | PARTIAL — read from the extractor's table, never recorded as evidence | `Plan.java`, `FormatSheet.java` |
| 7 | Quality selection | Rows offered match what the source serves; choosing one produces that quality | MET (unit) — NOT MEASURED on a device | `Plan.java`, `Fmt.java` |
| 8 | Format selection | Container chosen per row; when ffmpeg is absent the app says conversion is off instead of failing silently | MET (unit) — `Engine` logs "no executable in the payload - conversion formats are off" | `Plan.java`, `Engine.java:110` |
| 9 | Download profiles | Six profiles, each stored with the build it was made from, and each applied to a download | MET (unit, 18 test refs) | `Profile.java` |
| 10 | Pause and resume | A killed download resumes from its bytes, not from zero | MET (unit, 15 refs) — `.part`/`.ytdl` preserved and the saved task gets the same path | `Resume.java` |
| 11 | Retry policies | Permanent failures are never retried; transient ones are, with a stated ceiling | MET (unit, 11 refs) — `MAX_ATTEMPTS = 3`, permanent list named | `RetryPolicy.java` |
| 12 | Priority queue | The order tasks run in is the stored priority, not the order they were added | MET (unit, 12 refs) | `QueueOrder.java` |
| 13 | Scheduled downloads | A download scheduled for a later time starts without the app open and survives a process death | PARTIAL — implemented 2026-12-30, never observed firing | `Schedule`, `Alarms`, `ScheduleReceiver`, `BootReceiver`, `FormatSheet` (long press), `QueueScreen` (the row says its time) |
| 14 | Download history | Finished and failed downloads are recorded and readable | MET (unit, 11 refs) | `History.java` |
| 15 | Duplicate detection | A second tap on the same link in the same format does not queue twice; a different format is allowed; a failed task can be retried by hand | MET (unit, 10 refs) | `Dedupe.java` |
| 16 | Error diagnostics | A failure says which kind it is, in words a person can read, in their language | MET (unit, 21 refs; the gate prints the kind) | `Diagnosis.java`, `ErrorText.java` |

## The six profiles

Best Available, High Quality, Balanced, Data Saver, Audio Only, Custom — all six exist in `Profile.java` with
unit coverage. What is not measured: that each one produces a different download on a real source. The row that
would close it is six downloads of the same link, one per profile, with the resulting quality and size recorded
beside each other.

## The nine requirements

| Requirement | Status |
|---|---|
| Correct format identification | Unit — the row a person taps carries the format string it was built from |
| Accurate progress reporting | Unit — progress from the engine's own byte count, not an estimate |
| Safe cancellation | MET — a cancel is a flag the loop reads, and since patch 0018 an interrupted wait stops the loop instead of swallowing the interrupt (`Retry.java`) |
| Network interruption recovery | Unit — retry classification separates a dead link from a dropped connection (`RetryPolicy.java`) |
| Partial file protection | MET (unit) — `.part` and `.ytdl` are never deleted by the app (`Resume.java`) |
| Concurrent download limits | Unit — the limit is a rule with a boundary, not a loop counter (28 Dec, `f0e697b97`) |
| Persistent task state | Unit — the queue is stored and reloaded, with the failure kinds and profile of each task |
| Retry classification | MET (unit) — permanent vs transient, with the permanent list named in the source |
| No duplicate queue submissions | MET (unit) — `Dedupe` |

## The four constraints

- **Preserve yt-dlp** — the engine is the `youtube-dl-android` AAR, pinned by digest in `aar.sha256` and checked
  by `tools/verify-aar.py` before anything is unzipped.
- **Preserve FFmpeg** — the ffmpeg payload is unpacked by the AAR's own extractor at launch; `Engine` reports
  its path, and its absence is stated rather than hidden.
- **Do not claim a source without successful testing** — this is the rule capability 1 is measured against, and
  why it is PARTIAL rather than MET.
- **Respect content ownership and platform terms** — nothing in the app bypasses a source's own access rules;
  a bot check or a private video is a permanent failure with its own sentence (`RetryPolicy`, `ErrorText`).

## On format conversion, decided rather than widened

"Format conversion" is on his list of eighteen contract items, and the Phase 0 audit called it missing
("remux only"). Two different things live under that phrase and they are not the same:

- **Conversion by the engine** — audio extraction to m4a/mp3 and the container choice, done by ffmpeg through
  the engine. This exists (`Plan.java` asks for the audio format; `Engine` unpacks ffmpeg and says when it
  cannot).
- **Remux** — `Remux.java` joins a video-only stream and an audio-only stream by copying the encoded samples.
  Its own docstring says it is not a transcode: nothing is re-encoded, no codec library is shipped.

Nothing in his list asks for arbitrary transcoding (mkv→mp4, resolution changes), and the app does not do it.
This document does not widen "remux" to cover conversion; the honest sentence is that conversion exists where
the engine's ffmpeg performs it, and that the app itself ships no transcoder.

## What is left before Phase 3 can be called done

1. **Scheduled downloads exist and have never been observed firing.** Done means one measured row: a download
   scheduled two minutes ahead starts with the app closed, and a second one scheduled before a reboot still
   starts after it. The alarm is deliberately inexact (`setAndAllowWhileIdle`, about a ten-minute window) so it
   needs no exact-alarm permission; the row must state that window rather than promise the minute.
2. **Four capabilities have code and no measurement**: audio downloads, playlist processing, batch processing,
   and metadata extraction; quality/format selection is unit-tested and unmeasured on a real source. Each closes with one gate row on a build
   that carries this code, using the existing inputs (`audio_url`, a playlist link, a two-item batch).
3. **One measurement per claimed source**, or the claim narrows to the sources measured. His rule is explicit:
   no source is claimed without a successful test.
4. **The six profiles produce six different downloads**, measured side by side.

Items 2 and 4 are rows in the existing gate, not new machinery: the gate already takes `audio_url`, already
photographs the sheet, and already records a row per step. Item 1 is new code. Item 3 is a decision about how
many sources the app claims, and it is his to make if the measurement is not available for one of them.

## What is measured today, and where it is recorded

- JVM suite: `RESULT pass=450 fail=0` (2026-12-29, on the tree that carries patch 0018).
- Premises: 8/8, including the catch audit and its selftest.
- Gate on the released 1.1.6 code (x86_64 APK from the same release, same source tree), as read by the push lane from run 52587165304: eight PASS rows —
  install over 1.0.3, versionCode 4 → 10106 on the same certificate, download-folder sha unchanged, queue and
  preferences intact, engine ready at 1777 ms, file opens and plays, no FATAL, no ANR.
- The arm64 file has never been launched by us: no hosted runner can boot an arm64 Android guest (run
  52591063842, `HVF error: HV_UNSUPPORTED`). That is a fact about the machine, not about this phase, but any
  phase whose features are native-code-adjacent inherits it.

## The gate rows scheduled downloads now have (unrun as of this document)

The gate already installs, launches and photographs. What it does not do is leave the app alone and come back,
which is the only thing that can prove a scheduled download:

1. Open a link, long-press a format row, pick a time two minutes ahead.
2. Assert the queue row reads the scheduled sentence with that time.
3. Force-stop the app (`adb shell am force-stop com.aethon.stash`) - not background it, kill it.
4. Wait three minutes (the inexact window is up to ten; a row that fires inside three proves the alarm path,
   and the row states the window rather than promising the minute).
5. Assert the file exists and the queue row moved to running or done without the app being opened.

A second pass with `adb reboot` between steps 3 and 4 covers the boot receiver.

Both passes are `stash-android-gate/scheduled.sh`, run inside the emulator action after the gate's own rows
because the second pass reboots the guest. The task is created through `DebugScheduleReceiver`, which is
exported so the shell user can reach it and inert unless the app is debuggable - it makes a task WAITING, and
the row asserts what happens after that. The rows read the app's own stored queue out of `shared_prefs/stash.xml`
(state 5 is WAITING) and never assert that an alarm was set: a build where the receiver was never registered
would pass that.

The rows have NOT RUN. They are written, the build that carries them compiles and signs, and the next dispatch
of the emulator gate is what turns them from a claim into a measurement.
