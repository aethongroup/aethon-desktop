# Al-Hayat Room — what the screens measure, for the design pass

Not a direction and not a proposal. Every line is a value measured on the served page (1.5.143) or on the published
package, with the frame it came from, so a direction can be chosen against numbers instead of against impressions.
Anything here that reads like an opinion is labelled as one and is the author's, not the owner's.

## 1. The lead row is a hierarchy at one width and a coincidence at another

Row heights, in order, measured in each frame:

| screen | 390 | 1440 |
| --- | --- | --- |
| المواد | 151, 72, 72, 72, 72, 71 | 151, 165, 108, 108, 108, 108 |
| تقدمي | 140, 72, 72, 72, 72, 71, 50 | 140, 154, 108, 108, 108, 108, 86 |
| الدروس | 63 × 6 | 59 × 6 |

At 390 the first row is 2.1× a plain row, which is the hierarchy the rule was written for. At 1440 the list becomes a
two-column grid whose row height is set by whichever cell wraps to more lines, so the row beside the lead measures
165 against the lead's 151 — the lead is no longer the tallest thing in its own list. A hierarchy that only holds at
one width is not a hierarchy; it is where the grid broke.

## 2. The desktop layout is a phone layout with room around it

The المواد frame at 1440 is 1356×847 in the shot; the hero band is 242 px and the whole content column ends well above
the fold, leaving the bottom half of the window as empty background. Measured, not judged: the page's own height at
1440 stops at roughly 60% of the window, and nothing below it is an action, a number or a lesson.

That is the difference between a program and a page: a phone screen can end because the thumb reaches the bottom; a
desktop window that ends halfway down reads as empty.

## 3. What the frames already show as fixed (for contrast, so a direction does not re-open them)

- one accent per screen, on the one action (the lead card's button carries it; the rest of the list is neutral);
- one type ladder (9 sizes, 10–30) and two radii (10 control, 16 surface);
- the office thread at one weight — six messages measured 68, 68, 68, 68, 68, 67 with no hero on the oldest;
- the door, and the subjects screen, both say why the course has not arrived instead of showing a blank.

## 4. Open, and waiting on the owner rather than on us

- Whether the lead row should exist at all at desktop, or whether the hero alone names the next action there.
- What fills the space under the fold at desktop: more of the program, the next three lessons, the classroom, or the
  office thread.
- Whether المواد and تقدمي should stay one shape at two widths, or become two layouts.

Frames: `n-subjects-390.png`, `w-subjects-1440.png`, `n-subject-english-390.png`, `n-lesson-e1-390.png`,
`n-progress-390.png`, `w-progress-1440.png`, `w-subject-english-1440.png`, `w-lesson-e1-1440.png`.

## The classic inbox and its context pane are kept, and are not on the current path

Measured 2026-12-23 on the shipped maktab web build, before any direction is chosen: the render path is
`S.conv && S.threadOpen ? orbitThread() : orbitHome()`. The orbit layout IS the inbox in this build, so the
classic inbox view (`inboxView()`) and the customer context pane it draws (`contextPane()`, the only caller of
the `.kv` rows) are in the source and are not drawn.

They stay. A direction that brings the classic inbox back revives this pane rather than adding one, and
nothing here is removed unasked. What that means for a reader of this pass:

- a screenshot of the customer detail cannot be taken on this build, because there is nothing to photograph -
  three frames of the orbit in two themes would be identical in both states and would prove nothing;
- the `.kv` styles in `web/styles.css` are dead until the view returns, and are kept for the same reason;
- the positional-debt entry for `.kv span:first-child` is closed as impossible to pair, not open. Its fix
  (the label carries `.k` and the rule names the class) stands on its own and is in the stylesheet.

The code says the same thing where the pane lives, so the next person reads it instead of spending the hour.
