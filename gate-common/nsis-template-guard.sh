#!/usr/bin/env bash
#
# WHY ONLY THE WINDOWS LANES ARE GUARDED, AND WHEN THAT CHANGES
# -------------------------------------------------------------
# The fixed-size read lives in electron-builder's NSIS template, and only the Windows targets use NSIS:
# nothing on the linux (AppImage/deb) or mac (dmg) path executes it. The linux and mac lanes therefore
# still pin electron-builder@25.1.8 on purpose. Moving them would change the packaging toolchain on lanes
# that cannot carry this crash and cannot benefit from the fix, so the versions are split deliberately.
#
# The fleet goes back to one builder version when BOTH of these hold:
#   1. a Windows lane has run twenty counted first installs (ident-first-install-probe.yml) green against
#      a payload built by 26.18.0, with the install, its registry keys and its uninstall entry removed
#      before every attempt; and
#   2. someone has decided to spend the build cycles to re-test linux and mac packaging on the newer
#      builder.
# Until then, a sweep that "makes the versions consistent" by bumping the linux and mac pins is not
# fixing this bug. If you are reading this because the versions look inconsistent, this is why.
#
# WHAT THIS SCRIPT CHECKS
# -----------------------
# Fails unless the resolved app-builder-lib reads the per-user Programs path with a bounded copy.
# The old form, System::Call '*$2(&w${NSIS_MAX_STRLEN} .s)', copies a fixed 16 KB from a short
# SHGetKnownFolderPath string and faults at System.dll+0x1581 on a first install.
#
# --classify prints which /D form the same template makes the payload parse, and says nothing about pass
# or fail: "raw" when the payload parses /D itself (electron-builder 26.12.0 and later, quotes kept, so
# the host must pass it unquoted), "stdutils" when the payload reads /D with StdUtils.GetParameter (25.x
# and earlier, which strips quotes and needs them around a path with a space). It exits 3 when the file
# carries neither form alone, because a form nobody established is not a default to fall back on. The
# setup host reads this value back out of the built payload, so the payload declares what its own build
# resolved rather than what someone remembered.
set -u
mode="check"
if [ "${1:-}" = "--classify" ]; then mode="classify"; shift; fi
f="${1:?usage: nsis-template-guard.sh [--classify] <path to app-builder-lib templates/nsis/multiUser.nsh>}"
if [ ! -f "$f" ]; then
  echo "FAIL: no multiUser.nsh at $f - the guard could not read the template it exists to check, so nothing here is a pass"
  [ "$mode" = "classify" ] && exit 3
  exit 1
fi
old=0; new=0
grep -q '\*\$2(&w\${NSIS_MAX_STRLEN} \.s)' "$f" && old=1
grep -q 'lstrcpynW(w \.r0, p r2, i \${NSIS_MAX_STRLEN})' "$f" && new=1
if [ "$mode" = "classify" ]; then
  if [ "$new" = 1 ] && [ "$old" = 0 ]; then echo "raw"; exit 0; fi
  if [ "$old" = 1 ] && [ "$new" = 0 ]; then echo "stdutils"; exit 0; fi
  echo "FAIL: cannot classify $f - fixed-size read present: $old, bounded copy present: $new. The payload would carry a /D form nobody established, and the setup host would refuse it by name." >&2
  exit 3
fi
if grep -n '\*\$2(&w\${NSIS_MAX_STRLEN} \.s)' "$f"; then
  echo "FAIL: the template still reads the per-user Programs path with the fixed-size copy (line above)."
  echo "      That is the 0xC0000005 at System.dll+0x1581 on a first install: 16 KB copied from a string sized for the path."
  exit 1
fi
if ! grep -n 'lstrcpynW(w \.r0, p r2, i \${NSIS_MAX_STRLEN})' "$f"; then
  echo "FAIL: neither the old fixed-size read nor the bounded lstrcpynW copy is in $f."
  echo "      The file is not what this guard knows how to read, so a pass here would mean nothing."
  exit 1
fi
echo "ok: bounded copy present, fixed-size read absent ($f)"
exit 0
