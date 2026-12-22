#!/usr/bin/env bash
# A tag is a promise about bytes: it must name the commit the artifact was built from, exactly.
# Containment labels a range, and a range cannot prove what was built.
#
# Why this exists as its own script: a draft release does not create a tag. GitHub makes the ref when
# the draft is published, so a build that attaches to a draft and then reads the ref finds nothing -
# which is how the 1.9.99 build failed at 16:29 on 9 December, with the tag check reading "none" and
# correctly refusing to upload. The ref has to be made here, at the built commit, before the check.
#
# usage: tag-exact.sh --tag TAG --commit SHA [--create]
#   --create   make the tag at SHA when it does not exist yet; never moves one that does
# prints the tag's commit on the last line.
# exit: 0 exact / 1 refused / 3 could not look
set -u

TAG=""; COMMIT=""; CREATE=no
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2;;
    --commit) COMMIT="$2"; shift 2;;
    --create) CREATE=yes; shift;;
    --selftest) SELFTEST=yes; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

# --verify --quiet prints nothing when it cannot resolve; plain rev-parse echoes the argument
# back on stdout, which is how the 16:29 failure came to read "names refs/tags/...^{commit} none".
read_tag() { git rev-parse --verify --quiet "refs/tags/$1^{commit}" || echo none; }

# The ref is made through the API, not with git push: actions/checkout leaves the job's git remote
# authenticated with GITHUB_TOKEN, which cannot push a ref, so a tag made locally and pushed there fails
# with "could not be pushed" - which is exactly how the 17:07 build of 9 December stopped. The token in
# GH_TOKEN is the one the caller chose for the release steps; it is used and never printed.
REPO="${REPO:-${GITHUB_REPOSITORY:-}}"
create_tag() {
  local tag="$1" want="$2"
  if [ -n "$REPO" ] && command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
    gh api -X POST "repos/$REPO/git/refs" -f ref="refs/tags/$tag" -f sha="$want" >/dev/null 2>&1 || return 1
  else
    git tag "$tag" "$want" 2>/dev/null || return 1
    git push -q origin "refs/tags/$tag" 2>/dev/null || return 1
  fi
  git fetch -q --tags origin 2>/dev/null || true
  return 0
}

# A tag that exists on the remote but was never fetched looks exactly like a tag that does not exist,
# and the create call then fails with a 422 that this script used to report as "the token this step was
# given". That message sent a reader to check a credential for what was a version collision - the
# instrument's confusion described as the world's state. So the remote is asked before anything is
# created, and a collision is reported as a collision.
# Three answers, not two: the commit, "none" when the remote was asked and does not carry the tag,
# and "unreadable" when the remote could not be asked at all. Collapsing the last two into "none" is
# how this reported "the remote does not carry it" for a remote that was never read - the same
# instrument confusion, one layer down. git ls-remote is the authority for the difference: it exits 0
# with empty output when the tag is genuinely absent, and non-zero when it cannot reach the remote.
remote_tag_sha() {  # prints the commit, "none" (asked, absent) or "unreadable" (could not ask)
  local tag="$1" out="" peel="" asked=no
  if [ -n "$REPO" ] && command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
    out=$(gh api "repos/$REPO/git/ref/tags/$tag" --jq '.object.sha' 2>/dev/null) || out=""
    if [ -n "$out" ]; then
      # an annotated tag's ref points at the tag object; the commit is what the caller compares
      local t
      t=$(gh api "repos/$REPO/git/tags/$out" --jq '.object.sha' 2>/dev/null) || t=""
      [ -n "$t" ] && out="$t"
      printf '%s' "$out"; return 0
    fi
  fi
  local lsout
  if lsout=$(git ls-remote --tags origin "refs/tags/$tag^{}" "refs/tags/$tag" 2>/dev/null); then
    asked=yes
    peel=$(printf '%s\n' "$lsout" | awk '/\^\{\}$/{print $1; exit}')
    out=$(printf '%s\n' "$lsout" | awk '!/\^\{\}$/{print $1; exit}')
  fi
  if [ -n "$peel" ]; then printf '%s' "$peel"; return 0; fi
  if [ -n "$out" ]; then printf '%s' "$out"; return 0; fi
  if [ "$asked" = yes ]; then printf 'none'; else printf 'unreadable'; fi
}

release_state() {  # a human sentence about the release on that tag, or empty when there is none
  local tag="$1" s=""
  if [ -n "$REPO" ] && command -v gh >/dev/null 2>&1 && [ -n "${GH_TOKEN:-}" ]; then
    s=$(gh api "repos/$REPO/releases/tags/$tag" --jq '"published " + (.published_at // "never") + ", draft=" + (.draft|tostring)' 2>/dev/null) || s=""
  fi
  printf '%s' "$s"
}

judge() {
  local tag="$1" want="$2" create="$3" have
  if [ -z "$want" ] || [ "$want" = none ]; then
    echo "COULD NOT LOOK: the commit the artifact was built from is not known, so no tag can prove it"
    return 3
  fi
  have=$(read_tag "$tag")
  if [ "$have" = none ]; then
    # Not in this checkout is not the same as not in the repository.
    remote=$(remote_tag_sha "$tag")
    if [ "$remote" = unreadable ]; then
      echo "COULD NOT LOOK: this checkout does not carry $tag and the remote could not be asked, so"
      echo "      whether the tag already exists is unknown. Creating it now could collide with a"
      echo "      published version, so nothing was created. The instrument is the remote read"
      echo "      (gh api with GH_TOKEN, then git ls-remote origin), not the tag and not the version."
      return 3
    fi
    if [ "$remote" != none ]; then
      echo "note: $tag exists on the remote; this checkout had not fetched it"
      have="$remote"
    fi
  fi
  if [ "$have" = none ]; then
    if [ "$create" = yes ]; then
      git fetch -q --tags origin 2>/dev/null || true
      if ! create_err=$(create_tag "$tag" "$want" 2>&1); then
        # Ask again before reporting: a create that lost a race with another run is a collision too.
        again=$(remote_tag_sha "$tag")
        if [ "$again" = unreadable ]; then
          echo "COULD NOT LOOK: creating tag $tag at $want failed, and the remote could not be asked"
          echo "      afterwards, so a collision and a credential problem cannot be told apart."
          echo "      the create call said: ${create_err:-no output}"
          return 3
        fi
        if [ "$again" != none ]; then
          have="$again"
          echo "note: $tag was created by something else while this step ran"
        else
          echo "COULD NOT LOOK: creating tag $tag at $want failed, and the remote does not carry it."
          echo "      the create call said: ${create_err:-no output}"
          echo "      This is a credential or permission question, not a version collision."
          return 3
        fi
      fi
      # Created at $want, so that is what it names. Re-reading the local ref would say none: the API
      # made it on the remote, and this checkout has not fetched it.
      have="$want"
      echo "created tag $tag at $want (a draft release does not make the ref; this does)"
    else
      echo "FAIL: tag $tag does not exist, so nothing proves which commit this release carries"
      return 1
    fi
  fi
  if [ "$have" != "$want" ]; then
    echo "FAIL: tag $tag already exists and names $have; this artifact was built from $want."
    rel=$(release_state "$tag")
    [ -n "$rel" ] && echo "      the release on that tag is $rel"
    echo "      A tag is not moved onto a later commit, and the bytes under a version people may have"
    echo "      downloaded are not replaced: two different builds under one version number is the"
    echo "      hazard this refuses. Nothing was uploaded."
    echo "      Fix: cut a new version from $want - that is a version decision."
    return 1
  fi
  echo "PASS: tag $tag names $have, the commit the artifact was built from"
  echo "$have"
  return 0
}

if [ "${SELFTEST:-no}" = yes ]; then
  # The guard is only a guard if it has been seen to refuse. Each case runs in its own throwaway repo
  # so nothing here can touch the real one.
  failed=0
  mk() { local d r; d=$(mktemp -d); r=$(mktemp -d); ( cd "$r" && git init -q --bare ) >/dev/null
    ( cd "$d" && git init -q -b main && git config user.email t@t && git config user.name t \
      && git remote add origin "$r" && echo a > a && git add a && git commit -qm one \
      && echo b > b && git add b && git commit -qm two && git push -q origin main ) >/dev/null
    echo "$d"; }
  A=$(mk); B=$(mk)
  one=$(git -C "$A" rev-parse HEAD~1); two=$(git -C "$A" rev-parse HEAD)
  run() { ( cd "$1" && shift && judge "$@" ); }

  out=$(run "$A" tag1 "$two" no); rc=$?
  [ $rc -eq 1 ] && echo "ok    a tag that does not exist refuses" || { echo "FAIL  a tag that does not exist refuses -> $rc $out"; failed=$((failed+1)); }

  out=$(run "$A" tag2 "$two" yes); rc=$?
  [ $rc -eq 0 ] && [ "$(git -C "$A" rev-parse 'refs/tags/tag2^{commit}')" = "$two" ] \
    && echo "ok    --create makes the tag at the built commit" || { echo "FAIL  --create makes the tag at the built commit -> $rc $out"; failed=$((failed+1)); }

  out=$(run "$A" tag2 "$two" no); rc=$?
  [ $rc -eq 0 ] && echo "ok    a tag already at that commit passes" || { echo "FAIL  a tag already at that commit passes -> $rc $out"; failed=$((failed+1)); }

  out=$(run "$A" tag2 "$one" yes); rc=$?
  moved=$(git -C "$A" rev-parse 'refs/tags/tag2^{commit}')
  [ $rc -eq 1 ] && [ "$moved" = "$two" ] \
    && echo "ok    a tag naming another commit refuses and is not moved" || { echo "FAIL  a tag naming another commit refuses and is not moved -> $rc $out moved=$moved"; failed=$((failed+1)); }

  out=$(run "$A" tag3 "" yes); rc=$?
  [ $rc -eq 3 ] && echo "ok    an unknown built commit is COULD-NOT-RUN, not a pass" || { echo "FAIL  an unknown built commit is COULD-NOT-RUN -> $rc $out"; failed=$((failed+1)); }

  # The defect of 13 December: the tag exists on the remote at another commit, this checkout never
  # fetched it, and the create call failed - so the script blamed "the token this step was given" and
  # sent a reader to check a credential for what was a version collision. The case is the tag that is
  # in the repository and not in the checkout.
  ( cd "$A" && git tag tag5 "$one" && git push -q origin tag5 && git tag -d tag5 >/dev/null )
  out=$(run "$A" tag5 "$two" yes); rc=$?
  # What the case asserts, in full: the verdict is a refusal, the message says the tag already exists,
  # it names BOTH commits - the one the tag carries and the one this artifact was built from - and it
  # says nothing about the token. The last part is the defect itself: the old message sent a reader to
  # check a credential for what was a version collision.
  # The verdict line itself, not the whole output: the fix sentence below it names the built commit too,
  # so a looser check would pass a message that names only one commit. This is the sentence a reader acts
  # on, so this is the sentence the case holds to account.
  first=$(printf '%s' "$out" | grep -m1 '^FAIL: tag ')
  says_collision=no
  if [ $rc -eq 1 ] \
     && printf '%s' "$first" | grep -q "already exists and names" \
     && printf '%s' "$first" | grep -q "$one" \
     && printf '%s' "$first" | grep -q "$two" \
     && ! printf '%s' "$out" | grep -qi "token"; then
    says_collision=yes
  fi
  if [ "$says_collision" = yes ]; then
    echo "ok    selftest: a tag on the remote at another commit is a collision that names both commits"
  else
    echo "FAIL  selftest: a tag on the remote at another commit is a collision naming both commits -> $rc $out"
    failed=$((failed+1))
  fi

  out=$( ( cd "$B" && judge tag4 0123456789012345678901234567890123456789 no ) ); rc=$?
  [ $rc -eq 1 ] && echo "ok    a tag pointing somewhere unreadable refuses" || { echo "FAIL  a tag pointing somewhere unreadable refuses -> $rc $out"; failed=$((failed+1)); }

  rm -rf "$A" "$B"
  if [ $failed -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: every case was judged as it must be"
  exit 0
fi

judge "$TAG" "$COMMIT" "$CREATE"
