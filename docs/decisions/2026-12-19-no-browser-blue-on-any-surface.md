# No browser blue on any surface of ours

Decided 19 Dec 2026, on his words: «مش عايز لما اضغط على زر يجيب علامة الدولية بالازرق» — when he taps a
button he does not want the blue box that appears on it.

## The rule

Every web surface this company ships — the room, the hub, every product page, every page a shell loads —
removes the browser's own tap highlight and the browser's own focus ring, and gives focus a state that
belongs to the app instead.

Both are the browser's, not ours, and neither is ever wanted:

- `-webkit-tap-highlight-color` draws a translucent blue box over whatever is tapped. On Android it is on
  by default for every link and button.
- the user agent's focus ring is drawn in the browser's blue, in a shape the app did not choose.

The replacement is the app's own:

- a press keeps the press the app already defines (in Al-Hayat it is the Lift: the control drops and loses
  its shadow),
- keyboard focus gets a ring in the app's accent colour, drawn outside the control so nothing moves.

## Where it is enforced

In the stylesheet every screen of the surface loads, not in the screens. A rule written per screen is a rule
a new screen can forget; Al-Hayat's is in `alhayat-room/app/styles.css` under "nothing blue, ever", which
every view is rendered inside. Any surface that has no shared stylesheet yet gets one before it gets a
second screen.

## Why it is written down

He said it in the singular, about one button, and meant it everywhere. The next surface will not remember a
conversation; it will read this.
