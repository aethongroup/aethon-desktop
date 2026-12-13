#!/usr/bin/env bash
# Rewrite the lines a publish owns in a release body, then prove the body it left behind.
#
# WHY. An upload with --clobber replaces the bytes and leaves the body alone, so a release ends up describing a
# file it no longer holds. The fix is not "write the body" - it is write the lines this run owns, keep everything
# else, and then read the WHOLE body back: an edit that reads back only its own fragment cannot notice what it
# removed. That is the defect that cost v0.8.42 (REDLINE mirror 71d9ce06b) and it is the same shape here.
#
# usage: rewrite-body.sh --repo OWNER/REPO --tag TAG --require COMMIT \
#          --line 'provenance: ...' --line 'installed: ...'
#   --require: a string that must appear in the final body (the commit the bytes were built from).
#   --line:    a full line, written once. A line with the same prefix (the text before the first ':') that is
#              already in the body is removed first, together with its wrapped continuation lines, so a re-publish
#              replaces the sentence instead of stacking a second one.
# Exit: 0 the body was rewritten and read back correct; 1 the read-back disagrees (the body says something the
# run cannot stand behind); 3 nothing could be measured (the release or its body could not be read).
set -uo pipefail

REPO=""; TAG=""; REQUIRE=""; LINES=()
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --require) REQUIRE="$2"; shift 2 ;;
    --line) LINES+=("$2"); shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$REPO" ] && [ -n "$TAG" ] || { echo "usage: rewrite-body.sh --repo OWNER/REPO --tag TAG --line '...' [--require COMMIT]" >&2; exit 2; }
[ ${#LINES[@]} -gt 0 ] || { echo "FAIL: no line to write, so this would rewrite nothing" >&2; exit 2; }

work=$(mktemp -d)
if ! gh release view "$TAG" --repo "$REPO" --json body --jq '.body' > "$work/before.md" 2>"$work/err"; then
  echo "COULD NOT MEASURE: the body of $TAG in $REPO could not be read ($(head -1 "$work/err"))" >&2
  exit 3
fi

python3 - "$work/before.md" "$work/after.md" "${LINES[@]}" <<'PY'
import sys
src, dst, new = sys.argv[1], sys.argv[2], sys.argv[3:]
text = open(src, encoding="utf-8").read()
prefixes = {l.split(":", 1)[0].strip() + ":" for l in new}
out, skipping = [], False
for line in text.splitlines():
    if skipping:
        # A wrapped continuation belongs to the line above it: indented, and not one of ours.
        if line.startswith((" ", "\t")) and line.strip():
            continue
        skipping = False
    head = line.split(":", 1)[0].strip() + ":" if ":" in line else None
    if head in prefixes:
        skipping = True
        continue
    out.append(line)
while out and not out[-1].strip():
    out.pop()
body = "\n".join(out)
if body.strip():
    body += "\n\n"
body += "\n".join(new) + "\n"
open(dst, "w", encoding="utf-8").write(body)
print(f"body: {len(text.splitlines())} line(s) before, {len(body.splitlines())} after; replaced {len(prefixes)} line kind(s)")
PY

gh release edit "$TAG" --repo "$REPO" --notes-file "$work/after.md" >/dev/null || {
  echo "FAIL: the body of $TAG could not be written" >&2; exit 1; }

# Read the whole body back, not the fragment that was written.
if ! gh release view "$TAG" --repo "$REPO" --json body --jq '.body' > "$work/read.md" 2>"$work/err2"; then
  echo "COULD NOT MEASURE: the body of $TAG could not be read back, so whether the write landed is unknown" >&2
  exit 3
fi
rc=0
for l in "${LINES[@]}"; do
  p="${l%%:*}:"
  n=$(grep -c -F -- "$p" "$work/read.md" || true)
  echo "after the write: ${n:-0} line(s) starting $p"
  [ "${n:-0}" = "1" ] || { echo "FAIL: the body of $TAG carries ${n:-0} lines starting '$p' after the write, so the sentence a reader needs is not there exactly once"; rc=1; }
done
if [ -n "$REQUIRE" ]; then
  grep -qF -- "$REQUIRE" "$work/read.md" || { echo "FAIL: the body of $TAG does not name $REQUIRE, which is what these bytes were built from"; rc=1; }
else
  echo "note: no --require given, so this did not check that the body names the commit the bytes came from"
fi
# Nothing may have been lost: every line that was not ours before must still be there after.
python3 - "$work/before.md" "$work/read.md" "${LINES[@]}" <<'PY' || rc=1
import sys
before, after, new = sys.argv[1], sys.argv[2], sys.argv[3:]
prefixes = {l.split(":", 1)[0].strip() + ":" for l in new}
def kept(p):
    return [l for l in open(p, encoding="utf-8").read().splitlines()
            if l.strip() and not ((":" in l) and (l.split(":", 1)[0].strip() + ":") in prefixes)]
b, a = kept(before), kept(after)
missing = [l for l in b if l not in a]
if missing:
    print(f"FAIL: {len(missing)} line(s) the body had before the write are gone from it now, first: {missing[0][:100]}")
    sys.exit(1)
print(f"kept: all {len(b)} line(s) the body had that this run does not own are still there")
PY
exit $rc
