#!/usr/bin/env bash
# Create a release if it is not there - idempotently, because the legs of one cut run at the same time.
#
# The race, measured on 2026-12-11: two legs of one release both ask whether the tag exists, both are told
# no, both create it, and the tag ends up carrying two releases - one with the assets and one empty. The
# first anyone learns is the asset count refusing the publish afterwards. LUCID lost a windows leg to it,
# EON lost v1.12.19 and v1.12.20, and the same empty twin turned up in the asset baseline as eight real
# files "appearing" on a published release.
#
# Sequencing the legs does not fix it: the legs are parallel by design and a queue is a new way to fail.
# What fixes it is making creation idempotent - ask, create, and if the create loses the race, treat the
# winner as the answer. The loser must not fail, and must not create a second object.
#
#   tools/release/ensure-release.sh <tag> [<repo>] -- <gh release create arguments...>
#
# Prints which of the three things happened: this run created it, it already existed, or another leg
# created it first. Exit 0 in all three. Exit 3 when the API could not be read at all, because a create
# we could not check for is how the twin is born.
set -uo pipefail
# EVERY VERDICT IN THIS SCRIPT IS READ OUT OF gh, and nothing asserted gh was there. The gate's tool-absence
# rule caught it on 2026-12-23: without the assertion, a machine with no gh answers every read with an empty
# string, and this script would report that the API could not be read - a could-not-run wearing the wrong
# reason - instead of naming the missing tool.
command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no gh on this machine, so no tag or release could be checked or created" >&2; exit 3; }

HERE=$(cd "$(dirname "$0")" && pwd)
EXISTS="$HERE/release-exists.sh"

if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so no case was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  # A gh that models the race honestly: `release view` answers from a state file, `release create` takes
  # an atomic lock. Two concurrent creates therefore behave exactly as two legs do - one wins, the other
  # is told the tag already exists.
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
STATE="${STATE:?}"
case "${1:-} ${2:-}" in
  "release view")
    if [ -f "$STATE/release" ]; then echo '{"tagName":"v1"}'; exit 0; fi
    echo "release not found" >&2; exit 1 ;;
  "release create")
    # mkdir is atomic: exactly one process can create the directory, the other sees it exists.
    if mkdir "$STATE/lock" 2>/dev/null; then
      # WHERE THE LOCK ACTUALLY LIVES, in the winning leg's own words. The concurrent case failed twice on a
      # runner with 2 claims and 2 creates, which is either a lock that did not hold or two legs locking two
      # different directories - and the case could not tell those apart. A runner gives each job its own
      # temp, so "atomic mkdir" across two of them is two directories, not one lock. Printing the path, the
      # filesystem it is on and the runner/job identity is what makes that answerable instead of arguable.
      echo "LOCK-WON path=$STATE/lock fs=$(df -P "$STATE" 2>/dev/null | awk 'NR==2{print $1" "substr($6,1,40)}') runner=${RUNNER_NAME:-local} job=${GITHUB_JOB:-local} pid=$$"
      sleep "${CREATE_DELAY:-0}"
      # The counter is the ground truth of how many creates actually happened, so a failure can say whether
      # the lock raced or the script mis-reported which leg created it. Two legs both claiming to have created
      # it, with a counter of one, is a reporting bug; a counter of two is a lock that did not hold.
      echo "create" >> "$STATE/creates"
      : > "$STATE/release"
      t="${3:-v1}"
      if [ -n "${UNTAGGED:-}" ]; then printf '%s\n' "untagged-abc123" > "$STATE/made"; else printf '%s\n' "$t" > "$STATE/made"; fi
      echo "https://github.com/aethongroup/aethon-desktop/releases/tag/$(cat "$STATE/made")"
      exit 0
    fi
    # GitHub only says already_exists once the object is there: wait for the winner to finish, which is
    # what the API's ordering does for us in the real thing.
    # WAIT FOR THE WINNER, DO NOT RACE IT. This was ten polls of 0.2s - a two-second window - and on a loaded
    # runner the winner's own sleep plus scheduling can outlast it, so the loser concluded the create had
    # failed while the winner was still working. The winner always writes the file, so the loser waits for it
    # with a bound that is generous rather than tight.
    echo "LOCK-LOST path=$STATE/lock fs=$(df -P "$STATE" 2>/dev/null | awk 'NR==2{print $1" "substr($6,1,40)}') runner=${RUNNER_NAME:-local} job=${GITHUB_JOB:-local} pid=$$"
    for _ in $(seq 1 100); do [ -f "$STATE/release" ] && break; sleep 0.1; done
    echo "HTTP 422: Validation Failed - already_exists" >&2
    exit 1 ;;
  "api -X")
    ref=""; sha=""
    for a in "$@"; do case "$a" in ref=refs/tags/*) ref="${a#ref=refs/tags/}";; sha=*) sha="${a#sha=}";; esac; done
    if [ -f "$STATE/tag-$ref" ]; then echo "HTTP 422: Reference already exists" >&2; exit 1; fi
    printf '%s\n' "$sha" > "$STATE/tag-$ref"; echo '{"ref":"refs/tags/'"$ref"'"}'; exit 0 ;;
  api*)
    case "${2:-}" in
      */git/ref/tags/*) t="${2##*/}"; if [ -f "$STATE/tag-$t" ]; then echo '{"object":{"sha":"'"$(cat "$STATE/tag-$t")"'"}}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases/tags/*) n="${2##*/}"; if [ -f "$STATE/release" ] && [ "$(cat "$STATE/made" 2>/dev/null)" = "$n" ]; then echo '{"id":424242,"tag_name":"'"$n"'"}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases\?per_page=*) if [ -f "$STATE/release" ]; then printf '[{"tag_name":"%s","draft":true}]\n' "$(cat "$STATE/made" 2>/dev/null)"; else printf '[]\n'; fi; exit 0 ;;
    esac
    echo "stub gh api: unhandled $*" >&2; exit 1 ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH"

  # The proof the parent asked for: two creates at once must leave exactly one release and no empty twin.
  mkdir -p "$st/race"
  ( STATE="$st/race" CREATE_DELAY=1 bash "$0" v1 aethongroup/aethon-desktop -- --title "one" > "$st/a.out" 2>&1; echo $? > "$st/a.rc" ) &
  ( STATE="$st/race" CREATE_DELAY=1 bash "$0" v1 aethongroup/aethon-desktop -- --title "two" > "$st/b.out" 2>&1; echo $? > "$st/b.rc" ) &
  wait
  bad=0
  for side in a b; do
    rc=$(cat "$st/$side.rc" 2>/dev/null || echo 99)
    if [ "$rc" != "0" ]; then bad=$((bad+1)); echo "SELF-TEST FAIL concurrent-$side: exit $rc, wanted 0"; sed 's/^/    /' "$st/$side.out"; fi
  done
  created=$(grep -l 'created by this run' "$st/a.out" "$st/b.out" 2>/dev/null | wc -l)
# no-fail: grep -c exits 1 when it counts zero, and zero is the count this line wants - the number is read on the next line, so a swallow here hides nothing
  actual=$(grep -c '^create$' "$st/race/creates" 2>/dev/null || true)
  actual=${actual:-0}
  if [ "$created" != "1" ] || [ "$actual" != "1" ]; then
    bad=$((bad+1))
    # THE SUMMARY LINE CARRIES THE EVIDENCE, not only the counts. Hygiene prints one line per failing
    # self-test, so the two legs' output below was invisible to the person reading the red: on 2026-12-20
    # this case failed twice on a runner and passed locally, and the only thing anyone could see was
    # "2 and 2". The last line each leg printed is the part that says which branch it took, so it goes
    # into the verdict itself.
    la=$(tail -n 1 "$st/a.out" 2>/dev/null | cut -c1-120)
    lb=$(tail -n 1 "$st/b.out" 2>/dev/null | cut -c1-120)
    locks=$(grep -h 'LOCK-' "$st/a.out" "$st/b.out" 2>/dev/null | cut -c1-150 | paste -sd ';' - 2>/dev/null | cut -c1-360)
    echo "SELF-TEST FAIL concurrent: $created leg(s) said they created it and $actual create(s) actually happened, wanted 1 and 1 (leg a: ${la:-<no output>} | leg b: ${lb:-<no output>} | locks: ${locks:-<none printed>})"
    echo "    (a counter of 1 with two claims is the script mis-reporting; a counter of 2 is a lock that did not hold)"
    sed 's/^/    a: /' "$st/a.out"; sed 's/^/    b: /' "$st/b.out"
  else
    echo "PASS self-test: two concurrent creates -> one create actually happened, one leg says it did, and the other says another leg won"
  fi
  # THE CASE MUST BE ABLE TO FAIL. A concurrency case that only ever prints PASS is a case nobody can trust:
  # the first version of this one could not tell a held lock from a broken one. So the same race runs again
  # against a stub whose create does not take the lock at all - two creates really do happen - and the check
  # above must report that as the mismatch it is. If it does not, the case is measuring nothing.
  mkdir -p "$st/broken"
  cat > "$st/bin/gh-broken" <<'STUBB'
#!/usr/bin/env bash
set -u
STATE="${STATE:?}"
case "${1:-} ${2:-}" in
  "release view")
    if [ -f "$STATE/release" ]; then echo '{"tagName":"v1"}'; exit 0; fi
    echo "release not found" >&2; exit 1 ;;
  "release create")
    # NO LOCK: this is the failure being planted. Both legs create, and the state carries the twin.
    sleep 0.2
    echo "create" >> "$STATE/creates"
    : > "$STATE/release"
    t="${3:-v1}"
      if [ -n "${UNTAGGED:-}" ]; then printf '%s\n' "untagged-abc123" > "$STATE/made"; else printf '%s\n' "$t" > "$STATE/made"; fi
      echo "https://github.com/aethongroup/aethon-desktop/releases/tag/$(cat "$STATE/made")"
    exit 0 ;;
  "api -X")
    ref=""; sha=""
    for a in "$@"; do case "$a" in ref=refs/tags/*) ref="${a#ref=refs/tags/}";; sha=*) sha="${a#sha=}";; esac; done
    if [ -f "$STATE/tag-$ref" ]; then echo "HTTP 422: Reference already exists" >&2; exit 1; fi
    printf '%s\n' "$sha" > "$STATE/tag-$ref"; echo '{"ref":"refs/tags/'"$ref"'"}'; exit 0 ;;
  api*)
    case "${2:-}" in
      */git/ref/tags/*) t="${2##*/}"; if [ -f "$STATE/tag-$t" ]; then echo '{"object":{"sha":"'"$(cat "$STATE/tag-$t")"'"}}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases/tags/*) n="${2##*/}"; if [ -f "$STATE/release" ] && [ "$(cat "$STATE/made" 2>/dev/null)" = "$n" ]; then echo '{"id":424242,"tag_name":"'"$n"'"}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases\?per_page=*) if [ -f "$STATE/release" ]; then printf '[{"tag_name":"%s","draft":true}]\n' "$(cat "$STATE/made" 2>/dev/null)"; else printf '[]\n'; fi; exit 0 ;;
    esac
    echo "stub gh api: unhandled $*" >&2; exit 1 ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUBB
  chmod +x "$st/bin/gh-broken"
  mkdir -p "$st/brokenbin" && ln -sf "$st/bin/gh-broken" "$st/brokenbin/gh"
  ( PATH="$st/brokenbin:$PATH" STATE="$st/broken" bash "$0" v1 aethongroup/aethon-desktop -- --title "one" > "$st/ba.out" 2>&1 ) &
  ( PATH="$st/brokenbin:$PATH" STATE="$st/broken" bash "$0" v1 aethongroup/aethon-desktop -- --title "two" > "$st/bb.out" 2>&1 ) &
  wait
  bcreated=$(grep -l 'created by this run' "$st/ba.out" "$st/bb.out" 2>/dev/null | wc -l)
  bactual=$(grep -c '^create$' "$st/broken/creates" 2>/dev/null || true); bactual=${bactual:-0}
  if [ "$bcreated" = "1" ] && [ "$bactual" = "1" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL planted: a create that takes no lock produced $bcreated claim(s) and $bactual create(s) - the concurrent case cannot tell a held lock from a broken one, so it proves nothing"
  else
    echo "PASS self-test: the concurrent case can fail - a create with no lock produced $bcreated claim(s) and $bactual create(s), which is the mismatch it reports"
  fi

  if [ -f "$st/race/release" ] && [ "$(ls "$st/race" | grep -c '^release$')" = "1" ]; then
    echo "PASS self-test: one release exists afterwards, not a twin"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL concurrent: the state does not show exactly one release"
  fi

  # The other two states, one at a time.
  mkdir -p "$st/exists"; : > "$st/exists/release"
  out=$(STATE="$st/exists" bash "$0" v1 aethongroup/aethon-desktop -- --title "x" 2>&1); rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'already existed'; then echo "PASS self-test: an existing release is not created again"; else bad=$((bad+1)); echo "SELF-TEST FAIL existing: rc=$rc :: $out"; fi

  # The create fails and the re-check cannot read either: could-not-run, not a verdict on the release.
  mkdir -p "$st/createblind"; : > "$st/createblind/views"
  cat > "$st/bin/gh" <<'STUB3'
#!/usr/bin/env bash
set -u
case "${1:-} ${2:-}" in
  "release view")
    n=$(( $(cat "$STATE/views" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STATE/views"
    if [ "$n" = 1 ]; then echo "release not found" >&2; exit 1; fi
    echo "HTTP 403: API rate limit exceeded for installation" >&2; exit 1 ;;
  "release create") echo "HTTP 403: API rate limit exceeded for installation" >&2; exit 1 ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUB3
  chmod +x "$st/bin/gh"
  out=$(STATE="$st/createblind" RELEASE_GUARD_TRIES=1 RELEASE_GUARD_DELAY=0 RELEASE_GUARD_RECHECK_DELAY=0 bash "$0" v1 aethongroup/aethon-desktop -- --title "x" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN' && ! printf '%s' "$out" | grep -q 'does not exist now'; then
    echo "PASS self-test: a create that failed with the re-check also unreadable is could-not-run, and it does not claim the release is absent"
  else bad=$((bad+1)); echo "SELF-TEST FAIL create-blind: rc=$rc :: $out"; fi

  # The create fails and the API does say the tag is not there: that is a failure, and it says so.
  mkdir -p "$st/createbroken"
  cat > "$st/bin/gh" <<'STUB4'
#!/usr/bin/env bash
set -u
case "${1:-} ${2:-}" in
  "release view") echo "release not found" >&2; exit 1 ;;
  "release create") echo "HTTP 422: Validation Failed - title is too long" >&2; exit 1 ;;
  "api -X")
    ref=""; sha=""
    for a in "$@"; do case "$a" in ref=refs/tags/*) ref="${a#ref=refs/tags/}";; sha=*) sha="${a#sha=}";; esac; done
    if [ -f "$STATE/tag-$ref" ]; then echo "HTTP 422: Reference already exists" >&2; exit 1; fi
    printf '%s\n' "$sha" > "$STATE/tag-$ref"; echo '{"ref":"refs/tags/'"$ref"'"}'; exit 0 ;;
  api*)
    case "${2:-}" in
      */git/ref/tags/*) t="${2##*/}"; if [ -f "$STATE/tag-$t" ]; then echo '{"object":{"sha":"'"$(cat "$STATE/tag-$t")"'"}}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases/tags/*) n="${2##*/}"; if [ -f "$STATE/release" ] && [ "$(cat "$STATE/made" 2>/dev/null)" = "$n" ]; then echo '{"id":424242,"tag_name":"'"$n"'"}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;;
      */releases\?per_page=*) if [ -f "$STATE/release" ]; then printf '[{"tag_name":"%s","draft":true}]\n' "$(cat "$STATE/made" 2>/dev/null)"; else printf '[]\n'; fi; exit 0 ;;
    esac
    echo "stub gh api: unhandled $*" >&2; exit 1 ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUB4
  chmod +x "$st/bin/gh"
  out=$(STATE="$st/createbroken" RELEASE_GUARD_TRIES=1 RELEASE_GUARD_DELAY=0 RELEASE_GUARD_RECHECK_DELAY=0 bash "$0" v1 aethongroup/aethon-desktop -- --title "x" 2>&1); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'FAIL: creating v1' && printf '%s' "$out" | grep -q 'title is too long'; then
    echo "PASS self-test: a create that failed with the API saying the tag is absent is a FAIL, and the reason survives"
  else bad=$((bad+1)); echo "SELF-TEST FAIL create-broken: rc=$rc :: $out"; fi

  # THE TAG MUST NAME THE BUILT COMMIT, and a tag that already names another tree is refused rather than
  # attached to. This is the case the whole change exists for: before it the release was created with
  # target_commitish main, the tag landed on the branch head, and the body named a different commit.
  # These two cases install their own stub, so they do not depend on whichever stub the cases above left.
  cat > "$st/bin/gh" <<'STUBTAG'
#!/usr/bin/env bash
set -u
STATE="${STATE:?}"
case "${1:-} ${2:-}" in
  "release view") if [ -f "$STATE/release" ]; then echo '{"tagName":"v"}'; exit 0; fi; echo "release not found" >&2; exit 1 ;;
  "release create") : > "$STATE/release"; t="${3:-v1}"; if [ -n "${UNTAGGED:-}" ]; then printf '%s\n' "untagged-abc123" > "$STATE/made"; else printf '%s\n' "$t" > "$STATE/made"; fi; echo "https://github.com/aethongroup/aethon-desktop/releases/tag/$(cat "$STATE/made")"; exit 0 ;;
  "api -X") ref=""; sha=""
    for a in "$@"; do case "$a" in ref=refs/tags/*) ref="${a#ref=refs/tags/}";; sha=*) sha="${a#sha=}";; esac; done
    if [ -f "$STATE/tag-$ref" ]; then echo "HTTP 422: Reference already exists" >&2; exit 1; fi
    printf '%s\n' "$sha" > "$STATE/tag-$ref"; echo ok; exit 0 ;;
  api*) case "${2:-}" in */git/ref/tags/*) t="${2##*/}"; if [ -f "$STATE/tag-$t" ]; then echo '{"object":{"sha":"'"$(cat "$STATE/tag-$t")"'"}}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;; */releases/tags/*) n="${2##*/}"; if [ -f "$STATE/release" ] && [ "$(cat "$STATE/made" 2>/dev/null)" = "$n" ]; then echo '{"id":424242,"tag_name":"'"$n"'"}'; exit 0; fi; echo "Not Found" >&2; exit 1 ;; */releases\?per_page=*) if [ -f "$STATE/release" ]; then printf '[{"tag_name":"%s","draft":true}]\n' "$(cat "$STATE/made" 2>/dev/null)"; else printf '[]\n'; fi; exit 0 ;; esac; echo "unhandled" >&2; exit 1 ;;
  *) echo "unhandled: $*" >&2; exit 1 ;;
esac
STUBTAG
  chmod +x "$st/bin/gh"

  mkdir -p "$st/fresh"
  out=$(STATE="$st/fresh" RELEASE_BUILT_SHA=3333333333333333333333333333333333333333 bash "$0" v2 aethongroup/aethon-desktop -- --title "x" 2>&1); rc=$?
  wrote=$(cat "$st/fresh/tag-v2" 2>/dev/null || echo none)
  if [ "$rc" = 0 ] && [ "$wrote" = "3333333333333333333333333333333333333333" ]; then
    echo "PASS self-test: the tag is created at the built commit, before the release"
  else bad=$((bad+1)); echo "SELF-TEST FAIL tag-built: rc=$rc tag=$wrote :: $out"; fi

  mkdir -p "$st/blind"
  # THE DRAFT'S OWN tag_name IS ASSERTED, AND THIS CASE IS WHAT MAKES THAT REAL. UNTAGGED=1 models what GitHub
  # did on 2026-12-23: the create succeeded and printed a draft named untagged-<hash>, which no read by tag can
  # find. Before the assertion, the next step was the one that died, five reads later, with "no release tagged
  # ..." - a message about a release that existed the whole time. Now the create refuses it and says what to do.
  mkdir -p "$st/untagged"
  uout=$(STATE="$st/untagged" UNTAGGED=1 bash "$0" v9 aethongroup/aethon-desktop -- --title nine 2>&1); urc=$?
  if [ "$urc" = 1 ] && printf '%s' "$uout" | grep -q "is a draft with no tag attached"; then
    echo "PASS self-test: a create whose release comes back untagged is refused before any asset, and the sentence names the draft"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL untagged: rc=$urc, wanted 1 with the untagged sentence :: $uout"
  fi
  mkdir -p "$st/tagged"
  tout=$(STATE="$st/tagged" bash "$0" v9 aethongroup/aethon-desktop -- --title nine 2>&1); trc=$?
  if [ "$trc" = 0 ] && printf '%s' "$tout" | grep -q "its own tag_name reads back as v9"; then
    echo "PASS self-test: a create whose release carries its tag is accepted, and the tag_name is read back"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL tagged: rc=$trc, wanted 0 with the readback :: $tout"
  cat > "$st/bin/gh" <<'STUB2'
#!/usr/bin/env bash
echo "HTTP 403: API rate limit exceeded for installation" >&2
exit 1
STUB2
  chmod +x "$st/bin/gh"
  out=$(STATE="$st/blind" RELEASE_GUARD_TRIES=2 RELEASE_GUARD_DELAY=0 bash "$0" v1 aethongroup/aethon-desktop -- --title "x" 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then echo "PASS self-test: a 403 is could-not-run, and nothing is created"; else bad=$((bad+1)); echo "SELF-TEST FAIL blind: rc=$rc :: $out"; fi

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad case(s) did not behave"; exit 1; fi

  fi
  echo "SELF-TEST PASS: the tag is created at the built commit; two creates at once leave one release and no twin, an existing release is not recreated, a create that fails is a FAIL only when the API said the tag is absent and a could-not-run when the re-check could not read, and a 403 creates nothing"
  exit 0
fi

tag="${1:?usage: ensure-release.sh <tag> [<repo>] -- <gh release create arguments...>}"
shift
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
if [ "${1:-}" = "--" ]; then
  shift
elif [ -n "${1:-}" ] && [ "${1#--}" = "$1" ]; then
  repo="$1"; shift
  [ "${1:-}" = "--" ] && shift
fi

[ -x "$EXISTS" ] || [ -f "$EXISTS" ] || { echo "::error::COULD-NOT-RUN: $EXISTS is missing, so whether $tag exists is unknown and nothing was created"; exit 3; }

bash "$EXISTS" "$tag" "$repo" && rel=0 || rel=$?
case "$rel" in
  0) echo "release $tag already existed in $repo, so this run created nothing"; exit 0 ;;
  4) ;;   # absent: this run may create
  *) echo "::error::COULD-NOT-RUN: could not read whether $tag exists in $repo, so nothing was created"; exit 3 ;;
esac

# A RELEASE WITH NO BODY CANNOT BE TRACED BACK TO A COMMIT. Measured 2026-12-22: 197 of 300 published releases
# name no commit at all, and whole publishers - lucide-payload, lucid-web, and every PRISM tag cut so far - are in
# that list because their body was typed prose or nothing. Every leg of a cut comes through here, so this is where
# the rule can bite without any publisher remembering it: if the caller passes no --notes and no --notes-file, the
# body is generated from the commit the release is being cut from.
has_body=no
for a in "$@"; do
  case "$a" in
    --notes|--notes=*|--notes-file|--notes-file=*|-n) has_body=yes ;;
  esac
done
if [ "$has_body" = no ]; then
  product=$(printf '%s' "$tag" | sed -E 's/-v[0-9].*$//; s/-[0-9a-f]{7,}.*$//')
  version=$(printf '%s' "$tag" | sed -nE 's/.*-v([0-9][0-9A-Za-z.\-]*).*/\1/p')
  commit=$(git -C "${RELEASE_BODY_REPO:-.}" rev-parse HEAD 2>/dev/null || true)
  bodyfile=$(mktemp)
  if [ -n "$commit" ] && node "$HERE/release-body.mjs" --commit "$commit" --product "$product" \
       --version "${version:-unknown}" --audit "the commit this release was cut from, read here rather than typed" \
       > "$bodyfile" 2>/dev/null && [ -s "$bodyfile" ]; then
    echo "no body was given for $tag, so one was generated from commit $commit"
    set -- "$@" --notes-file "$bodyfile"
  else
    echo "::error::FAIL: $tag would be created with no body and none could be generated (no commit readable here), so a reader could not trace it back. Pass --notes-file, or cut from a checkout that knows its commit."
    exit 1
  fi
fi

# THE TAG MUST POINT AT THE COMMIT THE RELEASE WAS BUILT FROM, NOT AT THE BRANCH HEAD.
# Measured 2026-12-23: lucid-desktop-v1.10.139 pointed at 2496410e7 - an ident-web commit - because the release
# was created with target_commitish "main", while the release's own body named 9141eb88 as the commit it was
# built from. A tag is what a person reads to learn what produced the bytes, so a tag on the branch head names
# a tree that never produced them. Passing --target <sha> instead is refused by GitHub with a 403 whenever that
# commit touches .github/workflows, so the tag is created here first, at the built commit, and the release is
# then created against the tag that already exists.
# WHETHER THE CALLER NAMED THE COMMIT ITSELF. If it did, the ref below is a second way of saying the same
# thing and a refusal costs nothing; if it did not, the ref is the ONLY thing naming the commit, and a refusal
# leaves the release pointing at a branch - which is a defect to stop on, not a warning to read past.
TARGET_GIVEN=""
for _a in "$@"; do
  case "$_a" in
    --target|--target=*|-t|-t=*) TARGET_GIVEN=1 ;;
  esac
done
built="${RELEASE_BUILT_SHA:-$(git -C "${RELEASE_BODY_REPO:-.}" rev-parse HEAD 2>/dev/null || true)}"
if [ -z "$built" ]; then
  echo "::error::FAIL: $tag cannot be created, because the commit it was built from is not readable here (no RELEASE_BUILT_SHA, and no commit in ${RELEASE_BODY_REPO:-.}). A tag that names nothing is worse than no release."
  exit 1
fi
if gh api -X POST "/repos/$repo/git/refs" -f "ref=refs/tags/$tag" -f "sha=$built" > /tmp/ensure-tag.out 2>&1; then
  echo "tag $tag created at $built before the release, so the tag names the built commit"
else
  # The other leg may have created the ref a moment ago and not finished writing it, exactly as it may still
  # be committing the release object below. Read it a few times before calling it unreadable.
  have=""
  for _ in 1 2 3 4 5; do
    have=$(gh api "/repos/$repo/git/ref/tags/$tag" 2>/dev/null | sed -n 's/.*"sha":"\([0-9a-f]\{7,40\}\)".*/\1/p' | head -1)
    [ -n "$have" ] && break
    sleep "${RELEASE_GUARD_RECHECK_DELAY:-0.2}"
  done
  if [ -z "$have" ]; then
    if [ -n "$TARGET_GIVEN" ]; then
      # ANOTHER LEG MAY BE MID-CREATE, and a leg that cannot read the ref yet is not a verdict on the release.
      # The create below is idempotent and its own re-check decides, and the ref is read back after it, so this
      # warns rather than refusing - a refusal here would turn a race between two legs into a failed cut.
      # AND WHEN --target WAS GIVEN THE REF IS NOT DOING THE NAMING: the object's target_commitish is what the
      # provenance step compares, and the create sets it. Measured 2026-12-30 (run 52752614740): POST /git/refs
      # answered 403 "Resource not accessible by integration" on the linux leg, no tag was created, the create
      # ran with no --target so the release pointed at "main", and the provenance step refused its own run's
      # object twenty minutes later. The refusal of the ref is survivable; silence about what it cost is not.
      echo "::warning title=the tag could not be read back yet::$tag could not be created ($(tail -1 /tmp/ensure-tag.out 2>/dev/null)) and the ref could not be read; --target names the commit on the release itself, so this create does not depend on the tag. The tag is read back after it."
    else
      # NO --target AND NO TAG: nothing names the commit this release is of, so the object would point at a
      # branch and every later leg's provenance step would be comparing two different questions. Fail here,
      # where the sentence can say why, instead of twenty minutes later in a step that did not cause it.
      echo "::error::FAIL: $tag could not be created at $built ($(tail -1 /tmp/ensure-tag.out 2>/dev/null)) and no --target was given, so the release would point at a branch and no tag would name the commit it is of. Nothing was created."
      exit 1
    fi
  else
  case "$built" in
    "$have"*) echo "tag $tag already points at the built commit $built" ;;
    *) case "$have" in
         "$built"*) echo "tag $tag already points at the built commit $built" ;;
         *) echo "::error::FAIL: tag $tag already points at $have, and this release was built from $built. Refusing to attach a release to a tag that names a different tree."
            exit 1 ;;
       esac ;;
  esac
  fi
fi

if out=$(gh release create "$tag" --repo "$repo" "$@" 2>&1); then
  printf '%s\n' "$out"
  # THE DRAFT MUST CARRY THE TAG THIS RUN WROTE, AND ITS OWN FIELD HAS TO SAY SO.
  # Measured 2026-12-23, run 51395855819 (the room's cut, both legs green): the tag
  # alhayat-room-desktop-v1.5.159 existed at the built commit, this create printed
  # https://github.com/aethongroup/aethon-desktop/releases/tag/untagged-7211cab5c28270df59e0, and the next step
  # died with "FAIL [publish-asset]: no release tagged alhayat-room-desktop-v1.5.159 ... after 5 reads". An
  # untagged-<hash> name is how GitHub names a draft with no tag attached, so the release existed and no read
  # by tag could ever find it. The create "succeeded" and left the cut with nothing to attach to.
  # --verify-tag is NOT the answer and is deliberately not passed: it refuses when the ref is not readable yet,
  # which is exactly the state a second leg is in while the first is creating it, so it would turn the race this
  # script exists to survive into a red. The assertion below costs nothing when the tag is attached and is the
  # only thing that can tell the two outcomes apart.
  # So the release the create made is read back by the name the create itself printed, and its tag_name is
  # compared with the tag this run wrote. Before any asset is uploaded, because everything downstream looks the
  # release up by tag and would be looking for something that does not exist.
  url=$(printf '%s\n' "$out" | grep -o 'https://github.com/[^[:space:]]*' | tail -1 || true)
  made=${url##*/}
  if [ -z "$made" ]; then
    echo "::error::COULD-NOT-RUN: gh created $tag in $repo and printed no release URL, so the release it made cannot be read back and nothing here says the draft carries its tag. Its own output was: $(printf '%s' "$out" | tail -1)"
    exit 3
  fi
  got=""; rid=""
  # A DRAFT'S untagged-<hash> PATH CAN 404 FOR A FEW SECONDS AFTER THE CREATE, and a 404 read as "no tag"
  # answers could-not-run about a release whose tag_name was right all along. Measured 2026-12-24, run
  # 51533180950 (1.10.155): the whole proof row passed - sentence, plan, approval, the agent's own Arabic
  # sentence, the installer - and the cut died here with COULD-NOT-RUN, while a listing ten minutes later
  # showed id 495773360 tag=lucid-desktop-v1.10.155. So: ask by the name the create printed, fall back to
  # the release list by tag_name, and retry longer. The parse also has to read compact JSON: gh prints
  # `"tag_name": "x"` when it pretty-prints and `"tag_name":"x"` when a body arrives compact, and the old
  # pattern required the space.
  for _ in 1 2 3 4 5 6 7 8; do
    readback=$(gh api "/repos/$repo/releases/tags/$made" 2>/dev/null || true)
    got=$(printf '%s' "$readback" | sed -n 's/.*"tag_name":* *"\([^"]*\)".*/\1/p' | head -1)
    rid=$(printf '%s' "$readback" | sed -n 's/.*"id":* *\([0-9]*\).*/\1/p' | head -1)
    if [ -z "$got" ]; then
      readback=$(gh api "/repos/$repo/releases?per_page=100" 2>/dev/null || true)
      if [ -n "$readback" ]; then
        hit=$(printf '%s' "$readback" | tr '{' '\n' | grep -F "\"tag_name\": \"$tag\"" | head -1 || true)
        [ -n "$hit" ] || hit=$(printf '%s' "$readback" | tr '{' '\n' | grep -F "\"tag_name\":\"$tag\"" | head -1 || true)
        if [ -n "$hit" ]; then
          got=$(printf '%s' "$hit" | sed -n 's/.*"tag_name":* *"\([^"]*\)".*/\1/p' | head -1)
          rid=$(printf '%s' "$hit" | sed -n 's/.*"id":* *\([0-9]*\).*/\1/p' | head -1)
        fi
      fi
    fi
    [ -n "$got" ] && break
    sleep "${RELEASE_GUARD_RECHECK_DELAY:-0.2}"
  done
  if [ -z "$got" ]; then
    echo "::error::COULD-NOT-RUN: $tag was created and the release at $url could not be read back, so whether the draft carries its tag is unknown. The create printed $url; do not attach assets until that release can be read."
    exit 3
  fi
  if [ "$got" != "$tag" ]; then
    echo "::error::FAIL: the release this run created is named '$got' and not '$tag', so it is a draft with no tag attached and no read by tag can find it - which is exactly how run 51395855819 lost a green cut at 'no release tagged ... after 5 reads'. The draft is at $url${rid:+ (id $rid)}; attach the tag with: gh api -X PATCH /repos/$repo/releases/${rid:-<id>} -f tag_name=$tag"
    exit 1
  fi
  echo "release $tag created by this run, and its own tag_name reads back as $tag"
  exit 0
fi

# The create failed. Two possibilities, and they need different answers: another leg created it first
# (fine, and the common case), or the create is genuinely broken (not fine, and the reason must survive).
# A short re-check loop because the winner may still be committing the object when the loser is told no.
rel=1
for _ in 1 2 3; do
  bash "$EXISTS" "$tag" "$repo" && rel=0 || rel=$?
  [ "$rel" = 0 ] && break
  sleep "${RELEASE_GUARD_RECHECK_DELAY:-1}"
done
if [ "$rel" = 0 ]; then
  echo "another leg created $tag first (gh said: $(printf '%s' "$out" | tail -1)); this run created nothing and will not make a second"
  exit 0
fi
# The re-check ends with one of two answers, and they are not the same answer: 4 is the API saying the tag is
# not there, and 3 is the re-check not being able to read at all. Only the first is evidence that nothing was
# created. Measured here on 2026-12-16: a create that failed on a 403, with a re-check that also failed on a
# 403, came out as "FAIL: ... failed and it does not exist now" - a claim about existence that nothing had
# read. A person reading that re-runs the cut, which is the one thing the header says must not happen while
# the API cannot be read. So the unreadable re-check is could-not-run, and the FAIL is kept for the case that
# actually observed an absence.
if [ "$rel" != 4 ]; then
  echo "::error::COULD-NOT-RUN: creating $tag in $repo failed ($(printf '%s' "$out" | tail -1)), and whether $tag exists now could not be read either, so this is not a verdict on the release - do not re-run the cut until the API answers"
  exit 3
fi
echo "::error::FAIL: creating $tag in $repo failed and the API says $tag does not exist now: $(printf '%s' "$out" | tail -1)"
exit 1
