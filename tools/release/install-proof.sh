#!/usr/bin/env bash
# install-proof.sh - the record a device step leaves behind, written by the step that did the install.
#
# WHY. Three lanes (alhayat, datum-tv, nur) say in their release body that a device installed these bytes,
# and that sentence is typed by a human in the workflow. If the device step silently does not run, the
# sentence is still written. This writes the fact instead: the device or emulator that ran the install, the
# version it installed, and the sha256 of the exact file adb was given - computed here, from the file, not
# passed in by whoever called this. install-evidence.sh then refuses a proof for a different version or a
# proof naming no device, and (with --apk) refuses a proof whose sha256 is not the bytes being published.
#
# USAGE
#   install-proof.sh --apk FILE --version V --device NAME --out FILE
#   install-proof.sh --self-test
#
# Run it IMMEDIATELY after `adb install -r` succeeds, and only then. The sha256 is read from the same file
# that was installed, so a proof cannot describe a build other than the one on the guest.
# EXIT: 0 written; 1 refused (a missing or empty apk, an unnamed device, no version); 2 wrong invocation.
set -uo pipefail

usage() { echo "usage: install-proof.sh --apk FILE --version V --device NAME --out FILE | --self-test" >&2; exit 2; }

run() {
  local apk='' version='' device='' out=''
  while [ $# -gt 0 ]; do
    case "$1" in
      --apk) apk="${2:-}"; shift 2 ;;
      --version) version="${2:-}"; shift 2 ;;
      --device) device="${2:-}"; shift 2 ;;
      --out) out="${2:-}"; shift 2 ;;
      *) echo "FAIL: unknown argument '$1'" >&2; usage ;;
    esac
  done
  [ -n "$apk" ] || { echo "FAIL: --apk is required: a proof of bytes nobody named is not a proof"; exit 2; }
  [ -n "$version" ] || { echo "FAIL: --version is required: a proof that does not say what was installed cannot be checked against what is published"; exit 2; }
  [ -n "$device" ] || { echo "FAIL: --device is required: a proof naming no device does not say where the bytes ran"; exit 1; }
  [ -n "$out" ] || { echo "FAIL: --out is required"; exit 2; }
  [ -f "$apk" ] || { echo "FAIL: the apk '$apk' is not there, so nothing was installed and no proof may be written"; exit 1; }
  [ -s "$apk" ] || { echo "FAIL: the apk '$apk' is empty, so an install of it proves nothing"; exit 1; }
  local sha bytes
  sha=$(sha256sum "$apk" | cut -d' ' -f1)
  bytes=$(stat -c%s "$apk")
  case "$sha" in
    [0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) : ;;
    *) echo "FAIL: sha256sum of '$apk' returned '$sha', which is not a digest"; exit 1 ;;
  esac
  python3 - "$out" "$device" "$version" "$sha" "$bytes" <<'PY'
import json, os, sys
out, device, version, sha, nbytes = sys.argv[1:6]
doc = {
    "device": device,
    "version": version,
    "sha256": sha,
    "bytes": int(nbytes),
    "run_id": os.environ.get("GITHUB_RUN_ID", ""),
    "job": os.environ.get("GITHUB_JOB", ""),
    "written_by": "tools/release/install-proof.sh",
}
with open(out, "w") as f:
    json.dump(doc, f, indent=2, sort_keys=True)
    f.write("\n")
print("install proof: " + device + " installed version " + version + ", sha256 " + sha)
PY
}

self_test() {
  local bad=0 d
  d=$(mktemp -d)
  ok() { if [ "$1" = "$2" ]; then printf 'ok   %s\n' "$3"; else printf 'FAIL self-test: %s (got %s, wanted %s)\n' "$3" "$1" "$2"; bad=$((bad+1)); fi; }
  printf 'not really an apk\n' > "$d/a.apk"
  # 1. a real call writes device, version and the digest of the file itself
  "$0" --apk "$d/a.apk" --version 1.5.329 --device emulator-5554 --out "$d/p.json" >/dev/null 2>&1; ok "$?" 0 'a proof is written for a present apk'
  ok "$(python3 -c "import json;d=json.load(open('$d/p.json'));print(d['device'],d['version'],d['sha256']=='$(sha256sum "$d/a.apk" | cut -d' ' -f1)')")" 'emulator-5554 1.5.329 True' 'the proof names the device, the version and the digest of that file'
  # 2. a missing apk is refused and writes nothing
  "$0" --apk "$d/missing.apk" --version 1.5.329 --device emulator-5554 --out "$d/p2.json" >/dev/null 2>&1; ok "$?" 1 'a missing apk is refused'
  [ -f "$d/p2.json" ]; ok "$?" 1 'a refused proof writes no file'
  # 3. an empty apk is refused
  : > "$d/empty.apk"
  "$0" --apk "$d/empty.apk" --version 1.5.329 --device emulator-5554 --out "$d/p3.json" >/dev/null 2>&1; ok "$?" 1 'an empty apk is refused'
  # 4. no device is refused
  "$0" --apk "$d/a.apk" --version 1.5.329 --device '' --out "$d/p4.json" >/dev/null 2>&1; ok "$?" 1 'an unnamed device is refused'
  # 5. no version is a wrong invocation
  "$0" --apk "$d/a.apk" --version '' --device emulator-5554 --out "$d/p5.json" >/dev/null 2>&1; ok "$?" 2 'no version is an invocation error'
  rm -rf "$d"
  if [ "$bad" -ne 0 ]; then echo "FAIL self-test: $bad case(s)"; return 1; fi
  echo "self-test: all five cases behaved - a proof written from the file itself, a missing apk refused with no file written, an empty apk refused, an unnamed device refused, no version an invocation error"
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
run "$@"
