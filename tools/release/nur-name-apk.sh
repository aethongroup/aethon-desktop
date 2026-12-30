#!/usr/bin/env bash
# Names the APK one NUR cut publishes, and keeps the unversioned name as an alias of the same bytes.
#
# WHY. The published 1.0.20 asset was "Nour.apk": no version in it, so a person downloading could not tell
# which build they had, and the icon row's glob for a versioned name found nothing and reported that cut's
# icon COULD-NOT-RUN. The build job has composed Nour-Android-<version>-<release|debug>.apk since 30 Dec, and
# the publish job renamed the artifact back to Nour.apk before uploading it - so the composition never
# reached a release and the fixture that proved it was proving a name that never shipped.
#
# The rule the name follows is the one the other Android products already publish under (ORION-Android-<v>-
# release.apk, LUCID-<v>-release.apk): product, version, build type, and the .apk extension with a dot before
# it. Nour.apk stays on the release as an ALIAS - a copy of the same bytes under the name older links and the
# updater row already use - and the two names are compared here so an alias can never be a second upload.
#
# usage: nur-name-apk.sh --version X.Y.Z --artifact-dir DIR --out-dir DIR
#   prints "APK_NAME=<name>" on stdout, which the caller appends to $GITHUB_ENV, and a PASS line on stderr.
set -uo pipefail
VERSION=""; ART=""; OUT=""
while [ $# -gt 0 ]; do case "$1" in
  --version) VERSION="${2:-}"; shift 2 ;;
  --artifact-dir) ART="${2:-}"; shift 2 ;;
  --out-dir) OUT="${2:-}"; shift 2 ;;
  *) echo "usage: $0 --version X.Y.Z --artifact-dir DIR --out-dir DIR"; exit 2 ;;
esac; done
[ -n "$VERSION" ] && [ -n "$ART" ] && [ -n "$OUT" ] || { echo "usage: $0 --version X.Y.Z --artifact-dir DIR --out-dir DIR"; exit 2; }
case "$VERSION" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) echo "FAIL: version '$VERSION' is not a x.y.z version, so no name can be composed from it"; exit 1 ;;
esac
[ -d "$ART" ] || { echo "COULD-NOT-RUN: the artifact directory $ART is not there, so there was no APK to name"; exit 3; }
mkdir -p "$OUT" || { echo "COULD-NOT-RUN: $OUT could not be created"; exit 3; }

# ONE APK, AND IT IS THE ONE THIS RUN BUILT. A second APK in the artifact is not a naming problem, it is a
# release that would ship an arbitrary file.
N=$(find "$ART" -name '*.apk' -type f | wc -l | tr -d ' ')
[ "$N" -eq 1 ] || { echo "FAIL: the artifact holds $N APKs and this step ships one, so there is no single file to name"; exit 1; }
SRC=$(find "$ART" -name '*.apk' -type f | head -1)
NAME=$(basename "$SRC")

# THE NAME THE BUILD GAVE IT IS THE NAME THE RELEASE CARRIES, checked against this run's version rather than
# re-derived: a second derivation is a second thing that can disagree with the first.
case "$NAME" in
  "Nour-Android-$VERSION-release.apk"|"Nour-Android-$VERSION-debug.apk") ;;
  *) echo "FAIL: the artifact holds '$NAME' and this run publishes $VERSION, so the release would carry a name that is not this version's build"; exit 1 ;;
esac

cp "$SRC" "$OUT/$NAME" || { echo "FAIL: the APK could not be copied to $OUT/$NAME"; exit 1; }
( cd "$OUT" && sha256sum "$NAME" > "$NAME.txt" && sha256sum "$NAME" > "$NAME.sha256" )
# THE ALIAS, FROM THE SAME BYTES IN THE SAME STEP. If it were ever a separate upload it could drift, and a
# phone updating from the alias would install something other than the build this release names.
cp "$SRC" "$OUT/Nour.apk" || { echo "FAIL: the alias copy could not be written"; exit 1; }
( cd "$OUT" && sha256sum Nour.apk > Nour.apk.txt && sha256sum Nour.apk > Nour.apk.sha256 )

A=$(sha256sum "$OUT/$NAME" | cut -d' ' -f1)
B=$(sha256sum "$OUT/Nour.apk" | cut -d' ' -f1)
[ "$A" = "$B" ] || { echo "FAIL: $NAME is sha256 $A and the Nour.apk alias is sha256 $B, so the two names are not one build"; exit 1; }
echo "APK_NAME=$NAME"
echo "PASS: the release carries $NAME, and Nour.apk is the same bytes (sha256 $A) under the name older links use" >&2
