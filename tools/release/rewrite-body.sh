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

REPO=""; TAG=""; REQUIRE=""; EVIDENCE_ONLY=0; LINES=()
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --require) REQUIRE="$2"; shift 2 ;;
    # Opt-in, because it changes what a body KEEPS: an inherited line must then declare its own evidence,
    # and a line naming another release is dropped. Off by default so no lane is migrated by this change.
    --require-evidence) EVIDENCE_ONLY=1; shift ;;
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

python3 - "$work/before.md" "$work/after.md" "$TAG" "$EVIDENCE_ONLY" "${LINES[@]}" <<'PY'
import re, sys
src, dst, tag, evidence_only = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'
new = sys.argv[5:]
text = open(src, encoding="utf-8").read()
prefixes = {l.split(":", 1)[0].strip() + ":" for l in new}
# A claim carries its own evidence or it is not kept. This is not a check on the sentence's wording: a line
# that says "evidence=run:49488542318" was written by the run that measured it, and a line that names no run
# is prose somebody typed - including the previous version's sentence, which is what a body inherits when a
# lane re-publishes over it.
EVID = re.compile(r'evidence=(run:[0-9]+|sha256:[0-9a-f]{12,}|commit:[0-9a-f]{7,})')
# A line that names a build: a shell stamp (v4d866811df04), a commit (40 or 7+ hex), or a bare version.
NAMES_BUILD = re.compile(r'built from the shell|\bv[0-9a-f]{8,}\b|\b[0-9a-f]{40}\b|\b\d+\.\d+\.\d+\b')
# A line that names a release other than this one is stale by its own words, whatever evidence it carries.
OTHER = re.compile(r'\b\d+\.\d+\.\d+\b')
ours = {tag, tag.rsplit('-v', 1)[-1]} if '-v' in tag else {tag}
out, skipping, dropped, refused = [], False, [], []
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
    if evidence_only and line.strip():
        named = set(OTHER.findall(line))
        if named and not named & ours:
            dropped.append(('names another release (%s)' % ",".join(sorted(named)), line))
            continue
        if not EVID.search(line):
            # A LINE THAT NAMES A BUILD IS NOT PROSE, AND DROPPING IT QUIETLY IS HOW A RELEASE LOST ITS
            # SHELL SENTENCE. Measured 2026-12-28 on run 52277080334: the note writer emitted "built from the
            # shell v4d866811df04 that <site> was serving ..." without an evidence token, this rule dropped it
            # as "names no evidence", and the check one step later reported "the body names no shell build"
            # about a body this script had just emptied. Both rules were right; the sentence fell between them,
            # and the run only found out two steps downstream in a message about the wrong thing.
            # So a line that names a build - a shell stamp, a commit, a version - and carries no evidence is a
            # refusal, not a drop: it stops here, in the step that made the mistake, naming the line. A line
            # that names no build is still dropped quietly, because that is the FERRY gap this rule exists for:
            # prose somebody typed, which the next lane's body should not inherit.
            if NAMES_BUILD.search(line):
                refused.append(line)
                continue
            dropped.append(('names no evidence', line))
            continue
    out.append(line)
while out and not out[-1].strip():
    out.pop()
body = "\n".join(out)
if body.strip():
    body += "\n\n"
body += "\n".join(new) + "\n"
open(dst, "w", encoding="utf-8").write(body)
for why, line in dropped:
    print(f"dropped: {why}: {line.strip()[:90]}")
for line in refused:
    print(f"REFUSED: this line names a build and carries no evidence=, so it was neither kept nor dropped: {line.strip()[:160]}", file=sys.stderr)
print(f"body: {len(text.splitlines())} line(s) before, {len(body.splitlines())} after; replaced {len(prefixes)} line kind(s)")
sys.exit(4 if refused else 0)
PY
pyr=$?
if [ "$pyr" -eq 4 ]; then
  echo "REFUSING: $TAG's body carries a line that names a build and no evidence= token. It was neither kept nor dropped, and nothing was written - a later writer would have deleted the only sentence saying what these bytes were built from." >&2
  exit 4
elif [ "$pyr" -ne 0 ]; then
  echo "COULD NOT MEASURE: the body rewrite failed (python exit $pyr), so nothing was written and the body is unchanged." >&2
  exit 3
fi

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
# Nothing may have been lost: every line that was not ours before must still be there after - except a line the
# evidence rule deliberately dropped, which is not a loss and is named above by the compose step.
python3 - "$work/before.md" "$work/read.md" "$TAG" "$EVIDENCE_ONLY" "${LINES[@]}" <<'PY' || rc=1
import re, sys
before, after, tag, evidence_only = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'
new = sys.argv[5:]
prefixes = {l.split(":", 1)[0].strip() + ":" for l in new}
EVID = re.compile(r'evidence=(run:[0-9]+|sha256:[0-9a-f]{12,}|commit:[0-9a-f]{7,})')
OTHER = re.compile(r'\b\d+\.\d+\.\d+\b')
ours = {tag, tag.rsplit('-v', 1)[-1]} if '-v' in tag else {tag}
def kept(p):
    out = []
    for l in open(p, encoding="utf-8").read().splitlines():
        if not l.strip():
            continue
        if (":" in l) and (l.split(":", 1)[0].strip() + ":") in prefixes:
            continue
        if evidence_only:
            named = set(OTHER.findall(l))
            if named and not named & ours:
                continue
            if not EVID.search(l):
                continue
        out.append(l)
    return out
b, a = kept(before), kept(after)
missing = [l for l in b if l not in a]
if missing:
    print(f"FAIL: {len(missing)} line(s) the body had before the write are gone from it now, first: {missing[0][:100]}")
    sys.exit(1)
print(f"kept: all {len(b)} line(s) the body had that this run does not own are still there")
PY
exit $rc
