# Measuring a tap on the phone frame

`permissions/` renders a permission dialog to a page so its words can be read. It measures nothing.
The instrument that measures is here:

    tools/android/boxes.sh <route> <cssW> <cssH> [boxes.mjs flags]

It serves `alhayat-room/app`, opens a headless browser at the frame's own CSS size, and prints the box and the
centre of every visible control on one route, in CSS px and in device px. `coords.md` is the table of the
numbers it produced, generated from the raw dumps in `coords/` by `coords-table.py` (run it with `--check` to
prove the table still matches the dumps).

A box belongs to one frame size. Re-run the instrument on the size being tapped; do not scale a box from
another size.
