#!/usr/bin/env bash
# A GUARD THAT READS A FAILED FETCH AS A CLEAN BILL LETS A BAD RELEASE OUT.
#
# Without `set -o pipefail` a pipeline's status is its last command's, so `git ls-remote ... | grep -q .`
# answers "did the text contain anything" whether or not the read happened. On 2026-12-25 the shape-B sweep
# found five of these: ident-mac-release.yml's tag guard and its highest-version guard, the same tag guard
# in sentrix-227.yml and sentrix-228.yml, and nur-android.yml's platform-set guard. In each, a failed read
# read as "nothing there" and the guard passed.
#
# This drives the guards' own bytes out of the workflow files - not copies of them - with a stub git and a
# stub gh, and asserts both directions for each: a failed read is COULD-NOT-RUN (exit 3) and never a pass,
# a successful read that finds nothing proceeds, and a successful read that finds the thing still refuses.
#
# Exit 0 when all of it holds, 1 when it does not, 3 when a block could not be cut out of the workflow.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
IDENT="$ROOT/.github/workflows/ident-mac-release.yml"
S227="$ROOT/.github/workflows/sentrix-227.yml"
S228="$ROOT/.github/workflows/sentrix-228.yml"
NUR="$ROOT/.github/workflows/nur-android.yml"
for f in "$IDENT" "$S227" "$S228" "$NUR"; do
  [ -r "$f" ] || { echo "COULD-NOT-RUN: $f is not readable"; exit 3; }
done

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

# slice <file> <start-marker> <end-marker> -> the lines from the start marker up to (not including) the end
slice() {
  python3 - "$1" "$2" "$3" <<'PY'
import sys
path, start, end = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(path, encoding="utf-8").read().split("\n")
try:
    i = next(n for n, l in enumerate(lines) if start in l)
    j = next(n for n, l in enumerate(lines) if n > i and end in l)
except StopIteration:
    sys.exit(1)
print("\n".join(lines[i:j]))
PY
}

mkdir -p "$TMP/bin"
cat > "$TMP/bin/git" <<'STUB'
#!/usr/bin/env bash
# A stub git that answers the way a runner with no network does, or with what the case asked for.
if [ "${FAIL_GIT:-0}" = "1" ]; then echo "fatal: unable to access 'https://github.com/...': Could not resolve host" >&2; exit 128; fi
printf '%s\n' "${GIT_OUT:-}"
exit 0
STUB
cat > "$TMP/bin/gh" <<'STUB'
#!/usr/bin/env bash
if [ "${FAIL_GH:-0}" = "1" ]; then echo "HTTP 502: Bad Gateway" >&2; exit 1; fi
printf '%s\n' "${GH_BODY:-}"
exit 0
STUB
chmod +x "$TMP/bin/git" "$TMP/bin/gh"

# run_block <name> <script> -> sets out and rc; the script is run as GitHub runs it, under bash -e
run_block() {
  printf '%s\n' "$2" > "$TMP/$1.sh"
  out=$(cd "$TMP" && PATH="$TMP/bin:$PATH" bash -e "$TMP/$1.sh" 2>&1)
  rc=$?
}

# ---- ident-mac-release.yml: the tag-exists guard -------------------------------------------------
slice "$IDENT" "# THE TAG LIST'S OWN STATUS" "# The router serves whichever mac tag is newest" > "$TMP/tag.sh" ||
  { echo "COULD-NOT-RUN: the tag guard could not be cut out of $IDENT"; exit 3; }
[ -s "$TMP/tag.sh" ] || { echo "COULD-NOT-RUN: the tag guard came out empty"; exit 3; }
{
  echo 'set -e'
  echo 't=ident-mac-v9.9.9'
  cat "$TMP/tag.sh"
} > "$TMP/tag_block.sh"

FAIL_GIT=1 GIT_OUT= run_block tag "$(cat "$TMP/tag_block.sh")"
if [ "$rc" = "3" ]; then ok "ident tag guard: a failed tag read is COULD-NOT-RUN"; else bad "ident tag guard: a failed tag read gave rc=$rc, out: $out"; fi
case "$out" in *"FAIL: tag"*) bad "ident tag guard: a failed read was reported as an existing tag: $out";; *) ok "ident tag guard: a failed read is not called an existing tag";; esac

FAIL_GIT=0 GIT_OUT= run_block tag2 "$(cat "$TMP/tag_block.sh")"
if [ "$rc" = "0" ]; then ok "ident tag guard: a readable list with no such tag proceeds"; else bad "ident tag guard: an empty readable list gave rc=$rc, out: $out"; fi

FAIL_GIT=0 GIT_OUT="0123456789abcdef0123456789abcdef01234567	refs/tags/ident-mac-v9.9.9" run_block tag3 "$(cat "$TMP/tag_block.sh")"
if [ "$rc" = "1" ]; then ok "ident tag guard: a tag that exists still refuses"; else bad "ident tag guard: an existing tag gave rc=$rc, out: $out"; fi

# ---- ident-mac-release.yml: the highest-version guard --------------------------------------------
slice "$IDENT" "# Same reason, and this one is worse" "      - name: Create the release (new tag only)" > "$TMP/high.sh" ||
  { echo "COULD-NOT-RUN: the highest-version guard could not be cut out of $IDENT"; exit 3; }
{
  echo 'set -e'
  echo 'WANT=1.5.100'
  cat "$TMP/high.sh"
} > "$TMP/high_block.sh"

FAIL_GIT=1 GIT_OUT= run_block high "$(cat "$TMP/high_block.sh")"
if [ "$rc" = "3" ]; then ok "ident highest guard: a failed tag read is COULD-NOT-RUN"; else bad "ident highest guard: a failed tag read gave rc=$rc, out: $out"; fi

FAIL_GIT=0 GIT_OUT="aaa	refs/tags/ident-mac-v1.5.90" run_block high2 "$(cat "$TMP/high_block.sh")"
if [ "$rc" = "0" ]; then ok "ident highest guard: a cut above the highest published version proceeds"; else bad "ident highest guard: 1.5.100 against 1.5.90 gave rc=$rc, out: $out"; fi

FAIL_GIT=0 GIT_OUT="aaa	refs/tags/ident-mac-v1.5.900" run_block high3 "$(cat "$TMP/high_block.sh")"
if [ "$rc" = "1" ]; then ok "ident highest guard: a cut below the highest published version still refuses"; else bad "ident highest guard: 1.5.100 against 1.5.900 gave rc=$rc, out: $out"; fi

# ---- nur-android.yml: the platform-set guard -----------------------------------------------------
slice "$NUR" "# THE BODY'S OWN STATUS" "bash tools/release/publish-platforms.sh" \
  | sed 's/\${{ github\.repository }}/aethongroup\/aethon-desktop/g' > "$TMP/nur.sh" ||
  { echo "COULD-NOT-RUN: the platform-set guard could not be cut out of $NUR"; exit 3; }
{
  echo 'set -e'
  echo 'TAG=nur-android-v9.9.9'
  # THE GUARD IS A SCRIPT IN THIS TREE, AND THE STEP CALLS IT BY ITS WORKSPACE PATH. Measured 2026-12-30: the
  # block was cut out of the workflow and run from a temp directory, so `tools/release/platform-set-guard.sh`
  # was not found and both of this fixture's passing cases read as could-not-run - the fixture measuring its
  # own working directory instead of the guard.
  echo "GITHUB_WORKSPACE=$ROOT"
  cat "$TMP/nur.sh"
} > "$TMP/nur_block.sh"

FAIL_GH=1 GH_BODY= run_block nur "$(cat "$TMP/nur_block.sh")"
if [ "$rc" = "3" ]; then ok "nur platform guard: an unreadable release body is COULD-NOT-RUN"; else bad "nur platform guard: an unreadable body gave rc=$rc, out: $out"; fi
case "$out" in *"nothing was published"*) ok "nur platform guard: it says nothing was published";; *) bad "nur platform guard: it did not say what it stopped: $out";; esac

FAIL_GH=0 GH_BODY='platform-set:start
windows ok
linux ok
platform-set:end' run_block nur2 "$(cat "$TMP/nur_block.sh")"
if [ "$rc" = "0" ]; then ok "nur platform guard: a complete set proceeds"; else bad "nur platform guard: a complete set gave rc=$rc, out: $out"; fi

FAIL_GH=0 GH_BODY='platform-set:start
windows ok
mac MISSING
platform-set:end' run_block nur3 "$(cat "$TMP/nur_block.sh")"
if [ "$rc" = "1" ]; then ok "nur platform guard: a MISSING platform still refuses"; else bad "nur platform guard: a MISSING platform gave rc=$rc, out: $out"; fi

# ---- the same tag guard in the two sentrix one-offs ----------------------------------------------
for pair in "sentrix-227:$S227:The published names carry the version" "sentrix-228:$S228:gh release create"; do
  name=${pair%%:*}; rest=${pair#*:}; file=${rest%%:*}; end=${rest#*:}
  slice "$file" "The tag list's own status, not grep's" "$end" > "$TMP/s.sh" ||
    { echo "COULD-NOT-RUN: the tag guard could not be cut out of $file"; exit 3; }
  {
    echo 'set -e'
    echo 'matrix_tag=sentrix-desktop-v9.9.9'
    sed 's/\${{ matrix\.tag }}/$matrix_tag/g' "$TMP/s.sh"
  } > "$TMP/s_block.sh"
  FAIL_GIT=1 GIT_OUT= run_block s "$(cat "$TMP/s_block.sh")"
  if [ "$rc" = "3" ]; then ok "$name tag guard: a failed tag read is COULD-NOT-RUN"; else bad "$name tag guard: a failed tag read gave rc=$rc, out: $out"; fi
  FAIL_GIT=0 GIT_OUT="abc	refs/tags/sentrix-desktop-v9.9.9" run_block s2 "$(cat "$TMP/s_block.sh")"
  if [ "$rc" = "1" ]; then ok "$name tag guard: a tag that exists still refuses"; else bad "$name tag guard: an existing tag gave rc=$rc, out: $out"; fi
done

if [ "$fails" = "0" ]; then echo "fixture passed: 15 case(s), the guards' own bytes, no network"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
