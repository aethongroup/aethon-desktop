# Direction 3 — what the sheet actually shows

The sheet he answered is `STASH-directions-dark-ar-f6b860f9.png` (WhatsApp, 2026-12-13 01:24:25,
"ستاش، عشرة اتجاهات، غامق وعربي. الرقم اللي مكتوب فوق كل واحد هو اللي تقوله"). He sent "3" at 11:08:58 in
the app chat, and the reply at 11:09:03 says "ستاش على ٣".

The ten panels are labelled **01, 03, 04, 05, 06, 07, 10, 13, 14, 15** — not 1 to 10. So "3" is the panel
labelled **03 Glass**, the third panel of the first row. This document records what is in that panel, read
from the pixels rather than from a description.

## Measured, panel 03 (404 × 895 crop of the sheet at 2054 × 1868)

| what | value | how |
| --- | --- | --- |
| ground, top | `#F8FBFF` | most common colour in the top margin |
| ground, bottom | `#E9F2FE` | most common colour in the bottom margin |
| card fill | `#FAFCFF` | the large card's interior |
| soft fill (chips, rails) | `#ECF4FF` | the chip row and the progress rows' fill |
| accent | `#2563EB` | the primary button's fill |
| ink on the accent | `#FFFFFF` | the button's label |
| text | near `#0F1113` | the headings' core pixels |
| shape | rounded cards, ~20 px at 390 width; pills for chips; the primary button a rounded rectangle | the panel's own edges |

The look is glass: a very light blue ground, near-white cards that sit on it with a soft shadow, a single
blue accent, and no second hue anywhere.

## A label that will mislead the next person

The file is named **dark** and every panel on it is **light**: white grounds, dark text, the blue accent. Ten
panels - 01 Flat paper, 03 Glass, 04 Brutalist, 05 Editorial, 06 Terminal, 07 Neon, 10 High contrast,
13 Blueprint, 14 Retro rounded, 15 Rules only - and not one of them is a night rendering. The filename lies;
the sheet does not. Anyone who opens this file looking for the dark variants will not find them, because
there are none.

## The one thing the sheet does not answer

The sheet's own title says **dark** ("عشرة اتجاهات، غامق وعربي"), and nine of the ten panels follow that or
are neutral. Panel 03 is rendered **light**: its ground is `#F8FBFF` at the top and `#E9F2FE` at the bottom,
and its cards are lighter still. So either the panel is the light rendering of a dark direction - in which
case the night rendering exists and has not been seen - or direction 3 is light in both modes, which would
contradict his rule of 2026-12-12 23:12 that every picked look has day and night.

Both readings are plausible and they are different apps. The light half is measured; the night half is not,
and a night half invented here would be a guess wearing his number.

## What shipped, and how the night half was derived

The tokens are now `Theme`'s own defaults, so the release carries direction 3 rather than a look that was
only ever photographed: `styles/direction-3-glass.json` is the look, and `tools/look-check.py` compares it
with the shipped defaults and passes 14 of 14. The light values are the measured ones. The night values are
derived from the same accent, by his rule of 2026-12-12 23:12, as `hsl(220, .42, .09)` ground to
`hsl(220, .50, .05)`, with `hsl(220, .30, .96)` text and `hsl(220, .18, .66)` secondary - one hue, no second
colour. Measured contrast: night text 16.7:1, night secondary 7.3:1, light text 18.2:1, light secondary 4.8:1.

The button gradient is re-derived for this accent. `Style.buttonStops(accent, ink)` now fits each stop to the
ink it will carry - lifting the faces for a dark ink, taking them down for a light one - so white on the blue
clears 4.5:1 at all four stops (4.61, 9.81, 6.19, 10.66) and the mint look still passes with its own ink. The
hue shift is 8 degrees for the shipped look instead of the reference's 24: 24 from blue lands in indigo, and
direction 3 is a one-hue look. That is a judgement, and it is the only one in the port.

## What is ready for the moment that is settled

- `tools/look-check.py` compares the look's own token file against `Theme`'s shipped defaults and fails on
  any difference, so a release cannot drift off the pick. `tests/look-check-selftest.py` proves the checker
  itself (a matching set passes, a drifted token fails by name, an unknown token fails).
- The button treatment already landed as a patch derives its gradient from the accent, so a blue accent
  moves the gradient with it. Its 4.5:1 ink test is the thing that will police white ink on a blue gradient:
  white on `#2563EB` is about 4.8:1 flat, and a gradient that lifts the top stop will take it under, so the
  stops will have to be re-derived for this accent rather than reused from the mint one.
