#!/usr/bin/env bash
# Write a build-identity file FROM THE ARTEFACT THAT WAS PACKAGED, never from the workflow's own variables.
#
# The difference matters more than it looks. A file written from ${{ inputs.version }} agrees with the
# workflow by construction and proves nothing: it is a label that agrees with itself. What makes a release
# checkable is the build id read out of the packaged web app, because that id came from the bytes inside the
# installer a person downloads.
#
# So this reads app/version.json out of the packaged tree, and REFUSES when it is not there rather than
# writing the identity from the arguments. An artefact that cannot say what it is does not get an identity
# file claiming it can.
#
# Usage:
#   write-build-identity.sh --container win --version 1.0.62 --source-sha <40hex> \
#                           --from <unpacked dir | .AppImage | .deb> --out build-identity-win.json
#   write-build-identity.sh --self-test
# Exit: 0 wrote it; 1 the artefact disagrees with what it was told; 3 the artefact could not be read.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  # A SELF-TEST THAT CANNOT LOOK MUST NOT REPORT A WRONG ANSWER. Measured 2026-12-22 by tools/ci/lint-tool-absence.py:
  # this branch read jq's output into a variable and compared it, so a runner without jq produced an empty
  # string and the case printed "FAIL: wrote build ''" - an absent tool wearing the words of a failed
  # assertion. The tool is asserted first, and its absence is could-not-run, which is what it is.
  command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq on this machine, so the identity this test writes cannot be read back and nothing is proved"; exit 3; }
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; bad=0
  ok() { echo "PASS: $1"; }; no() { echo "FAIL: $1"; bad=$((bad+1)); }
  mkdir -p "$T/good/app"; printf '{"product":"prism","version":"1.0.62","build":"prism-v9f9f9f9"}' > "$T/good/app/version.json"
  if bash "$0" --container win --version 1.0.62 --source-sha 0123456789abcdef0123456789abcdef01234567 --from "$T/good" --out "$T/id.json" >/dev/null 2>&1; then
    got=$(jq -r '.build' "$T/id.json" 2>/dev/null)
    [ "$got" = "prism-v9f9f9f9" ] && ok "the build comes from the packaged version.json, not from the arguments" || no "wrote build '$got'"
  else no "a good artefact was refused"; fi
  mkdir -p "$T/none/app"
  bash "$0" --container win --version 1.0.62 --source-sha 0123456789abcdef0123456789abcdef01234567 --from "$T/none" --out "$T/id2.json" >/dev/null 2>&1
  rc=$?
  [ "$rc" = 3 ] && [ ! -f "$T/id2.json" ] && ok "an artefact with no version.json is COULD-NOT-RUN, and no identity is written" || no "no-version.json gave exit $rc and file $([ -f "$T/id2.json" ] && echo written || echo absent)"
  printf '{"product":"prism","version":"1.0.61","build":"prism-v1111111"}' > "$T/good/app/version.json"
  # Exit 1 alone would also be satisfied by the next rule that fires first, so the case names the rule it
  # expects: a refusal that cannot say which rule it is cannot be proved to be the refusal that was meant.
  out=$(bash "$0" --container win --version 1.0.62 --source-sha 0123456789abcdef0123456789abcdef01234567 --from "$T/good" --out "$T/id3.json" 2>&1)
  rc=$?
  if [ "$rc" != 1 ]; then no "version mismatch gave exit $rc, not 1"
  elif ! printf '%s' "$out" | grep -qF 'FAIL [packaged-version-differs]'; then no "version mismatch was refused, but not by [packaged-version-differs], so this case proves nothing about that rule: $out"
  else ok "a packaged 1.0.61 offered as 1.0.62 is refused by [packaged-version-differs]"; fi
  [ "$bad" = 0 ] && { echo "write-build-identity self-test: 3 passed"; exit 0; }
  echo "write-build-identity self-test: FAILED ($bad)"; exit 1
fi

CONTAINER=""; VERSION=""; SHA=""; FROM=""; OUT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --container) CONTAINER="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --source-sha) SHA="$2"; shift 2;;
    --from) FROM="$2"; shift 2;;
    --out) OUT="$2"; shift 2;;
    *) echo "write-build-identity: unknown argument $1" >&2; exit 64;;
  esac
done
[ -n "$CONTAINER" ] && [ -n "$VERSION" ] && [ -n "$FROM" ] && [ -n "$OUT" ] \
  || { echo "write-build-identity: --container, --version, --from and --out are required" >&2; exit 64; }
[ -e "$FROM" ] || { echo "COULD-NOT-RUN: $FROM is not there, so the packaged artefact was not read"; exit 3; }

W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
SRC="$FROM"
case "$FROM" in
  *.AppImage) cp "$FROM" "$W/a.AppImage"; chmod +x "$W/a.AppImage"
              ( cd "$W" && ./a.AppImage --appimage-extract >/dev/null 2>&1 ) || { echo "COULD-NOT-RUN: the AppImage could not be extracted, so its packaged version.json was not read"; exit 3; }
              SRC="$W/squashfs-root";;
  *.deb) dpkg-deb -x "$FROM" "$W/deb" 2>/dev/null || { echo "COULD-NOT-RUN: the deb could not be unpacked"; exit 3; }
         SRC="$W/deb";;
esac

VJ=$(find "$SRC" -maxdepth 4 -path '*/app/version.json' -print -quit 2>/dev/null || true)
[ -n "$VJ" ] || VJ=$(find "$SRC" -maxdepth 3 -name version.json -print -quit 2>/dev/null || true)
[ -n "$VJ" ] || { echo "COULD-NOT-RUN: $FROM carries no app/version.json, so it cannot say which build it is. No identity was written: a label from the arguments would agree with itself and prove nothing."; exit 3; }

# AND THE SAME RULE IN THE SCRIPT PROPER: without python3 this read comes back empty, and the refusal below
# would blame the packaged version.json for a fact about the machine. The tool is asserted first, so the
# message names the thing that is actually wrong.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so the version.json inside $FROM was not read and no identity was written"; exit 3; }
PV=$(python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(d.get('version',''));print(d.get('build',''));print(d.get('product',''))" "$VJ" 2>/dev/null)
[ -n "$PV" ] || { echo "COULD-NOT-RUN: the version.json inside $FROM does not parse, so the build it names was not read"; exit 3; }
GOT_V=$(printf '%s\n' "$PV" | sed -n 1p)
GOT_B=$(printf '%s\n' "$PV" | sed -n 2p)
GOT_P=$(printf '%s\n' "$PV" | sed -n 3p)
[ -n "$GOT_B" ] || { echo "COULD-NOT-RUN: the version.json inside $FROM names no build, so there is no build id to record"; exit 3; }
[ "$GOT_V" = "$VERSION" ] || { echo "FAIL [packaged-version-differs]: the packaged web says version $GOT_V and this release publishes $VERSION, so these bytes are not the release"; exit 1; }

python3 - "$OUT" "$GOT_P" "$CONTAINER" "$GOT_B" "$VERSION" "${SHA:-unknown}" <<'PY'
import json, sys
out, product, container, build, version, sha = sys.argv[1:7]
json.dump({
    "product": product,
    "container": container,
    "build": build,
    "version": version,
    "source_commit": sha,
    "derived_from": "the app/version.json inside the packaged artefact, read after packaging",
}, open(out, "w", encoding="utf-8"), indent=1)
open(out, "a", encoding="utf-8").write("\n")
PY
echo "wrote $OUT: $GOT_P $CONTAINER $GOT_B $GOT_V from $VJ"
