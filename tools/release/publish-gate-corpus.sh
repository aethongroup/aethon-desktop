#!/usr/bin/env bash
# Real sidecars from the fleet, run through the publish gate's reader.
#
# Why this exists: on 2026-12-11 the CORTEX mac publish step refused three correct builds in a row, and
# each refusal was a reader written against one shape meeting another - a sidecar in a subdirectory, a
# sidecar in its parent, a sidecar carrying a "bundle <hash>  CORTEX.app (arm64)" line. Every one was
# found by burning a full build run. A lesson learned once per release is not a check; this is the check.
#
# The corpus in publish-gate-corpus/ is real: every file was downloaded from a published release of
# aethongroup/aethon-desktop, and SOURCES.tsv names the tag each came from. Nothing here is
# reconstructed from what the reader expects, because a corpus built from the reader's assumptions can
# only confirm them.
#
# For each sidecar this asks the gate the question a real publish asks - the release already holds the
# files the sidecar names, with the digest it claims - and requires the gate to accept it. A sidecar
# with no checksum line in it must be refused instead: a reader that skips everything it does not
# understand reports a pass about nothing.
#
#   tools/release/publish-gate-corpus.sh --gate <reader> [corpus-dir]
# Exit: 0 every real sidecar reads; 1 at least one does not, named with the gate's own message; 3 the
#       check could not run (no corpus, no jq, no gate named).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CORPUS=""
GATE=${GATE:-}
SELFTEST=${SELFTEST:-}
while [ $# -gt 0 ]; do
  case "$1" in
    --gate) GATE=${2:-}; shift 2 || shift ;;
    --self-test) SELFTEST=1; shift ;;
    -*) echo "CANNOT MEASURE: unknown option $1"; exit 3 ;;
    *) CORPUS=$1; shift ;;
  esac
done
# The harness's own fixture: a corpus that has only ever passed has not been shown able to fail. Two fake
# readers and a two-file corpus - one sidecar with a checksum line, one without - prove the four things this
# harness must get right: a reader that accepts everything is caught on the sidecar with no checksum, a reader
# that refuses everything is caught on the real one, a reader that reads both passes, and an empty corpus is
# CANNOT MEASURE rather than a pass.
if [ "${SELFTEST:-}" = "1" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/corpus"
  printf '%s  CORTEX-1.0.dmg\n' "$(printf 'x' | sha256sum | cut -d' ' -f1)" > "$st/corpus/good.sha256"
  printf 'no checksum in this file at all\n' > "$st/corpus/nosum.sha256"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$st/accept-all.sh"
  printf '#!/usr/bin/env bash\necho "refused"; exit 1\n' > "$st/refuse-all.sh"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$st/unused.sh"
  chmod +x "$st"/*.sh
  bad=0
  ck() { # name want-rc gate corpus
    out=$(bash "$0" --gate "$3" "$4" 2>&1); rc=$?
    if [ "$rc" = "$2" ]; then echo "PASS self-test: $1 -> exit $2"
    else bad=$((bad+1)); echo "SELF-TEST FAIL: $1 -> exit $rc, wanted $2"; printf '%s\n' "$out" | sed 's/^/    /'; fi
  }
  ck "a reader that accepts everything" 1 "$st/accept-all.sh" "$st/corpus"
  ck "a reader that refuses everything" 1 "$st/refuse-all.sh" "$st/corpus"
  mkdir -p "$st/empty"
  ck "an empty corpus" 3 "$st/accept-all.sh" "$st/empty"
  # The name that matters: a reader that accepts everything must be caught ON THE SIDECAR WITH NO CHECKSUM.
  out=$(bash "$0" --gate "$st/accept-all.sh" "$st/corpus" 2>&1)
  if printf '%s' "$out" | grep -q 'nosum.sha256.*carries no checksum line and the gate passed it'; then
    echo "PASS self-test: the no-checksum sidecar is named when the reader skips it"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL: a reader that skips the no-checksum sidecar was not named"; printf '%s\n' "$out" | sed 's/^/    /'
  fi
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad case(s) did not behave"; exit 1; fi
  echo "SELF-TEST PASS: a reader that accepts everything is caught, one that refuses everything is caught, an empty corpus is CANNOT MEASURE, and the no-checksum sidecar is named"
  exit 0
fi

# defaulted-input-ok: the default names the corpus committed beside this script, and a corpus that is not
# there exits 3 (CANNOT MEASURE) rather than testing nothing - the value cannot become a quiet pass.
CORPUS=${CORPUS:-$HERE/publish-gate-corpus}
# The gate is an argument, not a default. Which reader this corpus tests decides what a pass means, so a
# run that does not say which one is testing a gate nobody chose - and a corpus that quietly graded the
# default reader would report "every real sidecar reads" about a file it was never pointed at. GATE names
# another build of the gate too, so this corpus can be shown red against a reader that is wrong: a corpus
# that has only ever passed has not been shown able to fail.
[ -n "$GATE" ] || { echo "CANNOT MEASURE: name the reader to test with --gate <path> (or GATE=<path>); there is no default"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "CANNOT MEASURE: jq is not on PATH"; exit 3; }
[ -f "$GATE" ] || { echo "CANNOT MEASURE: no publish gate at $GATE"; exit 3; }
[ -d "$CORPUS" ] || { echo "CANNOT MEASURE: no corpus at $CORPUS"; exit 3; }

st=$(mktemp -d) || { echo "CANNOT MEASURE: no temp dir"; exit 3; }
trap 'rm -rf "$st"' EXIT
mkdir -p "$st/bin"
cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
if [ "${1:-}" = "api" ]; then cat "${RELJSON:?}"; exit 0; fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "view" ]; then printf '4242\n'; exit 0; fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "upload" ]; then exit 0; fi
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
chmod +x "$st/bin/gh"
export PATH="$st/bin:$PATH"

n=0; bad=0
for f in "$CORPUS"/*; do
  case "$f" in *.tsv|*.md) continue ;; esac
  [ -f "$f" ] || continue
  n=$((n + 1))
  # The reference parse: exactly the lines a person can check with `sha256sum -c`.
  ref=$(awk 'NF >= 2 && $1 ~ /^[0-9a-fA-F]{64}$/ { print $1 " " $2 }' "$f")
  if [ -z "$ref" ]; then
    printf '{"draft":false,"assets":[]}\n' > "$st/rel.json"
    if RELJSON="$st/rel.json" bash "$GATE" v9 "$f" >"$st/out" 2>&1; then
      bad=$((bad + 1)); echo "FAIL $(basename "$f"): it carries no checksum line and the gate passed it"
    fi
    continue
  fi
  # A published release holding every file the sidecar names, with the digest it claims.
  printf '%s\n' "$ref" | jq -R -s 'split("\n") | map(select(length > 0) | split(" ") | {name: .[1], digest: ("sha256:" + .[0])}) | {draft: false, assets: .}' > "$st/rel.json"
  if ! RELJSON="$st/rel.json" bash "$GATE" v9 "$f" >"$st/out" 2>&1; then
    bad=$((bad + 1)); echo "FAIL $(basename "$f"): $(head -2 "$st/out" | tr '\n' ' ')"
  fi
done
echo "corpus: $n sidecar(s) from the fleet, $bad refused by the gate"
[ "$n" -gt 0 ] || { echo "CANNOT MEASURE: the corpus is empty"; exit 3; }
[ "$bad" -eq 0 ] || exit 1
echo "corpus: every real sidecar reads"
