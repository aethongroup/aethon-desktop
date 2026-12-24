# Device pass: things this gate has done to the outside world

Kept here because the gate touches a live server, and a side effect nobody wrote down is a side effect
nobody can undo.

## The gate account (decided 24 December)

- name `AethonPass`, PIN `4816`. One account, created once, signed in with by every pass after. It holds
  nothing, and it exists so a pass can enter a room at all: the room entry is behind an account on the
  server, and a pass that cannot enter a room measures nothing about the room.
- A pass signs in first. It creates the account only when the server itself answers "No account with that
  name", so no run after the first can create anything.
- When signing in fails for any other reason, the pass says "the gate account cannot sign in", prints what
  the screen said, and stops. It does not fall back to creating an account to get past a refusal.
- Fields are emptied before they are typed into: a blind tap once left "36" in the PIN field and the PIN
  the app read was "481636".

## An account that may exist on the room server (24 December)

- name `AethonPass`, PIN `4816`
- created by run 51583319864, a pass that carried a `New account` fallback branch and was cancelled after
  the gate had already run, so its artifacts were lost with the cancellation
- I cannot read the room server's account list from this side, so I do not know whether it exists. This
  note records that it may, rather than asserting that it does not.
- To remove it: the server needs an admin path that can delete an account, or the room's owner deletes it
  by hand.
- The branch that could create another is gone from `device.sh`. A pass can no longer create an account:
  it fills a name and, only when the dump and the frame agree that a PIN field is there, a PIN. That is
  the protection, not a promise to be careful.

## What the gate has refused, and why that is the gate working

- 51578712915: `COULD-NOT-RUN: no such APK: candidate.apk` - the identity step read the artifact one step
  before the step that downloads it. The refusal was right and the order was wrong.
- 51579123280, 51580419042: the room was never entered because the gate typed a name and then tapped
  fractions of the display, one of which left `36` in the PIN field. The app answered `The PIN must be 4
  to 8 digits`, which the frame shows.
- 51582160520: the dump listed one editable field on a screen whose frame shows a second one. The dump was
  incomplete. A pass now reconciles the two and stops when they disagree.

## The WebView devtools socket does not appear on this emulator (24 December)

`am start --ez webdebug true` is the documented way in (MainActivity.java reads the extra and calls
`WebView.setWebContentsDebuggingEnabled(true)`), and on this emulator it does not produce a
`webview_devtools_remote_*` socket. Measured three times on 24 December:

- 51606892294: the extra after `-n COMP` - no socket
- 51608365175: the extra before `-n COMP`, two launch attempts, the app's pid alive both times - no socket
- 51610143414: the accessibility route found no Copy control, fell back to the socket - no socket

So a check that needs to drive the page inside the release app has no door here. Do not spend another run on the
launch form: both forms were tried with the process confirmed alive.

What is left is the route that needs no socket: find the control in the accessibility tree, tap its centre, and
read the line the app prints itself (`copy-verify: wrote=N read=N same=true|false`). That route works only when
the app is on the code screen, which is behind the room entry, which is behind the account.

## Why the copy check found no Copy control (51610143414)

Not a missing control: the app was on the entry form. No account means no room, no room means no code screen, and
the Copy button lives on the code screen. The copy check and the room measurement are the same wall.
