#!/usr/bin/env bash
# The linux proof's package name comes from the .deb's own control file, never from the first line of a diff.
#
# The case this exists for is a real run: 50808204559, 2026-12-21, MAJLIS linux. majlis 1.0.1 installed
# cleanly, and the row failed it because the name it graded was libappindicator3-1 - the first name in the
# sorted diff, a dependency the package pulls in. A test that only checked "a name came back" would have
# passed on that run. So case 2 asserts the answer is NOT the dependency, and that the refusal names both.
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
SCRIPT=tools/release/deb-package-name.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }

# A stub dpkg-deb, so the test drives the decision and not the runner's dpkg.
mkdir -p "$T/bin"
mkstub() { printf '#!/usr/bin/env bash\nif [ "%s" = "" ]; then exit 1; fi\nprintf "%%s\\n" "%s"\n' "$1" "$1" > "$T/bin/dpkg-deb"; chmod +x "$T/bin/dpkg-deb"; }
export PATH="$T/bin:$PATH"

printf 'bash\nlibc6\n' > "$T/before.txt"
printf 'bash\nlibappindicator3-1\nlibc6\nlibnotify4\nmajlis\n' > "$T/after.txt"
: > "$T/older.deb"

# 1. the .deb names majlis, dpkg saw majlis arrive: the answer is majlis, alone on stdout
mkstub majlis
out=$("$SCRIPT" "$T/older.deb" "$T/before.txt" "$T/after.txt" 2>"$T/e1"); rc=$?
[ "$rc" = 0 ] && [ "$out" = "majlis" ] && ok "the name comes from the control file (exit 0, stdout 'majlis')" || bad "case 1: exit $rc, stdout '$out'"
grep -q 'libappindicator3-1' "$T/e1" && ok "and the dependencies the install pulled in are named in the narration" || bad "case 1: the narration did not mention the dependency that broke the real run"

# 2. the real run's shape: the control file names majlis, and the diff holds only the dependency
printf 'bash\nlibappindicator3-1\nlibc6\n' > "$T/after2.txt"
out=$("$SCRIPT" "$T/older.deb" "$T/before.txt" "$T/after2.txt" 2>"$T/e2"); rc=$?
[ "$rc" = 1 ] && ok "a diff that does not hold the named package fails (exit 1)" || bad "case 2: exit $rc, wanted 1"
[ "$out" = "" ] && ok "and it prints no name at all, so no caller can grade the dependency" || bad "case 2: it printed a name anyway: '$out'"
grep -q 'majlis' "$T/e2" && grep -q 'libappindicator3-1' "$T/e2" && ok "the refusal names both the artifact's package and what dpkg actually added" || bad "case 2: the refusal did not name both: $(cat "$T/e2")"

# 3. the install added nothing (already at that version): a measured fail, not a name out of thin air
: > "$T/after3.txt"
out=$("$SCRIPT" "$T/older.deb" "$T/before.txt" "$T/after3.txt" 2>"$T/e3"); rc=$?
[ "$rc" = 1 ] && [ "$out" = "" ] && ok "an install that added no package fails with no name printed" || bad "case 3: exit $rc, stdout '$out'"

# 4. the control file cannot be read: could-not-run, not a guess and not a failure of the product
mkstub ""
out=$("$SCRIPT" "$T/older.deb" "$T/before.txt" "$T/after.txt" 2>"$T/e4"); rc=$?
[ "$rc" = 3 ] && ok "an unreadable control file is exit 3 (could not measure)" || bad "case 4: exit $rc, wanted 3"
grep -q '^COULD-NOT-RUN: ' "$T/e4" && ok "and it says COULD-NOT-RUN, the family gate-exit.sh carries" || bad "case 4: no COULD-NOT-RUN line: $(cat "$T/e4")"

# 5. no .deb on disk
out=$("$SCRIPT" "$T/absent.deb" "$T/before.txt" "$T/after.txt" 2>"$T/e5"); rc=$?
[ "$rc" = 3 ] && grep -q '^COULD-NOT-RUN: ' "$T/e5" && ok "a missing .deb is exit 3 naming the path" || bad "case 5: exit $rc, output $(cat "$T/e5")"

# 6. the workflow asks this script rather than taking the first line of the diff itself
if grep -q 'deb-package-name.sh' .github/workflows/linux-self-update-proof.yml; then ok "the proof step calls this script"; else bad "the proof step does not call deb-package-name.sh"; fi
if grep -qE 'comm -13[^|]*\|[[:space:]]*head -1' .github/workflows/linux-self-update-proof.yml; then bad "the workflow still takes the first line of the diff as the package name"; else ok "and the workflow no longer picks a name out of the diff"; fi

# 7. the step's own verdict survives the step, and 8. the trap carries the step's own sentence.
# The trap that records how a step ended used to overwrite whatever the step had written, and it could not
# see what the step printed, so on run 50809180859 a launch failure that said "the app exited within 25 s of
# launching" reached the annotation as "a step ended 1". The step now tees its output to $STEPLOG and the
# trap reads the last FAIL or COULD-NOT-RUN line from it. Driven through a generated script rather than
# `bash -c "...$TRAP..."`, because the outer shell would expand the trap's own $L and $rc before bash saw it.
TRAP=$(python3 - <<'PYX'
import re
s=open('.github/workflows/linux-self-update-proof.yml').read()
m=re.search(r"trap '([^']*)' EXIT", s)
print(m.group(1) if m else "")
PYX
)
drive() { # <dir> <step log> <last command>
  mkdir -p "$1/ev"
  { echo 'set -uo pipefail'; printf "STEPLOG='%s'\n" "$2"; printf "trap '%s' EXIT\n" "$TRAP"; echo "$3"; } > "$1/drive.sh"
  ( cd "$1" && bash drive.sh ) > "$1/out.txt" 2>&1
}
if [ -z "$TRAP" ]; then bad "case 7: no trap found in the workflow"; else
  drive "$T/r7" "$T/r7.log" "printf 'FAIL: dpkg says 12.10.1 and this run asked for 1.0.1\n' > ev/verdict.txt; false"
  got=$(head -1 "$T/r7/ev/verdict.txt" 2>/dev/null)
  case "$got" in
    "FAIL: dpkg says 12.10.1"*) ok "a verdict the step wrote survives the trap" ;;
    *) bad "case 7: the trap overwrote the step's own verdict with: ${got:-<no file>}" ;;
  esac

  printf 'some chatter\nFAIL: the app exited within 25 s of launching\nmore chatter\n' > "$T/step.log"
  drive "$T/r8" "$T/step.log" "false"
  got=$(head -1 "$T/r8/ev/verdict.txt" 2>/dev/null)
  case "$got" in
    "FAIL: the app exited within 25 s of launching") ok "the trap writes the step's own FAIL line, not 'a step ended 1'" ;;
    *) bad "case 8: the verdict was: ${got:-<no file>}" ;;
  esac

  printf 'COULD-NOT-RUN: the .deb noticed the newer release and stayed on 1.0.1\n' > "$T/step3.log"
  drive "$T/r8b" "$T/step3.log" "exit 3"
  got=$(head -1 "$T/r8b/ev/verdict.txt" 2>/dev/null)
  case "$got" in
    "COULD-NOT-RUN: the .deb noticed"*) ok "and a could-not-run step keeps its own sentence too" ;;
    *) bad "case 8: the exit-3 verdict was: ${got:-<no file>}" ;;
  esac

  drive "$T/r8c" "$T/empty.log" "false"
  got=$(head -1 "$T/r8c/ev/verdict.txt" 2>/dev/null)
  case "$got" in
    "FAIL: a step ended 1"*) ok "and a step that printed nothing still gets a verdict that says so" ;;
    *) bad "case 8: the silent-step verdict was: ${got:-<no file>}" ;;
  esac
fi

# 9. every step that sets the trap also sets the log it reads, so the fallback cannot silently be /dev/null
TRAPS=$(grep -c "trap 'rc=\$?" .github/workflows/linux-self-update-proof.yml)
LOGS=$(grep -c 'STEPLOG=/tmp/step-\$\$' .github/workflows/linux-self-update-proof.yml)
if [ "$TRAPS" = "$LOGS" ] && [ "$TRAPS" != 0 ]; then ok "all $TRAPS steps that trap also tee their output"; else bad "case 9: $TRAPS traps but $LOGS step logs"; fi

echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
