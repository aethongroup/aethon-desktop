# v5.87.3: the erase control is reachable on a phone

## What shipped
The erase control in Settings, and every other last control on a phone sheet, can now be scrolled clear of
the dock. The phone's dock floats over a sheet, and the sheet's scroll container reserved nothing for it, so
the last control sat underneath: on the Settings sheet the erase button landed between 87% and 95% of the
screen height while the dock was drawn from 87% to 96%. Its label was cut mid-line, and a press on its middle
went to the dock.

The fix is the one the home screen already had: padding-bottom on the phone sheet's scroll container, of the
dock's own measured height plus its offset, from --dock-h, which index.html measures off the dock rather than
a number written in the stylesheet. No look changes. The only difference is that the last control can be
scrolled clear of the bar.

## Why it matters beyond the layout
This control is the one a person presses to confirm an irreversible action. Two presses, not a dialog: the
first press arms it and it says on its own face what the second press will do. That label is the whole
confirmation. With the dock over it, the person pressed an erase button whose promise they could not read,
and the press that was meant to arm it went to the dock instead.

## How it was found
The device gate that presses the control on an Android build, not the diff. Its first run went red with
"no destructive control armed on any pressed point", and the frame it saved showed the sheet still scrolled
short of the end; the run after that reached the end and showed the button under the dock, with only "Press"
visible at its left edge. Both faults were in the instrument as well - a swipe that starts on a control can be
swallowed, and one unchanged pair of frames is not "the end of the page" - and both are fixed: the row scrolls
from the margin, prints every frame's hash, and stops only after two unchanged frames in a row.

## Verified
Run 49276066592, on the APK built from this tree: the control armed on the first press at its own centre
("twopress armed st-reset label=Press again to erase everything on this device"), disarmed on a press
elsewhere, armed again without running, and ran only on the second press. The saved frames show the armed
label fully visible with the dock below it.

## Not verified
The desktop cut at the same number. The version moved with this change so the two lines stay together, but no
desktop build of 5.87.3 has been made or gated yet.
