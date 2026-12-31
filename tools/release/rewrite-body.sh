#!/usr/bin/env bash
# Rewrite the lines a publish owns in a release body, then prove the body it left behind.
#
# WHY. An upload with --clobber replaces the bytes and leaves the body alone, so a release ends up describing a
# file it no longer holds. The fix is not "write the body" - it is write the lines this run owns, keep everything
# else, and then read the WHOLE body back: an edit that reads back only its own fragment cannot notice what it
# removed. That is the defect that cost v0.8.42 (REDLINE mirror 71d9ce06b) and it is the same shape here.
#
# usage: rewrite-body.sh --repo OWNER/REPO --tag TAG [--commit SHA] \
#          [--audit 'text']... [--package PATH] --line 'installed: ...'
#   --commit:  the full 40-hex commit these bytes were built from. The script asks
#              tools/release/release-body.mjs for the sentence that names it and writes that sentence as its own
#              "provenance:" line, so the commit is never typed by the lane that calls this. Without it no
#              provenance line is written and the body this run leaves may name no commit at all - which is the
#              defect the whole gate exists for, so every lane is expected to pass it.
#   --audit:   one thing that was audited before publication, handed to release-body.mjs. Repeatable.
#   --package: the built package, handed to release-body.mjs so the body can say how the package serves its page.
#   --require: a string that must appear in the final body. --commit already sets this to the commit; pass it for
#              any other string the body has to carry.
#   --line:    a full line, written once. A line with the same prefix (the text before the first ':') that is
#              already in the body is removed first, together with its wrapped continuation lines, so a re-publish
#              replaces the sentence instead of stacking a second one.
# Exit: 0 the body was rewritten and read back correct; 1 the read-back disagrees (the body says something the
# run cannot stand behind); 2 the call itself is wrong (no line, no commit); 3 nothing could be measured (the
# release or its body could not be read); 5 the commit is not in the tag's history, so the body would name code
# these bytes were not built from.
set -uo pipefail

REPO=""; TAG=""; REQUIRE=""; EVIDENCE_ONLY=0; LINES=(); COMMIT=""; AUDITS=(); PACKAGE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --tag) TAG="$2"; shift 2 ;;
    --commit) COMMIT="$2"; shift 2 ;;
    --audit) AUDITS+=("$2"); shift 2 ;;
    --package) PACKAGE="$2"; shift 2 ;;
    --require) REQUIRE="$2"; shift 2 ;;
    # Opt-in, because it changes what a body KEEPS: an inherited line must then declare its own evidence,
    # and a line naming another release is dropped. Off by default so no lane is migrated by this change.
    --require-evidence) EVIDENCE_ONLY=1; shift ;;
    --line) LINES+=("$2"); shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$REPO" ] && [ -n "$TAG" ] || { echo "usage: rewrite-body.sh --repo OWNER/REPO --tag TAG --line '...' [--commit SHA] [--require COMMIT]" >&2; exit 2; }

# THE COMMIT SENTENCE COMES FROM THE INSTRUMENT, NOT FROM THE LANE. tools/release/release-body.mjs refuses a
# short sha, a commit that does not resolve in this checkout, and a body that would name a tree nobody can look
# at; asking it for the sentence is how every writer ends up saying the same true thing instead of each one
# composing its own. Measured 2026-12-30: 1726 of 2262 tags carry a body naming no commit, and the desktop and
# web lanes write a shell build id ("built from the shell v4d866811df04") that is a content hash of the served
# tree, never a commit - so the sentence a lane writes by hand is the sentence that misses.
# NO COMMIT, NO WRITE. This used to be optional so a lane could migrate in its own time, and that is the hole
# the whole rule leaks through: a writer that can produce a body naming no commit will produce one, because the
# lane that calls it is in a hurry and the sentence it has is a shell build id. Measured 2026-12-30: 1608 tags
# carry a release body that names no commit. So the flag is required, and a lane that has not been taught to pass
# it fails here - loudly, at the write, with the release still a draft - instead of publishing another one.
if [ -z "$COMMIT" ]; then
  echo "REFUSING: no --commit was given, so this would write a body that names no commit. A release that cannot state the commit its bytes were built from should not publish; pass --commit with the full 40-hex sha of the tree this package was built from." >&2
  exit 2
fi
if [ -n "$COMMIT" ]; then
  HERE_BODY=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)/release-body.mjs
  [ -f "$HERE_BODY" ] || { echo "COULD NOT MEASURE: $HERE_BODY is not there, so the commit sentence could not be written" >&2; exit 3; }
  body_args=(--commit "$COMMIT")
  for a in "${AUDITS[@]:-}"; do [ -n "$a" ] && body_args+=(--audit "$a"); done
  [ -n "$PACKAGE" ] && body_args+=(--package "$PACKAGE")
  prov=""
  prov=$(node "$HERE_BODY" "${body_args[@]}" 2>/tmp/rb-prov-err.$$ | head -1) || {
    echo "REFUSING: the commit sentence could not be written: $(head -1 /tmp/rb-prov-err.$$ 2>/dev/null)" >&2; rm -f /tmp/rb-prov-err.$$; exit 3; }
  rm -f /tmp/rb-prov-err.$$
  case "$prov" in
    Built\ from\ *) : ;;
    *) echo "REFUSING: release-body.mjs answered with something that does not name a commit: $prov" >&2; exit 3 ;;
  esac
  # A CALLER THAT WRITES ITS OWN provenance: LINE OWNS THAT LINE. The automatic sentence and the lane's own carry the
  # same prefix, so adding both put TWO "provenance:" lines in one body - measured 2026-12-31 on lucid-desktop-v1.10.188:
  # the win step writes "provenance: LUCID for Windows ..." itself and this writer added "provenance: Built from ...",
  # so the step's own read-back refused the body and a three-leg release stopped at the last write. The lane's sentence
  # wins because it names what that lane measured; the automatic one is the fallback for a lane that wrote none.
  case " ${LINES[*]-} " in
    *" provenance: "*) echo "note: this call carries its own provenance sentence, so the automatic one was not added" >&2 ;;
    *) LINES+=("provenance: $prov") ;;
  esac
  [ -n "$REQUIRE" ] || REQUIRE="$COMMIT"
  # THE TAG MUST BE ABLE TO REACH THE COMMIT, OR THE BODY IS A CLAIM THE RELEASE REFUTES. The gate measures this
  # after publication and fails the row; measuring it here means the sentence is never written in the first place.
  # A tag that is not in this checkout is not measured, and that is said out loud rather than assumed either way:
  # this fleet builds first and tags after, so the common case is that the tag does not exist yet.
  tagsha=$(git rev-parse --verify "refs/tags/$TAG^{commit}" 2>/dev/null || true)
  if [ -z "$tagsha" ]; then
    echo "note: the tag $TAG is not in this checkout, so whether its history contains $COMMIT was not measured here; the release-body gate measures it after publication" >&2
  elif [ "$tagsha" != "$COMMIT" ] && ! git merge-base --is-ancestor "$COMMIT" "$tagsha" 2>/dev/null; then
    echo "REFUSING: $TAG points at $tagsha and its history does not contain $COMMIT, so this body would name code these bytes were not built from. Either the commit is wrong or the tag is on another line; neither is fixed by writing the sentence." >&2
    exit 5
  fi
fi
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
