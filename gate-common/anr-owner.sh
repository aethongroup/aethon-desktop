#!/usr/bin/env bash
# Whose ANR dialog is this?
#
# WHY THIS EXISTS. A system "isn't responding" dialog in front of the panel was reported by every control gate
# as "the app is not responding", whatever the dialog said. Measured 2027-01-02 in run 53288580799: the dialog
# was "Pixel Launcher isn't responding | Close app | Wait" and the gate counted it as LUCID failing to respond,
# then failed 30-odd checks downstream because the panel was never in front. The build that failed was the
# CONTROL build - the one known to pass - so the whole run read as a broken instrument instead of a launcher
# that ANRed on the image.
#
# The rule is the same one the device gate's crash verdict got the same day: a marker is not a finding until it
# says whose process it is. "FATAL EXCEPTION" without a Process: line reported a Google app's crash as LUCID's;
# "isn't responding" without a name reports the launcher's ANR as LUCID's.
#
# The dialog's FIRST segment is the message ("Pixel Launcher isn't responding"); the later segments are the
# buttons. Only the message decides, so a dump that mentions our label in a button or a list does not become
# our ANR.
#
# It classifies; it does not decide. usage: anr-owner.sh <dialog text> <package> <label>
#   prints "ours", "foreign:<name>", or "unknown"
set -uo pipefail
exec python3 - "$@" <<'PY'
import re, sys
text = sys.argv[1] if len(sys.argv) > 1 else ""
pkg = (sys.argv[2] if len(sys.argv) > 2 else "").lower()
label = (sys.argv[3] if len(sys.argv) > 3 else "").lower()
msg = text.split("|")[0].strip()
if not msg:
    print("unknown"); raise SystemExit(0)
low = msg.lower()
if (pkg and pkg in low) or (label and label in low):
    print("ours"); raise SystemExit(0)
m = re.match(r"^(.*?)\s+(?:isn't|is not)\s+responding\b", msg, re.IGNORECASE)
if m and m.group(1).strip():
    print("foreign:" + m.group(1).strip()); raise SystemExit(0)
print("unknown")
PY
