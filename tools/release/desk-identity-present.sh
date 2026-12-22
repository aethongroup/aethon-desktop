#!/usr/bin/env bash
# Every desktop release carries the identity document that says which web build it packaged.
#
# The reader of that document is desk-behind-site.yml, dispatch-only, over the families in
# tools/release/desk-behind-sites.tsv. Two gaps sat under it: nothing ran it on a clock, and a family that
# publishes desktop releases but has no row in the tsv was invisible to it - not skipped with a sentence, simply
# never asked about. So this opens the newest published release of every desktop family and requires
# build-identity-<container>.json, and names every family that publishes desktop releases with no row in the tsv
# as UNWATCHED.
#
#   bash tools/release/desk-identity-present.sh [--repo owner/name] [--tags-file FILE] [--releases-file FILE] [--selftest]
#
#   0  every watched family's newest release carries the document, and every publishing family is watched
#   1  a release carries no document, or a publishing family is unwatched
#   3  could not look: the tag list, the tsv or a release did not answer
set -uo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)
REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
TAGS_FILE=""
RELEASES_FILE=""
SELFTEST=no
while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --tags-file) TAGS_FILE=${2:-}; shift 2 ;;
    --releases-file) RELEASES_FILE=${2:-}; shift 2 ;;
    --selftest) SELFTEST=yes; shift ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done

# A family publishes desktop releases when it has a tag family ending in one of these. The tsv keys on the same
# words, which is why the comparison is possible at all.
all_tags() {
  if [ -n "$TAGS_FILE" ]; then cat "$TAGS_FILE"; else
    timeout -k 10 120 git ls-remote --tags --refs "https://github.com/$REPO" 2>/dev/null | sed 's|.*refs/tags/||'
  fi
}

desk_families() {
  all_tags | grep -oE '^[a-z0-9-]+-(desktop|mac)-v[0-9]' | sed -E 's/-v[0-9]$//' | sort -u
}

tsv_families() {
  [ -r "$HERE/desk-behind-sites.tsv" ] || { echo "COULD-NOT-RUN: desk-behind-sites.tsv cannot be read" >&2; return 3; }
  grep -v '^#' "$HERE/desk-behind-sites.tsv" | awk -F'\t' 'NF>0 && $1!="" {print $1}' | sort -u
}

newest_release() { # <family> -> the newest published tag of that family
  local fam=$1
  if [ -n "$RELEASES_FILE" ]; then
    jq -r --arg pre "${fam}-v" '[.[] | select(.draft==false) | select(.tag_name|startswith($pre)) | .tag_name]
      | sort_by(ltrimstr($pre)|split(".")|map(tonumber? // 0)) | last // ""' "$RELEASES_FILE" 2>/dev/null
  else
    printf '%s\n' "$TAGS" | grep -E "^${fam}-v[0-9]" | sort -Vr | head -1
  fi
}

identity_of() { # <tag> -> the identity asset name, or empty; 3 when the release itself could not be read
  # A release that cannot be read is not a release without a document. Both are silent as an empty string, so the
  # two are separated here: on 2026-12-22 this function ran without a token in the environment and every family in
  # the fleet reported MISSING, including prism-desktop-v1.0.155 and lucid-desktop-v1.10.119, which do carry the
  # document. An unreadable release is could-not-look and must never be counted as a finding.
  local tag=$1 json
  if [ -n "$RELEASES_FILE" ]; then
    jq -r --arg t "$tag" '[.[] | select(.tag_name==$t) | .assets[].name | select(startswith("build-identity-"))] | first // ""' "$RELEASES_FILE" 2>/dev/null || return 3
  else
    json=$(timeout -k 10 45 gh api "repos/$REPO/releases/tags/$tag" 2>/dev/null) || return 3
    [ -n "$json" ] || return 3
    printf '%s' "$json" | jq -r '[.assets[].name | select(startswith("build-identity-"))] | first // ""' 2>/dev/null || return 3
  fi
}

check_all() {
  local watched publishing fam tag id bad=0 unmeasured=0 seen=""
  if [ -n "$RELEASES_FILE" ] && [ ! -r "$RELEASES_FILE" ]; then
    echo "COULD-NOT-RUN: the release list $RELEASES_FILE cannot be read, so no identity document was checked"; return 3
  fi
  watched=$(tsv_families) || return 3
  publishing=$(desk_families)
  [ -n "$publishing" ] || { echo "COULD-NOT-RUN: no desktop family tag could be read, so nothing was checked"; return 3; }
  # THE TAGS, not the family names: newest_release greps this for "<family>-v", and setting it to the family list
  # made every family read as having no published release at all.
  TAGS=$(all_tags)
  for fam in $publishing; do
    case " $(printf '%s' "$watched" | tr '\n' ' ') " in
      *" $fam "*) ;;
      *) echo "UNWATCHED: $fam publishes desktop releases and has no row in tools/release/desk-behind-sites.tsv, so nothing compares it with the site it packages"; bad=1; continue ;;
    esac
    tag=$(newest_release "$fam")
    if [ -z "$tag" ]; then
      echo "MISSING: $fam is in the tsv and no published release of it could be read, so its identity document was not checked"
      bad=1; continue
    fi
    id=$(identity_of "$tag"); local rc=$?
    if [ "$rc" -ne 0 ]; then
      # A RELEASE NOBODY COULD READ IS NOT A RELEASE THAT CARRIES NOTHING. This branch set bad=1, so the run
      # exited 1 and the mail said "failed" about a family nothing had been measured on. It is unmeasured now,
      # and the run exits 3 with that word when it is the only thing wrong. Measured 2026-12-22, run
      # 51172640338: alhayat-room-desktop-v1.5.130 and nur-desktop-v1.0.16 could not be read and the job went
      # red as if both were missing their document.
      echo "COULD-NOT-RUN: $fam's newest published release $tag could not be read, so whether it carries an identity document was not measured"; unmeasured=1; continue
    fi
    if [ -n "$id" ]; then echo "ok   $fam: $tag carries $id"
    else echo "MISSING: $fam's newest published release $tag carries no build-identity-*.json, so which web build it packaged cannot be read from the release"; bad=1; fi
    seen="$seen $fam"
  done
  [ "$bad" -eq 1 ] && return 1
  [ "$unmeasured" -eq 1 ] && { echo "COULD-NOT-RUN: at least one newest release could not be read, so this run does not say every release carries its identity document"; return 3; }
  echo "PASS: every desktop release carries its identity document and every publishing family is watched"; return 0
}

if [ "$SELFTEST" = yes ]; then
  tmp=$(mktemp -d); bad=0
  cat > "$tmp/tags.txt" <<'T'
lucid-desktop-v1.10.120
forge-desktop-v1.0.56
unwatched-desktop-v9.9.9
T
  cat > "$tmp/rel.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.120","draft":false,"assets":[{"name":"build-identity-linux.json"},{"name":"LUCID.AppImage"}]},
 {"tag_name":"forge-desktop-v1.0.56","draft":false,"assets":[{"name":"FORGE-Setup.exe"}]}]
J
  case_run() { local name=$1 want=$2; local got; TAGS_FILE="$tmp/tags.txt" RELEASES_FILE="$tmp/rel.json" check_all >/tmp/dip.out 2>&1; got=$?;
    if [ "$got" != "$want" ]; then echo "FAIL $name -> exit $got wanted $want: $(tail -1 /tmp/dip.out)"; bad=$((bad+1)); else echo "ok   $name"; fi; }
  case_run 'a watched family whose release carries the document is ok, and a release without it is refused' 1
  grep -q 'MISSING: forge-desktop' /tmp/dip.out || { echo "FAIL the release without a document is not named"; bad=$((bad+1)); }
  grep -q 'UNWATCHED: unwatched-desktop' /tmp/dip.out || { echo "FAIL a publishing family with no tsv row is not named unwatched"; bad=$((bad+1)); }
  grep -q 'ok   lucid-desktop' /tmp/dip.out || { echo "FAIL a family that does carry the document is not reported ok"; bad=$((bad+1)); }
  # The fourth case is the instrument, not the fleet: an unreadable release is could-not-look, never MISSING.
  if RELEASES_FILE=/nonexistent/rel.json identity_of some-tag >/dev/null 2>&1; then
    echo "FAIL an unreadable release reported success instead of could-not-look"; bad=$((bad+1)); else
    rc=$?; [ "$rc" = 3 ] || { echo "FAIL an unreadable release exited $rc instead of 3"; bad=$((bad+1)); }
  fi
  if RELEASES_FILE=/nonexistent/rel.json check_all >/tmp/dip2.out 2>&1; then
    echo "FAIL an unreadable release list did not stop the run"; bad=$((bad+1)); else
    rc=$?; [ "$rc" = 3 ] || { echo "FAIL an unreadable release list exited $rc instead of 3"; bad=$((bad+1)); }
  fi
  rm -rf "$tmp"
  [ "$bad" -eq 0 ] && { echo 'SELF-TEST OK: 5 assertions - the document present passes, a release without it is refused by name, a publishing family with no tsv row is named unwatched, and an unreadable release or release list is could-not-look rather than a finding'; exit 0; }
  echo "selftest FAILED: $bad"; exit 1
fi

check_all
