#!/usr/bin/env bash
# Proves every launcher-icon step behaves as a gate, in the shape it is actually written.
#
# Three things are checked against each workflow's own step body, not against a copy:
#   1. the body is valid shell - the first version of this step carried a stray "} | tee" and never ran;
#   2. a measured difference (tool exit 1) FAILS the step;
#   3. a could-not-run (tool exit 3) exits 3 and prints COULD-NOT-RUN, and an equal report (exit 0)
#      exits 0 and prints PASS. A cut that could not measure must not read as green: the step fails, and
#      the line it leaves says why. Measured 2026-12-30 on run 330, where the icon step exited 3 and the
#      job went red - the behaviour was right and the step's own name said the opposite.
#
# Measured 2026-12-28: runs 52350342736 and 52354892239 went red with "COULD-NOT-RUN" over a report that
# said verdict=equal, because the tool's exit code was set inside a brace group piped to tee. A fixture
# that only reads the YAML text would have passed that step. This one runs it.
#
# MEASURED 2026-12-29: this fixture was itself red on main and nobody knew, because nothing ran it. It read
# one shape of the step's APK line (apk="$GITHUB_WORKSPACE/<path>") and four products had since moved to
# another (apk="${APK:-}" with the path set earlier in the job, or apk=$(ls "$GITHUB_WORKSPACE"/X-*.apk)),
# and it counted ten steps when the fleet had grown to fourteen. A fixture that pins the shape of a line it
# does not own goes red for a rename and green for a lost check, which is backwards. So it now reads the
# three shapes the fleet actually uses, and the set of steps it must see is NAMED below rather than counted:
# a workflow that loses its step fails, and a workflow that gains one has to be added here deliberately.
set -u
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root" || exit 1
fail=0
n=0
say() { printf '%s\n' "$*"; }

# Every workflow that ships an APK and must gate its icon. A step missing from this list fails; a step that
# exists and is not listed fails too, with the sentence saying to add it.
REQUIRED="alhayat-android-publish alhayat-room-android-publish almahdy-android cortex-android-build
datum-tv-android eon-android-build ferry-android-release forge-android ident-android lucid-build-android
majlis-android nur-android orion-android prism-android-build redline-android-release"

extract() { # $1 = workflow file; prints the icon step's run body, dedented by 10 spaces
  python3 - "$1" <<'PY'
import sys
lines = open(sys.argv[1]).read().splitlines()
# THE STEP IS FOUND BY ITS ID, NOT BY ITS NAME. The name is an expression on a planted run and reads
# differently on the run page, and a finder that greps the name went red the moment the name gained a leading
# quote - measured 2026-12-30, when the naming fix for planted runs broke this fixture on main. An id is a
# stable handle no expression can break, so every icon step carries "id: icon_gate" and this looks for it.
start = None
for i, l in enumerate(lines):
    if l.strip() == 'id: icon_gate':
        start = i
        # walk back to the step's "- name:" line so the body is read from the step, not from the id
        while start > 0 and not lines[start].strip().startswith('- name:'):
            start -= 1
        break
if start is None:
    sys.exit('no launcher-icon step in %s (no "id: icon_gate" on any step)' % sys.argv[1])
b = None
for j in range(start, len(lines)):
    if lines[j].strip() == 'run: |':
        b = j + 1
        break
if b is None:
    sys.exit('the launcher-icon step in %s has no run: |' % sys.argv[1])
# THE STEP ENDS AT THE NEXT STEP, NAMED OR NOT. This looked only for a line starting "      - name:" and
# walked straight through a following step that has no name - a `- uses: actions/checkout@v4` with its with:
# block - so the extracted body carried YAML that bash then ran, and the fixture reported "the step exited 127,
# not 0" about a workflow whose gate was fine. Measured 2027-01-01 on majlis-android.yml, whose checkout step
# after the icon gate is unnamed. A step boundary is any line indented six spaces starting "- ", which is what
# the runner reads as the next item of the steps list.
end = len(lines)
for j in range(b, len(lines)):
    if lines[j].startswith('      - '):
        end = j
        break
print('\n'.join(l[10:] if l.startswith(' ' * 10) else l.lstrip() for l in lines[b:end]))
PY
}

stubdir=$(mktemp -d); work=$(mktemp -d)
cat > "$stubdir/python3" <<'PY'
#!/usr/bin/env bash
case "$*" in
  *--self-test*) echo "self-test: all cases behaved"; exit 0 ;;
esac
echo "icon entry: mipmap/ic_launcher"
echo "summary: tree=$STUB_TREE layers compared=10 not compared=1 verdict=$STUB_VERDICT"
exit "${STUB_RC:?}"
PY
chmod +x "$stubdir/python3"

listed() { case " $(echo $REQUIRED) " in *" $1 "*) return 0 ;; *) return 1 ;; esac; }

for wf in .github/workflows/*.yml; do
  base=$(basename "$wf" .yml)
  grep -q 'launcher icon inside the built APK' "$wf" || continue
  n=$((n + 1))
  body="$work/step.sh"
  extract "$wf" > "$body" || { say "FAIL $wf: the step body could not be extracted"; fail=1; continue; }

  # GITHUB EXPRESSIONS ARE RESOLVED HERE, because bash is not GitHub. A step that names its APK with
  # ${{ inputs.version }} is substituted before bash ever sees it in a real run; run raw, bash answers
  # "bad substitution" and the step dies for a reason that has nothing to do with the icon gate. Measured
  # 2026-12-29 on ident-android and prism-android-build, which is why this line exists.
  python3 - "$body" <<'PY'
import re, sys
p = sys.argv[1]
t = open(p).read()
open(p, 'w').write(re.sub(r'\$\{\{[^}]*\}\}', 'X', t))
PY

  if ! bash -n "$body"; then
    say "FAIL $wf: the step body is not valid shell"; fail=1; continue
  fi
  if ! listed "$base"; then
    say "FAIL $wf: this workflow carries the icon gate and is not in this fixture's REQUIRED list - add it, so a lost step is caught here"
    fail=1; continue
  fi

  # THE TREE IS READ WHEREVER THE STEP PUTS IT, for the same reason the APK is: the shape of a line this
  # fixture does not own is not its business. nur-android exports HEAD's committed res into $RUNNER_TEMP,
  # because the generator overwrites the workspace copy before gradle runs - a deliberate, documented
  # choice - and this fixture knew only the $GITHUB_WORKSPACE shape, so it was red on main from 2026-12-29
  # until now and nobody saw it: the shard that runs it is gated off the push path.
  tree_rel=$(sed -n 's/^tree="\$GITHUB_WORKSPACE\/\(.*\)"$/\1/p' "$body" | head -1)
  tree_root="$work/ws"
  if [ -z "$tree_rel" ]; then
    tree_rel=$(sed -n 's/^tree="\$RUNNER_TEMP\/\(.*\)"$/\1/p' "$body" | head -1)
    tree_root="$work/tmp"
  fi
  if [ -z "$tree_rel" ]; then
    say "FAIL $wf: the step names no tree= at all - neither tree=\"\$GITHUB_WORKSPACE/<path>\" nor tree=\"\$RUNNER_TEMP/<path>\". A step that compares nothing is not a gate"
    fail=1; continue
  fi

  # THE APK, AS THIS STEP ITSELF COMPUTES IT. Four shapes are in use across the fleet - a literal path in
  # the step, ${APK:-} set earlier in the job, ${APK:-<default>}, and a glob over the workspace root - and a
  # fixture that pattern-matches them goes red for a rename and green for a lost check. So the body is run
  # once with the tool stubbed and its own trace is read: the last apk= assignment it made is the path the
  # rest of the step will use, whatever shape produced it. An empty file is not enough either: several
  # steps test [ -s "$apk" ], and to them an empty file is a cut that was not measured.
  planted="$work/ws/apk-under-test.apk"
  mkdir -p "$tree_root/$tree_rel" "$work/tmp" "$(dirname "$planted")"
  printf 'x' > "$planted"
  # A STEP THAT EXPORTS THE COMMITTED TREE FROM HEAD needs a HEAD to export. nur-android runs
  # `git -C "$GITHUB_WORKSPACE" archive HEAD <res path>`, so the sandbox is a repository with that path
  # committed; without it the step correctly refuses with COULD-NOT-RUN and this fixture would be measuring
  # its own sandbox instead of the step.
  mkdir -p "$work/ws/nur-android-src/app/src/main/res/mipmap-xxxhdpi"
  printf 'x' > "$work/ws/nur-android-src/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png"
  ( cd "$work/ws" && git init -q . && git -c user.email=fixture@example.invalid -c user.name=fixture add -A \
      && git -c user.email=fixture@example.invalid -c user.name=fixture commit -qm fixture ) >/dev/null 2>&1 || true
  # A STEP THAT FINDS ITS APK BY GLOB gets a file matching its own glob, read from its own line: the
  # workspace root is where the android jobs copy the built APK to, and a glob with nothing to match is a
  # cut the step correctly refuses to measure.
  for g in $(grep -o 'ls "\$GITHUB_WORKSPACE"/[^" ]*' "$body" | sed 's#.*GITHUB_WORKSPACE" /##; s#.*GITHUB_WORKSPACE"/##' | sort -u); do
    rel=${g//\*/1}
    mkdir -p "$(dirname "$work/ws/$rel")"
    printf 'x' > "$work/ws/$rel"
  done
  : > "$work/summary"
  ( cd "$work/ws" && env PATH="$stubdir:$PATH" GITHUB_WORKSPACE="$work/ws" GITHUB_STEP_SUMMARY="$work/summary" \
      RUNNER_TEMP="$work/tmp" STUB_RC=3 STUB_VERDICT=could-not-run STUB_TREE="$tree_root/$tree_rel" \
      APK="$planted" ICON_AGAINST=1.0.0 bash -x "$body" > /dev/null 2> "$work/trace" )
  apk_abs=$(grep -o '^+ apk=.*' "$work/trace" | tail -1 | sed 's/^+ apk=//')
  apk_rel=""
  case "$apk_abs" in
    "$work/ws/"*) apk_rel=${apk_abs#"$work/ws/"} ;;
  esac
  if [ -z "$apk_rel" ]; then
    say "FAIL $wf: the step's own trace named no APK inside the workspace, so this fixture cannot plant one"
    sed -n '1,6p' "$work/trace"
    fail=1; continue
  fi
  mkdir -p "$(dirname "$work/ws/$apk_rel")"
  printf 'x' > "$work/ws/$apk_rel"

  # ICON_AGAINST IS SET FOR EVERY BODY, because one of them refuses to measure without it: almahdy's step now
  # exits 3 when no release is named (it used to truncate its record and exit 0). A body that does not read the
  # variable ignores it. The env list is one unbroken continuation on purpose - a comment inside it ends the
  # command and the next line runs on its own, which is how the first version of this change broke redline.
  # THE SANDBOX IS REBUILT FOR EVERY CASE, INCLUDING ITS GIT HEAD, because a step that exports the committed
  # tree from HEAD refuses to measure in a sandbox that has no HEAD - correctly - and then every case would be
  # measuring that refusal instead of the step.
  make_ws() {
    rm -rf "$work/ws"; mkdir -p "$tree_root/$tree_rel" "$(dirname "$work/ws/$apk_rel")" "$work/tmp"
    printf 'x' > "$work/ws/$apk_rel"
    mkdir -p "$work/ws/nur-android-src/app/src/main/res/mipmap-xxxhdpi"
    printf 'x' > "$work/ws/nur-android-src/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png"
    ( cd "$work/ws" && git init -q . && git -c user.email=fixture@example.invalid -c user.name=fixture add -A \
        && git -c user.email=fixture@example.invalid -c user.name=fixture commit -qm fixture ) >/dev/null 2>&1 || true
  }
  run_case() { # $1 = tool exit, $2 = verdict word, $3 = expected step exit, $4 = a word the summary must hold
    make_ws
    : > "$work/summary"
    ( cd "$work/ws" && env PATH="$stubdir:$PATH" GITHUB_WORKSPACE="$work/ws" GITHUB_STEP_SUMMARY="$work/summary" \
        RUNNER_TEMP="$work/tmp" STUB_RC="$1" STUB_VERDICT="$2" STUB_TREE="$tree_root/$tree_rel" \
        APK="$work/ws/$apk_rel" ICON_AGAINST=1.0.0 \
        bash "$body" > "$work/out" 2>&1 )
    rc=$?
    if [ "$rc" != "$3" ]; then
      say "FAIL $wf (tool exit $1): the step exited $rc, not $3"; sed -n '1,6p' "$work/out"; return 1
    fi
    if ! grep -q "$4" "$work/summary"; then
      say "FAIL $wf (tool exit $1): the summary does not carry '$4'"; say "--- summary"; cat "$work/summary"; return 1
    fi
    return 0
  }

  run_case 0 equal 0 PASS || { fail=1; continue; }
  run_case 1 different 1 'FAIL: the launcher icon' || { fail=1; continue; }
  run_case 3 could-not-run 3 'COULD-NOT-RUN' || { fail=1; continue; }
  say "ok $wf (apk $apk_rel): equal passes, a difference fails, a could-not-run fails too and says so"
done

# A WORKFLOW THAT LOST ITS STEP IS THE THING THIS CATCHES. Named, not counted: the count was 10 when the
# fleet had 10 and said nothing when it had 14.
for want in $REQUIRED; do
  if ! grep -q 'launcher icon inside the built APK' ".github/workflows/$want.yml" 2>/dev/null; then
    say "FAIL .github/workflows/$want.yml: the icon gate is gone from a workflow that must have one"
    fail=1
  fi
done

rm -rf "$stubdir" "$work"
[ "$fail" = 0 ] && say "icon gate fixture: all $n steps behave - a difference fails, a cut that could not measure does not"
exit "$fail"
