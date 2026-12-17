#!/usr/bin/env bash
# The publish gate's own verdicts, reached against a stub gh. Nothing is read from a repository and nothing
# is written, so this runs anywhere, including on a machine with no token.
#
# What it proves, because a gate that only ever refuses is indistinguishable from a gate that cannot allow
# anything: a release missing a platform its family builds for does not go public and names the platform; the
# same release does go public when its own block says what is missing; a complete release goes public; an
# android-only family publishes with an apk alone; a family with no declaration is refused rather than
# guessed; and --verify-only writes nothing.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
gate="$here/../release/publish-platforms.sh"
st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
trap 'rm -rf "$st"' EXIT
mkdir -p "$st/bin"

cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
case "${1:-} ${2:-}" in
  "release view")
    shift 2
    # --json databaseId | --json isDraft
    case "$*" in
      *databaseId*) printf '4242\n'; exit 0 ;;
      *isDraft*)
        if [ -s "${EDITS:-/dev/null}" ]; then printf 'false\n'; exit 0; fi
        python3 -c 'import json,sys;print(str(json.load(open(sys.argv[1]))["draft"]).lower())' "${RELJSON:?}" ; exit 0 ;;
    esac
    exit 0 ;;
  "api "*) cat "${RELJSON:?}"; exit 0 ;;
  "release edit")
    printf '%s\n' "$*" >> "${EDITS:?}"; exit 0 ;;
esac
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
chmod +x "$st/bin/gh"
export PATH="$st/bin:$PATH"

mkrel() { # <file> <draft true|false> <comma assets> <body> [comma assets attached with 0 bytes]
  # Every asset carries a size, because the gate now asks for bytes and not only for a name: a fixture that
  # gave every asset no size would make all eight cases agree for the wrong reason.
  python3 - "$@" <<'PY'
import json, sys
f, draft, assets, body = sys.argv[1], sys.argv[2] == 'true', sys.argv[3], sys.argv[4]
empty = set((sys.argv[5] if len(sys.argv) > 5 else '').split(','))
json.dump({'id': 4242, 'draft': draft, 'tag_name': 'x',
           'assets': [{'name': a, 'size': 0 if a in empty else 4096} for a in assets.split(',') if a],
           'body': body}, open(f, 'w'))
PY
}
BLOCK_MAC_MISSING='<!-- platform-set:start -->
Platforms on this release, read from its own assets:

- windows: a.exe
- linux: a.AppImage
- **mac: MISSING** (dmg, -mac.sha256 not on the release)
- android: a.apk

This release is incomplete: mac. It cannot be published as it stands.
<!-- platform-set:end -->'
BLOCK_MAC_STALE='<!-- platform-set:start -->
- windows: a.exe
- **linux: MISSING** (AppImage not on the release)
- **mac: MISSING** (dmg not on the release)
- android: a.apk
<!-- platform-set:end -->'

bad=0; n=0
run() { # <name> <rel.json> <expect rc> <expect text> [extra args...]
  local name=$1 rel=$2 want_rc=$3 want=$4; shift 4
  local d="$st/$name"; mkdir -p "$d"; : > "$d/edits"
  local out rc
  out=$(RELJSON="$rel" EDITS="$d/edits" bash "$gate" "$@" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want_rc" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
  elif ! printf '%s' "$out" | grep -qF "$want"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
  else
    echo "PASS self-test: $name -> exit $rc, and it said why"
  fi
}
edits_of() { cat "$st/$1/edits" 2>/dev/null; }

# 1. the FERRY shape: a draft carrying windows, linux and android but no mac, and no platform set on the page
mkrel "$st/r-missing.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY.apk,FERRY.apk.sha256' ''
run ferry-missing-mac "$st/r-missing.json" 3 "is missing mac" ferry-v0.1.15
[ -z "$(edits_of ferry-missing-mac)" ] && echo "PASS self-test: ferry-missing-mac published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-missing-mac: it published a release it said was incomplete"; }
# ...and it names the platform, not just "something is missing"
out=$(RELJSON="$st/r-missing.json" EDITS="$st/e2" bash "$gate" ferry-v0.1.15 2>&1 || true)
printf '%s' "$out" | grep -q 'missing: mac' && echo "PASS self-test: it names mac as the missing platform" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL: the missing platform was not named"; printf '%s\n' "$out" | sed 's/^/    /'; }

# 2. the same release, with its own block saying mac is missing: allowed, because the page tells the truth
mkrel "$st/r-stated.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY.apk,FERRY.apk.sha256' "$BLOCK_MAC_MISSING"
run ferry-missing-but-stated "$st/r-stated.json" 0 "Publishing with that stated" ferry-v0.1.15
grep -q -- '--draft=false' <<< "$(edits_of ferry-missing-but-stated)" && echo "PASS self-test: ferry-missing-but-stated published the release" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-missing-but-stated: it exited 0 without publishing"; }

# 3. a block that is stale - it says linux and mac are missing, but linux is on the release: refused
mkrel "$st/r-stale.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY.apk,FERRY.apk.sha256' "$BLOCK_MAC_STALE"
run ferry-stale-block "$st/r-stale.json" 3 "platform set is stale" ferry-v0.1.15
# the refusal has to show both views side by side: what the page says and what the assets say
out=$(RELJSON="$st/r-stale.json" EDITS="$st/e3" bash "$gate" ferry-v0.1.15 2>&1 || true)
if printf '%s' "$out" | grep -q "the platform set on the release says missing: linux mac" \
   && printf '%s' "$out" | grep -q "the release's own assets say missing:          mac"; then
  echo "PASS self-test: the stale refusal prints both views side by side"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: the stale refusal did not print both views"; printf '%s\n' "$out" | sed 's/^/    /'
fi

# 4. a complete release publishes
mkrel "$st/r-full.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY-x64.dmg,FERRY-arm64.dmg,FERRY-mac.sha256,FERRY.apk,FERRY.apk.sha256' ''
run ferry-complete "$st/r-full.json" 0 "published ferry-v0.1.15" ferry-v0.1.15

# 5. an android-only family: its own line says android alone, so an apk is complete
mkrel "$st/r-android.json" true 'Almahdy-Android-1.0.25-release.apk,Almahdy-Android-1.0.25-release.apk.sha256' ''
run almahdy-android "$st/r-android.json" 0 "published almahdy-android-v1.0.25" almahdy-android-v1.0.25

# 6. a family nobody declared is refused, not guessed, and nothing is published
mkrel "$st/r-undeclared.json" true 'a.apk,a.apk.sha256' ''
run undeclared-family "$st/r-undeclared.json" 1 "no release platform set is declared" nope-v1.0.0
[ -z "$(edits_of undeclared-family)" ] && echo "PASS self-test: undeclared-family published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL undeclared-family: it published a release whose platforms it does not know"; }

# 7. --verify-only measures and writes nothing
run verify-only "$st/r-full.json" 0 "nothing was written" ferry-v0.1.15 --verify-only
[ -z "$(edits_of verify-only)" ] && echo "PASS self-test: verify-only wrote nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL verify-only: it published under --verify-only"; }

# 8. an already-public release is left alone
mkrel "$st/r-public.json" false 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY-x64.dmg,FERRY-arm64.dmg,FERRY-mac.sha256,FERRY.apk,FERRY.apk.sha256' ''
run already-public "$st/r-public.json" 0 "already public" ferry-v0.1.15
[ -z "$(edits_of already-public)" ] && echo "PASS self-test: already-public was not edited again" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL already-public: it edited a release that was already public"; }

# 9. a name with no bytes is not a platform. The mac dmgs are on the release and one of them is empty:
#    the release stays a draft and the empty file is named, because a page that offers it cannot be completed.
mkrel "$st/r-empty.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY-x64.dmg,FERRY-arm64.dmg,FERRY-mac.sha256,FERRY.apk,FERRY.apk.sha256' '' 'FERRY-x64.dmg,FERRY-arm64.dmg'
run ferry-empty-dmg "$st/r-empty.json" 3 "attached with 0 bytes: FERRY-x64.dmg" ferry-v0.1.15
[ -z "$(edits_of ferry-empty-dmg)" ] && echo "PASS self-test: ferry-empty-dmg published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-empty-dmg: it published a release carrying an empty asset"; }

# 10. the same release with bytes in that file publishes, so the size test refuses the shape and not the case
mkrel "$st/r-sized.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY-x64.dmg,FERRY-arm64.dmg,FERRY-mac.sha256,FERRY.apk,FERRY.apk.sha256' '' ''
run ferry-dmg-has-bytes "$st/r-sized.json" 0 "published ferry-v0.1.15" ferry-v0.1.15

# 11. --latest reaches the edit, because a caller that asks for the latest pointer is asking for one publish,
#     not a second one it has to make itself. And it is not on by default: a flag that is always on is a flag
#     nobody can tell apart from the gate's own opinion.
run latest-flag "$st/r-full.json" 0 "published ferry-v0.1.15" ferry-v0.1.15 --latest
if edits_of latest-flag | grep -q -- "--draft=false --latest"; then
  echo "PASS self-test: --latest reaches the publish"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: --latest did not reach the publish"; edits_of latest-flag | sed 's/^/    /'
fi
run no-latest-flag "$st/r-full.json" 0 "published ferry-v0.1.15" ferry-v0.1.15
if edits_of no-latest-flag | grep -q -- "--latest"; then
  bad=$((bad+1)); echo "SELF-TEST FAIL: --latest appeared without being asked for"; edits_of no-latest-flag | sed 's/^/    /'
else
  echo "PASS self-test: --latest is not on unless asked"
fi

if [ "$bad" -eq 0 ]; then
  echo "SELF-TEST PASS: $n cases - a release missing a platform its family builds for does not publish and names the platform; the same release publishes when its own block says so; a stale block is refused and prints what the page says beside what the assets say; a complete release publishes; an android-only family publishes on its apk; an undeclared family is refused rather than guessed; --verify-only writes nothing; an already-public release is left alone; and an asset with the right name and no bytes keeps the release a draft, naming the file, while the same file with bytes publishes; and --latest reaches the publish only when it is asked for"
  exit 0
fi
echo "SELF-TEST FAILED: $bad of $n cases did not behave"
exit 1
