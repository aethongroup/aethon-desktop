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
#   tools/release/publish-gate-corpus.sh [corpus-dir]
# Exit: 0 every real sidecar reads; 1 at least one does not, named with the gate's own message; 3 the
#       check could not run (no corpus, no jq, no gate).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CORPUS=${1:-$HERE/publish-gate-corpus}
# GATE may name another build of the gate, so this corpus can be shown red against a reader that is
# wrong - a corpus that has only ever passed has not been shown able to fail.
GATE=${GATE:-$HERE/publish-release-asset.sh}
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
