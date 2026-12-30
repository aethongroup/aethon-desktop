#!/usr/bin/env bash
# Plant a fault in the thing a self-test tests, then ask whether the self-test noticed.
#
# Behavioural on purpose. Reading a file tells you where the verdict looks like it lives; only running it with
# a broken subject tells you whether the verdict is reachable.
#
# usage: sweep.sh <script> [<script>...]
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
MUT=${MUT:-$HERE/mutate.py}

one() {
  local f="$1" dir base tmp rc_base rc verdict caught=0 mutants=0 results=""
  dir=$(dirname "$f"); base=$(basename "$f")
  case "$base" in *.sh) : ;; *) printf '%s\tSKIP\tnot a shell script\n' "$f"; return ;; esac
  ( cd "$dir" && timeout 25 bash "$base" --self-test >/dev/null 2>&1 ); rc_base=$?
  if [ "$rc_base" != "0" ]; then printf '%s\tBASELINE-NOT-ZERO\tself-test exited %s in a clean checkout\n' "$f" "$rc_base"; return; fi

  tmp=$(mktemp -d); local i=0 pat rep
  for spec in '^[[:space:]]*return 0[[:space:]]*$|    return 1' '-eq 0|-eq 1' '-ne 0|-ne 1' '= 0 \]|= 1 ]' '^[[:space:]]*exit 0[[:space:]]*$|    exit 1' '^[[:space:]]*return 1[[:space:]]*$|    return 0' '^[[:space:]]*exit 3[[:space:]]*$|    exit 0'; do
    i=$((i+1)); pat=${spec%%|*}; rep=${spec#*|}
    if python3 "$MUT" "$f" "$pat" "$rep" "$tmp/m$i.sh"; then
      ( cd "$dir" && timeout 25 bash "$tmp/m$i.sh" --self-test >/dev/null 2>&1 ); rc=$?
      mutants=$((mutants+1)); [ "$rc" != "0" ] && caught=$((caught+1)); results="$results M$i=$rc"
    else results="$results M$i=none"; fi
  done
  rm -rf "$tmp"
  if [ "$mutants" = "0" ]; then verdict="NO-MUTANT"
  elif [ "$caught" = "0" ]; then verdict="CANNOT-FAIL"
  elif [ "$caught" = "$mutants" ]; then verdict="CAN-FAIL"
  else verdict="PARTLY"; fi
  printf '%s\t%s\tcaught %s of %s (baseline 0;%s )\n' "$f" "$verdict" "$caught" "$mutants" "$results"
}
for f in "$@"; do one "$f"; done
