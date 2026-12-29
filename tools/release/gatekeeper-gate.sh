#!/usr/bin/env bash
# Does a published dmg open on a mac that did not build it?
#
# WHY THIS IS A GATE AND NOT A SENTENCE. tools/release/unblock.mjs ships an "unblock" file with every product
# because every installer this fleet publishes is unsigned, and its header says so. That sentence is a claim
# about macOS, and until this file nothing measured it: desktop-mac-install-proof.yml mounts the dmg and opens
# the app on the machine that has the app's own build, where Gatekeeper has already been told to trust the
# developer's own copy. What a person meets is different - a quarantined download, an app with no notarization
# ticket, and "Apple could not verify ... is free of malware" with System Settings > Privacy & Security as the
# only route out on macOS 15.
#
# So this runs the four things Gatekeeper runs, on a download that carries the quarantine flag:
#   the flag survived to the copied app   (if it did not, nothing below is a Gatekeeper verdict - COULD-NOT-RUN)
#   codesign --verify --deep --strict     the signature is valid and unmodified
#   spctl --assess --type execute         Gatekeeper accepts it for execution
#   stapler validate                      a notarization ticket is stapled
#
# EXIT: 0 all four held; 1 one of them refused, and the sentence names which; 3 the gate could not look
# (no dmg, no mount, no bundle, no flag), which is never reported as a pass.
#
# usage: gatekeeper-gate.sh <dmg> <label>
set -uo pipefail

DMG="${1:-}"; LABEL="${2:-unnamed}"
[ -n "$DMG" ] || { echo "COULD-NOT-RUN: no dmg path was given, so nothing about $LABEL was measured"; exit 3; }
[ -f "$DMG" ] || { echo "COULD-NOT-RUN: no file at '$DMG', so nothing about $LABEL was measured"; exit 3; }

MNT=$(mktemp -d /tmp/gk.XXXXXX)
cleanup() { hdiutil detach "$MNT" -quiet 2>/dev/null || true; rm -rf "$MNT"; }
trap cleanup EXIT

echo "=== $LABEL: $(basename "$DMG"), $(wc -c < "$DMG" | tr -d ' ') bytes"

if ! hdiutil attach -nobrowse -readonly -mountpoint "$MNT" "$DMG" >/tmp/gk-attach.txt 2>&1; then
  echo "COULD-NOT-RUN: hdiutil could not mount $(basename "$DMG"), so no Gatekeeper verdict was reached. hdiutil said: $(tail -2 /tmp/gk-attach.txt | tr '\n' ' ')"
  exit 3
fi

shopt -s nullglob
apps=("$MNT"/*.app)
shopt -u nullglob
if [ "${#apps[@]}" -ne 1 ]; then
  echo "FAIL: the dmg carries ${#apps[@]} .app bundle(s) and this gate needs exactly one to name what Gatekeeper is judging. It saw: $(printf '%s ' "${apps[@]##*/}")"
  exit 1
fi
BUNDLE="${apps[0]##*/}"
APP="/Applications/$BUNDLE"
rm -rf "$APP"
if ! ditto "${apps[0]}" "$APP" >/tmp/gk-copy.txt 2>&1; then
  echo "COULD-NOT-RUN: the bundle could not be copied to /Applications, so nothing was assessed. ditto said: $(tail -2 /tmp/gk-copy.txt | tr '\n' ' ')"
  exit 3
fi
echo "=== bundle: $BUNDLE"

# THE FLAG IS THE PREMISE, AND THIS GATE PUTS IT THERE. A Gatekeeper verdict on a file with no quarantine flag
# is a verdict about a local build, not about a download: a browser marks what it downloads and curl does not,
# and copying a bundle out of a mounted dmg does not carry the dmg's mark onto it. So the mark is written here,
# read back, and a mark that does not read back is an inability to measure rather than a pass.
xattr -w com.apple.quarantine "0081;$(date +%s);Safari;" "$APP" 2>/tmp/gk-xattr.txt || true
Q=$(xattr -p com.apple.quarantine "$APP" 2>/dev/null || true)
if [ -z "$Q" ]; then
  echo "COULD-NOT-RUN: the quarantine flag could not be written onto $APP ($(tail -1 /tmp/gk-xattr.txt 2>/dev/null)), so Gatekeeper would not be consulted at all and this run cannot say what a person meets."
  exit 3
fi
echo "=== quarantine: $Q (written by this gate, the way a browser marks a download)"

codesign --verify --deep --strict --verbose=2 "$APP" >/tmp/gk-codesign.txt 2>&1; CS=$?
spctl --assess --type execute -vv "$APP" >/tmp/gk-spctl.txt 2>&1; SP=$?
xcrun stapler validate "$DMG" >/tmp/gk-stapler.txt 2>&1; ST=$?

echo "=== codesign --verify --deep --strict: rc=$CS"
sed -n '1,4p' /tmp/gk-codesign.txt
echo "=== spctl --assess --type execute: rc=$SP"
sed -n '1,4p' /tmp/gk-spctl.txt
echo "=== stapler validate: rc=$ST"
sed -n '1,4p' /tmp/gk-stapler.txt
echo "=== codesign -dv:"
codesign -dv "$APP" 2>&1 | sed -n '1,6p'

FAILED=""
[ "$CS" = "0" ] || FAILED="$FAILED signature"
[ "$SP" = "0" ] || FAILED="$FAILED gatekeeper"
[ "$ST" = "0" ] || FAILED="$FAILED notarization"

if [ -n "$FAILED" ]; then
  # THE VERDICT LINE IS THE CAUSE, NOT THE PRODUCT. The artifact is already named for the product, and a sentence
  # that repeats its name cannot be collapsed with the seven other products refused for the same reason - which is
  # the whole point of the summary line. The detail goes on its own line, where a person reading this job sees it.
  echo "FAIL: refused on:$FAILED"
  echo "detail: $LABEL's app is not accepted by macOS on a quarantined download. A person's only route is System Settings > Privacy & Security > Open Anyway. The fix is a Developer ID signature and a notarization ticket, not a change to the build."
  exit 1
fi
echo "PASS: signature valid, gatekeeper accepts, notarization ticket stapled"
echo "detail: $LABEL opens with no unblock step."
exit 0
