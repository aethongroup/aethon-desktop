#!/usr/bin/env bash
# Every published Linux .deb on the download feed, read out of the package, for the sandbox helper it installs.
#
# MAJLIS's deb aborted at launch for a person who installed it. The package's own data archive carries
# /opt/<Product>/chrome-sandbox at 0755, and the mode that matters is set by the postinst at install time - so the
# only place the answer lives is the control script inside the .deb, which is what tools/release/deb-sandbox-gate.sh
# reads. One product at a time is how this defect reached four of them; this walks the feed instead.
#
# usage: deb-sandbox-sweep.sh [--feed URL] [--only product] [--keep DIR]
# exit 0 every published deb sets it; 1 at least one does not, each named; 3 one could not be read.
set -uo pipefail
# A TOOL THAT IS NOT THERE IS NOT A WRONG ANSWER. tools/ci/lint-tool-absence.py names this file: it
# reads a count or a verdict out of curl without checking the tool exists, so on a machine without it
# the script would report a fact about the machine as a verdict about the work. Asserted here, once,
# and its absence is could-not-run.
command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no curl on this machine, so nothing was proved here"; exit 3; }
here=$(cd "$(dirname "$0")" && pwd)
GATE="$here/deb-sandbox-gate.sh"
FEED="https://datum-dl.pages.dev/versions.json"; ONLY=""; KEEP=""
while [ $# -gt 0 ]; do
  case "$1" in
    --feed) FEED=${2:-}; shift 2 ;;
    --only) ONLY=${2:-}; shift 2 ;;
    --keep) KEEP=${2:-}; shift 2 ;;
    *) echo "COULD-NOT-RUN: deb-sandbox-sweep.sh does not know the argument '$1'." >&2; exit 3 ;;
  esac
done
tmp=$(mktemp -d) || exit 3
trap 'rm -rf "$tmp"' EXIT
[ -x "$GATE" ] || { echo "COULD-NOT-RUN: $GATE is not executable, so no package was read." >&2; exit 3; }

feed=$(curl -sfL --max-time 30 "$FEED?cb=$RANDOM" 2>/dev/null)
[ -n "$feed" ] || { echo "COULD-NOT-RUN: $FEED answered nothing, so which packages exist is unknown and nothing was read." >&2; exit 3; }

rows=$(printf '%s' "$feed" | python3 -c '
import json,sys
d=json.load(sys.stdin); only=sys.argv[1]
for p,body in (d.get("products") or {}).items():
    if only and p!=only: continue
    for os_,row in ((body or {}).get("platforms") or {}).items():
        if os_!="linux-deb" or not isinstance(row,dict): continue
        print("%s\t%s\t%s" % (p, row.get("tag",""), row.get("url") or row.get("door") or ""))
' "$ONLY")
[ -n "$rows" ] || { echo "COULD-NOT-RUN: the feed carries no linux-deb rows, so there was nothing to read." >&2; exit 3; }

fail=0; read_n=0; couldnot=0
while IFS=$'\t' read -r product tag url; do
  [ -n "$url" ] || { echo "COULD-NOT-RUN  $product: its linux-deb row names no url, so the package cannot be fetched"; couldnot=$((couldnot+1)); continue; }
  deb="$tmp/$product.deb"
  if ! curl -sfL --max-time 300 "$url" -o "$deb" 2>/dev/null; then
    echo "COULD-NOT-RUN  $product: $url did not answer, so the package was not read"; couldnot=$((couldnot+1)); continue
  fi
  [ -n "$KEEP" ] && cp "$deb" "$KEEP/$product.deb" 2>/dev/null
  out=$(bash "$GATE" "$deb" 2>&1); rc=$?
  read_n=$((read_n+1))
  case $rc in
    0) echo "ok              $product  ($tag)" ;;
    1) echo "DEAD APP        $product  ($tag)"; printf '%s\n' "$out" | sed 's/^/                /'; fail=$((fail+1)) ;;
    *) echo "COULD-NOT-RUN  $product  ($tag): $out"; couldnot=$((couldnot+1)) ;;
  esac
  rm -f "$deb"
done <<EOF
$rows
EOF
echo
echo "$read_n package(s) read, $fail do not set the sandbox helper, $couldnot could not be read"
[ "$fail" -gt 0 ] && exit 1
[ "$couldnot" -gt 0 ] && exit 3
exit 0
