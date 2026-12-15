#!/bin/bash
# Generate an Al-Hayat signing key and store it as a repository secret, without the key or its
# password ever being printed, logged or sent through a message.
#
#   tools/new-signing-key.sh <owner/repo> [environment] [--replace]
#
# Why a script and not a pasted base64 blob: a private key that travels through a chat channel or a
# ticket is a key that has been copied an unknown number of times. This generates it on the machine
# that can write the secret, writes it straight into GitHub, and prints only what is safe to print -
# the repository, the environment, and the certificate fingerprint a phone can be checked against.
#
# It refuses to replace an existing key unless --replace is given, because rotating a signing key
# leaves every installed copy unable to update over it.
set -euo pipefail
repo="${1:?usage: tools/new-signing-key.sh <owner/repo> [environment] [--replace]}"
envname="${2:-}"
replace=0
for a in "$@"; do [ "$a" = "--replace" ] && replace=1; done
[ "$envname" = "--replace" ] && envname=""

command -v gh >/dev/null || { echo "COULD-NOT-RUN (no key written): gh is not installed, so nothing can be written"; exit 3; }
gh auth status >/dev/null 2>&1 || { echo "COULD-NOT-RUN (no key written): gh is not authenticated here, so nothing can be written"; exit 3; }
command -v keytool >/dev/null || { echo "COULD-NOT-RUN (no key written): keytool is not installed"; exit 3; }

have=$(gh secret list --repo "$repo" ${envname:+--env "$envname"} 2>/dev/null | awk '{print $1}' | grep -x 'AH_KEYSTORE_B64' || true)
if [ -n "$have" ] && [ "$replace" -ne 1 ]; then
  echo "REFUSING: $repo${envname:+ (environment $envname)} already has AH_KEYSTORE_B64."
  echo "  A new key cannot update over the old one on a phone that already has the app."
  echo "  Pass --replace only if no install depends on the current key."
  exit 1
fi

umask 077
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pw=$(python3 -c 'import secrets,string; a=string.ascii_letters+string.digits; print("".join(secrets.choice(a) for _ in range(40)))')
alias_name=alhayat
keytool -genkeypair -keystore "$tmp/ah.keystore" -storetype PKCS12 \
  -storepass "$pw" -keypass "$pw" -alias "$alias_name" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Al-Hayat, O=DATUM, C=EG" >/dev/null 2>&1 \
  || { echo "NO KEY: keytool refused to generate the key"; exit 1; }

fp=$(keytool -list -v -keystore "$tmp/ah.keystore" -storepass "$pw" -alias "$alias_name" \
     | sed -n 's/^[[:space:]]*SHA256: //p' | head -1)
[ -n "$fp" ] || { echo "NO KEY: the generated keystore has no readable certificate fingerprint"; exit 1; }

b64=$(base64 < "$tmp/ah.keystore" | tr -d '\n')
[ -n "$b64" ] || { echo "NO KEY: the keystore did not encode"; exit 1; }

printf '%s' "$b64" | gh secret set AH_KEYSTORE_B64 --repo "$repo" ${envname:+--env "$envname"}
printf '%s' "$pw"  | gh secret set AH_KEYSTORE_PASSWORD --repo "$repo" ${envname:+--env "$envname"}
printf '%s' "$alias_name" | gh secret set AH_KEY_ALIAS --repo "$repo" ${envname:+--env "$envname"}

for n in AH_KEYSTORE_B64 AH_KEYSTORE_PASSWORD AH_KEY_ALIAS; do
  gh secret list --repo "$repo" ${envname:+--env "$envname"} | awk '{print $1}' | grep -qx "$n" \
    || { echo "FAIL: $n was not stored"; exit 1; }
done
echo "== stored in $repo${envname:+ environment $envname}: AH_KEYSTORE_B64, AH_KEYSTORE_PASSWORD, AH_KEY_ALIAS (alias $alias_name)"
echo "== certificate SHA-256: $fp"
echo "== record that fingerprint. It is what a built APK must match, and the only part of this run safe to write down."
