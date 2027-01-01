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
    # A RELEASE THAT CANNOT BE READ IS NOT A REFUSAL, and until 2026-12-25 the gate said it was: the branch
    # printed "FAIL:" and exited 1, so every caller reported a blind instrument as a failed publish.
    # RELUNREADABLE makes the stub answer the way an expired token does, which is the shape this case is for.
    if [ -n "${RELUNREADABLE:-}" ]; then echo "gh: HTTP 401: Bad credentials (https://api.github.com)" >&2; exit 1; fi
    # --json databaseId | --json isDraft
    case "$*" in
      *databaseId*) printf '4242\n'; exit 0 ;;
      *isDraft*)
        if [ -s "${EDITS:-/dev/null}" ]; then printf 'false\n'; exit 0; fi
        python3 -c 'import json,sys;print(str(json.load(open(sys.argv[1]))["draft"]).lower())' "${RELJSON:?}" ; exit 0 ;;
    esac
    exit 0 ;;
  "api "*)
    # The promote path goes through gh api, not gh release edit: promote-release.sh looks the release up by
    # id, PATCHes it, and reads isDraft back. The stub answered every api call with the fixture's release
    # JSON, so the read-back saw draft=true and every publish case failed with "the edit returned and ...".
    # That is why 12 of the 19 cases were red while this file was not run by any workflow.
    shift
    args="$*"
    case "$args" in
      *"-X PATCH"*)
        printf '%s\n' "$args" >> "${EDITS:?}"
        printf '{"draft":false}\n'; exit 0 ;;
    esac
    # THE LIST IS MATCHED BEFORE THE DRAFT READ, because the list call carries --jq with isDraft: .draft
    # in it and the draft matcher below caught it first, answering "true" where a list of releases was asked
    # for. Order of matching is part of a stub's contract.
    case "$args" in
      *"releases?per_page"*)
        # A STUB THAT IGNORES --jq IS NOT ANSWERING THE CALL. Two readers ask this list: resolve-release.sh
        # selects .tag_name and reads the id out of a formatted string, and the version-forward guard selects
        # .tagName. The stub printed one fixed object whatever the expression was, so on 2026-12-25 fourteen of
        # these twenty-four cases ended at "COULD-NOT-MEASURE: <tag> could not be found ... the release list
        # answered <array> - not one id, so it is not a URL path". Real gh applies the expression, so this stub
        # now does too: the row is the release under test (id 4242, draft), the tag is read out of the
        # expression the caller wrote, and the answer is the array after jq.
        if [ -n "${RELEASELIST:-}" ]; then
          ROWS=$(python3 -c 'import json,sys
rows = json.load(open(sys.argv[1]))
print(json.dumps(rows if isinstance(rows, list) else [rows]))' "$RELEASELIST")
        else
          ROWS=$(python3 - "$*" <<'PYROWS'
import json, re, sys
args = " ".join(sys.argv[1:])
m = re.search(r'tag_name\s*==\s*"([^"]+)"', args) or re.search(r'tagName\s*==\s*"([^"]+)"', args)
tag = m.group(1) if m else "__selftest__"
print(json.dumps([{"id": 4242, "tag_name": tag, "tagName": tag, "draft": True,
                   "published_at": "2026-01-01T00:00:00Z", "assets": []}]))
PYROWS
)
        fi
        EXPR=""
        prev=""
        for a in "$@"; do [ "$prev" = "--jq" ] && EXPR="$a"; prev="$a"; done
        if [ -n "$EXPR" ]; then printf '%s' "$ROWS" | jq -c "$EXPR"; else printf '%s\n' "$ROWS"; fi
        exit 0 ;;
    esac
    case "$args" in
      *"--jq"*".draft"*)
        if [ -s "${EDITS:-/dev/null}" ]; then printf 'false\n'; else
          python3 -c 'import json,sys;print(str(json.load(open(sys.argv[1]))["draft"]).lower())' "${RELJSON:?}"; fi
        exit 0 ;;
    esac
    cat "${RELJSON:?}"; exit 0 ;;
  "release edit")
    printf '%s\n' "$*" >> "${EDITS:?}"; exit 0 ;;
  "release list")
    # The version-forward guard, added inside publish-platforms.sh on 2026-12-18, reads the product's newest
    # public release before it will publish anything. The stub did not answer that call, so every case below
    # exited 2 with "stub gh: unhandled" - the guard was in the file and its fixture could not see it. The
    # fixtures declare no public release of their own family, which is the honest default (nothing older than
    # the tag under test), and a case that needs a newer release sets RELEASELIST to a JSON array.
    if [ -n "${RELEASELIST:-}" ]; then cat "$RELEASELIST"; else printf '[]\n'; fi; exit 0 ;;
esac
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
chmod +x "$st/bin/gh"
export PATH="$st/bin:$PATH"

# THE FEED READ IS STUBBED, AND THAT IS THE POINT OF THESE CASES. Until 2027-01-01 the feed block ran the real
# node tool against the live host, so every case paid a network wait and no case could say which platform was
# asked for. Measured 2027-01-01 in run 53167130396: a desktop family was asked for /version/<product>/desktop,
# a route that answers 404 for every product, after the release had already published. These cases hold the row
# to the platforms the release carries and to nothing else.
REAL_NODE=$(command -v node) || { echo "SELF-TEST: no node on PATH, so the feed cases cannot run"; exit 3; }
cat > "$st/bin/node" <<'NODESTUB'
#!/usr/bin/env bash
set -u
# ONLY THE FEED TOOL IS STUBBED. Everything else on node - the version guard among them - is the real thing,
# because a stub that answers for every node call makes the cases agree about the wrong program.
case "${1:-}" in
  *feed-carries-cut.mjs) ;;
  *) exec "@REAL_NODE@" "$@" ;;
esac
plat=""
prev=""
for a in "$@"; do [ "$prev" = "--platform" ] && plat="$a"; prev="$a"; done
printf '%s\n' "$plat" >> "$NODECALLS"
case "${FEED_STUB_MODE:-ok}" in
  ok)   echo "OK: the feed carries it - read 1 time(s) from stub"; exit 0 ;;
  late) echo "FAIL: the feed does not carry it after 120s"; exit 1 ;;
  old)  echo "stamp read 1: url=https://stub/version/x/$plat status=200 version=0.0.1"; echo "FAIL: the route carries 0.0.1, not $plat"; exit 1 ;;
esac
NODESTUB
sed -i "s|@REAL_NODE@|$REAL_NODE|" "$st/bin/node"
chmod +x "$st/bin/node"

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
  export NODECALLS="$d/nodecalls"; : > "$NODECALLS"
  out=$(RELJSON="$rel" EDITS="$d/edits" NODECALLS="$NODECALLS" bash "$gate" "$@" 2>&1) && rc=0 || rc=$?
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
# THE BLIND READ, PROVED. A token that cannot read the release is a could-not-run, not a failed publish.
export RELUNREADABLE=1
run release-unreadable "$st/r-missing.json" 3 "COULD-NOT-RUN: no release tagged" ferry-v0.1.15
unset RELUNREADABLE
[ -z "$(edits_of ferry-missing-mac)" ] && echo "PASS self-test: ferry-missing-mac published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-missing-mac: it published a release it said was incomplete"; }
# ...and it names the platform, not just "something is missing"
out=$(RELJSON="$st/r-missing.json" EDITS="$st/e2" bash "$gate" ferry-v0.1.15 2>&1 || true)
printf '%s' "$out" | grep -q 'missing: mac' && echo "PASS self-test: it names mac as the missing platform" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL: the missing platform was not named"; printf '%s\n' "$out" | sed 's/^/    /'; }

# 2. the same release, with its own block saying mac is missing: REFUSED, and this case used to assert the
# opposite. Until 2026-12-19 a set that read incomplete could publish because "its own block says so" - the
# reasoning being that a page honest about a gap was acceptable. It was not honest, it was wrong: on
# eon-android-v1.12.31 that branch published a page saying "android: MISSING (apk.sha256 not on the release)"
# about a release carrying EON-Android-1.12.31.apk and its checksum. A page that says a package is missing is
# not permission to publish it; it is the reason to find out why. So the block no longer opens the door.
mkrel "$st/r-stated.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY.apk,FERRY.apk.sha256' "$BLOCK_MAC_MISSING"
run ferry-missing-but-stated "$st/r-stated.json" 1 "its own block says so. Nothing was published" ferry-v0.1.15
[ -z "$(edits_of ferry-missing-but-stated)" ] && echo "PASS self-test: ferry-missing-but-stated published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-missing-but-stated: it published a release whose own block said a platform was missing"; }
# ...and the refusal names the file it looked for and the files it saw, so a naming mismatch and a real gap are
# told apart by reading the line instead of by guessing
out=$(RELJSON="$st/r-stated.json" EDITS="$st/e2b" bash "$gate" ferry-v0.1.15 2>&1 || true)
if printf '%s' "$out" | grep -q 'the suffixes declared for mac: mac=dmg,-mac.sha256' \
   && printf '%s' "$out" | grep -q 'the files the release carries:'; then
  echo "PASS self-test: the refusal names what it looked for and what it saw"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: the refusal did not name the suffixes and the files"; printf '%s\n' "$out" | sed 's/^/    /'
fi

# 2c. THE SAME RELEASE, WITH THE DISPATCHER DECLARING mac MISSING: it publishes. This pair is the whole rule -
# the case above refuses the release and this one publishes it, and the only difference between them is the
# flag. --allow-missing comes from a dispatch input, so it is a person saying "I know there is no mac build
# for this cut", not a page saying "something is missing", which is what 2026-12-19 removed.
run ferry-missing-declared "$st/r-stated.json" 0 "PUBLISHING WITH mac DECLARED MISSING" ferry-v0.1.15 --allow-missing mac
grep -qE -- '(-F draft=false)' <<< "$(edits_of ferry-missing-declared)" && echo "PASS self-test: ferry-missing-declared published the release" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-missing-declared: it said it would publish and did not"; }
# ...and a declaration that names a platform the assets do not lack is refused, in both directions: narrower
# than the gap, and about a gap that is not there at all.
run ferry-declared-wrong-platform "$st/r-stated.json" 1 "does not match the gap" ferry-v0.1.15 --allow-missing linux
[ -z "$(edits_of ferry-declared-wrong-platform)" ] && echo "PASS self-test: a declaration that does not match the gap published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-declared-wrong-platform: it published on a declaration that did not match"; }
# ...and the declaration does not replace the block: a page that carries no platform set still waits, because
# the release has to SAY what it does not carry, not only have someone who knows.
run ferry-declared-no-block "$st/r-missing.json" 3 "carries no platform set at all" ferry-v0.1.15 --allow-missing mac

# 2b. one requirement, two accepted spellings: the eon-android lane writes EON-Android-<v>.sha256 while the
# shared list looks for .apk.sha256, and before the declaration accepted both, a release carrying the file read
# as absent and the page said "android: MISSING" about a package that was right there.
mkrel "$st/r-eonandroid.json" true 'EON-Android-1.12.31.apk,EON-Android-1.12.31.sha256' ''
run eon-android-sha-spelling "$st/r-eonandroid.json" 0 "every platform in that set is on the release" eon-android-v1.12.31
grep -qE -- '(-F draft=false)' <<< "$(edits_of eon-android-sha-spelling)" && echo "PASS self-test: eon-android-sha-spelling published the release" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL eon-android-sha-spelling: it exited 0 without publishing"; }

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

# 4b. the same declaration on a release that is COMPLETE: refused, because the note would tell those users
# there is no build for them when there is one. The declaration is about a gap, and a gap that is not there
# makes it a wrong page rather than a harmless extra.
mkrel "$st/r-full2.json" true 'FERRY-x64.exe,FERRY-windows.sha256,latest.yml,FERRY-x86_64.AppImage,FERRY-amd64.deb,FERRY-linux.sha256,FERRY-x64.dmg,FERRY-arm64.dmg,FERRY-mac.sha256,FERRY.apk,FERRY.apk.sha256' ''
run ferry-declared-nothing-missing "$st/r-full2.json" 1 "every platform in the family's set is on the release" ferry-v0.1.15 --allow-missing mac
[ -z "$(edits_of ferry-declared-nothing-missing)" ] && echo "PASS self-test: a declaration about a gap that is not there published nothing" \
  || { bad=$((bad+1)); echo "SELF-TEST FAIL ferry-declared-nothing-missing: it published a note telling mac users there is no build"; }

# 5. an android-only family: its own line says android alone, so an apk is complete
mkrel "$st/r-android.json" true 'Almahdy-Android-1.0.25-release.apk,Almahdy-Android-1.0.25-release.apk.sha256' ''
run almahdy-android "$st/r-android.json" 0 "published almahdy-android-v1.0.25" almahdy-android-v1.0.25

# 5b. the two CORTEX android families, declared 2026-12-17. An apk and its digest are complete for them; an apk
# without its digest is not, and the refusal names the digest. These exist because the lane that builds them
# published with no gate at all until then, and a declaration nobody exercises is a declaration that can be wrong
# without anything saying so.
mkrel "$st/r-cortex.json" true 'CORTEX-Android-5.87.6.apk,CORTEX-Android-5.87.6.apk.sha256' ''
run cortex-android "$st/r-cortex.json" 0 "published cortex-android-v5.87.6" cortex-android-v5.87.6
run cortex-full-android "$st/r-cortex.json" 0 "published cortex-full-android-v5.87.6" cortex-full-android-v5.87.6
mkrel "$st/r-cortex-nodigest.json" true 'CORTEX-Android-5.87.6.apk' ''
run cortex-android-nodigest "$st/r-cortex-nodigest.json" 3 "apk.sha256" cortex-android-v5.87.6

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
# --latest is translated by api-flags.sh into the API's own spelling, so the edit carries
# "-F make_latest=true" and never the literal "--latest": forwarding the flag itself is what failed a
# publish on 2026-12-19. This asserts the translation reached the publish, which is the thing that matters.
if edits_of latest-flag | grep -qE -- '(-F make_latest=true|--draft=false --latest)'; then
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

# 13. a family whose platform is web: a zip and a tarball are a complete release of it, and a missing tarball is
#     not. A vocabulary that cannot say "this release is a zip and a tarball and nothing else" cannot gate a web
#     family at all, so the platform name is data and this proves the data path works.
mkrel "$st/r-web.json" true 'forge-web-v9.zip,forge-web-v9.tar.gz' ''
run web-complete "$st/r-web.json" 0 "published forge-web-v9" forge-web-v9
mkrel "$st/r-web-half.json" true 'forge-web-v9.zip' ''
run web-half "$st/r-web-half.json" 3 "missing: web" forge-web-v9

# 14. a family whose own suffix map is the only one that describes it. forge-mac writes ONE FORGE-macOS.sha256 for
#     every dmg, so the shared -mac.sha256 matches nothing: the same release must publish under its own map and be
#     refused under the shared one, which is the difference between a declared family and a family that only looks
#     declared.
mkrel "$st/r-forgemac.json" true 'FORGE-macOS-arm64.dmg,FORGE-macOS-x64.dmg,FORGE-macOS.sha256' ''
run forgemac-own-map "$st/r-forgemac.json" 0 "published forge-mac-v1.0.18" forge-mac-v1.0.18
mkrel "$st/r-forgemac-shared.json" true 'FORGE-macOS-arm64.dmg,FORGE-macOS-x64.dmg,FORGE-macOS-mac.sha256' ''
run forgemac-shared-suffix "$st/r-forgemac-shared.json" 3 "missing: mac" forge-mac-v1.0.18


# 15. THE FEED ROW IS READ PER PLATFORM THE RELEASE CARRIES. A desktop family publishes windows, linux and mac;
#     the feed has no route called "desktop", and asking for one is how a published release got reported as a
#     draft on 2027-01-01. These three cases assert what was asked for, not only what was printed.
mkrel "$st/r-roomdesk.json" true 'Alhayat-x64.exe,Alhayat-windows.sha256,latest.yml,Alhayat-x86_64.AppImage,Alhayat-amd64.deb,Alhayat-linux.sha256,Alhayat-x64.dmg,Alhayat-arm64.dmg,Alhayat-mac.sha256' ''
FEED_STUB_MODE=ok run feed-row-per-platform "$st/r-roomdesk.json" 0 "published alhayat-room-desktop-v9.9.9" alhayat-room-desktop-v9.9.9
if [ "$(sort -u "$st/feed-row-per-platform/nodecalls" | tr '\n' ' ')" = "linux mac windows " ]; then
  echo "PASS self-test: the feed row was read for linux, mac and windows"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: the feed row was read for '$(sort -u "$st/feed-row-per-platform/nodecalls" | tr '\n' ' ')' - expected linux mac windows, and never 'desktop'"
fi
# and it still fails when a route names another build: the assertion worth having is the one that can go red.
FEED_STUB_MODE=old run feed-row-names-older "$st/r-roomdesk.json" 1 "was expected to name 9.9.9" alhayat-room-desktop-v9.9.9
if grep -qx "linux" "$st/feed-row-names-older/nodecalls"; then
  echo "PASS self-test: a route naming another build stops the run, and the refusal names the platform it read"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: the older-version case never read a platform"
fi
# a late row is a warning and not a failure: the asset is live and the row is a record that follows it.
FEED_STUB_MODE=late run feed-row-late "$st/r-roomdesk.json" 0 "did not carry" alhayat-room-desktop-v9.9.9

if [ "$bad" -eq 0 ]; then
  echo "SELF-TEST PASS: $n cases - a release missing a platform publishes when the dispatch declared exactly that platform missing and is refused without the declaration, refused on a declaration that does not match the gap, refused on a declaration about a gap that is not there, and still waits when its page carries no platform set; the two CORTEX android families publish on an apk and its digest and are refused without the digest; a release missing a platform its family builds for does not publish and names the platform; the same release is refused when its own block says a platform is missing, and the refusal names the suffix it looked for beside the files the release carries; a family that accepts two spellings of its checksum publishes on either; a stale block is refused and prints what the page says beside what the assets say; a complete release publishes; an android-only family publishes on its apk; an undeclared family is refused rather than guessed; --verify-only writes nothing; an already-public release is left alone; and an asset with the right name and no bytes keeps the release a draft, naming the file, while the same file with bytes publishes; --latest reaches the publish only when it is asked for; a web family publishes on a zip and a tarball; and a family whose own suffix map is the only one that describes it publishes under that map and is refused under the shared one"
  exit 0
fi
echo "SELF-TEST FAILED: $bad of $n cases did not behave"
exit 1
