# Opening screen gate

One screen before the app, photographed from the app's own cold start.

## What the mark size is, and what it is not

The mark is a **fixed 106.7 dp**. That is 0.296 of a 360 dp short side, and the
0.296 describes the reference phone, not every phone.

A static layer-list is a bitmap at its own size for the density bucket, so it
cannot be a fraction of the short side on every device: on a 411 dp-wide
emulator the same 106.7 dp mark measures 0.26 of the short side, and on a
tablet it measures less. That is correct behaviour, not a defect. A mark that
measured 0.26 on a wide emulator is the mark working.

Do not "fix" it. What matters is that every app carries the same dp, not that
each one matches a fraction.

## Why the starting window is a static layer-list

The system builds the starting window in its own process with its own class
loader. An app's `<drawable class=...>` cannot be inflated there: on Android 11
it throws InflateException / ClassNotFoundException in system_server, draws no
mark, and the app still launches - a silent failure with a green build. The
class drawable is only the activity's own background, set in onCreate, where it
inflates in-process.

## How the frames are captured

A screen recording started before the launch, with every frame cut out of it.
A screencap loop started next to `am start` samples after the thing it is meant
to photograph: the first captured frame landed 12.6 s after the app's first
frame and the launch window was outside the strip (LUCID, run 47732938448).

## How a frame is classified

By its dominant colour against the app's own launch fill, passed in as
`FRAME_FILL` (or the `fill` input on the shared gate), never a colour baked into
the script: a gate that only knows one app's fill classifies every frame of
another app as "page" and then fails for "no launch mark".
