#!/usr/bin/env bash
# A platform that stops publishing is a finding within hours, not a discovery made by reading a release's
# asset list two days later.
#
# 10 December: LUCID's Windows builds had failed every run since 9 December 11:19 UTC, and because publish
# is the last step of the job that gates the build, nothing was uploaded. 1.10.5 through 1.10.10 carried
# dmg, AppImage and deb and no .exe, and nobody knew: the releases looked healthy, the site looked healthy,
# and the only way to see it was to read the assets of the newest release and notice which platform was
# missing. A platform that has ever shipped is expected to keep shipping, and when its siblings move and it
# does not, that is a fact about the fleet rather than about one product's build.
#
# This is deliberately NOT part of any product's build. A build cannot report its own absence.
#
# usage: platform-freshness.sh [--repo owner/name] [--hours 24] [--product lucid]
# exit: 0 every platform that has ever shipped is current / 1 a platform has fallen behind / 3 could not look
set -uo pipefail

REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
HOURS=24
ONLY=""

# RETIRED PRODUCT FAMILIES - A DECISION, NOT A GAP (retired 2026-12-20, main's ruling).
# A product family is retired when the product stopped shipping from that tag family, not when one of its
# platforms is late. omniverse-desktop-v* is the family CORTEX used before it became cortex-desktop-v*: the
# last release on it is omniverse-desktop-v5.6.0 (2026-12-01), its current line is cortex-desktop-v5.87.x,
# and every 5.x cut on the old family deliberately carries no macOS build - the v5.2.0 and v5.6.0 release
# notes both end "No macOS build", and their assets are Windows Setup plus Linux AppImage and deb. Its mac
# dmgs stop at v3.1.1 because nothing was ever asked to build one after that, which is a leg nobody ran and
# not a leg that failed. Keeping the row would demand a build for a family nobody ships from.
#
# A RETIRED FAMILY IS NAMED ON EVERY RUN, never dropped in silence: a row that disappears without a sentence
# is the same as a row that was never there, and the next person cannot tell a decision from an oversight.
# Retire a family here only with a date and a reason, and only when the product has moved to another family.
RETIRED="omniverse"

while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2;;
    --hours) HOURS="$2"; shift 2;;
    --product) ONLY="$2"; shift 2;;
    --selftest) SELFTEST=yes; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

hours_between() { # hours_between <older-iso> <newer-iso> -> whole hours, or nothing
  python3 - "$1" "$2" <<'PYX'
import sys, datetime
def p(s):
    return datetime.datetime.fromisoformat(s.replace('Z', '+00:00'))
try:
    print(int((p(sys.argv[2]) - p(sys.argv[1])).total_seconds() // 3600))
except Exception:
    print('')
PYX
}

judge() { # releases-json hours [only-product]
  local list="$1" hours="$2" only="${3:-}"
  if ! printf '%s' "$list" | bash "$(dirname "$0")/jqbody.sh" . >/dev/null 2>&1; then
    echo "COULD NOT LOOK: the release list did not come back as JSON, so nothing was compared"
    return 3
  fi
  # All the grouping in one jq program. The first version of this did it with several shell loops and a
  # platform went missing silently - the run said PASS while never looking at Windows at all.
  # One row per product and platform: <product> <platform> <its newest date> <its newest tag> <product's newest date> <product's newest tag>
  local table
  table=$(printf '%s' "$list" | jq -r '
    def plat: ascii_downcase as $n
      | if ($n | endswith(".exe")) then "windows"
        elif ($n | endswith(".dmg")) then "mac"
        elif (($n | endswith(".appimage")) or ($n | endswith(".deb"))) then "linux"
        elif ($n | endswith(".apk")) then "android"
        else "" end;
    [ .[] | select(.draft == false) | select(.tag_name | test("-(desktop|android|payload|web)-v"))
      | { product: (.tag_name | capture("^(?<p>[a-z]+)-(desktop|android|payload|web)-v").p),
          tag: .tag_name,
          date: (.published_at // .created_at),
          plats: ([.assets[].name | plat] | map(select(. != "")) | unique) } ]
    | group_by(.product)
    | .[] as $rel
    | ($rel | map(.date) | max) as $newest
    | ($rel | map(select(.date == $newest)) | .[0].tag) as $newesttag
    | ([$rel[].plats[]] | unique) as $platforms
    | $platforms[]
    | . as $pl
    | ([$rel[] | select(.plats | index($pl))] | sort_by(.date) | last) as $mine
    | "\($rel[0].product) \($pl) \($mine.date) \($mine.tag) \($newest) \($newesttag)"')
  if [ -z "$table" ]; then
    echo "COULD NOT LOOK: no published product release carried a platform, so nothing was compared"
    return 3
  fi
  local failed=0 seen=0 product platform mine_date mine_tag newest_date newest_tag gap
  local retired_seen=""
  while IFS=' ' read -r product platform mine_date mine_tag newest_date newest_tag; do
    [ -z "${product:-}" ] && continue
    if [ -n "$only" ] && [ "$product" != "$only" ]; then continue; fi
    case " $RETIRED " in
      *" $product "*)
        # Named once per product, and never counted as a pass or as a failure: a retired family is neither.
        case " $retired_seen " in
          *" $product "*) ;;
          *) retired_seen="$retired_seen $product"
             echo "  RETIRED $product: this tag family is retired, so its platforms are not expected to move (see RETIRED in tools/release/platform-freshness.sh)" ;;
        esac
        continue;;
    esac
    seen=$((seen+1))
    gap=$(hours_between "$mine_date" "$newest_date")
    if [ -z "$gap" ]; then
      echo "  COULD NOT MEASURE $product/$platform: one of the two dates could not be read ($mine_date, $newest_date)"
      failed=$((failed+1)); continue
    fi
    if [ "$gap" -gt "$hours" ]; then
      echo "  FAIL $product/$platform: newest is $mine_tag from $mine_date; the product's newest is $newest_tag from $newest_date - $gap hours behind, over the ${hours}h line"
      failed=$((failed+1))
    else
      echo "  PASS $product/$platform: $mine_tag at $mine_date, within ${gap}h of the product's newest ($newest_tag)"
    fi
  done <<< "$table"
  if [ "$seen" -eq 0 ]; then
    echo "COULD NOT LOOK: no platform was found in any published release, so nothing was compared"
    return 3
  fi
  if [ "$failed" -gt 0 ]; then
    echo "FAIL: $failed platform(s) are behind the rest of their product"
    return 1
  fi
  echo "PASS: every platform that has ever shipped is within ${hours}h of its product's newest release"
  return 0
}

if [ "${SELFTEST:-no}" = yes ]; then
  fails=0
  # The LUCID case: windows two days behind while mac moved today.
  L='[
    {"tag_name":"lucid-desktop-v1.10.10","draft":false,"published_at":"2026-12-10T12:00:00Z","assets":[{"name":"LUCID-1.10.10.dmg"}]},
    {"tag_name":"lucid-desktop-v1.9.97","draft":false,"published_at":"2026-12-08T09:00:00Z","assets":[{"name":"LUCID.Setup.1.9.97.exe"}]}
  ]'
  out=$(judge "$L" 24 ""); rc=$?
  [ "$rc" = 1 ] || { echo "selftest FAILED: a windows release two days behind was not refused (rc=$rc)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'FAIL lucid/windows' || { echo "selftest FAILED: the refusal does not name the platform (got: $out)"; fails=$((fails+1)); }
  # The control: a platform an hour behind is current and must pass.
  L2='[
    {"tag_name":"lucid-desktop-v1.10.10","draft":false,"published_at":"2026-12-10T12:00:00Z","assets":[{"name":"LUCID-1.10.10.dmg"}]},
    {"tag_name":"lucid-desktop-v1.10.9","draft":false,"published_at":"2026-12-10T11:00:00Z","assets":[{"name":"LUCID.Setup.1.10.9.exe"}]}
  ]'
  out=$(judge "$L2" 24 ""); rc=$?
  [ "$rc" = 0 ] || { echo "selftest FAILED: a platform an hour behind was refused (rc=$rc, $out)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'PASS lucid/windows' || { echo "selftest FAILED: the passing case does not name windows (got: $out)"; fails=$((fails+1)); }
  # A draft is not published, and a list with nothing published is could-not-look rather than a pass.
  L3='[{"tag_name":"lucid-desktop-v1.10.10","draft":true,"published_at":"2026-12-10T12:00:00Z","assets":[{"name":"LUCID.Setup.1.10.10.exe"}]}]'
  out=$(judge "$L3" 24 ""); rc=$?
  [ "$rc" = 3 ] || { echo "selftest FAILED: a draft-only list was not COULD NOT LOOK (rc=$rc)"; fails=$((fails+1)); }
  # Scope: a platform that never shipped must never be asked for. An android-only product has no mac,
  # linux or windows row, so it can never fail on one - if this ever goes red, the check has started
  # demanding builds for platforms a product has never had.
  L4='[
    {"tag_name":"nur-android-v1.0.5","draft":false,"published_at":"2026-12-10T09:00:00Z","assets":[{"name":"app-release.apk"}]},
    {"tag_name":"nur-android-v1.0.4","draft":false,"published_at":"2026-12-09T09:00:00Z","assets":[{"name":"app-release.apk"}]}
  ]'
  out=$(judge "$L4" 24 ""); rc=$?
  [ "$rc" = 0 ] || { echo "selftest FAILED: an android-only product was refused (rc=$rc, $out)"; fails=$((fails+1)); }
  if printf '%s' "$out" | grep -qE 'nur/(mac|linux|windows)'; then
    echo "selftest FAILED: an android-only product was asked about a platform it never shipped (got: $out)"; fails=$((fails+1))
  fi
  # A retired family: its mac three days behind must not fail the run, and the run must say it is retired.
  L5='[
    {"tag_name":"omniverse-desktop-v5.6.0","draft":false,"published_at":"2026-12-01T20:39:31Z","assets":[{"name":"OMNIVERSE-Setup.exe"},{"name":"OMNIVERSE-Linux-x86_64.AppImage"}]},
    {"tag_name":"omniverse-desktop-v3.1.1","draft":false,"published_at":"2026-11-30T09:43:30Z","assets":[{"name":"OMNIVERSE-macOS-arm64.dmg"}]},
    {"tag_name":"forge-android-v1.0.47","draft":false,"published_at":"2026-12-19T02:09:28Z","assets":[{"name":"FORGE-Android-1.0.47-release.apk"}]},
    {"tag_name":"forge-desktop-v1.0.47","draft":false,"published_at":"2026-12-19T02:40:00Z","assets":[{"name":"FORGE-Setup.exe"}]}
  ]'
  out=$(judge "$L5" 24 ""); rc=$?
  [ "$rc" = 0 ] || { echo "selftest FAILED: a retired family's late platform was refused (rc=$rc, $out)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RETIRED omniverse' || { echo "selftest FAILED: the retired family is not named (got: $out)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'PASS forge/windows' || { echo "selftest FAILED: a live product beside a retired one was not judged (got: $out)"; fails=$((fails+1)); }
  # A list where EVERY family is retired has nothing live to compare, and that is COULD NOT LOOK rather
  # than a pass: the retirement must never turn "nothing was compared" into a green fleet.
  L5b='[
    {"tag_name":"omniverse-desktop-v5.6.0","draft":false,"published_at":"2026-12-01T20:39:31Z","assets":[{"name":"OMNIVERSE-Setup.exe"}]},
    {"tag_name":"omniverse-desktop-v3.1.1","draft":false,"published_at":"2026-11-30T09:43:30Z","assets":[{"name":"OMNIVERSE-macOS-arm64.dmg"}]}
  ]'
  out=$(judge "$L5b" 24 ""); rc=$?
  [ "$rc" = 3 ] || { echo "selftest FAILED: an all-retired list was not COULD NOT LOOK (rc=$rc, $out)"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'RETIRED omniverse' || { echo "selftest FAILED: the all-retired list does not name the retirement (got: $out)"; fails=$((fails+1)); }
  # And the retirement is not a blanket silence: a live product behind is still refused in the same list.
  L6='[
    {"tag_name":"forge-android-v1.0.47","draft":false,"published_at":"2026-12-19T02:09:28Z","assets":[{"name":"FORGE-Android-1.0.47-release.apk"}]},
    {"tag_name":"forge-desktop-v1.0.42","draft":false,"published_at":"2026-12-14T11:44:29Z","assets":[{"name":"FORGE-Setup.exe"}]}
  ]'
  out=$(judge "$L6" 24 ""); rc=$?
  [ "$rc" = 1 ] || { echo "selftest FAILED: a live product behind was not refused alongside the retirement (rc=$rc, $out)"; fails=$((fails+1)); }
  if [ "$fails" -gt 0 ]; then echo "selftest FAILED: $fails case(s)"; exit 1; fi
  echo "selftest passed: a platform two days behind is refused and named, a platform an hour behind passes and is named, a draft-only list is COULD NOT LOOK, an android-only product is never asked about mac, linux or windows, a retired family is named and not judged, a live product behind is still refused beside it, and an all-retired list is COULD NOT LOOK rather than a pass"
  exit 0
fi

command -v gh >/dev/null 2>&1 || { echo "COULD NOT LOOK: no gh here, so no release list could be read"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD NOT LOOK: no jq here, so no release list could be read"; exit 3; }

LIST=$(gh api --paginate "repos/$REPO/releases?per_page=100" 2>&1) || { echo "COULD NOT LOOK: the release list could not be read ($(printf '%s' "$LIST" | head -1))"; exit 3; }
judge "$LIST" "$HOURS" "$ONLY"
