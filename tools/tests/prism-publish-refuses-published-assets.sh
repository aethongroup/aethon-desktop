#!/usr/bin/env bash
# prism-publish-refuses-published-assets.sh - a re-run may not replace bytes under a published tag.
#
# Measured 2026-12-30, run 52757760271: the PRISM mac publish step deleted the macOS dmgs from
# prism-desktop-v1.0.159 - published two days earlier - uploaded its own, and only then refused on the family
# name. The published assets changed at 13:38:55Z and nothing on the release said so. The delete exists so a
# re-run does not leave a stale dmg from another build, which is right while the release is a draft this lane is
# filling; on a published release the same code swaps bytes under a tag that cannot move.
#
# This fixture takes the guard out of the workflow itself and runs it with a stub gh, so it tests the shipped
# block rather than a copy of it. Three states: published with assets refuses (exit 6, annotation names the asset
# and the release), draft with assets does not refuse, and a draft state that cannot be read is could-not-run.
#
#   sh tools/tests/prism-publish-refuses-published-assets.sh   exit 0 = the guard refuses and says why
set -u
here=$(cd "$(dirname "$0")" && pwd)
wf="$here/../../.github/workflows/prism-build-mac.yml"
fail=0
say_fail() { echo "FAIL: $*"; fail=1; }

[ -f "$wf" ] || { echo "COULD-NOT-RUN: $wf is not there, so the guard was not read"; exit 3; }

block=$(awk '/DRAFT=\$\(gh release view/ {on=1} on {print} /Nothing was deleted and nothing was uploaded/ {seen=1} seen && /^          fi$/ {exit}' "$wf" | sed 's/^          //')
case "$block" in
  *'REFUSED: $REL_TAG is published'*) : ;;
  *) echo "FAIL: the guard is not in $wf (no refusal sentence in the block read out of the publish step)"; exit 1 ;;
esac
case "$block" in
  *'exit 6'*) : ;;
  *) say_fail "the guard does not exit 6, so a reader cannot tell this refusal from a broken step" ;;
esac

work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

run_case() { # <name> <isDraft output> <assets> <expected exit>
  local name="$1" draft="$2" assets="$3" want="$4" out rc
  {
    echo 'set -u'
    echo 'ann() { printf "::error title=%s::%s\n" "$1" "$2"; }'
    echo "DRAFT_OUT='$draft'"
    echo "ASSETS_OUT='$assets'"
    echo 'gh() { case "$*" in *isDraft*) [ -n "$DRAFT_OUT" ] || return 1; printf "%s\n" "$DRAFT_OUT";; *assets*) printf "%s\n" "$ASSETS_OUT";; *) return 1;; esac; }'
    echo 'REL_TAG=prism-desktop-v1.0.159'
    echo 'GITHUB_REPOSITORY=aethongroup/aethon-desktop'
    printf '%s\n' "$block"
    echo 'echo REACHED-THE-END'
  } > "$work/$name.sh"
  out=$(bash "$work/$name.sh" 2>&1); rc=$?
  if [ "$rc" != "$want" ]; then say_fail "$name: exited $rc, wanted $want"; echo "$out" | sed 's/^/     /'; return; fi
  case "$name" in
    published)
      case "$out" in
        *'::error title=Refused to replace published assets on prism-desktop-v1.0.159 (exit 6)'*) : ;;
        *) say_fail "published: the annotation does not name the release"; echo "$out" | sed 's/^/     /' ;;
      esac
      case "$out" in
        *'PRISM-macOS-1.0.159-x64.dmg'*) : ;;
        *) say_fail "published: the annotation does not name the asset it refused to delete"; echo "$out" | sed 's/^/     /' ;;
      esac
      case "$out" in
        *REACHED-THE-END*) say_fail "published: the block ran on past the refusal" ;;
        *) echo "ok   published with assets: refused, exit 6, and the annotation names the asset and the release" ;;
      esac
      ;;
    draft)
      case "$out" in
        *REACHED-THE-END*) echo "ok   draft with assets: the guard does not refuse" ;;
        *) say_fail "draft: the guard refused a draft, which is the release this lane is allowed to fill"; echo "$out" | sed 's/^/     /' ;;
      esac
      ;;
    unreadable)
      case "$out" in
        *'COULD-NOT-RUN: could not read whether'*) echo "ok   a draft state that cannot be read is could-not-run, not a pass" ;;
        *) say_fail "unreadable: an unreadable draft state did not say so"; echo "$out" | sed 's/^/     /' ;;
      esac
      ;;
  esac
}

run_case published false $'PRISM-macOS-1.0.159-x64.dmg\nPRISM-macOS.sha256' 6
run_case draft true $'PRISM-macOS-1.0.159-x64.dmg' 0
run_case unreadable '' '' 3

if [ "$fail" = 0 ]; then echo "prism-publish-refuses-published-assets: ok (a published release is refused, a draft is filled)"; fi
exit "$fail"
