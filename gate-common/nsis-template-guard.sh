#!/usr/bin/env bash
# Fails unless the resolved app-builder-lib reads the per-user Programs path with a bounded copy.
# The old form, System::Call '*$2(&w${NSIS_MAX_STRLEN} .s)', copies a fixed 16 KB from a short
# SHGetKnownFolderPath string and faults at System.dll+0x1581 on a first install.
set -u
f="${1:?usage: nsis-template-guard.sh <path to app-builder-lib templates/nsis/multiUser.nsh>}"
if [ ! -f "$f" ]; then
  echo "FAIL: no multiUser.nsh at $f - the guard could not read the template it exists to check, so nothing here is a pass"
  exit 1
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
