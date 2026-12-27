#!/usr/bin/env bash
# THREE ARMS OF THE VERDICT, ONE FIXTURE EACH. Main's rule, 2026-12-27:
#   a failed row blocks; a could-not-run blocks; a could-not-measure does not block and is carried by name.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PERMIT="$(cd "$HERE/../../../" && pwd)/tools/release/publish-permitted.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
bad=0; ok(){ printf 'ok   %s\n' "$1"; }; no(){ printf 'FAIL %s\n' "$1"; bad=1; }
[ -f "$PERMIT" ] || { echo "FAIL: $PERMIT is not on disk"; exit 1; }
mk(){ # mk <name> <verdict> <failed> <cnr> <cnm>
  local f="$T/$1"; { echo "verdict=$2"; echo "version=1.0.50"; echo "version_code=10050"; echo "passed=25";
    echo "failed=$3"; echo "could_not_run=$4"; echo "could_not_measure=$5"; echo "not_applicable=0";
    echo "declared=0"; echo "quarantined=0"; echo "strip_rate=224"; echo "anr=none";
    [ "$5" != "0" ] && echo "unmeasured_row=[camera tap: refused] no synthetic tap reaches this WebView on this emulator";
  } > "$f"; echo "$f"; }
f=$(mk fail FAILED 1 0 0);   bash "$PERMIT" "$f" >/dev/null 2>&1 && no "a failed row was permitted" || ok "a failed row blocks the publish"
f=$(mk cnr COULD-NOT-RUN 0 2 0); bash "$PERMIT" "$f" >/dev/null 2>&1 && no "a could-not-run was permitted" || ok "a could-not-run blocks the publish"
f=$(mk cnm PASS 0 0 2); out=$(bash "$PERMIT" "$f" 2>&1) && ok "a could-not-measure does not block" || no "a could-not-measure blocked: $out"
case "$out" in *"no synthetic tap reaches this WebView"*) ok "and its row is named, so the note can carry it" ;; *) no "the unmeasured row was not named in the permit output: $out" ;; esac
if [ "$bad" -eq 0 ]; then echo "verdict-arms: fail blocks, could-not-run blocks, could-not-measure publishes with its line"; else echo "verdict-arms: FAIL"; fi
exit "$bad"
