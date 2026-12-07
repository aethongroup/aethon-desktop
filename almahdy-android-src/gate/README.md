# Opening screen gate

One screen before the app, photographed from the app's own cold start.

## What the mark size is, and what it is not

The mark is **83 dp of ink**, fixed, in a **115 dp box**. The same 83 dp of ink
goes in the 288 dp Android 12+ splash canvas. The 0.296 / 0.213 / 0.7217
figures describe a 390 dp reference phone and constrain nothing.

Why 83: the platform lays its splash icon out on a 288 dp canvas, so the ink it
draws is 288 x the icon's ink fraction, about 83 dp, on every phone. The app's
own opening screen must draw the mark at that same 83 dp or the hand-over pops.
REDLINE shipped exactly that fault - 0.200 of the short side in the launch
window against 0.281 in the app's own opening screen, a 40 percent jump between
two frames - while its web and Windows builds measured 0.213, which is 83 dp on
a 390 dp window. The desktop side had the right number and only Android
disagreed.

A fraction of a screen cannot match a fixed-dp icon on any width but the one it
was derived from. All nine carry 83 dp. A mark that measures 0.26 on a wide
emulator is not a defect and must not be "fixed".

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
