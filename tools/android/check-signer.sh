#!/usr/bin/env bash
# Does this APK carry the one certificate Al-Hayat is allowed to ship under?
#
# Android refuses to replace an installed app with one signed by a different key, so a package
# signed by the wrong key does not "fail to build" - it builds, publishes, downloads, and then
# dies on the person's phone at the install step. The only place to stop that is before publish.
#
# usage: check-signer.sh APK [--pin FILE]
# prints the measured fingerprint on the last line.
# exit: 0 the signer is the pinned certificate / 1 a different signer / 3 could not measure
set -u

APK=""; PIN=""
while [ $# -gt 0 ]; do
  case "$1" in
    --pin) PIN="$2"; shift 2;;
    -*) echo "check-signer: unknown option $1" >&2; exit 3;;
    *) APK="$1"; shift;;
  esac
done

if [ -z "$APK" ]; then echo "check-signer: no APK given" >&2; exit 3; fi
if [ ! -f "$APK" ]; then echo "check-signer: no such file: $APK" >&2; exit 3; fi

if [ -z "$PIN" ]; then
  HERE=$(cd "$(dirname "$0")" && pwd)
  PIN="$HERE/../../alhayat-android-src/publish/accepted-signer.txt"
fi
if [ ! -f "$PIN" ]; then
  echo "check-signer: the pin file is missing ($PIN), so there is nothing to compare against" >&2
  exit 3
fi

WANT=$(grep -v '^[[:space:]]*#' "$PIN" | grep -oE '([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}' | head -1)
if [ -z "$WANT" ]; then
  echo "check-signer: the pin file holds no SHA-256 fingerprint" >&2
  exit 3
fi

# apksigner is the authority when it is on the machine: it verifies the whole signature scheme,
# not just the certificate embedded in it.
GOT=""
AAPT_SIGNER=$(ls "${ANDROID_HOME:-/nonexistent}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)
if [ -z "$AAPT_SIGNER" ]; then AAPT_SIGNER=$(command -v apksigner 2>/dev/null || true); fi
if [ -n "$AAPT_SIGNER" ] && [ -x "$AAPT_SIGNER" ]; then
  GOT=$("$AAPT_SIGNER" verify --print-certs "$APK" 2>/dev/null \
        | sed -n 's/^Signer #1 certificate SHA-256 digest: *//p' | head -1)
fi

# The v1 signature carries the same certificate, so it answers the question when apksigner is absent.
if [ -z "$GOT" ]; then
  TMP=$(mktemp -d)
  unzip -o -q -j "$APK" 'META-INF/*.RSA' 'META-INF/*.EC' 'META-INF/*.DSA' -d "$TMP" 2>/dev/null
  for c in "$TMP"/*.RSA "$TMP"/*.EC "$TMP"/*.DSA; do
    [ -f "$c" ] || continue
    openssl pkcs7 -inform DER -in "$c" -print_certs -out "$TMP/cert.pem" 2>/dev/null || continue
    GOT=$(openssl x509 -in "$TMP/cert.pem" -noout -fingerprint -sha256 2>/dev/null \
          | sed 's/^.*=//' | tr -d '\r')
    [ -n "$GOT" ] && break
  done
  rm -rf "$TMP"
fi

if [ -z "$GOT" ]; then
  echo "check-signer: could not read a certificate out of $APK" >&2
  exit 3
fi

if [ "$(printf '%s' "$GOT" | tr 'a-f' 'A-F')" != "$(printf '%s' "$WANT" | tr 'a-f' 'A-F')" ]; then
  echo "check-signer: REFUSED. $APK is signed by $GOT" >&2
  echo "check-signer: the pinned certificate is $WANT" >&2
  echo "check-signer: a package signed by another key installs nowhere that already has this app" >&2
  exit 1
fi

echo "check-signer: $APK is signed by the pinned certificate"
printf '%s\n' "$GOT"
