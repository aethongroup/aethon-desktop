# The button treatment, ported from Al-Hayat Room

He asked for the button style he chose for Al-Hayat Room to apply to STASH too ("واعملها كمان في داتوم وفيري
وستاش"). The reference is treatment 5 there, as it renders: `.btn` in `alhayat-room/app/styles.css` under
`[data-btns="5"]` — a diagonal gradient, a real drop shadow, a press that travels down and darkens, and a
disabled state that loses both. What is ported is the shape; the colours are STASH's own.

## Where it lives

- `Style.java` (new, no Android): the arithmetic. `hsl`, `toHsl`, `buttonStops(accent)`, `contrast`,
  and the four constants the reference fixes — press depth 3dp, shadow 8dp, pressed shadow 2dp, radius 16dp.
- `Theme.buttonFace(radius)`: a `StateListDrawable` with three faces — disabled (flat, no colour), pressed
  (darker gradient), resting (gradient). `Theme.gradient(...)` builds each face from the accent.
- `UI.button(c, label, primary)`: the one place every button in the app is made (20 call sites). A primary
  button gets the gradient face, a rounded outline, `elevation` for the shadow, and a press that lowers the
  elevation and moves the face down 3dp. Secondary buttons keep their glass fill.

Nothing else changed: chips, rows, sheets and the settings list are untouched, and no screen had to learn a
new call.

## The colours, measured

STASH's accent is `#2BE08B`. The gradient runs from the accent lifted a little to a hue turned +24 degrees and
deepened, which is the reference's own construction:

| face | top | bottom | ink contrast, top and bottom |
| --- | --- | --- | --- |
| resting | `#3DE395` | `#1EA89E` | 11.47:1 and 6.50:1 |
| pressed | `#20D07D` | `#1D9990` | 9.44:1 and 5.46:1 |

The pressed face is lifted from the reference's depth on purpose: at the CSS's own pressed lightness the ink
falls to 3.9:1 on the bottom stop, under the 4.5:1 this app holds text to. The ink here is a fixed dark
(`#06120D`), not the reference's white, so the same darkness cannot be used. The press still travels and its
shadow still tightens, which is what the press is for.

## Tests (tests/Tests.java section 17, 12 assertions)

The four reference constants are pinned so a drift fails a test; `hsl` is checked against two known colours;
the accent's hue is checked to be mint; the gradient is checked to go light to dark; the pressed face is
checked to be darker than the resting one on both stops; and the ink is checked against 4.5:1 on all four
stops, with the measured ratios printed.

    RESULT pass=292 fail=0
    button stops: top #ff3de395 bottom #ff1ea89e pressed #ff20d07d/#ff1d9990
    ink contrast 11.47:1 and 6.5:1, pressed ink 9.44:1 and 5.46:1

## The frame the photograph must show

Written into `stash-android-gate/style-shots.sh` so the gate cannot photograph the wrong screen and call it
proof. For each theme (dark, then light, forced with `cmd uimode night`), at phone width (refused above
1200 px):

1. launch, dump the screen, and find the primary button by its own label (`Get formats` / `هات الصيغ`);
2. capture it at rest (`ev/button-<theme>-rest.png` and a raw copy);
3. hold a real press with `input motionevent DOWN` at the button's centre, capture while held
   (`ev/button-<theme>-down.png`), then `UP`;
4. measure the two raw frames inside the button's own rectangle with `stash-android-gate/button-frame.py`.

The verdict is not "the harness pressed something". It is: at least 2% of the button's own pixels changed
while held (a 3dp travel moves the whole face, so a real press changes far more), the mean luminance inside
the rectangle fell, and the dark and light frames are different pictures. A screen with no primary button, a
device without `input motionevent`, and a frame that cannot be parsed are each NOT MEASURED - never a pass.

`stash-android-gate/tests/button-frame-selftest.py` proves the instrument: nine cases, including two
identical frames reading as unchanged, a change outside the rectangle not counting, and an unparseable frame
coming back as COULD-NOT-MEASURE rather than a zero. All nine pass here. The frames themselves have not been
taken: there is no device in this environment.

## What is not proved

**No pixels have been seen.** There is no device and no emulator here, and a shadow, a rounded outline and a
3dp travel are exactly the things a JVM test cannot show. The look is arithmetic that passes; whether it reads
right on a phone is a photograph. `stash-android-gate/style-shots.sh` exists for that and the gate's device is
the place to take it - until then this is "the colour maths is tested, the face is unseen", not "the button is
done".
