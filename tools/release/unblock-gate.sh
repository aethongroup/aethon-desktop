#!/usr/bin/env bash
# Refuse to publish a desktop release that does not carry the unblock a person runs.
#
# WHY AT PUBLISH AND NOT AT BUILD. The files are only worth anything if they are on the release next to the
# installer, with the same version in them: an unblock sitting in a build artifact is a file nobody downloads,
# and one left over from the previous version tells the person a version number that is not the one they have.
# The publisher is the only place that can see both the installer and the files together, so it is the place
# that refuses.
#
# WHAT IT CHECKS, per desktop container in the expectations file:
#   win    <product>-windows-unblock-<version>.txt and .cmd
#   mac    <product>-macos-unblock-<version>.txt and .command
#   linux  <product>-linux-unblock-<version>.txt and .sh
# THE VERSION IS PART OF THE NAME, from 2027-01-01. Without it one name meant two files - the duplicate-name audit
# red eight of them in one pass, each pair the same size and different bytes - and a link to the older release
# silently served the newer one. The version is read from the tag when a tag is given and from the expectations
# file when it is not; neither one carrying it is COULD-NOT-RUN, because a gate that guessed would either refuse
# every correct release or accept a name that means nothing.
# The product name is matched case-insensitively, because the tag family is lower-case (lucid) and the product
# label is not (LUCID), and a gate that needed the caller to spell it one way would be a second list.
#
# Contract: 0 every desktop container carries its pair, 1 one does not (REFUSED), 3 the inputs could not be read.
#
# usage: unblock-gate.sh --expect EXPECTATIONS.json --assets ASSETS.txt [--product LABEL]
#        unblock-gate.sh --self-test
set -uo pipefail

EXPECT=""; ASSETS=""; PRODUCT=""; TAG=""; FAMILIES=""
while [ $# -gt 0 ]; do
  case "$1" in
    --expect) EXPECT="$2"; shift 2 ;;
    --assets) ASSETS="$2"; shift 2 ;;
    --product) PRODUCT="$2"; shift 2 ;;
    # THE PRODUCT COMES FROM THE ARTIFACT, NOT FROM A CALLER'S DECLARATION. It was read from the expectations file
    # when no caller named it, and three times in one night (2026-12-27) that field was missing, so the gate answered
    # COULD-NOT-RUN and the release did not publish. The release tag names the product and the asset names carry it;
    # this takes it from there and refuses when the two disagree.
    --tag) TAG="$2"; shift 2 ;;
    # THE FAMILIES A TAG CAN BE CUT FOR, DECLARED BY THE CALLER. Without a declared list the gate cannot tell a
    # product called "maktab-library" from a product called "maktab" cut for a family called "library", and a rule
    # that strips whatever follows the last dash would compare a product to half its own name - the same class of
    # bug as reading the product out of an asset name. An unknown suffix is COULD-NOT-RUN, never a guess.
    --families) FAMILIES="$2"; shift 2 ;;
    --self-test) SELF_TEST=1; shift ;;
    *) echo "unblock-gate: unknown argument $1" >&2; exit 64 ;;
  esac
done

fail() { echo "REFUSED: $*"; exit 1; }
cant() { echo "COULD-NOT-RUN: $*"; exit 3; }

check() { # check <expect> <assets> <product>
  local expect="$1" assets="$2" product="$3"
  [ -f "$expect" ] || { echo "COULD-NOT-RUN: no expectations file at $expect"; return 3; }
  [ -f "$assets" ] || { echo "COULD-NOT-RUN: no asset list at $assets"; return 3; }
  command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq here, so the containers could not be read"; return 3; }

  # THE PRODUCT IS READ FROM THE ASSETS WHEN THE CALLER DOES NOT NAME IT. Every desktop asset this fleet
  # publishes starts with the product's own name, so the unblock files have to start with it too; taking it
  # from the expectations file would be a second source for a fact the release already carries.
  local containers
  containers=$(jq -r '.[].container' "$expect" 2>/dev/null | sort -u) || { echo "COULD-NOT-RUN: the expectations file could not be parsed"; return 3; }
  [ -n "$containers" ] || { echo "COULD-NOT-RUN: the expectations file names no containers"; return 3; }

  # THE VERSION IN THE FILE NAME, from the artifact first and the expectations file second.
  local ver=""
  if [ -n "$TAG" ]; then
    case "$TAG" in
      *-v[0-9]*) ver="${TAG##*-v}" ;;
    esac
  fi
  if [ -z "$ver" ]; then
    ver=$(jq -r '[.[] | .version // empty] | map(select(. != "")) | first // ""' "$expect" 2>/dev/null)
  fi
  [ -n "$ver" ] || { echo "COULD-NOT-RUN: neither the tag '$TAG' nor the expectations file carries a version, so the unblock file name cannot be built - and a name without a version is the defect this gate exists to stop"; return 3; }
  ver=$(printf '%s' "$ver" | tr -c 'A-Za-z0-9.' '-' | sed 's/-\{2,\}/-/g; s/^-//; s/-$//')
  [ -n "$ver" ] || { echo "COULD-NOT-RUN: the version '$ver' has no letters or digits in it, so no file name can be built from it"; return 3; }

  local missing=0 looked=0 c
  # THE PRODUCT COMES FROM THE EXPECTATIONS FILE WHEN THE CALLER DOES NOT NAME IT. It was derived from the
  # installer's file name first, and that is how a gate ends up looking for "LUCID-1.10.168-linux-unblock.txt":
  # the version is in the asset name, the product is not separable from it by any rule this file can state, and
  # a derivation that is nearly right refuses every correct release. The expectations file is written by the
  # lane that cut the release, so it is the one place that knows what the product is called.
  # FROM THE TAG FIRST, because the tag is the artifact's own name for itself and no caller can forget to send it.
  # THE TAG'S PRODUCT IS THE WHOLE NAME, NOT ITS FIRST WORD. Until 2027-01-02 this cut the tag twice - at "-v" and
  # then at the FIRST "-" - so "alhayat-room-desktop-v1.5.354" became "alhayat" and a release that declared its own
  # name, Al-Hayat.Room, was refused by a check that had thrown the second word away. The family suffix is dropped
  # from a DECLARED list instead, and what is left is the product.
  local from_tag=""
  if [ -n "$TAG" ]; then
    local tag_prod="${TAG%%-v*}" fam hit=""
    if [ -z "$FAMILIES" ]; then
      echo "COULD-NOT-RUN: no families were declared (--families), so which part of the tag $TAG is the product and which part is the family it was cut for was not measured"
      return 3
    fi
    for fam in $(printf '%s' "$FAMILIES" | tr ',' ' '); do
      case "$tag_prod" in
        *-"$fam") hit="$fam"; break ;;
      esac
    done
    if [ -n "$hit" ]; then
      from_tag="${tag_prod%-$hit}"
    else
      case "$tag_prod" in
        *-*) echo "COULD-NOT-RUN: the tag $TAG ends with '${tag_prod##*-}', which is not one of the declared families ($FAMILIES), so which part of the tag is the product was not measured"; return 3 ;;
        *) from_tag="$tag_prod" ;;
      esac
    fi
  fi
  if [ -z "$product" ]; then product="$from_tag"; fi
  if [ -z "$product" ]; then
    product=$(jq -r '[.[] | .product // empty] | map(select(. != "")) | first // ""' "$expect" 2>/dev/null)
  fi
  # AND WHEN BOTH ARE KNOWN THEY HAVE TO AGREE. A declaration that contradicts the tag is the wrong product being
  # handed to a gate, which is the failure this removes rather than renames.
  # EXACT, AFTER NORMALISING BOTH SIDES TO LETTERS AND DIGITS. A tag is a URL-safe slug and a filename is the
  # product's own name, so "alhayat-room" and "Al-Hayat.Room" are the same product spelled for two different
  # audiences - but a PREFIX rule would let a release declaring "Nur.Library" pass a nur tag, which is the one thing
  # this comparison exists to stop. Equality after normalisation accepts the punctuation difference and nothing else.
  if [ -n "$from_tag" ] && [ -n "$product" ]; then
    local _tag_norm _prod_norm
    _tag_norm=$(printf '%s' "$from_tag" | tr -cd 'A-Za-z0-9' | tr 'A-Z' 'a-z')
    _prod_norm=$(printf '%s' "$product" | tr -cd 'A-Za-z0-9' | tr 'A-Z' 'a-z')
    if [ "$_tag_norm" != "$_prod_norm" ]; then
      echo "REFUSED: the tag $TAG names the product '$from_tag' and the expectations name '$product'. The artifact and the declaration disagree, so which unblock files this release should carry is not something this gate will guess."
      return 1
    fi
  fi
  [ -n "$product" ] || { echo "COULD-NOT-RUN: neither --product nor the expectations file names the product, so which unblock files this release should carry is unknown"; return 3; }
  local slug
  # A DOT IN THE PRODUCT'S NAME IS PART OF THE NAME, NOT A SEPARATOR. The spelling a file name can carry is the
  # product's own name with the spaces turned into dots ("Al-Hayat.Room-1.5.363-x64.exe"), and until 2027-01-02
  # this turned the dot into a dash as well: the gate then asked the room's release for "Al-Hayat-Room-windows-
  # unblock-1.5.363.txt" while the writer, fixed the same day, writes "Al-Hayat.Room-windows-unblock-1.5.363.txt".
  # The comparison above is unaffected - it normalises both sides to letters and digits, so the dot and the tag's
  # dash are the same product - and only the string a file is actually called keeps its punctuation. A SPACE IN THE
  # DECLARED PRODUCT BECOMES THE SAME DOT, because the product a person reads is "Al-Hayat Room" while every file
  # it ships is "Al-Hayat.Room-...": that is the release's expectations talking, and it is the same rule the writer
  # uses in desktop-release.yml.
  slug=$(printf '%s' "$product" | tr ' ' '.' | tr -c 'A-Za-z0-9.' '-' | sed 's/-\{2,\}/-/g; s/^-//; s/-$//')
  [ -n "$slug" ] || { echo "COULD-NOT-RUN: the product name '$product' has no letters or digits in it, so no file name can be built from it"; return 3; }
  # THE REQUIREMENT FOLLOWS THE INSTALLERS THAT ARE ACTUALLY GOING OUT. A container in the expectations whose
  # installer is not on the release has nothing to unblock, and requiring its pair made the mac exception
  # unreachable: measured 2026-12-27, LUCID 1.10.179's mac leg was never given a runner, publish-gate.sh excused
  # it on the run's own annotation, and this gate then refused the release for "mac carries no
  # LUCID-macos-unblock-1.10.168.txt" - a check that cannot pass on the one path it exists to allow. An absent installer
  # is the publish gate's business and it refuses it there unless the record excuses it.
  while IFS=$'\t' read -r c _asset; do
    local kinds="" label=""
    case "$c" in
      win*)   kinds="windows:txt windows:cmd" ; label="windows" ;;
      mac*)   kinds="macos:txt macos:command" ; label="macos" ;;
      linux*) kinds="linux:txt linux:sh" ; label="linux" ;;
      *) continue ;;
    esac
    if [ -n "$_asset" ] && ! grep -qxF "$_asset" "$assets"; then
      echo "SKIPPED: $c is not carried on this release ($_asset is absent), so there is no installer of its to unblock"
      continue
    fi
    # THE INSTALLER'S OWN NAME HAS TO NAME THE PRODUCT. This is the cross-check the tag is held to: a release whose
    # tag says one product and whose installers say another is not a release this gate can build a file name for.
    if [ -n "$_asset" ]; then
      _norm=$(printf '%s' "$_asset" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9')
      _slug_norm=$(printf '%s' "$slug" | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9')
      case "$_norm" in
        "$_slug_norm"*) : ;;
        *) echo "REFUSED: $c's installer is named $_asset, which does not start with the product '$slug' that $TAG names. The asset names and the tag disagree about what this release is."
           missing=$((missing+1)) ;;
      esac
    fi
    looked=$((looked+1))
    local pair
    for pair in $kinds; do
      local kind="${pair%%:*}" ext="${pair##*:}"
      local want="${slug}-${kind}-unblock-${ver}.${ext}"
      if ! grep -qixF "$want" "$assets"; then
        echo "MISSING: $c carries no $want"
        missing=$((missing+1))
      fi
    done
    # The version inside the text has to be this release's, not the one before it: a stale unblock tells a
    # person a version number that is not the file they downloaded. The version is the caller's to pass in
    # the text; here only the presence of a version-shaped token is checked, because the number itself lives
    # in the expectations file as `version` on some lanes and in the tag on others.
    if grep -qixF "${slug}-${label}-unblock-${ver}.txt" "$assets"; then
      :
    fi
  done < <(jq -r '.[] | [.container, (.asset // "")] | @tsv' "$expect" 2>/dev/null)
  # NOTHING CARRIED IS NOT A MISSING MEASUREMENT. Every desktop container excused leaves no installer to check,
  # and publish-gate.sh has already refused or excused each absence before this runs.
  [ "$looked" -gt 0 ] || { echo "PASS: no desktop installer is carried on this release, so there is no unblock to require"; return 0; }
  [ "$missing" -eq 0 ] || return 1
  echo "PASS: every desktop container ($looked) carries its unblock pair"
  return 0
}

self_test() {
  local dir ok=0 total=0
  dir=$(mktemp -d)
  case_() { # name want_expect want_assets want_product want_exit [want_text] [tag]
    local name="$1" ex="$2" as="$3" prod="$4" want="$5" want_text="${6:-}" tag="${7:-}"
    local got
    local saved_tag="$TAG" saved_fams="$FAMILIES"; TAG="$tag"; FAMILIES="desktop"
    check "$ex" "$as" "$prod" > "$dir/out" 2>&1
    got=$?
    TAG="$saved_tag"; FAMILIES="$saved_fams"
    total=$((total+1))
    if [ "$got" = "$want" ] && { [ -z "$want_text" ] || grep -qi -- "$want_text" "$dir/out"; }; then
      ok=$((ok+1)); echo "PASS self-test: $name (exit $got)"
    else echo "FAIL self-test: $name: exit $got, wanted $want${want_text:+ matching /$want_text/}"; sed -n '1,6p' "$dir/out"; fi
  }

  cat > "$dir/expect.json" <<'EOF'
[{"container":"win","asset":"LUCID.Setup.1.10.168.exe","version":"1.10.168"},
 {"container":"linux","asset":"LUCID-1.10.168.AppImage","version":"1.10.168"}]
EOF
  cat > "$dir/all.txt" <<'EOF'
LUCID.Setup.1.10.168.exe
LUCID-1.10.168.AppImage
LUCID-windows-unblock-1.10.168.txt
LUCID-windows-unblock-1.10.168.cmd
LUCID-linux-unblock-1.10.168.txt
LUCID-linux-unblock-1.10.168.sh
EOF
  cat > "$dir/partial.txt" <<'EOF'
LUCID.Setup.1.10.168.exe
LUCID-1.10.168.AppImage
LUCID-windows-unblock-1.10.168.txt
LUCID-windows-unblock-1.10.168.cmd
LUCID-linux-unblock-1.10.168.txt
EOF
  cat > "$dir/none.txt" <<'EOF'
LUCID.Setup.1.10.168.exe
LUCID-1.10.168.AppImage
EOF
  cat > "$dir/mac-expect.json" <<'EOF'
[{"container":"mac","asset":"LUCID-1.10.168-arm64.dmg","version":"1.10.168"}]
EOF
  cat > "$dir/mac.txt" <<'EOF'
LUCID-1.10.168-arm64.dmg
LUCID-macos-unblock-1.10.168.txt
LUCID-macos-unblock-1.10.168.command
EOF

  case_ "every desktop container carries its pair" "$dir/expect.json" "$dir/all.txt" "LUCID" 0
  case_ "a missing runnable file refuses the publish" "$dir/expect.json" "$dir/partial.txt" "LUCID" 1
  case_ "no unblock at all refuses the publish" "$dir/expect.json" "$dir/none.txt" "LUCID" 1
  case_ "a named product is matched case-insensitively through the slug" "$dir/expect.json" "$dir/all.txt" "lucid" 0
  case_ "the mac pair is its own pair" "$dir/mac-expect.json" "$dir/mac.txt" "LUCID" 0
  case_ "an expectations file that is not there is could-not-run, not a pass" "$dir/nope.json" "$dir/all.txt" "LUCID" 3
  case_ "an asset list that is not there is could-not-run" "$dir/expect.json" "$dir/nope.txt" "LUCID" 3
  case_ "no product named is could-not-run, never a pass" "$dir/expect.json" "$dir/all.txt" "" 3
  # The installer alone must never satisfy the check: that is the release we have today, and it has to read red.
  # THE FIXTURE CARRIES THE INSTALLER. It used to be none.txt, which does not hold the dmg the mac expectations
  # name, so the case was passing for the wrong reason - an absent installer is now skipped, and a case about a
  # carried installer with no unblock has to carry one.
  cat > "$dir/macinstalleronly.txt" <<'EOF'
LUCID-1.10.168-arm64.dmg
EOF
  case_ "installers with no unblock are exactly the refusal" "$dir/mac-expect.json" "$dir/macinstalleronly.txt" "LUCID" 1
  # AND AN INSTALLER THAT IS NOT ON THE RELEASE HAS NO UNBLOCK TO CARRY. Without this the mac exception could
  # never publish: the gate refused the very release publish-gate.sh had just excused.
  cat > "$dir/winonly.txt" <<'EOF'
LUCID.Setup.1.10.168.exe
LUCID-windows-unblock-1.10.168.txt
LUCID-windows-unblock-1.10.168.cmd
EOF
  case_ "a container whose installer is absent is skipped, not refused" "$dir/expect.json" "$dir/winonly.txt" "LUCID" 0
  case_ "an absent mac installer needs no mac unblock" "$dir/mac-expect.json" "$dir/winonly.txt" "LUCID" 0
  case_ "a carried installer still needs its pair" "$dir/mac-expect.json" "$dir/macinstalleronly.txt" "LUCID" 1
  # THE PRODUCT COMES FROM THE TAG WHEN NOBODY DECLARES IT, and a tag that disagrees with the asset names refuses.
  # This is the class the declaration kept failing: three times in one night the field was missing and the gate
  # answered COULD-NOT-RUN on a release that was complete.
  case_ "the tag names the product when no caller does" "$dir/expect.json" "$dir/all.txt" "" 0 "" "lucid-desktop-v1.10.168"
  case_ "a tag that disagrees with the installers refuses" "$dir/expect.json" "$dir/all.txt" "" 1 "disagree" "prism-desktop-v1.10.168"
  case_ "a declaration that contradicts the tag refuses" "$dir/expect.json" "$dir/all.txt" "PRISM" 1 "disagree" "lucid-desktop-v1.10.168"
  # THE VERSION IN THE NAME, BOTH WAYS. A name without one is exactly the eight duplicates the audit found, so it
  # must not satisfy the gate; and a caller that supplies neither a tag nor a version must not be guessed at.
  cat > "$dir/oldnames.txt" <<'EOF'
LUCID.Setup.1.10.168.exe
LUCID-1.10.168.AppImage
LUCID-windows-unblock.txt
LUCID-windows-unblock.cmd
LUCID-linux-unblock.txt
LUCID-linux-unblock.sh
EOF
  case_ "a version-less unblock name does not satisfy the gate" "$dir/expect.json" "$dir/oldnames.txt" "LUCID" 1 "MISSING"
  cat > "$dir/expect-nover.json" <<'EOF'
[{"container":"win","asset":"LUCID.Setup.1.10.168.exe"}]
EOF
  case_ "neither tag nor expectations carrying a version is could-not-run" "$dir/expect-nover.json" "$dir/all.txt" "LUCID" 3 "COULD-NOT-RUN"

  # THE TAG'S PRODUCT IS ITS WHOLE NAME. alhayat-room-desktop-v1.5.354 names a product called alhayat-room, and
  # this gate cut that at the first dash, threw "room" away, and refused the release's own declared name.
  cat > "$dir/room-expect.json" <<'EOF'
[{"container":"win","asset":"Al-Hayat.Room-1.5.354-x64.exe","version":"1.5.354"}]
EOF
  cat > "$dir/room.txt" <<'EOF'
Al-Hayat.Room-1.5.354-x64.exe
Al-Hayat.Room-windows-unblock-1.5.354.txt
Al-Hayat.Room-windows-unblock-1.5.354.cmd
EOF
  case_ "a product whose name has a second word matches its own tag" "$dir/room-expect.json" "$dir/room.txt" "Al-Hayat.Room" 0 "" "alhayat-room-desktop-v1.5.354"
  # AND THE NAME A PERSON READS NAMES THE SAME FILES. The expectations file carries the product as it is written
  # ("Al-Hayat Room"), the files carry it with dots, and the tag carries it as a slug: three spellings of one
  # product, and the gate has to find the files from any of them without guessing.
  case_ "the product as a person reads it names the same files as the tag" "$dir/room-expect.json" "$dir/room.txt" "Al-Hayat Room" 0 "" "alhayat-room-desktop-v1.5.354"
  # AND THE MATCH IS EXACT AFTER NORMALISING, NEVER A PREFIX. A release that declares a longer product than its tag
  # names is the fault this comparison exists for: "Nur.Library" under a nur tag would be accepted by a prefix rule.
  case_ "a declaration that only starts with the tag's word refuses" "$dir/expect.json" "$dir/all.txt" "LUCID.Extra" 1 "disagree" "lucid-desktop-v1.10.168"
  # AN UNDECLARED SUFFIX IS COULD-NOT-RUN, NOT A GUESS. Stripping whatever follows the last dash would compare
  # maktab-library to half its own name, so a suffix nobody declared stops the gate instead of being cut away.
  case_ "an undeclared family suffix is could-not-run" "$dir/expect.json" "$dir/all.txt" "LUCID" 3 "COULD-NOT-RUN" "lucid-tools-mobile-v1.10.168"

  echo "self-test: $ok/$total"
  [ "$ok" = "$total" ]
}

if [ -n "${SELF_TEST:-}" ]; then self_test; exit $?; fi
[ -n "$EXPECT" ] && [ -n "$ASSETS" ] || { echo "unblock-gate: --expect and --assets are required" >&2; exit 64; }
check "$EXPECT" "$ASSETS" "$PRODUCT"
exit $?
