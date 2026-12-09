# What the gate proves, and what it does not

The gate runs this app on an x86_64 emulator: install, launch, open a link, tap a format row,
wait, then read the screen and the emulator's `Download/STASH` directory. Two samples are used,
a silent direct MP4 and a track whose extractor reports audio codecs.

## It proves

- The engine unpacks and runs: `--version` answers with a real exit code and a version string.
- The probe reads a real link and returns formats, with the engine's own lines in the log.
- The sheet builds rows from the formats the probe returned, and the tap lands on the row that was
  tapped: `plan: formats=N withAudio=M rows=K [tag=format, ...]`.
- A download completes and lands: the file appears in `Download/STASH` at the expected size, and
  the sheet reaches its finished state showing that folder.
- The no-audio case stays honest: a file with no audio track offers no audio row at all.
- With an audio source, the conversion path runs: the MP3 row, `-x --audio-format mp3`, and a file
  that decodes as mp3.

## It does not prove

- **YouTube, TikTok, Instagram, Facebook or Smule.** YouTube refuses a CI address with a bot check
  ("Sign in to confirm you're not a bot"); the others need a login or cookies the gate does not
  have. The gate uses a direct MP4 link and a SoundCloud track because their extractors answer
  without credentials. That proves the plumbing and the container path. It says nothing about the
  sites the app is for.
- **A real phone.** Everything above runs on an emulator. The arm64 device run is separate and has
  not happened yet.
- **Quality.** Nothing compares audio or video quality, bitrate or resolution against the source.
- **Hard conditions.** No long download, no network loss, no throttling, and nothing about the app
  surviving being swiped out of recents.

## How to read a green gate

Green means: engine, probe, rows, storage, sheet states and the conversion path work on this build.
It does not mean "the downloader works" for any site in particular. Release notes must not claim
that a site works on the strength of a green gate.

## Two commits whose messages do not describe their change

The editor wrote these two messages, not the person making the change. The contents are right and
the messages are not, and they cannot be amended without rewriting commits that came after them,
so the correction lives here instead.

- `87ffc24` is the engine's ffmpeg path: the executable is the one the library unpacks into the
  app's own native library directory, not a binary the package never carries. It also kills a probe
  left running when the sheet asks again.
- `14580c9` is the plan's rows: they are built from the format ids the probe itself returned, so a
  tap asks for a format that exists instead of one the app assumed.
