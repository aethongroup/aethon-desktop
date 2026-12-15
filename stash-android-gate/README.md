# STASH emulator gate

**The rules that are true of every gate live in [`gate-common/gate-rules.md`](../../gate-common/gate-rules.md).** This file keeps only what is specific to the STASH emulator gate.

This gate installs STASH on an emulator, launches it, downloads one real file, opens the format
sheet, goes back, merges a two-stream fixture and converts an audio sample to MP3, and reads each
screen through `uiautomator dump`. It runs as the step "Install, launch, download and photograph on
an emulator" in `stash-android-emu.yml`, which calls `bash stash-android-gate/run.sh`.

Before every dump it waits for the app's own frame counter to read the same twice (`ui_settle`), and
each retry asks the window to settle again: on 2026-12-10 four dumps failed four times with no settle
line in the log, while every dump that succeeded had one.

## The YouTube row cannot be moved by a credential

When a service refuses this gate, the row says which service and in whose words. One refusal is not the
app's and not the harness's: YouTube answers `Sign in to confirm you're not a bot` to the runner's address.
STASH runs yt-dlp with no cookie jar and no sign-in of any kind - the only place a cookie appears anywhere
in the app is `ErrorText`, which recognises `--cookies` and `requires authentication` in the engine's
message so it can print the right sentence to the person. So no session handed to anything else can change
this row: not a Google password, not a browser login, not a token, not a vault item. It is the site's
opinion of the runner's address.

The honest way to close it is the person's own phone on a mobile address, which is where the app actually
runs. Until that happens the row is unproven, not failed, and it is not to be reported as either working
or broken.

## Every row that reads the app's log names the line it reads

Three rows on 2026-12-15 accused STASH of doing nothing, and each time the evidence had been keyed to a
string the app never writes: `share intent text=` (the app writes `share intent received: <action>, files N`),
`sheet open:` for a share (a share opens `ShareSheet`, which writes `share sheet: N link(s)`; `sheet open:`
belongs to `FormatSheet`), and a stored queue grepped without unescaping the JSON inside the XML attribute.

So a row that decides anything from the log calls `lines_i_read` when its line does not appear. That prints
the line it was looking for, the exact patterns, what the log did hold, and where it read them - so a wrong
key accuses this harness rather than the product. A row without that block is a row whose red has not yet
said what it was reading.
