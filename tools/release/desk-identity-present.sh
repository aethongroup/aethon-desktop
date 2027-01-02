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
#   bash tools/release/desk-identity-present.sh [--repo owner/name] [--tags-file FILE] [--releases-file FILE] [--selftest|--self-test]
#
#   The self-test flag is spelled BOTH ways on purpose. 373 scripts under tools/release take --self-test and a smaller
#   set, this one included, took --selftest; on 2027-01-02 the wrong guess answered "COULD-NOT-RUN: unknown argument
#   --self-test", which reads as a missing test rather than a wrong flag. One matcher, two spellings, same usage line.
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
# The reason a release could not be read. A file, not a variable: identity_of runs inside a command substitution,
# where anything it assigns dies with the subshell.
WHY_FILE="${TMPDIR:-/tmp}/desk-identity-why.$$"
trap 'rm -f "$WHY_FILE"' EXIT
while [ "$#" -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --tags-file) TAGS_FILE=${2:-}; shift 2 ;;
    --releases-file) RELEASES_FILE=${2:-}; shift 2 ;;
    --selftest|--self-test) SELFTEST=yes; shift ;;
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
  all_tags | grep -oE '^[a-z0-9-]+-(desktop|desk|mac)-v[0-9]' | sed -E 's/-v[0-9]$//' | sort -u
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
    # SED, NOT HEAD, AND THE REASON IS SIGPIPE. This script runs under `set -uo pipefail`, and `head -1` closes the
    # pipe as soon as it has its line: the upstream sort then dies of SIGPIPE, the pipeline answers 141, and the whole
    # step reads as a failure of the thing it was measuring. Measured 2026-12-27 on run 52087258216, step 4, exit 141
    # with no annotation - a check that stops reading is indistinguishable from a check that found nothing. sed reads
    # the stream to the end and prints the line it was asked for, so the pipeline's status is the reader's, not a race.
    printf '%s\n' "$TAGS" | grep -E "^${fam}-v[0-9]" | sort -Vr | sed -n '1p'
  fi
}

# THE DATE A FAMILY'S WRITER LANDED, and whether it has one at all. A release without a document is only a
# defect if the family could have written one; before that it is history. Measured 2026-12-25, and the two
# tables carry the measurement with the commit that proves it, so the next reader does not redo it by hand.
writer_date() { # <family> -> ISO date, or empty
  local f=$HERE/desk-identity-writers.tsv
  [ -r "$f" ] || return 0
  awk -F'\t' -v fam="$1" '!/^#/ && NF>=4 && $1==fam {print $4; exit}' "$f"
}
writer_file() { # <family> -> the workflow that writes it
  local f=$HERE/desk-identity-writers.tsv
  [ -r "$f" ] || return 0
  awk -F'\t' -v fam="$1" '!/^#/ && NF>=4 && $1==fam {print $2; exit}' "$f"
}
no_writer_reason() { # <family> -> the declared reason it has no writer, or empty
  local f=$HERE/desk-identity-no-writer.tsv
  [ -r "$f" ] || return 0
  awk -F'\t' -v fam="$1" '!/^#/ && NF>=2 && $1==fam {print $2; exit}' "$f"
}
published_at() { # <tag> -> ISO published time, or empty; 3 when it could not be read
  if [ -n "$RELEASES_FILE" ]; then
    jq -r --arg t "$1" '[.[] | select(.tag_name==$t) | .published_at] | first // ""' "$RELEASES_FILE" 2>/dev/null
  else
    timeout -k 10 45 gh api "repos/$REPO/releases/tags/$1" 2>/dev/null | jq -r '.published_at // ""' 2>/dev/null
  fi
}

identity_of() { # <tag> -> the identity asset name, or empty; 3 when the release itself could not be read
  # A release that cannot be read is not a release without a document. Both are silent as an empty string, so the
  # two are separated here: on 2026-12-22 this function ran without a token in the environment and every family in
  # the fleet reported MISSING, including prism-desktop-v1.0.155 and lucid-desktop-v1.10.119, which do carry the
  # document. An unreadable release is could-not-look and must never be counted as a finding.
  #
  # AND THE REASON IS CARRIED, not just the fact. On 2026-12-24 this printed "could not be read" for
  # alhayat-desktop-v2.6.26 and lucid-desktop-v1.10.142 with nothing about what came back, so a person reading the
  # list could not tell a rate limit from a token scope from a release that is not there - and a MISSING list with
  # two anonymous holes in it reads as complete. The reason is written to WHY_FILE because this function runs in a
  # command substitution, where a variable it sets is gone by the time the caller looks at it.
  # WHICH DOCUMENT IS THE RELEASE'S. Two names are in the wild: build-identity-<container>.json, which the
  # finalize step writes, and <PRODUCT>-<VERSION>.build-identity-<container>.json, which each leg writes. The
  # versioned one is the one to prefer - downloaded out of a release it cannot be mistaken for another release's
  # document - so this matches both and sorts the versioned form first. Matching only the unversioned form, as
  # this did, would call every release MISSING the day the duplicate writer stops.
  local tag=$1 json rc err
  : > "$WHY_FILE"
  if [ -n "$RELEASES_FILE" ]; then
    err=$(mktemp)
    json=$(jq -r --arg t "$tag" '[.[] | select(.tag_name==$t) | .assets[].name | select(test("(^|\\.)build-identity-[a-z]+\\.json$"))] | sort_by(if startswith("build-identity-") then 1 else 0 end) | first // ""' "$RELEASES_FILE" 2>"$err"); rc=$?
    if [ "$rc" -ne 0 ]; then printf 'jq exited %s on %s: %s' "$rc" "$RELEASES_FILE" "$(head -c 200 "$err" | tr '\n' ' ')" > "$WHY_FILE"; rm -f "$err"; return 3; fi
    rm -f "$err"
    if [ -z "$(jq -r --arg t "$tag" '[.[] | select(.tag_name==$t)] | length' "$RELEASES_FILE" 2>/dev/null)" ] \
       || [ "$(jq -r --arg t "$tag" '[.[] | select(.tag_name==$t)] | length' "$RELEASES_FILE" 2>/dev/null)" = "0" ]; then
      printf '%s carries no release named %s' "$RELEASES_FILE" "$tag" > "$WHY_FILE"; return 3
    fi
    printf '%s' "$json"
  else
    err=$(mktemp)
    json=$(timeout -k 10 45 gh api "repos/$REPO/releases/tags/$tag" 2>"$err"); rc=$?
    if [ "$rc" -ne 0 ]; then
      printf 'gh api repos/%s/releases/tags/%s exited %s: %s' "$REPO" "$tag" "$rc" "$(head -c 300 "$err" | tr '\n' ' ')" > "$WHY_FILE"
      rm -f "$err"; return 3
    fi
    rm -f "$err"
    if [ -z "$json" ]; then printf 'gh api answered with an empty body and exit 0 for %s' "$tag" > "$WHY_FILE"; return 3; fi
    err=$(mktemp)
    json=$(printf '%s' "$json" | jq -r '[.assets[].name | select(test("(^|\\.)build-identity-[a-z]+\\.json$"))] | sort_by(if startswith("build-identity-") then 1 else 0 end) | first // ""' 2>"$err"); rc=$?
    if [ "$rc" -ne 0 ]; then printf 'the body gh returned for %s is not a release object: %s' "$tag" "$(head -c 200 "$err" | tr '\n' ' ')" > "$WHY_FILE"; rm -f "$err"; return 3; fi
    rm -f "$err"
    printf '%s' "$json"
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
    # THE NEWEST PUBLISHED RELEASE, NOT THE NEWEST TAG. Every sentence below says "published", and until
    # 2026-12-24 the code meant "newest tag": a draft tag shadowed the release that is actually served, and the
    # message then described a release that does not exist (alhayat-desktop-v2.6.26 and lucid-desktop-v1.10.142,
    # both 404 on the releases-by-tag endpoint, both named as "could not be read"). A tag with no published
    # release is a real state and is said as one; COULD-NOT-RUN is kept for the case where no published release
    # could be found at all, and for a read that failed for a reason that is not a 404.
    tag=""; id=""; skipped=""; local rc why cand
    for cand in $(printf '%s\n' "$TAGS" | grep -E "^${fam}-v[0-9]" | sort -Vr | sed -n '1,3p'); do
      id=$(identity_of "$cand"); rc=$?
      if [ "$rc" -ne 0 ]; then
        why=""; [ -r "$WHY_FILE" ] && why=$(cat "$WHY_FILE")
        case "$why" in
          *"HTTP 404"*|*"carries no release named"*) skipped="$skipped $cand"; continue ;;
          *) echo "COULD-NOT-RUN: $fam's tag $cand could not be read, so whether it carries an identity document was not measured - why: $why"; unmeasured=1; break ;;
        esac
      fi
      tag=$cand; break
    done
    if [ -z "$tag" ]; then
      if [ -n "$skipped" ]; then
        echo "COULD-NOT-RUN: $fam has no published release among its newest tags ($(printf '%s' "$skipped" | sed 's/^ //')), so whether it carries an identity document was not measured"; unmeasured=1
      fi
      continue
    fi
    # A newer tag with no published release is worth saying: it is how a draft looks from outside, and it is the
    # reason the newest published release is not the newest tag.
    note=""; [ -n "$skipped" ] && note=" (newer tag(s)$skipped have no published release yet)"
    if [ -n "$id" ]; then echo "ok   $fam: $tag carries $id$note"
    else
      # A RELEASE WITHOUT A DOCUMENT IS ONLY A DEFECT IF THE FAMILY COULD HAVE WRITTEN ONE. Three answers, and
      # the third fails rather than guessing: a family this check was never told about is UNDECIDED, not exempt.
      wd=$(writer_date "$fam"); wf=$(writer_file "$fam"); nw=$(no_writer_reason "$fam")
      when=$(published_at "$tag")
      if [ -n "$wd" ]; then
        # The later of the two dates, read once: both are known non-empty by the guards above, so the value
        # cannot be an empty read deciding a comparison.
        _later=$(printf '%s\n%s\n' "$when" "$wd" | sort | tail -1)
        if [ -z "$when" ]; then
          echo "COULD-NOT-RUN: $fam's $tag carries no document and its published date could not be read, so whether the cut predates this family's writer ($wf, $wd) was not measured"; unmeasured=1
        elif [ "$_later" = "$wd" ] || [ "$when" = "$wd" ]; then
          echo "PREDATES: $fam's newest published release $tag was cut $when, before this family's writer landed in $wf ($wd) - history, not a defect$note"
        else
          echo "MISSING: $fam's newest published release $tag carries no build-identity-*.json, and it was cut $when, after this family's writer landed in $wf ($wd), so this cut could have carried one$note"; bad=1
        fi
      elif [ -n "$nw" ]; then
        echo "DECLARED: $fam has no identity writer ($nw); its newest published release $tag was cut ${when:-at an unread date} and no document is expected until this family cuts again$note"
      else
        echo "UNDECIDED: $fam's newest published release $tag carries no build-identity-*.json, and this check has no writer row and no declared no-writer reason for $fam - add one to tools/release/desk-identity-writers.tsv or desk-identity-no-writer.tsv"; bad=1
      fi
    fi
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
forge-desktop-v1.0.57
forge-desktop-v1.0.56
eon-mac-v1.11.8
sentrix-mac-v2.2.16
unwatched-desktop-v9.9.9
T
  # published_at IS PART OF THE FIXTURE NOW, because the decision turns on it: forge-desktop-v1.0.56 was cut
  # after its writer landed (so its missing document is a finding), eon-mac-v1.11.8 was cut in December before
  # any writer existed (history), and sentrix-mac has no writer at all (a declared class).
  cat > "$tmp/rel.json" <<'J'
[{"tag_name":"lucid-desktop-v1.10.120","draft":false,"published_at":"2026-12-25T00:00:00Z","assets":[{"name":"build-identity-linux.json"},{"name":"LUCID.AppImage"}]},
 {"tag_name":"forge-desktop-v1.0.56","draft":false,"published_at":"2026-12-25T00:00:00Z","assets":[{"name":"FORGE-Setup.exe"}]},
 {"tag_name":"eon-mac-v1.11.8","draft":false,"published_at":"2026-12-06T00:18:50Z","assets":[{"name":"EON.dmg"}]},
 {"tag_name":"sentrix-mac-v2.2.16","draft":false,"published_at":"2026-12-08T11:04:06Z","assets":[{"name":"SENTRIX.dmg"}]}]
J
  case_run() { local name=$1 want=$2; local got; TAGS_FILE="$tmp/tags.txt" RELEASES_FILE="$tmp/rel.json" check_all >/tmp/dip.out 2>&1; got=$?;
    if [ "$got" != "$want" ]; then echo "FAIL $name -> exit $got wanted $want: $(tail -1 /tmp/dip.out)"; bad=$((bad+1)); else echo "ok   $name"; fi; }
  case_run 'a watched family whose release carries the document is ok, and a release without it is refused' 1
  grep -q 'MISSING: forge-desktop' /tmp/dip.out || { echo "FAIL the release without a document is not named"; bad=$((bad+1)); }
  # THE SUBJECT IS THE PUBLISHED RELEASE. forge-desktop-v1.0.57 is a tag with no release in the fixture, which is
  # what a draft looks like from outside; the check must fall back to 1.0.56 and say that the newer tag has
  # nothing published, rather than reporting 1.0.57 as unreadable.
  grep -q 'MISSING: forge-desktop.\{0,4\} newest published release forge-desktop-v1.0.56' /tmp/dip.out \
    || { echo "FAIL the check did not fall back to the newest PUBLISHED release"; bad=$((bad+1)); }
  grep -q 'newer tag(s) forge-desktop-v1.0.57 have no published release yet' /tmp/dip.out \
    || { echo "FAIL the tag with no published release is not named"; bad=$((bad+1)); }
  grep -q 'UNWATCHED: unwatched-desktop' /tmp/dip.out || { echo "FAIL a publishing family with no tsv row is not named unwatched"; bad=$((bad+1)); }
  grep -q 'ok   lucid-desktop' /tmp/dip.out || { echo "FAIL a family that does carry the document is not reported ok"; bad=$((bad+1)); }
  # THE DATE DECIDES, NOT THE FAMILY NAME. Same shape of release, three verdicts.
  grep -q 'MISSING: forge-desktop.*after this family.s writer landed' /tmp/dip.out \
    || { echo "FAIL a cut AFTER its family's writer landed is not reported as a finding"; bad=$((bad+1)); }
  grep -q 'PREDATES: eon-mac.*before this family.s writer landed' /tmp/dip.out \
    || { echo "FAIL a cut BEFORE its family's writer landed is not declared history"; bad=$((bad+1)); }
  grep -q 'DECLARED: sentrix-mac has no identity writer' /tmp/dip.out \
    || { echo "FAIL a family with no writer is not declared as such"; bad=$((bad+1)); }
  # And the same eon-mac release, cut after the writer, must flip to a finding - otherwise the comparison is
  # decoration and any release would pass.
  sed 's/2026-12-06T00:18:50Z/2026-12-25T00:00:00Z/' "$tmp/rel.json" > "$tmp/rel-late.json"
  TAGS_FILE="$tmp/tags.txt" RELEASES_FILE="$tmp/rel-late.json" check_all >/tmp/dip3.out 2>&1
  grep -q 'MISSING: eon-mac.*after this family.s writer landed' /tmp/dip3.out \
    || { echo "FAIL the same release cut AFTER the writer did not flip to a finding"; bad=$((bad+1)); }
  # The fourth case is the instrument, not the fleet: an unreadable release is could-not-look, never MISSING.
  if RELEASES_FILE=/nonexistent/rel.json identity_of some-tag >/dev/null 2>&1; then
    echo "FAIL an unreadable release reported success instead of could-not-look"; bad=$((bad+1)); else
    rc=$?; [ "$rc" = 3 ] || { echo "FAIL an unreadable release exited $rc instead of 3"; bad=$((bad+1)); }
  fi
  # The reason travels with the fact. Without this, "could not be read" is the whole answer and a rate limit
  # reads the same as a release that is not there.
  RELEASES_FILE=/nonexistent/rel.json identity_of some-tag >/dev/null 2>&1
  if [ -s "$WHY_FILE" ]; then echo "ok   an unreadable release records why"; else echo "FAIL an unreadable release recorded no reason"; bad=$((bad+1)); fi
  if RELEASES_FILE=/nonexistent/rel.json check_all >/tmp/dip2.out 2>&1; then
    echo "FAIL an unreadable release list did not stop the run"; bad=$((bad+1)); else
    rc=$?; [ "$rc" = 3 ] || { echo "FAIL an unreadable release list exited $rc instead of 3"; bad=$((bad+1)); }
  fi
  rm -rf "$tmp"
  [ "$bad" -eq 0 ] && { echo 'SELF-TEST OK: 12 assertions - the document present passes, a release without it is refused by name, a publishing family with no tsv row is named unwatched, and an unreadable release or release list is could-not-look rather than a finding'; exit 0; }
  echo "selftest FAILED: $bad"; exit 1
fi

# THE LAST LINE IS THE ANNOTATION, SO IT HAS TO NAME SOMETHING. This script printed its findings and then let
# check_all's return value end the run, so the step's annotation on run 52193812898 was "Process completed with
# exit code 1" and nothing else - the families it had named were only in the log, not in the failure. The
# sentence below carries them into the annotation; a run that measured nothing is could-not-run, not a verdict.
_rc=0; check_all || _rc=$?
case "$_rc" in
  0) ;;
  1) echo "FAIL: the desktop families named above do not all carry their identity document, or publish releases with no row in tools/release/desk-behind-sites.tsv, so this run cannot say the fleet is watched. Every finding above names the release or the family it is about."; exit 1 ;;
  3) echo "COULD-NOT-RUN: at least one newest release could not be read, so this run does not say every release carries its identity document"; exit 3 ;;
  *) echo "COULD-NOT-RUN: check_all ended $_rc, which is not one of its documented endings (0 pass, 1 finding, 3 could not look)"; exit 3 ;;
esac
