#!/usr/bin/env bash
# The pipe-status rule, scoped to what this push touches - and to the LINES it touches, not only the files.
#
# lint-pipe-status.py has two modes. --only fails on the findings in the files it is given, which is the per-lane
# run it was written for. The tree-wide run is documented as "a count, not a gate" - and it was still exiting 1 on
# other lanes' NEW findings, so a push that touched one workflow was refused for debt in forty others.
#
# Scoping by file was still too coarse, and 2026-12-22 is the measurement: a push that added one step to
# ident-mac-release.yml was refused for three `| tee` pipelines that had been in that file for days and that the
# change did not touch. A lane refused for debt it did not create learns to bypass, which is the shape this scoped
# rule exists to avoid, one level down.
#
# So the file list is the scope and the LINES are the verdict: a finding refuses only when its line is one this
# push added or changed. The rest are printed under INHERITED with file and line - they are real, and the lane that
# owns the file needs to see them, but they are not this push's to answer.
set -uo pipefail

LIST=${CHANGED:-}
files=()
if [ -n "$LIST" ] && [ -f "$LIST" ]; then
  while IFS= read -r p; do
    case "$p" in
      *.sh|*.bash|*.yml|*.yaml) [ -f "$p" ] && files+=("$p") ;;
    esac
  done < "$LIST"
fi

if [ ${#files[@]} -eq 0 ]; then
  echo "PASS: this push touches no shell or workflow file, so there is no pipeline here to read"
  exit 0
fi

# WHOSE FILE IS THIS FINDING IN. `LIST` is the scope - the paths whose change can reach this rule, which after a
# rebase is the base delta and therefore other lanes' files. `OWN` is the push's own paths. A finding in a file the
# push does not touch is INHERITED by file, whatever line it is on: measured 2026-12-24, the site lane was refused
# on redline-win-installer.yml:166 and :169, which its four-file push never touched.
OWN=${PUSH_CHANGED:-}
own_has() { # <path>
  [ -n "$OWN" ] && [ -r "$OWN" ] || return 0
  grep -qx "$1" "$OWN"
}

BASE=$(git merge-base HEAD origin/main 2>/dev/null || true)
[ -n "$BASE" ] || BASE=$(git rev-parse HEAD~1 2>/dev/null || true)

TMPD=$(mktemp -d) || exit 1
trap 'rm -rf "$TMPD"' EXIT
: > "$TMPD/touched"

# The new-file line ranges this push touches, per file, from the zero-context diff: "file from to".
for f in "${files[@]}"; do
  [ -n "$BASE" ] || continue
  git diff -U0 "$BASE" -- "$f" 2>/dev/null | awk -v file="$f" '
    /^@@/ {
      if (match($0, /\+[0-9]+(,[0-9]+)?/)) {
        s = substr($0, RSTART + 1, RLENGTH - 1)
        n = split(s, a, ",")
        from = a[1] + 0
        len = (n < 2 || a[2] == "") ? 1 : a[2] + 0
        if (len > 0) printf "%s %d %d\n", file, from, from + len - 1
      }
    }' >> "$TMPD/touched"
done

args=()
for f in "${files[@]}"; do args+=(--only "$f"); done
OUT="$TMPD/out"
python3 tools/ci/lint-pipe-status.py "${args[@]}" > "$OUT" 2>&1 || true
grep -v '^FAIL ' "$OUT" || true

mine=0
inherited=0
while IFS= read -r line; do
  case "$line" in FAIL\ *) ;; *) continue ;; esac
  file=$(printf '%s' "$line" | sed -E 's/^FAIL ([^:]+):([0-9]+).*/\1/')
  ln=$(printf '%s' "$line" | sed -E 's/^FAIL ([^:]+):([0-9]+).*/\2/')
  case "$ln" in ''|*[!0-9]*) echo "NEW  $line"; mine=$((mine + 1)); continue ;; esac
  if own_has "$file" && awk -v f="$file" -v n="$ln" '$1 == f && n >= $2 && n <= $3 { found = 1 } END { exit !found }' "$TMPD/touched"; then
    echo "NEW  $line"
    mine=$((mine + 1))
  else
    echo "INHERITED  $line"
    inherited=$((inherited + 1))
  fi
done < <(grep '^FAIL ' "$OUT" || true)

if [ "$mine" -gt 0 ]; then
  echo "FAIL: $mine pipeline finding(s) in lines this push touched; $inherited inherited from the file's own history are listed above and are not this push's to answer"
  exit 1
fi
echo "PASS: no pipeline finding in a line this push touched ($inherited inherited finding(s) listed above, not this push's to answer)"
exit 0
