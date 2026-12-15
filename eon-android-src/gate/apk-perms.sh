#!/usr/bin/env bash
# The APK's own manifest, against the permissions EON is allowed to declare.
#

# The gate exit codes come from one file, so this gate cannot invent its own number: 1 is a measured
# failure, 3 is could-not-run. 2 is the argument-error convention and stays for a bad input.
. "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../tools/gate" 2>/dev/null && pwd)/verdict.sh" \
  || { echo "FAIL: the gate exit-code convention (tools/gate/codes.json) could not be read, so this gate does not know what to exit with"; exit 1; }
# This exists because two copies of the same app were allowed to exist: the source of record dropped
# camera, microphone and location on 8 Dec (f29532a, "two permissions, not six"), and the tree the APK
# actually builds from never received it, so 1.12.8 shipped asking for all six. A rule that lives in one
# tree and a build that reads another is not a rule. This check reads the built file, not the source.
#
# Three library merges are expected and are not ours to remove: Capacitor's local-notifications plugin
# adds RECEIVE_BOOT_COMPLETED and WAKE_LOCK, and the AndroidX/WebView stack adds DUMP. They are listed
# explicitly, so anything ELSE that appears fails the build - which is how camera comes back.
#
# Exit: 0 the manifest is exactly what EON may declare, 1 it is not, 2 nothing could be read.
set -u
  # defaulted-input-ok: the empty value is refused three lines below with its own exit 2, so there is no plausible default here
APK=${1:-${APK:-}}
AAPT=${AAPT:-}
# A set-but-blank EXPECTED has to reach the guard below, so this is a default, not a fallback.
  # defaulted-input-ok: a set-but-blank EXPECTED is refused by the guard above this line, which is the point of the default form
# The expected and merged lists are not kept here any more. They are read from gate/permissions.json, the
  # same file the manifest's permission block is generated from, so a permission cannot be declared in one
  # place and expected in another. That pair drifted twice on 15 December: aa9f8423 added
  # REQUEST_INSTALL_PACKAGES to the manifest and this list never heard of it, so every build that day failed
  # on a permission the app genuinely uses; and POST_NOTIFICATIONS sat in this list as if EON declared it,
  # when the notifications plugin merges it in. One file, two readers.
  # defaulted-input-ok: an unreadable file is refused a few lines below, so there is no plausible default here
  SPEC=${SPEC:-$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)/permissions.json}
  if [ ! -f "$SPEC" ]; then echo "FAIL: no permissions.json beside this gate ($SPEC), so the expected list cannot be read"; exit 2; fi
  # The file is the source; the manifest must agree with it before an APK is compared against it. This is the
  # same check CI runs as its own step, repeated here so the gate cannot be called in a way that skips it.
  if command -v node >/dev/null 2>&1; then
    node "$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)/permissions-agree.mjs" --check \
      || { echo "FAIL: the permission file and the manifest disagree, so the expected list describes neither"; exit 1; }
  else
    echo "NOT A PASS: node is not available, so the file and the manifest could not be compared"; exit 3
  fi
  # defaulted-input-ok: the read is guarded by the file test above; a blank result is refused by the guard below
  EXPECTED=${EXPECTED-$(python3 - "$SPEC" <<'PY'
import json, sys
spec = json.load(open(sys.argv[1], encoding='utf-8'))
print(' '.join(e['permission'] for e in spec.get('declared', [])))
PY
)}
  # defaulted-input-ok: same, and a blank merged list fails closed - the merges it removes then read as extras
  MERGED=${MERGED-$(python3 - "$SPEC" <<'PY'
import json, sys
spec = json.load(open(sys.argv[1], encoding='utf-8'))
print(' '.join(e['permission'] for e in spec.get('merged', [])))
PY
)}

# A comparison with nothing expected is not a comparison. Without this, a caller that blanks EXPECTED
# gets a green on any APK at all - the same vacuous pass as an empty dump, one level up.
if [ -z "$(printf '%s' "$EXPECTED" | tr -d ' ')" ]; then
  echo "FAIL: no expected permissions were given, so nothing was compared"
  exit 2
fi

if [ -z "$APK" ] || [ ! -f "$APK" ]; then
  echo "FAIL: no APK to read (got '$APK') - nothing was compared"
  exit 2
fi

if [ -z "$AAPT" ]; then
  for d in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" /usr/local/lib/android/sdk; do
    [ -n "$d" ] || continue
    AAPT=$(ls -1 "$d"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
    [ -n "$AAPT" ] && break
    AAPT=$(ls -1 "$d"/build-tools/*/aapt 2>/dev/null | sort -V | tail -1)
    [ -n "$AAPT" ] && break
  done
fi
if [ -z "$AAPT" ] || [ ! -x "$AAPT" ]; then
  echo "NOT A PASS: no aapt/aapt2 found, so the manifest was not read - nothing was compared"
  exit 3
fi

RAW=$("$AAPT" dump permissions "$APK" 2>/dev/null || true)
ACTUAL=$(printf '%s\n' "$RAW" | sed -n "s/.*uses-permission: *name='\([^']*\)'.*/\1/p" | sort -u)
# aapt2 prints the same line shape; a bare "uses-permission: android.permission.X" is accepted too.
if [ -z "$ACTUAL" ]; then
  ACTUAL=$(printf '%s\n' "$RAW" | sed -n 's/.*uses-permission: *\(android\.permission\.[A-Z_]*\).*/\1/p' | sort -u)
fi
if [ -z "$ACTUAL" ]; then
  printf '%s\n' "$RAW" | head -5
  gate_could_not_run "the permission dump was empty, so nothing was compared - that is not a pass"
fi

ALLOWED=$(printf '%s\n%s\n' $EXPECTED $MERGED | sed '/^$/d' | sort -u)
# A permission in the app's own package namespace cannot be granted to anything else, so it is never a
# dialog and never a capability: AndroidX Core generates com.aethon.eon.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
# for its own registerReceiver bookkeeping. Allowed as a class, by the package name, not one by one.
# Set-but-blank is not the default: blank turns the namespace filter into "drop everything", which
# would let a real foreign permission through as if it were ours. Required, and it says so.
  # defaulted-input-ok: a set-but-blank namespace is refused by the guard two lines above this one
PRIVATE_NS=${PRIVATE_NS-com.aethon.eon.}
if [ -z "$PRIVATE_NS" ]; then
  echo "FAIL: PRIVATE_NS was given but is empty, so the namespace filter would drop every permission - nothing was compared"
  exit 2
fi
EXTRA=$(comm -23 <(printf '%s\n' "$ACTUAL") <(printf '%s\n' "$ALLOWED") | grep -v "^${PRIVATE_NS}" || true)
MISSING=$(comm -13 <(printf '%s\n' "$ACTUAL") <(printf '%s\n' "$ALLOWED"))
# DUMP and the two notification-plugin permissions are merges: missing ones are not the app's fault,
# so only a missing permission EON itself declares is a failure.
MISSING_OWN=$(comm -13 <(printf '%s\n' "$ACTUAL") <(printf '%s\n' "$(printf '%s\n' $EXPECTED | sort -u)"))

echo "--- the manifest's permissions, as read from $(basename "$APK"):"
printf '%s\n' "$ACTUAL" | sed 's/^/    /'
echo "--- allowed: $(printf '%s' "$EXPECTED" | tr ' ' ',') (plus merges: $(printf '%s' "$MERGED" | tr ' ' ','))"

if [ -n "$EXTRA" ]; then
  echo "FAIL: the APK declares permissions EON does not use:"
  printf '%s\n' "$EXTRA" | sed 's/^/    + /'
  echo "      A permission that has no feature behind it is a dialog the person cannot act on."
  exit 1
fi
if [ -n "$MISSING_OWN" ]; then
  echo "FAIL: the APK is missing a permission EON needs:"
  printf '%s\n' "$MISSING_OWN" | sed 's/^/    - /'
  exit 1
fi
[ -n "$MISSING" ] && echo "NOTE: merged library permissions not present in this build: $(printf '%s' "$MISSING" | tr '\n' ' ')"
echo "PASS: the APK declares exactly the permissions EON may declare ($(printf '%s\n' "$ACTUAL" | wc -l) in total, $(printf '%s\n' $EXPECTED | wc -w) of them ours)"
exit 0
