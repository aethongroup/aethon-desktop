#!/usr/bin/env bash
# Publish assets onto a release, and refuse to replace bytes that are already published.
#
# On 2026-12-10 a release cut the day before (cortex-desktop-v5.87.0, published 2026-12-09T10:35:09Z) had
# its two macOS dmgs re-uploaded at 14:07:39Z under the same tag. Nothing refused it. For the four minutes
# until the feed was regenerated, the feed row described the previous file and the door served the new one,
# and the only reason anyone knows is that a size check compared the two. A tag that can name different
# bytes on two days is not an identity, and every consumer of it - the feed, the door, a checksum file, a
# person who wrote the hash down - is then describing a file that no longer exists.
#
# So: a published release's assets are immutable. If the file is the same bytes as the one already there,
# this is a retry and it succeeds without touching anything. If the bytes differ, it refuses and says cut a
# new version - because a changed binary IS a new version, and the version number is the only thing that
# lets anyone tell the two files apart.
#
#   tools/release/publish-release-asset.sh <tag> <file> [<file> ...]
#
# Uses GH_TOKEN / GITHUB_REPOSITORY like gh does. A draft release is not published, so its assets may be
# replaced freely - that is what drafts are for.
set -euo pipefail

# One tag is one release.
#
# On 2026-12-09 two jobs created eon-desktop-v1.12.11 in the same second (ids 474917758 and 474917763).
# One took the eight uploaded files and the other stayed empty. The tag endpoint served 474917758, so
# every download was right - but a consumer that lists releases could be handed either object, and a day
# later the immutability baseline was handed the empty twin, recorded it, and then reported the eight
# real files as having appeared on a published release. Both jobs had asked whether the release existed,
# both were told no, and both created it: nothing in the path counted afterwards.
#
# So the count is asserted here, after every caller's `gh release create` and before a byte goes up,
# because a duplicate found after publication is a duplicate with files on it. Drafts count: the tag
# endpoint hides them and a duplicate draft is the same second row. Exactly one release per tag is the
# only answer that can be right - zero means the create never happened, two means a race left a copy.
#
# It reads the releases listing, not the tag endpoint, because the tag endpoint answers for one release
# and cannot see a twin. Prints one line and returns 0 (one release, its id on the line), 1 (zero or two,
# naming what it found) or 3 (the listing could not be read, which is not a count of zero).
# How many pages the releases listing has, as the listing itself says it.
#
# Read with per_page=1, the last page the Link header names IS the number of releases in the repo, and the
# pages this scan needs is that divided by 100. Two are added, so that a release created while the scan is
# running cannot turn the bound into the failure. Prints the page count and returns 0, or returns 1 when no
# Link header was served - which is a listing that will not say how long it is, not a listing of one page.
one_release_page_cap() { # <repo>
  local r=$1 out total errf rc err
  # ASSERTED HERE, NOT INHERITED FROM THE CALLER. Without this a gh that is not on PATH reads as "the
  # listing named no last page", the bound falls back to a plain number, and nothing in the output says a
  # measurement was never taken - which is the exact shape this function was written to remove. Absence of
  # the tool is COULD-NOT-RUN (3) and stops the publish; a listing that answers badly is (1) and falls back.
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN [one-release]: gh is not on PATH, so the number of pages in the releases listing was not read"; return 3; }
  errf=$(mktemp) || { echo "COULD-NOT-RUN [one-release]: no temp file, so the number of pages in the releases listing was not read"; return 3; }
  rc=0
  out=$(gh api -i "repos/$r/releases?per_page=1&page=1&_=$RANDOM$$" 2>"$errf") || rc=$?
  if [ "$rc" -ne 0 ]; then
    err=$(tail -1 "$errf")
    echo "one-release: the releases listing in $r did not answer the page-count read (${err:-no error text}), so the bound is a plain number and not the listing's own length"
    rm -f "$errf"; return 1
  fi
  rm -f "$errf"
  # [^>]* after the page number: gh keeps the cache-buster query this call adds inside the URLs it hands
  # back in the header ("page=2002&_=7>; rel=\"last\""), so a pattern that expects ">" straight after the
  # number reads no page count at all and the bound falls back - which is the same silent miss in a
  # different coat.
  total=$(printf '%s' "$out" | sed -n 's/^[Ll]ink:.*[?&]page=\([0-9][0-9]*\)[^>]*>; rel="last".*/\1/p' | tail -1)
  [ -n "$total" ] || return 1
  printf '%s\n' $(( (total + 99) / 100 + 2 ))
}

assert_one_release() { # <tag> <repo>
  local t=$1 r=$2 d page f n_here cap served summary count rl_try rl_cap rl_wait page_err prc stale_id
  # Asserted here as well as at the top of the script: this function is called from the self-test before
  # the script's own assertions have run, and a count read out of a tool nobody checked was there is a
  # measurement of nothing. Run 48725961895 caught exactly that in the first version of this function.
  command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN [one-release]: gh is not on PATH, so the releases carrying $t were not counted"; return 3; }
  command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN [one-release]: jq is not on PATH, so the releases carrying $t were not counted"; return 3; }
  # HOW MANY PAGES TO READ IS THE LISTING'S OWN ANSWER, NOT A CONSTANT.
  #
  # This was `cap=20`, and on 2026-12-24 that was one page too few. The repo held 2002 releases, so page 20
  # came back full, the count came back unknown, and LUCID 1.10.158's Windows installer was left on its
  # draft without the sidecar that names it - a publish refused by a bound that had nothing to do with the
  # release it was publishing. A number someone has to raise as the repo grows is a check that fails on a
  # calendar rather than on a defect. So the bound is read from the API when the first page comes back full
  # (one_release_page_cap below), and only a listing that will not say how long it is falls back to a plain
  # upper bound. ONE_RELEASE_PAGES still overrides both, for a test that wants a small bound on purpose.
  cap="${ONE_RELEASE_PAGES:-0}"
  # A zero from this listing is not a count until the listing has had a moment to catch up.
  #
  # The listing is read within a second of the caller's `gh release create`, and GitHub serves it through
  # a cache: a create that just happened can still be missing from the page. On 2026-12-12 that made this
  # assertion refuse two releases that existed - prism-web-v63fdd09 (created 05:16:58Z, refused at
  # 05:17:42Z as "no release carries the tag") and prism-web-vca04cfb (created 09:58:06Z, refused the same
  # way) - and because the refusal happens before a byte goes up, both tags were left PUBLISHED AND EMPTY.
  # That empty tag is what left prism/web with nothing to serve and the site's install page with no rows,
  # and the failure it printed named a missing release, not a slow listing, so it read as a real absence.
  #
  # So an absent tag is retried for a bounded time, and each read carries a unique query value so it asks
  # the origin instead of the cache. A tag that is still absent after that is a real absence, and the
  # answer stays exactly what it was: nothing to publish onto, exit 1.
  tries="${ONE_RELEASE_ABSENT_TRIES:-10}"; wait_s="${ONE_RELEASE_ABSENT_WAIT:-5}"; attempt=1
  # ASKED ONCE, BEFORE THE RETRY LADDER. The ladder exists for a release created a second ago that the
  # listing has not caught up with; it is not for a listing that is hours stale, where every retry reads
  # the same snapshot. When the by-tag read already answers, the ladder is skipped and a listing that does
  # not name the tag is stale rather than a zero - measured 2026-12-25 on the room's 1.5.177 desktop cut.
  tag_known=""
  tag_known_json=$(gh api "repos/$r/releases/tags/$t" 2>/dev/null) || tag_known_json=""
  if [ -n "${tag_known_json:-}" ]; then
    tag_known=$(printf '%s' "$tag_known_json" | jq -r '.id // empty' 2>/dev/null) || tag_known=""
  fi
  while :; do
    d=$(mktemp -d) || { echo "COULD-NOT-RUN [one-release]: no temp dir, so the releases carrying $t were not counted"; return 3; }
    page=1
    while :; do
      f="$d/page$page.json"
      # A page read is an API call like any other, and until 2026-12-22 this was the one read in the file
      # with no retry on it. LUCID 1.10.120's mac leg lost its build here: page 7 answered
      # "HTTP 403: API rate limit exceeded for installation" at 07:15:39Z, the read was not retried, and
      # the count came back unknown - which the caller then printed as "not the only one carrying that
      # tag". A rate limit is the one 403 that clears on its own, so it is retried on the same rule the
      # rest of the file uses, and a read that still fails says what the API said.
      rl_try=1; rl_cap="${ONE_RELEASE_RATE_TRIES:-6}"
      while :; do
        if gh api "repos/$r/releases?per_page=100&page=$page&_=$RANDOM$attempt" > "$f" 2>"$d/page$page.err"; then break; fi
        page_err=$(tail -1 "$d/page$page.err" 2>/dev/null)
        if printf '%s' "$page_err" | grep -qiE 'rate limit|secondary rate|abuse detection' && [ "$rl_try" -lt "$rl_cap" ]; then
          rl_wait=$(( ${ONE_RELEASE_RATE_WAIT:-5} * rl_try + RANDOM % 3 ))
          echo "one-release: page $page of the releases in $r was rate limited, reading it again in ${rl_wait}s (attempt $rl_try of $rl_cap)"
          sleep "$rl_wait"; rl_try=$((rl_try + 1)); continue
        fi
        rm -rf "$d"; echo "COULD-NOT-RUN [one-release]: could not read page $page of the releases in $r ($page_err), so the number of releases carrying $t is unknown"; return 3
      done
      if ! n_here=$(jq 'length' "$f" 2>/dev/null); then
        rm -rf "$d"; echo "COULD-NOT-RUN [one-release]: page $page of the releases in $r is not a JSON array, so nothing about $t was counted"; return 3
      fi
      [ "$n_here" -lt 100 ] && break
      page=$((page + 1))
      if [ "$cap" -eq 0 ]; then
        prc=0
        cap=$(one_release_page_cap "$r") || prc=$?
        if [ "$prc" -eq 0 ]; then
          echo "one-release: the listing in $r is longer than one page, so this reads to its end (up to $cap pages)"
        elif [ "$prc" -eq 3 ]; then
          # The function has already said what could not be run. A publish does not go ahead on a bound
          # nobody read.
          rm -rf "$d"; return 3
        else
          cap="${ONE_RELEASE_PAGES:-200}"
          echo "one-release: the listing in $r did not say how many pages it has, so this reads up to $cap pages"
        fi
      fi
      if [ "$page" -gt "$cap" ]; then
        rm -rf "$d"; echo "COULD-NOT-RUN [one-release]: the listing reached the $cap-page cap with a full page, so this would be a count of part of the releases (raise ONE_RELEASE_PAGES)"; return 3
      fi
    done
    if ! summary=$(jq -s --arg t "$t" '[add[] | select(.tag_name == $t) | {id, draft, assets: ((.assets // []) | length)}]' "$d"/page*.json 2>/dev/null); then
      rm -rf "$d"; echo "COULD-NOT-RUN [one-release]: the releases in $r could not be filtered by tag, so nothing about $t was counted"; return 3
    fi
    # A DRAFT WITH NO TAG ATTACHED IS A CANDIDATE FOR THIS TAG, collected here because the pages are about to be
    # deleted. GitHub names such a draft untagged-<hash>; it answers to no read by tag AND its tag_name is not
    # this tag, so a filter on tag_name alone reports an absence while the release sits there with the cut's
    # bytes in it. Measured 2026-12-23: prism-web and alhayat-room-desktop each cut a verified installer and
    # shipped nothing, five reads apart, on a release that existed the whole time.
    if ! untagged=$(jq -s '[add[] | select((.tag_name // "") == "" or ((.tag_name // "") | startswith("untagged-"))) | {id, draft, assets: ((.assets // []) | length)}]' "$d"/page*.json 2>/dev/null); then
      untagged="[]"
    fi
    rm -rf "$d"
    count=$(printf '%s' "$summary" | jq 'length')
    if [ "$count" -gt 0 ]; then break; fi
    # The tag endpoint answered and the listing still does not name the tag: this is a stale listing, not
    # a create that has not landed, and reading it again would read the same snapshot.
    [ -n "${tag_known:-}" ] && break
    if [ "$attempt" -ge "$tries" ]; then break; fi
    echo "one-release: $t is not in the releases listing yet (read $attempt of $tries); the listing lags a create, so this is read again in ${wait_s}s"
    sleep "$wait_s"
    attempt=$((attempt + 1))
  done
  if [ "$count" -eq 0 ]; then
    # A LISTING THAT IS HOURS STALE IS NOT A COUNT OF ZERO. Measured 2026-12-25: the room's 1.5.177
    # desktop release was created at 22:26:33Z and the listing this token is served still stopped at
    # 20:16:51Z, so this walk read 2,019 releases and none of them was the one the tag named. The by-tag
    # read answers for it in the same second, so when the listing cannot see the tag and the tag endpoint
    # can, the count is UNKNOWN and the publish goes ahead onto the release the tag names. Saying zero here
    # would refuse a release that exists, which is the exact red that cost this cut its finalize job.
    stale_id="${tag_known:-}"
    if [ -n "${stale_id:-}" ]; then
      # IN THE SHAPE THE CALLER PARSES, and it says the count is unknown rather than asserting a one it
      # never counted: the sentence the caller greps for is the id, and the truth about the count is the
      # rest of the line.
      echo "one-release: $stale_id is the only release tagged $t the by-tag read can see, and the listing does not name $t after $attempt read(s) of it - the listing this token is served is stale, so how many releases carry $t is unknown and the tag read is what this publishes onto"
      return 0
    fi
    # ADOPT AN UNTAGGED DRAFT, DO NOT REPORT ITS ABSENCE. The tag this cut wrote exists at the built commit; the
    # release the create made is the draft in this listing with no tag on it. Attaching the tag is one PATCH,
    # and it is the difference between a verified installer shipping and a cut dying on a lookup that could
    # never have found it. Exactly one, or nothing: two untagged drafts are two cuts, and choosing one would be
    # a guess about whose bytes these are.
    ucount=$(printf '%s' "${untagged:-[]}" | jq 'length' 2>/dev/null || echo 0)
    if [ "${ucount:-0}" = "1" ]; then
      uid=$(printf '%s' "$untagged" | jq -r '.[0].id' 2>/dev/null)
      if [ -n "$uid" ] && gh api -X PATCH "repos/$r/releases/$uid" -f "tag_name=$t" >/dev/null 2>&1; then
        echo "one-release: $t was an untagged draft ($uid); the tag was attached to that same release, which is the one this publishes onto"
        return 0
      fi
      echo "FAIL [one-release]: no release carries the tag $t in $r, and the one untagged draft (${uid:-unknown id}) would not take the tag, so there is nothing to publish onto"; return 1
    fi
    if [ "${ucount:-0}" -gt 1 ] 2>/dev/null; then
      echo "FAIL [one-release]: no release carries the tag $t in $r, and the listing holds $ucount untagged drafts ($(printf '%s' "$untagged" | jq -r 'map(.id) | join(", ")')) - not choosing between them. Attach the tag to the right one with: gh api -X PATCH /repos/$r/releases/<id> -f tag_name=$t"; return 1
    fi
    echo "FAIL [one-release]: no release carries the tag $t in $r after $attempt read(s) of the listing, so there is nothing to publish onto"; return 1
  fi
  if [ "$count" -eq 1 ]; then
    printf '%s' "$summary" | jq -r --arg t "$t" '.[0] | "one-release: \(.id) is the only release tagged \($t) (\(if .draft then "draft" else "published" end), \(.assets) asset(s))"'
    return 0
  fi
  # More than one. Name every id, so the deletion is a decision about a named object, and say which one
  # the tag endpoint serves - that is the release a downloader gets, so it is the one that has to stay.
  served=$(gh api "repos/$r/releases/tags/$t" --jq '.id') || served='unknown'
  echo "FAIL [one-release]: $count releases carry the tag $t: $(printf '%s' "$summary" | jq -r 'map("\(.id) (\(if .draft then "draft" else "published" end), \(.assets) asset(s))") | join(" and ")'). One tag is one release: the tag endpoint serves $served, so that is the one downloads come from, and the other has to be deleted before anything is published onto this tag - a consumer that lists releases can be handed either object."
  return 1
}


# --self-test: both states, on purpose, with a stub gh. The fault this file was fixed for is one that
# only shows up when a draft's binary and its sidecar change together, so the draft case is here in its
# own right and the published case is here to prove it did not move.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so neither state was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
if [ "${1:-}" = "api" ]; then
  case "${2:-}" in
    # the releases listing the one-release assertion reads. RELDUP=1 answers with the twin that
    # eon-desktop-v1.12.11 had on 2026-12-09, so the refusal is exercised and not just written down.
    *"releases?"*)
      # A LISTING LONGER THAN THE OLD 20-PAGE BOUND. The repo passed 2000 releases on 2026-12-24 and the
      # count came back COULD-NOT-RUN at page 20, refusing a real Windows publish. LIST_PAGES serves that
      # shape: full pages up to the last one, a short last page, and the tagged release on the last page.
      if [ -n "${LIST_PAGES:-}" ]; then
        pg=$(printf '%s' "$2" | sed -n 's/.*[?&]page=\([0-9][0-9]*\).*/\1/p'); pg=${pg:-1}
        n_items=100
        [ "$pg" -ge "$LIST_PAGES" ] && n_items=2
        out='['; i=0
        while [ "$i" -lt "$n_items" ]; do
          i=$((i + 1))
          tag='v8'
          if [ "$pg" -ge "$LIST_PAGES" ] && [ "$i" -eq 1 ]; then tag='v9'; fi
          [ "$i" -gt 1 ] && out="$out,"
          out="$out{\"id\":$((pg * 1000 + i)),\"tag_name\":\"$tag\",\"draft\":false,\"assets\":[]}"
        done
        printf '%s]\n' "$out"; exit 0
      fi
      # THE RELEASE THAT IS NOT VISIBLE YET, and one that never is. The resolution reads this list
      # because a draft is invisible to the tag endpoint; planted here so the retry and the refusal
      # are both exercised.
      if [ -n "${REL_NOT_FOUND_ONCE:-}" ] && [ ! -f "${REL_NOT_FOUND_ONCE}.done" ]; then
        : > "${REL_NOT_FOUND_ONCE}.done"
        echo "release not found" >&2; exit 1
      fi
      # REL_NOT_FOUND_ALWAYS IS ABOUT THE TAG AND THE RELEASE VIEW, NOT ABOUT THE LISTING. The listing is the
      # path that finds a draft the tag endpoint cannot see, so a stub that also fails the listing makes that
      # case impossible to pass - which is what happened: the case landed red on main on 2026-12-23, with the
      # flag set to model a tag-endpoint 404 and the listing answering 404 for it as well.
      # A rate limit on the listing itself: once (then the read answers) and always, so the retry and
      # the honest refusal are both exercised rather than written down.
      if [ -n "${LISTRATE_ONCE:-}" ] && [ ! -f "${LISTRATE_ONCE}.done" ]; then
        : > "${LISTRATE_ONCE}.done"
        echo "HTTP 403: API rate limit exceeded for installation (https://api.github.com/repos/o/r/releases?per_page=100&page=1)" >&2; exit 1
      fi
      if [ "${LISTRATE_ALWAYS:-}" = "1" ]; then
        echo "HTTP 403: API rate limit exceeded for installation (https://api.github.com/repos/o/r/releases?per_page=100&page=1)" >&2; exit 1
      fi
      # A CLEAN LISTING THAT DOES NOT CARRY THE RELEASE YET: exit 0, an empty array, no error text. This is
      # the shape that cost ORION 0.6.9 three cuts, and it is not the same fixture as LIST_EMPTY_ONCE below
      # when that one is paired with an error on the first read.
      if [ -n "${LIST_EMPTY_CLEAN_ONCE:-}" ] && [ ! -f "${LIST_EMPTY_CLEAN_ONCE}.done" ]; then
        : > "${LIST_EMPTY_CLEAN_ONCE}.done"; printf '[]\n'; exit 0
      fi
      if [ -n "${LISTJSON:-}" ]; then cat "$LISTJSON"; exit 0; fi
      # The list can miss a release too, for the second before the create returns: emptied once here so the
      # retry is exercised on the path that now consults the list as well as the tag endpoint.
      if [ -n "${LIST_EMPTY_ONCE:-}" ] && [ ! -f "${LIST_EMPTY_ONCE}.done" ]; then
        : > "${LIST_EMPTY_ONCE}.done"; printf '[]\n'; exit 0
      fi
      if [ "${LIST_EMPTY:-}" = "1" ]; then printf '[]\n'; exit 0; fi
      if [ "${RELDUP:-}" = "1" ]; then
        printf '[{"id":4242,"tag_name":"v9","draft":false,"assets":[]},{"id":4243,"tag_name":"v9","draft":false,"assets":[]}]\n'
      else
        printf '[{"id":4242,"tag_name":"v9","draft":false,"assets":[]}]\n'
      fi
      exit 0 ;;
    # THE BY-TAG READ. 404 BY DEFAULT, because that is the state every case written before 2026-12-25 was
    # in: the resolution they exercise is the listing one, and a tag endpoint that always answered would
    # have made every "no release" case pass through a release that was never there. TAGJSON serves the
    # endpoint answering (the stale-listing case); TAG_404 makes it say no for a tag it would otherwise know.
    *"/releases/tags/"*)
      if [ "${TAG_404:-0}" = "1" ]; then echo "HTTP 404: Not Found" >&2; exit 1; fi
      if [ -n "${TAGJSON:-}" ]; then cat "$TAGJSON"; exit 0; fi
      echo "HTTP 404: Not Found" >&2; exit 1 ;;
    # The page-count probe. `gh api -i` puts the URL in the third argument, so it lands here and not in the
    # listing case above. LINK_LAST is the last page its header names, which with per_page=1 is the number
    # of releases in the fixture; unset means no Link header, which is a listing that will not say.
    -i)
      case "${3:-}" in
        *"releases?"*)
          if [ -n "${LINK_LAST:-}" ]; then
            printf 'HTTP/2.0 200 OK\nLink: <https://api.github.com/repositories/1/releases?per_page=1&page=%s>; rel="last"\n\n[{"id":1}]\n' "$LINK_LAST"; exit 0
          fi
          printf 'HTTP/2.0 200 OK\n\n[{"id":1}]\n'; exit 0 ;;
      esac ;;
    # The adoption attaches a tag to an untagged draft with a PATCH on the release id.
    -X) case "$*" in *PATCH*"/releases/"*) printf '{"id":7777,"tag_name":"v9"}\n'; exit 0 ;; esac ;;
  esac
  cat "${RELJSON:?}"; exit 0
fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "view" ]; then
  # A release this run just published can lag the very next read: measured 2026-12-23 on ferry-v0.1.24,
  # where the lookup nine hundredths of a second after a successful read-back said the release did not
  # exist. Planted here so the retry is exercised, and so a release that never appears is still refused.
  # ONLY THE RESOLUTION CALL (the one that asks for --json databaseId) is made to lag. An earlier
  # lookup in the same run may ask the same question for another reason, and a stub that fails that
  # one measures the wrong thing.
  case " $* " in
    *" --json "*)
      if [ -n "${REL_NOT_FOUND_ONCE:-}" ] && [ ! -f "${REL_NOT_FOUND_ONCE}.done" ]; then
        : > "${REL_NOT_FOUND_ONCE}.done"
        echo "release not found" >&2; exit 1
      fi
      if [ "${REL_NOT_FOUND_ALWAYS:-}" = "1" ]; then echo "release not found" >&2; exit 1; fi
      ;;
  esac
  printf '4242\n'; exit 0
fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "upload" ]; then
  # Two failures the publisher must treat differently, planted here so both paths are proved: a rate-limit
  # 403 that clears on the next attempt, and a permission 403 that never will.
  if [ "${PERM_403:-}" = "1" ]; then
    echo "HTTP 403: Resource not accessible by integration (https://api.github.com/repos/o/r/releases/4242/assets)" >&2; exit 1
  fi
  if [ "${RATE_ONCE:-}" = "1" ] && [ ! -f "${UPLOADS:?}.limited" ]; then
    : > "${UPLOADS}.limited"
    echo "HTTP 403: API rate limit exceeded for installation (https://api.github.com/repos/o/r/releases/4242/assets)" >&2; exit 1
  fi
  shift 2; for a in "$@"; do case "$a" in --*) ;; *) printf '%s\n' "$a" >> "${UPLOADS:?}";; esac; done; exit 0; fi
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH"
  bad=0; n=0
  # The release carries the OLD pair: the binary it was first published with, and the sidecar that
  # described it. A rebuild changes both, which is exactly the case that could not land.
  oldbin=$(printf 'A' | sha256sum | cut -d' ' -f1)
  newbin=$(printf 'B' | sha256sum | cut -d' ' -f1)
  release_json() { # <draft true|false> <extra sidecar hash or empty> <sidecar states this hash for app.bin>
    printf '{"draft":%s,"assets":[{"name":"app.bin","digest":"sha256:%s"}%s]}\n' \
      "$1" "$oldbin" \
      "$( [ -n "$2" ] && printf ',{"name":"app.bin.sha256","digest":"sha256:%s"}' "$2" )"
  }
  case_run() { # <name> <rel.json> <expect rc> <expect text> <files...>
    local name=$1 rel=$2 want_rc=$3 want_text=$4; shift 4
    local d="$st/$name"; mkdir -p "$d"
    cp "$rel" "$d/rel.json"; : > "$d/uploads"
    local out rc
    # defaulted-input-ok: RELDUP is read only by this harness's own stub, where unset means "answer with one release", which is the ordinary case the other cases want; it is never an input to the publisher.
    out=$(RELDUP="${RELDUP:-}" RELJSON="$d/rel.json" UPLOADS="$d/uploads" bash "$0" v9 "$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else
      echo "PASS self-test: $name -> exit $rc, and it said why"
    fi
  }
  # the sidecar files each case uploads, built where the case can name them
  mk() { mkdir -p "$st/$1"; printf '%s' "$2" > "$st/$1/app.bin"; printf '%s  app.bin\n' "$3" > "$st/$1/app.bin.sha256"; }

  release_json true  "$oldbin" > "$st/rel-draft-sidecar.json"     # the draft already carries the old pair
  release_json true  ""        > "$st/rel-draft-binary.json"      # a draft that carries only the binary
  release_json false "$oldbin" > "$st/rel-pub-sidecar.json"       # a published release with the old pair
  release_json false ""        > "$st/rel-pub-binary.json"
  printf '{"draft":false,"assets":[]}\n' > "$st/rel-pub-empty.json"   # created published, no asset on it yet

  # 1. a rebuild on a draft: the binary changes and its sidecar changes with it - the pair goes up
  mk draft-rebuild B "$newbin"
  case_run draft-rebuild "$st/rel-draft-sidecar.json" 0 "the pair goes up together (draft release" \
    "$st/draft-rebuild/app.bin" "$st/draft-rebuild/app.bin.sha256"
  # 2. a draft whose sidecar still states the old hash: refused, and the message names the side it read
  mk draft-stale B "$oldbin"
  case_run draft-stale-sidecar "$st/rel-draft-sidecar.json" 1 "must agree before either goes up" \
    "$st/draft-stale/app.bin" "$st/draft-stale/app.bin.sha256"
  # 3. a published release: a changed binary is refused, exactly as it was before this change
  mk pub-binary B "$newbin"
  case_run published-binary "$st/rel-pub-binary.json" 1 "A published release's assets are immutable" \
    --require-exact "$st/pub-binary/app.bin"
  # 3b. the same file, without --require-exact, which is the default since 2026-12-15: it is skipped
  #     loudly, nothing is uploaded, and the skip lands in the run summary. This is the case that made a
  #     re-run able to finish after FERRY 0.1.14 lost its macOS dmgs to a published release whose .deb had
  #     been rebuilt - and the case where "skip" must not mean "silently drop".
  mk pub-skip B "$newbin"
  : > "$st/pub-skip/uploads"; : > "$st/pub-skip/summary.md"
  _rc=0
  _out=$(GITHUB_STEP_SUMMARY="$st/pub-skip/summary.md" RELJSON="$st/rel-pub-binary.json" UPLOADS="$st/pub-skip/uploads" \
      bash "$0" v9 "$st/pub-skip/app.bin" 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" != 0 ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-binary-skipped: exit $_rc, wanted 0"; printf '%s\n' "$_out" | sed 's/^/    /'
  elif ! printf '%s' "$_out" | grep -qF "SKIPPED [publish-asset]: app.bin"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-binary-skipped: it did not say it skipped the file"; printf '%s\n' "$_out" | sed 's/^/    /'
  elif [ -s "$st/pub-skip/uploads" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-binary-skipped: it uploaded the file it said it skipped"
  elif ! grep -qF 'app.bin' "$st/pub-skip/summary.md"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-binary-skipped: the skip never reached the run summary"
  else
    echo "PASS self-test: published-binary-skipped -> exit 0, said it skipped the file, uploaded nothing, and the skip is in the run summary"
  fi
  # 3c. the pair a rebuild actually hands over: the binary changed and so did its sidecar. The binary is
  #     skipped, so the sidecar must be skipped with it - uploading a new sidecar over the published binary
  #     would leave the release's own checksum disagreeing with its own file. This is the FERRY 0.1.14
  #     shape: a rebuilt .deb beside its rebuilt .sha256, with the mac dmgs queued behind them.
  mk pub-pair B "$newbin"
  : > "$st/pub-pair/uploads"
  _rc=0
  _out=$(RELJSON="$st/rel-pub-sidecar.json" UPLOADS="$st/pub-pair/uploads" \
      bash "$0" v9 "$st/pub-pair/app.bin" "$st/pub-pair/app.bin.sha256" 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" != 0 ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-pair-skipped: exit $_rc, wanted 0"; printf '%s\n' "$_out" | sed 's/^/    /'
  elif ! printf '%s' "$_out" | grep -qF "SKIPPED [publish-asset]: app.bin.sha256 is not uploaded either"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-pair-skipped: the sidecar was not skipped with its binary"; printf '%s\n' "$_out" | sed 's/^/    /'
  elif [ -s "$st/pub-pair/uploads" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL published-pair-skipped: it uploaded one of the pair it said it skipped"
  else
    echo "PASS self-test: published-pair-skipped -> the rebuilt binary and its rebuilt sidecar both stay as published, and nothing was uploaded"
  fi

  # 4. a published release: a sidecar that disagrees with the published bytes is refused
  mk pub-stale A "$newbin"
  case_run published-stale-sidecar "$st/rel-pub-sidecar.json" 1 "is not a repair" \
    "$st/pub-stale/app.bin.sha256"
  # 5. a published release: the same sidecar corrected to describe the published bytes is allowed
  mk pub-repair A "$oldbin"
  case_run published-repair "$st/rel-pub-sidecar.json" 0 "(published release: the sidecar describes the bytes the release holds)" \
    "$st/pub-repair/app.bin.sha256"
  # 6. a sidecar naming a file that is neither in this upload nor on the release checksums nothing
  mk names-nothing B "$newbin"
  printf '%s  other.bin\n' "$newbin" > "$st/names-nothing/app.bin.sha256"
  case_run sidecar-names-nothing "$st/rel-draft-binary.json" 1 "neither in this upload nor on" \
    "$st/names-nothing/app.bin.sha256"
  # 7. a release that was created published and still carries nothing: the pair is its first upload, so
  #    the sidecar describes the file beside it. Run 48584005629 refused exactly this, and by then the
  #    release was already public with no asset on it.
  mk pub-first-upload B "$newbin"
  case_run published-first-upload "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/pub-first-upload/app.bin" "$st/pub-first-upload/app.bin.sha256"
  # 8. and the same empty release still refuses a sidecar naming a file nobody has
  mk pub-empty-nothing B "$newbin"
  printf '%s  other.bin\n' "$newbin" > "$st/pub-empty-nothing/app.bin.sha256"
  case_run published-empty-names-nothing "$st/rel-pub-empty.json" 1 "neither in this upload nor on" \
    "$st/pub-empty-nothing/app.bin.sha256"

  # 9. the shape a build uses when it hashes in a subdirectory: the dmgs are in dist/ and the sidecar
  #    sits in the parent, naming them by basename. CORTEX's 5.87.1 mac job did exactly this and every
  #    dmg was reported as "neither in this upload nor on the release" after both had built, been
  #    verified and been hashed - the release was left with no macOS build at all.
  mkdir -p "$st/mac-shape/dist"
  printf 'B' > "$st/mac-shape/dist/CORTEX-macOS-arm64.dmg"
  printf '%s  CORTEX-macOS-arm64.dmg\n' "$newbin" > "$st/mac-shape/CORTEX-5.87.1-mac.sha256"
  case_run mac-sidecar-in-parent "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/mac-shape/dist/CORTEX-macOS-arm64.dmg" "$st/mac-shape/CORTEX-5.87.1-mac.sha256"

  # 10. a sidecar that carries prose beside its checksums: CORTEX's mac file also records a
  #     "bundle <hash>  CORTEX.app (arm64)" line for the app inside the dmg. Reading its second field as
  #     a file name made the gate refuse both dmgs for naming a file called 5a2882b3...
  mkdir -p "$st/mac-prose/dist"
  printf 'B' > "$st/mac-prose/dist/CORTEX-macOS-arm64.dmg"
  {
    echo "# CORTEX 5.87.1 for macOS"
    echo "# bundle = the .app inside it"
    printf '%s  CORTEX-macOS-arm64.dmg\n' "$newbin"
    echo "bundle 5a2882b3eaa5ee773722ff9beb0f905d7fae6c10502eb2003f84fc71f7fd2f67  CORTEX.app (arm64)"
  } > "$st/mac-prose/CORTEX-5.87.1-mac.sha256"
  case_run mac-sidecar-with-prose "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/mac-prose/dist/CORTEX-macOS-arm64.dmg" "$st/mac-prose/CORTEX-5.87.1-mac.sha256"
  if grep -q 'CORTEX-macOS-arm64.dmg' "$st/mac-sidecar-with-prose/uploads" 2>/dev/null; then
    echo "PASS self-test: the prose case uploaded the dmg too"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL mac-sidecar-with-prose: exited 0 without uploading the file it verified"
  fi

  # 11. a sidecar made only of prose describes nothing, and must not pass by skipping every line
  printf 'bundle %s  CORTEX.app (arm64)\n' "$newbin" > "$st/mac-prose/only-prose.sha256"
  case_run sidecar-only-prose "$st/rel-pub-empty.json" 1 "carries no checksum line" \
    "$st/mac-prose/only-prose.sha256"

  # A gate that only ever refuses is indistinguishable from a gate that cannot allow anything. Exit 0
  # is not enough: this asserts the positive case actually uploaded the file it verified, read back from
  # the stub's own record of the gh calls. An exit code says the gate was satisfied; the upload says it
  # published.
  if grep -q 'CORTEX-macOS-arm64.dmg' "$st/mac-sidecar-in-parent/uploads" 2>/dev/null; then
    echo "PASS self-test: the mac case uploaded the dmg it verified, not only exited 0"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL mac-sidecar-in-parent: exited 0 without uploading the file it verified"
  fi

  # the count itself, on the shapes a full publish cannot be put into: the assertion is one line of the
  # script's work, but "zero releases" and "two releases, one a draft" are states a stub publish cannot
  # reach, and an assertion that only ever meets one release is not proved.
  one_case() { # <name> <listing json, or - for a listing that is not JSON> <expect rc> <expect text>
    local name=$1 body=$2 want_rc=$3 want_text=$4 f out rc
    f="$st/$name.listing.json"
    if [ "$body" = '-' ]; then printf 'not json\n' > "$f"; else printf '%s\n' "$body" > "$f"; fi
    # ONE_RELEASE_ABSENT_TRIES=1: the two zero cases would otherwise wait out the real retry window,
    # which exists for a live create and has nothing to measure in a stub.
    out=$(LISTJSON="$f" ONE_RELEASE_ABSENT_TRIES=1 assert_one_release v9 aethongroup/aethon-desktop 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else
      echo "PASS self-test: $name -> exit $rc, and it said why"
    fi
  }
  one_case one-release \
    '[{"id":474917758,"tag_name":"v9","draft":false,"assets":[{"name":"a"},{"name":"b"}]}]' \
    0 "one-release: 474917758 is the only release tagged v9 (published, 2 asset(s))"
  one_case no-release '[]' 1 "no release carries the tag v9"
  one_case other-tags-only '[{"id":1,"tag_name":"v8","draft":false,"assets":[{"name":"z"}]}]' 1 "no release carries the tag v9"
  one_case duplicate-published \
    '[{"id":474917758,"tag_name":"v9","draft":false,"assets":[{"name":"a"}]},{"id":474917763,"tag_name":"v9","draft":false,"assets":[]}]' \
    1 "2 releases carry the tag v9"
  one_case duplicate-draft \
    '[{"id":474917758,"tag_name":"v9","draft":false,"assets":[{"name":"a"}]},{"id":474917763,"tag_name":"v9","draft":true,"assets":[]}]' \
    1 "474917763 (draft, 0 asset(s))"
  one_case unreadable-listing - 3 "COULD-NOT-RUN"
  # A LISTING LONGER THAN THE OLD 20-PAGE BOUND, which is the fault this bound was fixed for: on 2026-12-24
  # the repo held 2002 releases, page 20 came back full, and the count came back COULD-NOT-RUN - which
  # refused LUCID 1.10.158's Windows publish and left its installer on a draft with no sidecar. The count
  # has to read to the end of the listing whatever its length, and find the release on the last page.
  _rc=0
  _out=$(LIST_PAGES=25 LINK_LAST=2500 ONE_RELEASE_ABSENT_TRIES=1 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] && printf '%s' "$_out" | grep -qF "one-release: 25001 is the only release tagged v9" \
     && printf '%s' "$_out" | grep -qF "reads to its end"; then
    echo "PASS self-test: one-release-long-listing -> read 25 pages of a 2500-release listing and found the one release on the last of them"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-long-listing: exit $_rc, wanted 0 with the release found on page 25"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # THE TOOL ITSELF ABSENT, which is what the fleet's tool-absence lint refuses: a page count read out of a
  # gh that was never checked to be there. Planted by running the function with no PATH at all.
  _rc=0
  _out=$(PATH=/nonexistent one_release_page_cap aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 3 ] && printf '%s' "$_out" | grep -qF "gh is not on PATH, so the number of pages"; then
    echo "PASS self-test: one-release-no-gh -> a missing gh is COULD-NOT-RUN with the tool named, not a listing that named no page"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-no-gh: exit $_rc, wanted 3 naming gh"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # AND THE BOUND STILL FAILS LOUDLY when the listing grows past what it said it had: three pages announced,
  # pages that keep coming back full. A count of part of the listing must never pass as a count.
  _rc=0
  _out=$(LIST_PAGES=99 LINK_LAST=300 ONE_RELEASE_ABSENT_TRIES=1 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 3 ] && printf '%s' "$_out" | grep -qF "reached the 5-page cap with a full page"; then
    echo "PASS self-test: one-release-listing-grew -> a listing that outran its own page count is a COULD-NOT-RUN, not a count"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-listing-grew: exit $_rc, wanted 3 with the cap named"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # The listing read is rate limited, once and then always. Until 2026-12-22 the first of these was not
  # retried at all: LUCID 1.10.120's mac leg lost its build to it at 07:15:39Z.
  mkdir -p "$st/rate"; rm -f "$st/rate/listed.done"
  _rc=0
  _out=$(LISTRATE_ONCE="$st/rate/listed" ONE_RELEASE_RATE_WAIT=0 ONE_RELEASE_ABSENT_TRIES=1 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] && printf '%s' "$_out" | grep -qF "is the only release tagged v9" \
     && printf '%s' "$_out" | grep -qF "was rate limited, reading it again"; then
    echo "PASS self-test: one-release-rate-retry -> the rate-limited page was read again and the count landed"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-rate-retry: exit $_rc"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  _rc=0
  _out=$(LISTRATE_ALWAYS=1 ONE_RELEASE_RATE_TRIES=1 ONE_RELEASE_ABSENT_TRIES=1 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 3 ] && printf '%s' "$_out" | grep -qF "could not read page 1 of the releases" \
     && printf '%s' "$_out" | grep -qF "rate limit exceeded"; then
    echo "PASS self-test: one-release-rate-refused -> a rate limit that never clears is a COULD-NOT-RUN and it says what the API said"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-rate-refused: exit $_rc, wanted 3 with the API's own words"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # THE DRAFT WITH NO TAG ON IT. prism-web and alhayat-room-desktop, 2026-12-23: each cut a verified installer,
  # each create printed an untagged-<hash> draft, and each publish died on "no release tagged" five reads later.
  # One untagged draft is adopted by attaching the tag to it; two are refused, because choosing one is a guess
  # about whose bytes these are. Both directions, or the rule is only a comment.
  mkdir -p "$st/untagged"; printf '[{"id":7777,"tag_name":"untagged-abc123","draft":true,"assets":[]}]\n' > "$st/untagged/list.json"
  _rc=0
  _out=$(LISTJSON="$st/untagged/list.json" ONE_RELEASE_ABSENT_TRIES=1 ONE_RELEASE_ABSENT_WAIT=0 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] && printf '%s' "$_out" | grep -qF "was an untagged draft (7777)"; then
    echo "PASS self-test: one-release-untagged -> an untagged draft is adopted by attaching the tag to it, not reported as absent"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-untagged: exit $_rc, wanted 0 with the adoption line"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  mkdir -p "$st/untagged2"; printf '[{"id":7777,"tag_name":"untagged-abc123","draft":true,"assets":[]},{"id":7778,"tag_name":"untagged-def456","draft":true,"assets":[]}]\n' > "$st/untagged2/list.json"
  _rc=0
  _out=$(LISTJSON="$st/untagged2/list.json" ONE_RELEASE_ABSENT_TRIES=1 ONE_RELEASE_ABSENT_WAIT=0 \
         assert_one_release v9 aethongroup/aethon-desktop 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 1 ] && printf '%s' "$_out" | grep -qF "not choosing between them"; then
    echo "PASS self-test: one-release-untagged-two -> two untagged drafts are refused rather than guessed between"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL one-release-untagged-two: exit $_rc, wanted 1 with the refusal"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # THE RELEASE THAT IS NOT VISIBLE YET. ferry-v0.1.24 on 2026-12-23: read back as public with nine
  # assets at 16:09:34.18, then "no release tagged" at 16:09:34.27. Once, then it answers.
  mkdir -p "$st/lag"; rm -f "$st/lag/notfound.done" "$st/lag/listempty.done"
  printf '{"draft":false,"assets":[]}\n' > "$st/lag/rel.json"
  : > "$st/lag/uploads"
  _rc=0
  _out=$(REL_NOT_FOUND_ONCE="$st/lag/notfound" LIST_EMPTY_ONCE="$st/lag/listempty" PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=4 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] && printf '%s' "$_out" | grep -qF "the release is not visible yet"; then
    echo "PASS self-test: release-lag -> a not-found right after a publish was read again and the upload landed"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL release-lag: exit $_rc"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # A LISTING THAT READS FINE AND DOES NOT NAME THE TAG YET. ORION 0.6.9, run 51441187300: the draft was
  # created at 21:33:12 and the publish failed at 21:33:14 with "no release tagged ... after 5 reads" and an
  # empty cause, having made one read - the listing answered cleanly without the tag, the empty message could
  # not match the not-found test, and the function returned without ever reaching the retry.
  mkdir -p "$st/clean"; rm -f "$st/clean/empty.done"
  : > "$st/lag/uploads"
  _rc=0
  _out=$(LIST_EMPTY_CLEAN_ONCE="$st/clean/empty" PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=3 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  # The assertion is the second read and its answer: with the old code the empty message could not match the
  # not-found test, so the function returned 1 before the second read ever happened.
  if [ "$_rc" = 0 ] && printf '%s' "$_out" | grep -qF "the release list names it as 4242"; then
    echo "PASS self-test: list-clean-tag-absent -> a listing that reads fine without the tag is read again, not reported as absent"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL list-clean-tag-absent: exit $_rc, wanted 0 with the second read naming the release"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # AND A RELEASE THAT NEVER APPEARS IS STILL A REFUSAL, not an infinite wait. The list is emptied too,
  # because the list is where a draft is found: with the tag in the list this is the draft case below.
  _rc=0
  _out=$(REL_NOT_FOUND_ALWAYS=1 LIST_EMPTY=1 PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=2 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 1 ] && printf '%s' "$_out" | grep -qF "after 2 reads"; then
    echo "PASS self-test: release-never-appears -> a not-found that never clears is refused, and the line says how many reads it took"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL release-never-appears: exit $_rc, wanted 1"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # THE DRAFT THAT THE BY-TAG ENDPOINT CANNOT SEE. prism-web-v2bfb4c0 on 2026-12-23: the tag endpoint said
  # not-found while the release existed as a draft, and the publish died with nothing to publish onto. The
  # list names it, so the id comes from there and the upload lands.
  _rc=0
  : > "$st/lag/uploads"
  _out=$(REL_NOT_FOUND_ALWAYS=1 PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=2 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  # THE ASSERTION IS THE UPLOAD, NOT A SENTENCE. This case was landed expecting "the release list names it as",
  # which resolve_release prints only on the path that asks the tag endpoint first - and the resolution reads
  # the list first now, so that path is not taken and the case was red on main from the moment it landed. What
  # the case is for is that a draft the tag endpoint cannot see still gets its asset, so that is what it checks.
  if [ "$_rc" = 0 ] && [ -s "$st/lag/uploads" ]; then
    echo "PASS self-test: draft-invisible-to-the-tag-endpoint -> the id came from the release list and the upload landed"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL draft-invisible-to-the-tag-endpoint: exit $_rc"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi

  # THE LISTING THAT IS HOURS STALE AND THE TAG READ THAT ANSWERS IT. 2026-12-25, the room's 1.5.177
  # desktop cut: the release was created at 22:26:33Z and published at 22:43:55Z, the listing this token
  # is served still stopped at 20:16:51Z, and five reads of it over thirty-five seconds all said "no
  # release tagged alhayat-room-desktop-v1.5.177" while GET /releases/tags/<tag> answered for it at once.
  # The finalize job went red on a release that existed, was published, and carried all thirteen assets.
  # Both halves are asserted here: the resolution finds it by tag, and the count does not call a stale
  # listing a zero.
  mkdir -p "$st/stale"
  printf '{"id":496683528,"tag_name":"v9","draft":false,"assets":[]}\n' > "$st/stale/tag.json"
  printf '[{"id":1,"tag_name":"v8","draft":false,"assets":[]}]\n' > "$st/stale/list.json"
  : > "$st/lag/uploads"
  _rc=0
  _out=$(TAGJSON="$st/stale/tag.json" LISTJSON="$st/stale/list.json" PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=2 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] \
     && printf '%s' "$_out" | grep -qF "the by-tag read answers for v9 as 496683528" \
     && printf '%s' "$_out" | grep -qF "the listing this token is served is stale, so how many releases carry v9 is unknown" \
     && [ -s "$st/lag/uploads" ]; then
    echo "PASS self-test: stale-listing -> the release was found by tag while the listing did not name it, the count said stale and not zero, and the upload landed"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL stale-listing: exit $_rc, wanted 0 with the by-tag read and the stale-listing line"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi
  # THE OTHER DIRECTION, WHICH MUST NOT REGRESS: the tag endpoint 404s - that is what a DRAFT looks like -
  # and the release is only on the listing. The tag read must not become the only read.
  printf '[{"id":4243,"tag_name":"v9","draft":true,"assets":[]}]\n' > "$st/stale/draft.json"
  : > "$st/lag/uploads"
  _rc=0
  _out=$(TAG_404=1 LISTJSON="$st/stale/draft.json" PUBLISH_NOT_FOUND_WAIT=0 PUBLISH_NOT_FOUND_TRIES=2 \
         RELJSON="$st/lag/rel.json" UPLOADS="$st/lag/uploads" bash "$0" v9 /etc/hostname 2>&1) || _rc=$?
  n=$((n+1))
  if [ "$_rc" = 0 ] && [ -s "$st/lag/uploads" ]; then
    echo "PASS self-test: tag-404-draft-on-the-listing -> a draft the tag endpoint cannot see is still found on the listing and its asset lands"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL tag-404-draft-on-the-listing: exit $_rc, wanted 0 with an upload"; printf '%s\n' "$_out" | sed 's/^/    /'
  fi

  # 8. two releases carry the tag: the id this script resolved is only one of them, so the publish
  #    refuses before uploading and names both, which is the state eon-desktop-v1.12.11 was in.
  mk dup-upload B "$newbin"
  RELDUP=1 case_run duplicate-release "$st/rel-draft-sidecar.json" 1 "2 releases carry the tag v9" \
    "$st/dup-upload/app.bin" "$st/dup-upload/app.bin.sha256"
  n=$((n+1))
  if [ -s "$st/duplicate-release/uploads" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL duplicate-release: it refused but still uploaded $(wc -l < "$st/duplicate-release/uploads") file(s)"
  else
    echo "PASS self-test: duplicate-release -> refused before a single byte went up"
  fi
  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1; fi
  # A rate-limit 403 is transient by definition: it carries a reset time, and treating it like a permission
  # 403 is what turns a five-second wait into a lost build (LUCID's Android attach, 12 December).
  mk rate-limit-403 B "$newbin"
  RATE_ONCE=1 PUBLISH_RETRY_WAIT=0 PUBLISH_RETRY_TRIES=2 \
    case_run rate-limit-403 "$st/rel-draft-sidecar.json" 0 "rate limited, retrying" \
      "$st/rate-limit-403/app.bin" "$st/rate-limit-403/app.bin.sha256"
  if [ -s "$st/rate-limit-403/uploads" ]; then
    echo "PASS self-test: rate-limit-403 -> the retry landed the upload"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL rate-limit-403: it retried but never uploaded the file"
  fi

  # A permission 403 is permanent: retrying it wastes the queue and buries the cause (EON, 12 December).
  mk perm-403 B "$newbin"
  PERM_403=1 PUBLISH_RETRY_WAIT=0 PUBLISH_RETRY_TRIES=2 \
    case_run perm-403 "$st/rel-draft-sidecar.json" 1 "A permission 403 is permanent" \
      "$st/perm-403/app.bin" "$st/perm-403/app.bin.sha256"
  # The status is kept and asserted: this case exists to prove a permanent 403 is not retried, and a run
  # that threw the exit away would pass on a script that retried and then failed for another reason.
  PERM_RC=0
  PERM_OUT=$(PERM_403=1 PUBLISH_RETRY_WAIT=0 PUBLISH_RETRY_TRIES=2 RELJSON="$st/rel-draft-sidecar.json" \
    UPLOADS="$st/perm-403/uploads2" bash "$0" v9 "$st/perm-403/app.bin" "$st/perm-403/app.bin.sha256" 2>&1) || PERM_RC=$?
  if [ "$PERM_RC" = 0 ]; then echo "SELF-TEST FAIL perm-403: the run exited 0 on a permanent permission error"; exit 1; fi
  case "$PERM_OUT" in
    *retrying*) bad=$((bad+1)); echo "SELF-TEST FAIL perm-403: it retried a permanent permission error" ;;
    *) echo "PASS self-test: perm-403 -> it did not retry a permanent permission error" ;;
  esac

  echo "SELF-TEST PASS: $n cases - the count itself answers one release, no release, other tags, a duplicate draft and an unreadable listing; a draft's rebuilt pair lands, a draft's stale sidecar does not, a sidecar naming nothing is refused, a published release refuses a changed binary with --require-exact, skips it loudly and records it in the run summary without it, and still refuses a lying sidecar while allowing a repair, and a rebuilt binary takes its rebuilt sidecar out of the upload with it, a release created published and empty takes its first pair, and a tag carrying two releases is refused before anything is uploaded, a rate-limit 403 is retried until the upload lands, a permission 403 is refused without a retry, a release that is not visible yet is read again, and one that never appears is refused saying how many reads it took, and a listing that is hours stale is answered by the by-tag read while a tag endpoint that 404s a draft still falls back to the listing"
  exit 0
fi

# Assert the tools this script cannot work without, once, for every caller. Without this a runner that
# has no gh fails with whatever gh's absence happens to print ("command not found" inside a pipeline,
# or an empty release that reads as "no release tagged X"), and the caller has to work out which of the
# two it was. A missing tool is not a verdict about a release.
command -v gh >/dev/null 2>&1 || { echo "::error::COULD-NOT-RUN [publish-asset]: gh is not on PATH, so nothing was published and nothing about the release was measured"; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "::error::COULD-NOT-RUN [publish-asset]: jq is not on PATH, so nothing was published and nothing about the release was measured"; exit 3; }
command -v sha256sum >/dev/null 2>&1 || { echo "::error::COULD-NOT-RUN [publish-asset]: sha256sum is not on PATH, so no file could be hashed and nothing was published"; exit 3; }

tag="${1:?usage: publish-release-asset.sh <tag> <file> [<file> ...] [--require-exact]}"
shift
# --require-exact: a byte difference on an asset the release already published fails the step, which is
# what this script did unconditionally until 2026-12-15. The default is now to skip that file loudly and
# carry on, because every leg rebuilds on a re-run and a rebuilt installer is not byte-reproducible: the
# strict rule made a re-run unable to finish, so a platform lost to a runner outage could never be added.
# The tree checks in the job have already passed by the time this script runs, so a difference here is
# non-reproducibility and not a wrong tree. --require-exact is for a caller that wants the old rule.
require_exact=no
_files=()
for _a in "$@"; do
  case "$_a" in
    --require-exact) require_exact=yes ;;
    *) _files+=("$_a") ;;
  esac
done
set -- ${_files[@]+"${_files[@]}"}
[ "$#" -ge 1 ] || { echo "::error::FAIL [publish-asset]: no files named"; exit 2; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

# --- two legs, two files, one name: refuse before the upload rather than after it --------------------
# 2026-12-14, a hand publish: the linux and windows legs of one release each produced a SHA256SUMS.txt, both
# were handed to this script in one invocation, gh answered "ReleaseAsset.name already exists" for the second
# and the whole batch aborted. The three installers had already gone up so nothing was lost, but the release
# ended up carrying the windows sums under SHA256SUMS.txt and a hand-named SHA256SUMS-linux.txt - a checksum
# file that names half the release and looks complete, which is the one thing a checksum file must never do.
#
# Two refusals, both before a byte is uploaded and before anything is read from the API:
#   1. two paths in one invocation with the same file name. An asset name is unique per release, so a batch
#      carrying both cannot be honest about either. Name each leg's list for its leg.
#   2. a SHA256SUMS.txt that does not name every other file in the same invocation. That is one leg's sums
#      standing in for another's, and the fix is the same: one combined list, or one per leg.
_dupe=$(for f in "$@"; do basename "$f"; done | sort | uniq -d | head -1)
if [ -n "$_dupe" ]; then
  echo "::error::FAIL [publish-asset]: two files in this invocation are both named $_dupe, and an asset name is unique on a release, so uploading both would collide and abort the batch:"
  for f in "$@"; do
    # The read is asserted before it is compared, the same way the sidecar loop below does it: a basename
    # that could not be read would decide the comparison as "not the colliding one" and quietly shorten the
    # list of files this message is naming, which is the one thing the message exists to do.
    _base=$(basename "$f")
    [ -n "$_base" ] || continue
    [ "$_base" = "$_dupe" ] && echo "  $f"
  done
  echo "  Name each leg's list for its leg (SHA256SUMS-linux.txt, SHA256SUMS-windows.txt), or upload one combined list built from the release itself with tools/release/sums.sh. Nothing was uploaded."
  exit 1
fi
for f in "$@"; do
  # Same shape as the loop above: the name is read into a variable and asserted before it is compared, so a
  # read that came back empty cannot pass for "this is not the sums file" and skip the check silently.
  _fname=$(basename "$f")
  [ -n "$_fname" ] || continue
  [ "$_fname" = "SHA256SUMS.txt" ] || continue
  _listed=$(awk 'NF>=2 && $1 !~ /^#/ {print $2}' "$f" | sort)
  # NO `case` INSIDE THIS SUBSTITUTION. macOS runs this file under bash 3.2, whose parser rejects a case
  # statement inside $( ) on one line - "syntax error near unexpected token `;;'" - which is how run
  # 49474642381 refused to publish on a file bash 5 parses happily (628 lines, 42729 bytes, the size main
  # reports). The two skips are spelled as tests so the same bytes parse on every bash this file meets.
  _others=$(for g in "$@"; do n=$(basename "$g"); if [ "$n" != "SHA256SUMS.txt" ]; then if [ "${n%.sha256}" = "$n" ]; then echo "$n"; fi; fi; done | sort)
  _missing=$(comm -13 <(printf '%s\n' "$_listed") <(printf '%s\n' "$_others") | grep . || true)
  if [ -n "$_missing" ]; then
    echo "::error::FAIL [publish-asset]: $f does not name every file this invocation uploads, so it would stand in for the release's sums while covering part of it. Missing:"
    printf '%s\n' "$_missing" | sed 's/^/  /'
    echo "  Upload one combined SHA256SUMS.txt built from the release itself (tools/release/sums.sh), or name this leg's list for its leg. Nothing was uploaded."
    exit 1
  fi
done

# Resolve the release by id, not by the tag endpoint. GET /releases/tags/<tag> answers 404 for a DRAFT
# release, and a draft is exactly what the desktop path publishes onto before it is public - so the tag
# endpoint made every draft publish fail with "no release tagged X" while the release sat right there.
# Run 48566933243 (EON desktop 1.12.15) died on all three platforms that way on 2026-12-10.
# The reason gh gave reaches the reader: "no release tagged X" and "the token could not read X" are the
# same exit code and different problems, and the second one is not about the release at all.
# Rate limits are transient and they are not a result.
#
# A 403 that says "API rate limit exceeded" is the API refusing to look, not the release being absent and
# not the upload being wrong. On 2026-12-11 all three legs of 1.10.16 built, passed their own checks, and
# died at this call within a minute of each other - and each one reported it in a different voice: gh said
# "release not found", the raw API said "HTTP 403", and the step that caught the exception said "could not
# be read". The call is retried with backoff and says what it is doing, because a known transient that
# costs a person ten minutes of re-dispatching should not be a failure at all.
gh_retry() {
  local tries="${PUBLISH_RETRY_TRIES:-6}" wait_s="${PUBLISH_RETRY_WAIT:-20}" n=1 out rc
  while :; do
    # `if out=$(...)` and not `out=$(...); rc=$?`: under set -e a failing command substitution in a plain
    # assignment aborts the shell before rc is ever read, so every failure inside this function exited 1
    # with nothing printed. That is exactly what the Linux leg of FERRY 0.1.6 did - the last line in the
    # log was a decision about the checksum, and then exit 1 with no reason. A red with no reason costs an
    # hour, and this one hid its own explanation.
    if out=$("$@" 2>&1); then rc=0; else rc=$?; fi
    if [ "$rc" -eq 0 ]; then printf '%s\n' "$out"; return 0; fi
    # Only a 403 that SAYS it is a rate limit is retried. A permission 403 is permanent, and retrying it
    # wastes the queue and buries the cause. Both happened on 12 December: LUCID's Android attach lost a
    # good build to "HTTP 403: API rate limit exceeded" - a five-second wait turned into a lost build -
    # while EON's release lost three runs to "Resource not accessible by integration", where the retry
    # would have hidden the real problem for two minutes and then failed anyway.
    if printf '%s' "$out" | grep -qiE 'rate limit|secondary rate|abuse detection'; then
      if [ "$n" -ge "$tries" ]; then
        printf '%s\n' "$out" >&2
        echo "::error::FAIL [publish-asset]: the API was still rate limited after $tries attempts, so nothing here is a verdict about the release" >&2
        return 1
      fi
      # Jitter, because a retry ladder that is the same for every lane is a thundering herd on a shared
      # token's bucket: several releases attaching at once would come back in lockstep.
      local nap=$((wait_s + RANDOM % 5))
      echo "rate limited, retrying in ${nap}s (attempt $n of $tries)" >&2
      sleep "$nap"
      n=$((n+1)); wait_s=$((wait_s*2))
      continue
    fi
    if printf '%s' "$out" | grep -q 'Resource not accessible by integration'; then
      printf '%s\n' "$out" >&2
      echo "::error::FAIL [publish-asset]: the token is not allowed to write to this release. A permission 403 is permanent and is not retried - if the same workflow published a release earlier today, diff the workflow file at this run's commit against that one before touching the token." >&2
      return "$rc"
    fi
    printf '%s\n' "$out" >&2
    return "$rc"
  done
}

errf=$(mktemp) || { echo "::error::COULD-NOT-RUN [publish-asset]: no temp file, so the release could not be resolved"; exit 3; }
# A RELEASE THIS RUN JUST PUBLISHED CAN BE INVISIBLE TO THE VERY NEXT READ, AND A NOT-FOUND IS NOT A VERDICT.
# Measured 2026-12-23 on ferry-v0.1.24: the run printed "PUBLISHED AND READ BACK: ferry-v0.1.24 is public,
# its tag names a3fc96cc52..., and it carries 9 asset(s)" at 16:09:34.18, and this lookup answered "no
# release tagged ferry-v0.1.24" at 16:09:34.27 - nine hundredths of a second later. The step then told the
# reader the release could not say which page it carries, while both identity documents were on it, and the
# cut went red on a release that was complete. A red that accuses a release of being incomplete when its
# assets are sitting there is worse than no check: it teaches everyone to ignore the red.
# So a not-found here is retried a few times before it is believed. Only a not-found: a permission 403 stays
# permanent, and an upload is never retried this way, because an upload's not-found is a real answer.
exec 3>&2
resolve_release() {
  local tries="${PUBLISH_NOT_FOUND_TRIES:-5}" wait_s="${PUBLISH_NOT_FOUND_WAIT:-2}" n=1 reads=0 out rc msg list
  local tagout tid tagmsg tagrc
  while :; do
    # HOW MANY READS THIS FUNCTION ACTUALLY MADE, not how many it was allowed. The failure line said
    # "after 5 reads" on a call that made none: the first error was not a not-found (gh with no GH_TOKEN
    # prints its own boilerplate), so the loop returned before reading anything, and the number it reported
    # was the retry budget. Measured 2026-12-23 on the room's 1.5.163 desktop cut. A count nobody measured
    # is the same defect as a version nobody built.
    reads=$((reads + 1))
    # BY TAG FIRST, BY LIST SECOND. This was the other way round, and it cost the room's 1.5.177 desktop
    # cut its finalize job on 2026-12-25: the release was created 22:26:33Z and published 22:43:55Z, the
    # listing this token is served still stopped at 20:16:51Z, and five reads of it over thirty-five
    # seconds all said "no release tagged alhayat-room-desktop-v1.5.177" while GET /releases/tags/<tag>
    # answered for it immediately. A listing that is hours stale is not evidence of an absence, and the
    # by-tag read is the read that asks the question this function is asking. The listing is still asked,
    # because a DRAFT is invisible to the tag endpoint and the release lanes publish onto drafts - that is
    # the fallback, not the first answer.
    tagrc=0
    if tagout=$(gh_retry gh api "repos/$repo/releases/tags/$tag" 2>&1); then
      tid=$(printf '%s' "$tagout" | jq -r '.id // empty' 2>/dev/null) || tid=""
      if [ -n "$tid" ]; then
        echo "the by-tag read answers for $tag as $tid, so the listing was not needed" >&3
        printf '%s\n' "$tid"; return 0
      fi
      tagmsg="the by-tag read answered for $tag without a release id"
      tagrc=1
    else
      tagrc=$?
      tagmsg=$tagout
    fi
    # BY THE LIST, NOT BY THE TAG. A release this path publishes onto is a DRAFT until the publish job
    # flips it, and neither the REST tag endpoint nor `gh release view <tag>` can see a draft: measured
    # 2026-12-23 on ferry-v0.1.25, where five reads over thirty seconds all answered "no release tagged
    # ferry-v0.1.25" while the draft sat on the tag with its nine assets. The list carries drafts, which
    # is why assert_one_release above already reads it.
    if out=$(gh_retry gh api "repos/$repo/releases?per_page=100" 2>&1); then rc=0; else rc=$?; fi
    if [ "$rc" -eq 0 ]; then
      out=$(printf '%s' "$out" | jq -r --arg t "$tag" '[.[] | select(.tag_name == $t)][0].id // empty' 2>/dev/null) || out=""
    fi
    if [ "$rc" -eq 0 ] && [ -n "$out" ]; then printf '%s\n' "$out"; return 0; fi
    if [ "$rc" -eq 0 ]; then
      # THE LIST READ FINE AND DOES NOT NAME THE TAG. That is what a draft this run created a second ago
      # looks like while GitHub's listing catches up, so it is a not-found to retry, not a verdict. Until
      # this line existed, rc was set to 1 with an empty message, the not-found test below cannot match an
      # empty string, and the function returned at once with nothing on stderr: ORION 0.6.9's third cut died
      # 1.1 s after its own create as "no release tagged ... after 5 reads" having made exactly one read,
      # with release 495261835 sitting on the tag the whole time (run 51441187300, 2026-12-23 21:33).
      rc=1
      msg="the by-tag read did not answer for $tag (${tagmsg:-no error text}) and the release list read fine and does not name $tag yet"
    else
      msg=$out
      if ! printf '%s' "$msg" | grep -qiE 'not found|no release|HTTP 404'; then
        printf '%s\n' "$msg" >&2
        printf 'the release list was read %s time(s) and the error was not a not-found, so it was not retried\n' "$reads" >&2
        return "$rc"
      fi
    fi
    # A DRAFT IS INVISIBLE TO THE BY-TAG LOOKUP, AND A DRAFT IS WHAT THE RELEASE LANES PUBLISH ONTO.
    # `gh release view <tag>` reads the same endpoint as GET /releases/tags/<tag>, and both answer not-found
    # for a release that is still a draft. Measured 2026-12-23 on prism-web-v2bfb4c0: the release workflow
    # created the draft, this lookup answered not-found five times, and the job ended "no release tagged
    # ... after 5 reads" with the draft sitting there empty - so the tag was named in the router's feed with
    # nothing to download. The release list includes drafts for anyone who can write, which is everyone who
    # reaches this line, so the id is taken from there before a not-found is believed.
    if list=$(gh_retry gh api "repos/$repo/releases?per_page=100" 2>/dev/null); then
      if out=$(printf '%s' "$list" | jq -r --arg t "$tag" 'if type == "array" then (map(select(.tag_name == $t)) | .[0].id // empty) else empty end' 2>/dev/null) && [ -n "$out" ]; then
        echo "$tag does not answer at the by-tag endpoint, and the release list names it as $out - a draft is invisible there, so the id comes from the list" >&3
        printf '%s\n' "$out"; return 0
      fi
    fi
    if [ "$n" -ge "$tries" ]; then printf '%s (after %s reads of the release list)\n' "$msg" "$reads" >&2; return 1; fi
    # TO THE LOG, NOT INTO THE CAPTURED ID. This function's stdout is the release id and its stderr is
    # captured into a temp file for the failure message, so a retry written to either would be invisible:
    # a retry nobody can see is how a race gets blamed on the release again.
    echo "the release is not visible yet (attempt $n of $tries); a release this run just published can lag the read - waiting ${wait_s}s" >&3
    sleep "$wait_s"; n=$((n+1)); wait_s=$((wait_s*2))
  done
}
relid=$(resolve_release 2>"$errf") || {
  echo "::error::FAIL [publish-asset]: no release tagged $tag in $repo, so there is nothing to publish onto ($(tail -1 "$errf"))"; rm -f "$errf"; exit 1; }
[ -n "$relid" ] || { echo "::error::FAIL [publish-asset]: $repo answered for $tag without a release id, so nothing about it was measured"; exit 1; }
release=$(gh_retry gh api "repos/$repo/releases/$relid" 2>"$errf") || {
  echo "::error::FAIL [publish-asset]: could not read release $relid ($tag) in $repo ($(tail -1 "$errf"))"; rm -f "$errf"; exit 1; }
rm -f "$errf"
draft=$(printf '%s' "$release" | jq -r '.draft')

# One tag is one release. On 2026-12-09 two jobs created eon-desktop-v1.12.11 in the same second (ids
# 474917758 and 474917763): one took the eight uploaded files and the other stayed empty, so the tag
# endpoint served the real release while a listing could hand a consumer the twin. The resolution above
# takes the release the tag names, which cannot see a second one, so the count is asserted here - right
# after every caller's `gh release create` and before a byte goes up, because a duplicate found after
# publication is a duplicate with files on it.
if one=$(assert_one_release "$tag" "$repo"); then one_rc=0; else one_rc=$?; fi
if [ "$one_rc" -ne 0 ]; then
  printf '%s\n' "$one"
  # The line above already says which of the two it was. Printing the duplicate sentence over every
  # failure made a rate limit on the listing read as a duplicate release on 2026-12-22, and a wrong
  # reason costs an hour of looking in the wrong place. So the exit code decides the sentence.
  if [ "$one_rc" -eq 3 ]; then
    echo "::error::COULD-NOT-RUN [publish-asset]: the number of releases carrying $tag could not be read, so nothing was uploaded and this is not a verdict about the release"; exit 3
  fi
  echo "::error::FAIL [publish-asset]: nothing was uploaded onto $tag: the line above says why"; exit 1
fi
printf '%s\n' "$one"
sole=$(printf '%s' "$one" | sed -n 's/^one-release: \([0-9][0-9]*\) is the only release.*/\1/p')
[ "$sole" = "$relid" ] || {
  echo "::error::FAIL [publish-asset]: $repo resolved $tag to release $relid, but the only release carrying that tag is ${sole:-<not said>}, so nothing was uploaded onto either"; exit 1; }

# --- which files this run must not upload, decided before the per-file checks -------------------------
# A published release's assets are immutable: on 2026-12-10 a cortex release had its two dmgs re-uploaded
# under the same tag and, for four minutes, the feed described one file and the door served another. That
# rule stands and is not relaxed here - nothing is ever replaced.
#
# What changed on 2026-12-15 is what a refusal does to the rest of the batch. FERRY 0.1.14 lost its macOS
# dmgs because the Android lane published the release before any desktop leg had a file on it, and the
# desktop re-run that finally got a mac runner then rebuilt the .deb with different bytes and stopped
# dead at that file: the mac files behind it were never uploaded, and no re-run could ever get past it.
# A rebuild of the same tree produces different bytes (a deb carries timestamps), so "refuse and stop"
# means "a platform lost to a runner outage can never be added".
#
# So a file the release already published with different bytes is skipped, loudly, and the run carries
# on to the files that are new. Both hashes are printed here, an annotation is raised on the run, and a
# table goes into the run summary, so a skipped file is visible without opening a log.
skipped_names=(); skipped_kept=(); skipped_mine=()
_was_skipped() { # <name>
  local n=$1 k
  for k in ${skipped_names[@]+"${skipped_names[@]}"}; do [ "$k" = "$n" ] && return 0; done
  return 1
}
for f in "$@"; do
  name=$(basename "$f")
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) continue ;;   # judged below, against the file it names
  esac
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  there=${there#sha256:}
  [ -n "$there" ] || continue
  [ "$there" != "$mine" ] || continue
  [ "$draft" = "false" ] || continue
  if [ "$require_exact" = "yes" ]; then
    echo "::error::FAIL [publish-asset]: $tag is published and already carries $name, with different bytes."
    echo "      published: $there"
    echo "      this file: $mine"
    echo "      A published release's assets are immutable. A binary that changed is a new version: cut a new"
    echo "      version and a new tag, and let this one keep naming the bytes it was published with."
    echo "      (--require-exact was given, so this is a failure and not a skip.)"
    exit 1
  fi
  skipped_names+=("$name"); skipped_kept+=("$there"); skipped_mine+=("$mine")
  echo "::warning file=$name::$name was NOT uploaded: $tag already publishes this name with different bytes. The release keeps the bytes it published; this run's file was discarded."
  echo "SKIPPED [publish-asset]: $name is not uploaded, and $tag keeps the bytes it published."
  echo "      kept on the release: $there"
  echo "      this run's bytes:   $mine"
  echo "      The tree checks earlier in this job already passed, so this is a rebuilt file's non-reproducible"
  echo "      bytes and not a wrong tree. Nothing was replaced. --require-exact turns this back into a failure."
done

for f in "$@"; do
  # A directory here is not a missing file, and saying it does not exist sends the reader looking for the wrong
  # thing: on 2026-12-13 a collect step with no pattern merged another step's frame uploads into the assets
  # directory, `set -- *` picked up deb/ and appimage/, and this line reported "appimage does not exist" about a
  # directory that was right there. The message now says what it found.
  if [ ! -e "$f" ]; then echo "::error::FAIL [publish-asset]: $f does not exist"; exit 1; fi
  if [ ! -f "$f" ]; then echo "::error::FAIL [publish-asset]: $f is not a regular file - it is a $(if [ -d "$f" ]; then echo directory; else echo special file; fi), so it cannot be uploaded as an asset. Something merged a directory into the assets path; check the collect step's pattern"; exit 1; fi
  name=$(basename "$f")
  sidecar_skipped=no
  if _was_skipped "$name"; then continue; fi   # decided and reported above
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  is_sidecar=no
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) is_sidecar=yes ;;
  esac
  # A sidecar that is not on the release yet is still checked: it is a claim about files, and a claim
  # that names nothing that exists is wrong whether or not the release has seen a sidecar before. Every
  # caller in this repo uploads a sidecar in the same invocation as the files it names.
  if [ -z "$there" ] && [ "$is_sidecar" = no ]; then
    continue   # not on the release yet: an ordinary first upload
  fi
  if [ -n "$there" ]; then
    there=${there#sha256:}
    if [ "$there" = "$mine" ]; then
      echo "publish-asset: $name is already on $tag with these exact bytes ($mine), so this is a retry and nothing is replaced"
      continue
    fi
  fi
  # A checksum file is derived, not built: its truth is checkable against the asset it names. lucid-build-win
  # exists to repair a sidecar that is missing or wrong, and refusing that would leave a published release
  # carrying a checksum that lies about its own binary. So a .sha256 / SHA256SUMS file may be replaced on a
  # published release - but only when every hash in it matches the digest the release already holds for the
  # asset it names. A sidecar that disagrees with the published bytes is refused like any other change.
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt)
      derived=ok
      seen=0
      while read -r h n; do
        # A sidecar may carry a header line. The Windows one opens with "# built on <image> at commit <sha>"
        # so the machine travels with the file; a reader that took its first word for a hash looked for an
        # asset called "on" and refused EON's 1.12.16 Windows installer for describing nothing.
        case "${h:-}" in '#'*|'') continue ;; esac
        [ -n "${h:-}" ] || continue
        # Only a line whose first field is a sha256 can be a checksum. CORTEX's mac sidecar also records
        # a "bundle <hash>  CORTEX.app (arm64)" line for the app inside the dmg, and this reader took its
        # second field for a file name - so the gate refused both dmgs for naming a file called
        # 5a2882b3... (2026-12-11, the third refusal in that publish step in one night, each one real and
        # each one behind the last). Prose in a sidecar is allowed; it is simply not a checksum.
        case "${h:-}" in *[!0-9a-fA-F]*) continue ;; esac
        [ ${#h} -eq 64 ] || continue
        [ -n "${n:-}" ] || continue
        n=${n#\*}
        seen=$((seen + 1))
        # What the sidecar must agree with depends on the state of the release, and there are three
        # states, not two - each asking a different question:
        #   a draft                  - the pair goes up together, so the truth is the file in this same
        #                              upload if it is here. Reading the draft's old digest instead made
        #                              a rebuild impossible to land: the new sidecar stated the new
        #                              hash, the check compared it against the old one, and it exited 1
        #                              before anything uploaded - so a draft, the one place a binary is
        #                              meant to be allowed to change, was the one place it could never be.
        #   published, carries n     - unchanged. The sidecar may only be corrected to describe the
        #                              bytes the release already holds; a published asset must not
        #                              silently become a different file.
        #   published, carries no n - the pair is going up for the first time. `gh release create`
        #                              without --draft publishes the release before a single asset is on
        #                              it, so the release is public and empty while its first files are
        #                              validated, and the only truth available is the upload beside the
        #                              sidecar. Run 48584005629 (EON Android 1.12.16) died here: the
        #                              release had just been created, the APK was in the upload and not
        #                              yet on the release, and the sidecar was refused for describing
        #                              nothing - after the release had already gone public with no APK.
        # The file a sidecar names is looked for among the files in this upload, not only beside the
        # sidecar. A build that hashes in a subdirectory and publishes from the parent - which is what
        # CORTEX's mac job does, dist/*.dmg beside a sidecar written to work/ - had every one of its
        # dmgs reported as "neither in this upload nor on the release", after the dmgs had built and
        # been verified. The upload is the list of files given to this script; that is where a name is
        # resolved, and the sidecar's own directory is only the last place to look.
        # Neither side of this comparison may be empty: a sidecar line with no name and an empty
        # argument are equal to each other, and the loop would resolve a file that does not exist and
        # then verify it against a hash from a line that named nothing. Asserted, not assumed.
        local_file=""
        for cand in "$@"; do
          [ -n "$cand" ] || continue
          [ -n "$n" ] || break
          cand_name=$(basename "$cand")
          side_name=$(basename "$n")
          [ -n "$cand_name" ] || continue
          [ -n "$side_name" ] || break
          if [ "$cand_name" = "$side_name" ]; then local_file=$cand; break; fi
        done
        [ -n "$local_file" ] || local_file="$(dirname "$f")/$(basename "$n")"
        rel_want=$(printf '%s' "$release" | jq -r --arg n "$n" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
        rel_want=${rel_want#sha256:}
        if [ -n "$rel_want" ] && [ "$draft" = "false" ]; then
          want=$rel_want
          source="$tag"
        elif [ -f "$local_file" ]; then
          want=$(sha256sum "$local_file" | cut -d' ' -f1)
          source="this upload"
        else
          want=$rel_want
          source="$tag"
        fi
        if [ -z "$want" ]; then
          echo "::error::FAIL [publish-asset]: $name names $n, which is neither in this upload nor on $tag, so this checksum describes nothing"
          exit 1
        fi
        if [ "$want" != "$h" ]; then
          if [ "$draft" = "false" ] && [ "$require_exact" != "yes" ] && _was_skipped "$(basename "$n")"; then
            # The binary this sidecar describes was skipped because the release already published it with
            # other bytes. The published sidecar describes the published bytes and is still true, so this
            # one goes nowhere either - a new sidecar over the old binary would make the release's own
            # checksum disagree with its own file, which is worse than either file being stale.
            echo "SKIPPED [publish-asset]: $name is not uploaded either: it describes $(basename "$n"), which this run left as published. The sidecar on $tag still describes the bytes on $tag."
            sidecar_skipped=yes
            break
          fi
          if [ "$draft" = "false" ]; then
            echo "::error::FAIL [publish-asset]: $name states $h for $n, but $tag holds $want for it - a checksum that disagrees with the published bytes is not a repair"
          else
            echo "::error::FAIL [publish-asset]: $name states $h for $n, but $source holds $want for it - a sidecar and the file it names must agree before either goes up"
          fi
          exit 1
        fi
      done < "$f"
      # A sidecar with no checksum line in it checksums nothing, and passing it silently is the same
      # defect in the other direction: a reader that skips everything it does not understand reports a
      # pass about nothing at all.
      [ "$seen" -gt 0 ] || { echo "::error::FAIL [publish-asset]: $name carries no checksum line, so it describes nothing"; exit 1; }
      if [ "${sidecar_skipped:-no}" = "yes" ]; then
        skipped_names+=("$name")
        skipped_kept+=("$there")
        skipped_mine+=("$mine")
        sidecar_skipped=no
        continue
      fi
      if [ -z "$there" ]; then
        echo "publish-asset: $name is new on $tag and agrees with every file it names in this upload, so it goes up with them"
      elif [ "$draft" = "false" ]; then
        echo "publish-asset: $name is a checksum of assets already on $tag and agrees with every one of them, so it may be corrected (published release: the sidecar describes the bytes the release holds)"
      else
        echo "publish-asset: $name agrees with every file it names in this upload and on the draft $tag, so the pair goes up together (draft release: the sidecar describes the bytes being uploaded with it)"
      fi
      continue
      ;;
  esac
  if [ "$draft" = "false" ]; then
    echo "::error::FAIL [publish-asset]: $tag is published and already carries $name, with different bytes."
    echo "      published: $there"
    echo "      this file: $mine"
    echo "      A published release's assets are immutable. A binary that changed is a new version: cut a new"
    echo "      version and a new tag, and let this one keep naming the bytes it was published with."
    exit 1
  fi
  echo "publish-asset: $name differs, but $tag is still a draft, so replacing it is allowed"
done

# Only the files that are not already there with the same bytes are uploaded, so a retry never rewrites an
# asset and never moves its updated_at.
upload=()   # first uploads, and anything on a draft
repair=()   # a derived checksum that agrees with the published bytes and has to be corrected
for f in "$@"; do
  name=$(basename "$f")
  if _was_skipped "$name"; then continue; fi
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  [ "${there#sha256:}" = "$mine" ] && continue
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) repair+=("$f") ;;
    *) upload+=("$f") ;;
  esac
done
# A skipped file has to be visible without opening the log, so it goes into the run summary as a table and
# is counted in the last line of this script. This is printed before any early exit below, so "nothing to
# do" cannot be read as "nothing happened".
if [ "${#skipped_names[@]}" -gt 0 ]; then
  echo "publish-asset: ${#skipped_names[@]} file(s) were NOT uploaded because $tag already published that name with different bytes:"
  for _i in "${!skipped_names[@]}"; do
    echo "  - ${skipped_names[$_i]}  kept ${skipped_kept[$_i]:-?}  discarded ${skipped_mine[$_i]:-?}"
  done
  if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    {
      echo ""
      echo "### publish-asset: ${#skipped_names[@]} file(s) skipped, not uploaded"
      echo ""
      echo "$tag is published, and a published release's assets are immutable, so these files are unchanged on the release and this run's bytes were discarded. The tree checks in this job had already passed, so a difference here is a rebuild's non-reproducible bytes. Re-run with \`--require-exact\` to make this a failure instead."
      echo ""
      echo "| file | kept on the release | this run's bytes (discarded) |"
      echo "|---|---|---|"
      for _i in "${!skipped_names[@]}"; do
        echo "| \`${skipped_names[$_i]}\` | \`${skipped_kept[$_i]:-?}\` | \`${skipped_mine[$_i]:-?}\` |"
      done
    } >> "$GITHUB_STEP_SUMMARY"
  fi
fi
[ "${#upload[@]}" -gt 0 ] || [ "${#repair[@]}" -gt 0 ] || { echo "publish-asset: every file is already published with these bytes${skipped_names:+ (${#skipped_names[@]} skipped, listed above)}; nothing to do"; exit 0; }
# --clobber only where it is wanted. A published release's binaries are uploaded WITHOUT it, so a publish
# landing between the check above and this line makes the API refuse a same-name upload instead of quietly
# replacing it (measured: HTTP 422 "ReleaseAsset.name already exists"). A draft keeps --clobber because
# replacing its own assets is what a draft is for, and a checksum already verified line by line above is
# derived, so correcting it replaces no binary.
if [ "${#upload[@]}" -gt 0 ]; then
  if [ "$draft" = "false" ]; then
    gh_retry gh release upload "$tag" "${upload[@]}" --repo "$repo"
  else
    gh_retry gh release upload "$tag" "${upload[@]}" --repo "$repo" --clobber
  fi
fi
if [ "${#repair[@]}" -gt 0 ]; then
  gh release upload "$tag" "${repair[@]}" --repo "$repo" --clobber
fi

# NOTHING IS READ BACK HERE, deliberately, and this line is the statement of that.
# A release's asset list is written a moment after the bytes land, so a reader that arrives too early finds
# an empty release: measured 2026-12-16 22:13, prism-web-v626647d was published at 22:12:48 and the servable
# gate asked at 22:13:07 and reported "has no assets" - the zip and its SHA256SUMS.txt were there seconds
# later. That read-back belongs to the gate that asks next: assert-published.mjs confirms the release lists
# every artifact, and since 2026-12-16 it waits up to 90s for the assets of a release younger than its
# upload before calling it unservable. A confirmation loop was tried in this file and taken out again - it
# doubled the self-test's runtime and changed the verdict of the release-created-empty case, which exists to
# prove this file's own refusal. Two writers of one question is how they end up disagreeing.
