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

judge() {
  local tag="$1" want="$2" create="$3" have
  if [ -z "$want" ] || [ "$want" = none ]; then
    echo "COULD NOT LOOK: the commit the artifact was built from is not known, so no tag can prove it"
    return 3
  fi
  have=$(read_tag "$tag")
  if [ "$have" = none ]; then
    if [ "$create" = yes ]; then
      git fetch -q --tags origin 2>/dev/null || true
      git tag "$tag" "$want" 2>/dev/null || { echo "COULD NOT LOOK: git refused to create tag $tag at $want"; return 3; }
      if ! git push -q origin "refs/tags/$tag" 2>/dev/null; then
        echo "COULD NOT LOOK: tag $tag was made locally at $want but could not be pushed"
        return 3
      fi
      have=$(read_tag "$tag")
      echo "created tag $tag at $want (a draft release does not make the ref; this does)"
    else
      echo "FAIL: tag $tag does not exist, so nothing proves which commit this release carries"
      return 1
    fi
  fi
  if [ "$have" != "$want" ]; then
    echo "FAIL: tag $tag names $have and the artifact was built from $want."
    echo "      A tag is not moved onto a later commit to make a release pass: cut the version again"
    echo "      from the commit that was built, or delete the release that cannot be proved."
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

  out=$( ( cd "$B" && judge tag4 0123456789012345678901234567890123456789 no ) ); rc=$?
  [ $rc -eq 1 ] && echo "ok    a tag pointing somewhere unreadable refuses" || { echo "FAIL  a tag pointing somewhere unreadable refuses -> $rc $out"; failed=$((failed+1)); }

  rm -rf "$A" "$B"
  if [ $failed -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: every case was judged as it must be"
  exit 0
fi

judge "$TAG" "$COMMIT" "$CREATE"
