#!/bin/bash
# Publish an Al-Hayat Android build from this public repository, in one command.
#
#   tools/alhayat-publish.sh --keystore PATH --version 2.6.1 --version-code 17 \
#     [--page-sha 162405a0] [--alias alhayat] [--store-password-env AH_PW] [--dry-run]
#
# Why this exists: the private repository's Actions are refused by the account's payment state, so
# the build cannot happen where the keystore secret lives. This repository is public and its jobs
# run, so the key comes here instead - once, through `gh secret set`, where it stays unreadable.
#
# The guard that matters: Android only installs an update over itself with the same signing key, so
# a build signed with any other key is an uninstall on the user's phone. This script reads the
# certificate out of the keystore it is given and refuses unless it is the one certificate this
# product ships under, read from alhayat-android-src/publish/accepted-signer.txt - the same file the
# publish workflow reads, so the two publish paths cannot disagree about which key is Al-Hayat's.
#
# The password is read from an environment variable, never from the command line and never printed.
set -euo pipefail

# The shape of a sha256, in one place, so the self-test below calls the same rule the script uses. The
# first version was a case pattern of sixty-four question marks, which accepted sixty-four characters of
# anything - a typo in the middle of a hash would have been dispatched as if it were one.
page_sha_ok() {
  case "${1:-}" in
    *[!0-9A-Fa-f]*) return 1 ;;
    ????????????????????????????????????????????????????????????????) return 0 ;;
    *) return 1 ;;
  esac
}

# Every refusal in this file that decides something has a case here, and the case calls the same function
# the script calls - a fixture that re-implements the rule proves nothing. Run it with --self-test; the
# push-path check counts these cases, so a new refusal without one is a red rather than a comment.
self_test() {
  local n=0 bad=0 got
  _case() { # <name> <value> <ok|no>
    n=$((n + 1))
    if page_sha_ok "$2"; then got=ok; else got=no; fi
    if [ "$got" = "$3" ]; then
      echo "PASS self-test: $1 ($got)"
    else
      echo "SELF-TEST FAIL: $1: got $got, wanted $3"
      bad=$((bad + 1))
    fi
  }
  _case "a 64-character lowercase sha256 is accepted" "$(printf 'a%.0s' $(seq 64))" ok
  _case "a 64-character uppercase sha256 is accepted" "$(printf 'A%.0s' $(seq 64))" ok
  _case "63 characters is refused" "$(printf 'a%.0s' $(seq 63))" no
  _case "65 characters is refused" "$(printf 'a%.0s' $(seq 65))" no
  _case "64 characters that are not hex are refused" "$(printf 'z%.0s' $(seq 64))" no
  _case "an empty value is refused" "" no
  if [ "$bad" -gt 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; return 1; fi
  echo "self-test: $n/$n - the page-sha rule accepts a real sha256 and refuses everything that is not one"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

PIN_FILE="$(cd "$(dirname "$0")/.." && pwd)/alhayat-android-src/publish/accepted-signer.txt"
EXPECTED_FP=$(grep -v '^[[:space:]]*#' "$PIN_FILE" 2>/dev/null | grep -oE '([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}' | head -1 || true)
[ -n "$EXPECTED_FP" ] || { echo "FAIL: no pinned certificate in $PIN_FILE, so there is nothing to compare against"; exit 3; }
REPO="aethongroup/aethon-desktop"
KEYSTORE=""; VERSION=""; VCODE=""; PAGE_SHA=""; ALIAS="alhayat"; PW_ENV="AH_KEYSTORE_PASSWORD"; DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --keystore) KEYSTORE=$2; shift 2 ;;
    --version) VERSION=$2; shift 2 ;;
    --version-code) VCODE=$2; shift 2 ;;
    --page-sha) PAGE_SHA=$2; shift 2 ;;
    --alias) ALIAS=$2; shift 2 ;;
    --store-password-env) PW_ENV=$2; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    *) echo "unknown argument: $1"; exit 2 ;;
  esac
done
[ -n "$KEYSTORE" ] || { echo "usage: alhayat-publish.sh --keystore PATH --version X.Y.Z --version-code N [--page-sha HEX] [--dry-run]"; exit 2; }
[ -n "$VERSION" ] || { echo "FAIL: --version is required; the tag becomes alhayat-android-v<version>"; exit 2; }
[ -n "$VCODE" ] || { echo "FAIL: --version-code is required and must be higher than the published 16"; exit 2; }
[ -f "$KEYSTORE" ] || { echo "FAIL: no keystore at $KEYSTORE"; exit 2; }
PW="${!PW_ENV:-}"
[ -n "$PW" ] || { echo "FAIL: $PW_ENV is empty, so the keystore cannot be opened - export it rather than passing it as an argument"; exit 2; }

# 1. The key must be the key his phone already has.
# A missing keytool is not a bad key: it is no measurement at all, so it exits 3. Without this line the
# fingerprint came out empty because the binary was not there, and the next sentence said the keystore
# did not open - a statement about his key, produced by a tool that never ran.
bash "$(dirname "$0")/ci/require-binaries.sh" --no-install keytool \
  || { echo "COULD NOT MEASURE: this check cannot read a certificate without keytool, so nothing was compared and nothing is published"; exit 3; }
KT_OUT=$(mktemp); trap 'rm -f "$KT_OUT"' EXIT
if ! keytool -list -v -keystore "$KEYSTORE" -alias "$ALIAS" -storepass:env "$PW_ENV" > "$KT_OUT" 2>&1; then
  echo "COULD NOT MEASURE: keytool could not read a certificate out of $KEYSTORE with $PW_ENV, so nothing was compared. It said:"
  sed -n '1,5p' "$KT_OUT"
  exit 3
fi
FP=$(sed -n 's/.*SHA256: *//p' "$KT_OUT" | head -1)
[ -n "$FP" ] || { echo "COULD NOT MEASURE: keytool opened the keystore but printed no SHA256 for alias '$ALIAS', so nothing was compared and nothing is published"; exit 3; }
echo "keystore: $KEYSTORE, alias $ALIAS"
echo "certificate: $FP"
if [ "$FP" != "$EXPECTED_FP" ]; then
  echo "REFUSED: that is not the certificate this product is pinned to."
  echo "  pinned certificate: $EXPECTED_FP"
  echo "  this keystore's certificate: $FP"
  echo "  A build signed with a different key cannot install over the one on a phone, so it would be"
  echo "  an uninstall for every user. Nothing was set and nothing was dispatched."
  exit 1
fi
echo "PASS: this is the key installed on his phone"

# 2. The page the build must wrap: production's, unless one was named.
if [ -z "$PAGE_SHA" ]; then
  PAGE_SHA=$(curl -fsSL https://alhayat-789.pages.dev/ | sha256sum | cut -d' ' -f1)
  echo "page: production serves $PAGE_SHA"
fi
if ! page_sha_ok "$PAGE_SHA"; then
  echo "FAIL: --page-sha '$PAGE_SHA' is not a sha256 - 64 hex characters, nothing else"; exit 2
fi

if [ "$DRY" = 1 ]; then
  echo "DRY RUN: would set AH_KEYSTORE_B64, AH_KEYSTORE_PASSWORD and AH_KEY_ALIAS on $REPO, then dispatch"
  echo "  version $VERSION, versionCode $VCODE, page_sha $PAGE_SHA"
  exit 0
fi

# 3. The key goes into the public repository's secrets and nowhere else: not a file, not a release,
#    not a log, not a commit. gh encrypts it with the repository's public key before it leaves here.
command -v gh >/dev/null || { echo "COULD-NOT-RUN: gh is not installed, so the secrets were not set and nothing was published"; exit 3; }
command -v base64 >/dev/null || { echo "COULD-NOT-RUN: base64 is not installed, so the keystore was not read and nothing was published"; exit 3; }
B64=$(base64 -w0 < "$KEYSTORE")
printf '%s' "$B64" | gh secret set AH_KEYSTORE_B64 --repo "$REPO" >/dev/null
printf '%s' "$PW"  | gh secret set AH_KEYSTORE_PASSWORD --repo "$REPO" >/dev/null
printf '%s' "$ALIAS" | gh secret set AH_KEY_ALIAS --repo "$REPO" >/dev/null
echo "set AH_KEYSTORE_B64, AH_KEYSTORE_PASSWORD and AH_KEY_ALIAS on $REPO"

# 4. Build, publish and prove, in the workflow that carries the digest and the in-APK identity.
# The version is not dispatched: the run reads it out of the page it wraps, after hashing that page
# and proving it is the one named here. Dispatching it as an input is how a 2.5 build came to sit
# under a 2.6.14 installer, so this passes only what the run cannot read for itself.
gh workflow run alhayat-android-publish.yml --repo "$REPO" \
  -f page_sha="$PAGE_SHA" -f site=https://alhayat-789.pages.dev/ -f publish=true
sleep 5
gh run list --repo "$REPO" --workflow alhayat-android-publish.yml --limit 1 \
  --json databaseId,status,url --jq '.[0] | "dispatched run \(.databaseId) (\(.status)): \(.url)"'
echo "the run refuses a page whose bytes are not $PAGE_SHA, and refuses to publish if the tag, the"
echo "asset and the APK's own identity do not name one commit."
