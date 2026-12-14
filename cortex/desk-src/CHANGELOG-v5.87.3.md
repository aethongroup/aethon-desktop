# v5.87.3 (desktop): the number moves, the desktop does not

## What changed on the desktop
Nothing in the desktop shell. This build exists so that the desktop and Android carry one number: the
Android 5.87.3 fixes a phone layout defect, and the version moved on both lines rather than letting them
drift apart the day after they were unified.

## What is not in this build, said plainly
The Android fix is not here. The erase control in Settings sat under the phone's floating dock, so the label
that confirms an irreversible action could not be read and a press on its middle went to the dock. The fix is
padding on the phone sheet's scroll container, scoped to phone sheets; the desktop has no dock over its
windows and no equivalent defect. A desktop release note that implied this fix would be a claim a reader
cannot check without downloading the app.

## What the payload does bring
The desktop app packages today's live web layer, and that layer changed since the 5.87.2 desktop build:
destructive controls now confirm in place with two presses, naming what the second press will do, instead of
opening a browser dialog. On the desktop that replaces the dialog; on a phone it replaces a press that did
nothing, because a WebView blocks the dialog. The same payload carries the phone-only dock padding, which has
no effect on the desktop.

## Verified
The Android build from this tree was device-tested: run 49276066592 armed the erase control at its centre,
disarmed it on a press elsewhere, armed it again without running it, and ran it only on the second press.
Not verified here: any desktop build of 5.87.3 at the time this file was written.
