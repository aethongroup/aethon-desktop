# What the next FERRY release notes say about serving

Measured 2026-12-12 on the published artefact (run 48953467066, FERRY-95474c9.apk, digest
55950f46...38a). The owner's decision that morning: this is the product, not a defect.

## FERRY keeps serving when the screen is off

FERRY is a server on your phone, so it behaves like one. With the display off, or after you press
Home, it keeps answering:

- a transfer that was already running finishes - 32 MiB in flight when the display went off
  completed with a matching SHA-256, display confirmed asleep throughout
- a new transfer offered while the display was off was accepted and completed
- a new transfer offered after Home was accepted and completed

What it does **not** do is run when it is closed. Force-stop FERRY, or stop it from its
notification, and nothing answers at all: the foreground service is gone and the port is silent.

The notification is how you can tell the difference. It is up exactly while FERRY is serving with
nobody looking at it - the app on screen needs no notification, the app in your pocket does.

That distinction is worth stating plainly in the notes, because "it serves with the screen off" is
the feature and it should not read as a background-process defect the first time somebody sees it
in the notification shade.
