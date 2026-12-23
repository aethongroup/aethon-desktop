#!/bin/sh
# Write the identity document a FERRY package carries.
#
# build.sh refuses to build without one, on purpose: the document names the commit, the version, the
# versionCode and the run that produced the package, and build.sh does not assemble a second copy of
# those facts from arguments. Only the release run used to write it, which meant every push-triggered
# gate died at exit 2 before an APK existed - a red run that only said "this trigger cannot build".
#
# So the document is written in one place, by whoever is building, and it names its own run. A gate
# APK says it came from the gate run; a release APK says it came from the release run. Neither claims
# to be the other, and the fields are the release's own schema so a reader needs one parser.
#
# usage: write-identity.sh <out.json> <version> <versionCode> <commit> <runId>
set -e
OUT=${1:?usage: write-identity.sh <out.json> <version> <versionCode> <commit> <runId>}
VERSION=${2:?the version this package carries, e.g. 0.1.21}
VERSION_CODE=${3:?the versionCode it carries, e.g. 1021}
COMMIT=${4:?the commit it was built from}
RUN_ID=${5:?the run that built it}
case "$VERSION" in ''|*[!0-9A-Za-z.]*) echo "FAIL: version '$VERSION' is not a version id" >&2; exit 1;; esac
case "$VERSION_CODE" in ''|*[!0-9]*) echo "FAIL: versionCode '$VERSION_CODE' is not a whole number" >&2; exit 1;; esac
case "$COMMIT" in ????????????????????????????????????????) ;; *) echo "FAIL: commit '$COMMIT' is not a full sha" >&2; exit 1;; esac
case "$RUN_ID" in ''|*[!0-9]*) echo "FAIL: runId '$RUN_ID' is not a run number" >&2; exit 1;; esac
PAYLOAD=$(printf '%s' "$COMMIT" | cut -c1-7)
printf '{"product":"ferry","version":"%s","build":null,"note":"FERRY packages no web page: the app is the payload, so there is no web build id for this package to be behind. payload names the bytes it carries.","commit":"%s","payload":"v%s","versionCode":%s,"builtAt":"%s","runId":"%s"}\n' \
  "$VERSION" "$COMMIT" "$PAYLOAD" "$VERSION_CODE" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$RUN_ID" > "$OUT"
cat "$OUT"
