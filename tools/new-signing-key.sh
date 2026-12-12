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

# --- the rules this script carries, each with a case that must fail it -------------------------------
# Every refusal below is proved against a stubbed device: no key is generated, no repository is reached,
# and the script that runs is this one. A fixture that re-implemented the checks would prove the fixture.
self_test() {
  local bad=0 dir casebin out rc bash_bin
  bash_bin=$(command -v bash)
  dir=$(mktemp -d); trap 'rm -rf "$dir"' RETURN
  casebin="$dir/bin"; mkdir -p "$casebin" "$dir/bin2"   # bin2 holds keytool, so "keytool is absent" can be true

  # A gh that reports what it is told to: authenticated or not, and a secret list that records what was
  # set - except the one secret it is told to drop, which is the failure the last check exists for.
  cat > "$casebin/gh" <<'STUB'
#!/bin/bash
case "$1 $2" in
  "auth status") [ "${GH_AUTH_OK:-1}" = 1 ] && exit 0 || exit 1 ;;
  "secret list") cat "$GH_STATE" 2>/dev/null; exit 0 ;;
  "secret set")
    [ "$3" = "${GH_DROP:-none}" ] && exit 0
    grep -qx "$3" "$GH_STATE" 2>/dev/null || echo "$3" >> "$GH_STATE"; exit 0 ;;
esac
exit 1
STUB
  cat > "$dir/bin2/keytool" <<'STUB'
#!/bin/bash
all="$*"; ks=""
while [ $# -gt 0 ]; do [ "$1" = "-keystore" ] && { ks="$2"; shift 2; continue; }; shift; done
case "$all" in *"-list -v"*) echo "    SHA256: FA:3E:A5:0E:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC" ;; esac
[ -n "$ks" ] && [ ! -f "$ks" ] && printf 'not-a-real-keystore' > "$ks"
exit 0
STUB
  chmod +x "$casebin/gh" "$dir/bin2/keytool"

  run_case() { # <label> <want rc> <must say> <path> [env...]
    local label="$1" want="$2" must="$3" path="$4"; shift 4
    local st; st=$(mktemp -p "$dir" state.XXXXXX)
    out=$(env PATH="$path" GH_STATE="$st" "$@" "$bash_bin" "$0" aethongroup/scratch 2>&1) && rc=0 || rc=$?
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qF "$must"; then
      echo "  ok   $label (exit $rc)"
    elif [ "$rc" != "$want" ]; then
      echo "  not ok $label: exited $rc, wanted $want; said: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"
      bad=1
    else
      echo "  not ok $label: exited $rc as it should, but did not say '$must'; said: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"
      bad=1
    fi
  }

  # 1-3: a tool this needs is not here, so nothing was written and the run says it could not run.
  run_case "gh is not installed" 3 "COULD-NOT-RUN: gh is not installed" "$dir/none"
  run_case "gh is not authenticated" 3 "COULD-NOT-RUN: gh is not authenticated" "$casebin:/usr/bin:/bin" GH_AUTH_OK=0
  # keytool is looked for before any key work, and PATH here holds only the gh stub, so it is genuinely absent.
  run_case "keytool is not installed" 3 "COULD-NOT-RUN: keytool is not installed" "$casebin" GH_AUTH_OK=1
  local full="$dir/bin2:$casebin:/usr/bin:/bin"

  # 4: the key already exists and --replace was not given. Rotating a signing key breaks every installed copy.
  printf 'AH_KEYSTORE_B64\n' > "$dir/has-key"
  out=$(env PATH="$full" GH_STATE="$dir/has-key" "$bash_bin" "$0" aethongroup/scratch 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -qF "REFUSING: aethongroup/scratch already has AH_KEYSTORE_B64"; then
    echo "  ok   an existing key without --replace is refused (exit $rc)"
  else
    echo "  not ok an existing key without --replace: exit $rc"; bad=1
  fi

  # 5: a secret that was set is not there afterwards. This is the check that the three secrets landed, and
  # it is the one that protects the only invariant that matters: a build with a half-stored key cannot sign.
  run_case "a secret that was set is not stored" 1 "FAIL: AH_KEY_ALIAS was not stored" \
    "$full" GH_AUTH_OK=1 GH_DROP=AH_KEY_ALIAS

  [ "$bad" = 0 ] || { echo "new-signing-key self-test: a case did not behave (the lines above say which)"; return 1; }
  echo "new-signing-key self-test: a missing gh, an unauthenticated gh and a missing keytool each exit 3 saying COULD-NOT-RUN; an existing key is refused without --replace; and a secret that did not land is a FAIL naming it"
  return 0
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi

repo="${1:?usage: tools/new-signing-key.sh <owner/repo> [environment] [--replace]}"
envname="${2:-}"
replace=0
for a in "$@"; do [ "$a" = "--replace" ] && replace=1; done
[ "$envname" = "--replace" ] && envname=""

command -v gh >/dev/null || { echo "COULD-NOT-RUN: gh is not installed, so no key could be written"; exit 3; }
gh auth status >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not authenticated here, so no key could be written"; exit 3; }
command -v keytool >/dev/null || { echo "COULD-NOT-RUN: keytool is not installed, so no key could be written"; exit 3; }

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
