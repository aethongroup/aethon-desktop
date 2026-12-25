#!/usr/bin/env bash
# vault-file-check.sh - is the credential file the vault just materialized actually there, and safe to use?
#
# WHY. tools vault write-file returns a path and never the value, and the path is real in the shell box while
# it does not exist in the box the tools CLI runs in. A lane that calls write-file and then looks at that path
# from the wrong box sees a path with nothing behind it, and the two failures that follow look identical to a
# revoked token. So the file is checked, in the shell that will use it, before anything reads it - and the
# check prints a fingerprint rather than the value, so two runs can be compared without the secret ever
# reaching a log.
#
# THREE ENDINGS, and the third is not a pass:
#   0  the file is there, regular, non-empty, and only its owner can read it
#   1  the file is there and usable but its mode lets group or others read it - a real finding about a real
#      file, and the lane should not use it until the mode is fixed
#   3  the file is absent, a symlink, a directory, empty or unreadable - COULD-NOT-MEASURE. An absent file is
#      not a verdict about the credential: it is the instrument not having anything to look at, and the answer
#      is to call write-file again, not to carry an old path.
#
#   tools/ci/vault-file-check.sh /home/sandbox/.vault/<slug>/password
#   tools/ci/vault-file-check.sh --self-test
#
# Never prints the value, not even a prefix: the fingerprint is sha256 of the bytes, first 12 hex.
set -uo pipefail

say() { printf 'vault-file-check: %s\n' "$*"; }
could_not_run() { printf 'COULD-NOT-RUN: %s\n' "$*"; exit 3; }

check() {  # check <path>
  local p=$1
  if [ -L "$p" ]; then could_not_run "$p is a symlink, so what it points at was not checked and nothing was read"; fi
  if [ ! -e "$p" ]; then could_not_run "$p does not exist. The vault returns a path that is real in the shell box and absent in the tools box - check it in the shell that will use it, and call write-file again rather than carrying an old path"; fi
  if [ -d "$p" ]; then could_not_run "$p is a directory, not the file the vault said it wrote"; fi
  if [ ! -f "$p" ]; then could_not_run "$p is not a regular file, so nothing was read"; fi
  if [ ! -r "$p" ]; then could_not_run "$p is not readable by this user, so nothing was read"; fi
  local size mode fp
  size=$(wc -c < "$p" 2>/dev/null || echo 0)
  if [ "${size:-0}" -eq 0 ]; then could_not_run "$p is empty, so there is no credential in it to use"; fi
  mode=$(stat -c '%a' "$p" 2>/dev/null || echo '')
  [ -n "$mode" ] || could_not_run "the mode of $p could not be read, so whether it is owner-only was not measured"
  fp=$(sha256sum "$p" 2>/dev/null | cut -c1-12)
  [ -n "$fp" ] || could_not_run "the fingerprint of $p could not be read, so nothing about its contents was measured"
  say "$p size=$size mode=$mode sha256=$fp"
  # 600 or 400 only: a credential any other user can read is not a credential, it is a leak waiting for a
  # reader. This is a finding about a real file, so it is 1 and not 3.
  case "$mode" in
    600|400) say "owner-only, as the vault writes it"; return 0 ;;
    *) say "mode $mode lets someone other than the owner read $p - fix the mode before anything uses it"
       return 1 ;;
  esac
}

self_test() {
  local d fails=0 rc out
  d=$(mktemp -d) || { echo "self-test: no temp dir"; return 3; }
  printf 'a-test-value-that-must-never-be-printed\n' > "$d/good"
  chmod 600 "$d/good"
  printf 'another-test-value\n' > "$d/loose"
  chmod 644 "$d/loose"
  : > "$d/empty"
  chmod 600 "$d/empty"
  mkdir -p "$d/adir"
  ln -s "$d/good" "$d/alink"

  out=$("$0" "$d/good"); rc=$?
  [ $rc -eq 0 ] || { echo "self-test FAILED: a good file exited $rc"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'sha256=' || { echo "self-test FAILED: no fingerprint printed"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'mode=600' || { echo "self-test FAILED: the mode is not printed"; fails=$((fails+1)); }

  out=$("$0" "$d/absent"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: an absent file exited $rc, not 3"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'COULD-NOT-RUN' || { echo "self-test FAILED: an absent file did not say COULD-NOT-RUN"; fails=$((fails+1)); }

  out=$("$0" "$d/empty"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: an empty file exited $rc, not 3"; fails=$((fails+1)); }

  out=$("$0" "$d/adir"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a directory exited $rc, not 3"; fails=$((fails+1)); }

  out=$("$0" "$d/alink"); rc=$?
  [ $rc -eq 3 ] || { echo "self-test FAILED: a symlink exited $rc, not 3"; fails=$((fails+1)); }

  out=$("$0" "$d/loose"); rc=$?
  [ $rc -eq 1 ] || { echo "self-test FAILED: a group-readable file exited $rc, not 1"; fails=$((fails+1)); }
  printf '%s' "$out" | grep -q 'mode 644' || { echo "self-test FAILED: a loose mode is not named"; fails=$((fails+1)); }

  # THE VALUE NEVER REACHES THE OUTPUT, on any ending.
  for f in good loose empty absent alink adir; do
    out=$("$0" "$d/$f" 2>&1)
    case "$out" in
      *a-test-value*|*another-test-value*) echo "self-test FAILED: $f printed the credential value"; fails=$((fails+1)) ;;
    esac
  done

  rm -rf "$d"
  [ "$fails" = 0 ] || { echo "vault-file-check: self-test FAILED ($fails case(s))"; return 1; }
  echo "vault-file-check: self-test ok (present, absent, empty, directory, symlink, loose mode, and the value never printed)"
  return 0
}

case "${1:-}" in
  --self-test) self_test; exit $? ;;
  '') echo "usage: tools/ci/vault-file-check.sh <path> | --self-test"; exit 3 ;;
  *) check "$1"; exit $? ;;
esac
