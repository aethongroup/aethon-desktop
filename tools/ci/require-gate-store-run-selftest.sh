#!/usr/bin/env bash
# require-gate-store-run.sh, proved both ways: a publish stands on a green gate-store run for its own cut,
# and on nothing else.
#
# The rule this holds, from the two-dispatch split of 2026-12-16: the measuring store and the publishing
# store are different runs, so the strength a publish used to get from "this run passed" has to come from
# somewhere, and that somewhere is a completed gate-store run whose own verdict file names this version,
# this version code, this store and this commit with PASS and no red rows. A rule that only ever says yes
# is not a rule, so every case below is a way it must refuse.
set -u
cd "$(dirname "$0")/../.." || exit 2
P=tools/release/require-gate-store-run.sh
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/art"
fails=0

# A stub gh that answers from files this test writes, so each case is a shape and not a live API call.
cat > "$T/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
case "$1 ${2:-}" in
  "run view")
    cat "$GH_META" ;;
  "run download")
    # --name <artifact> --dir <dir>: the artifact exists only when GH_ART says so
    [ "${GH_ART:-0}" = "1" ] || { echo "artifact not found" >&2; exit 1; }
    d=""; while [ $# -gt 0 ]; do [ "$1" = "--dir" ] && d=$2; shift; done
    cp "$GH_VERDICT" "$d/verdict.txt" ;;
  *) echo "stub gh: unhandled $*" >&2; exit 1 ;;
esac
STUB
chmod +x "$T/bin/gh"

meta() { printf '{"status":"%s","conclusion":"%s","headSha":"%s","workflowName":"%s"}\n' "$1" "$2" "$3" "$4" > "$T/meta.json"; }
verdict() { printf '%s\n' "$@" > "$T/verdict.txt"; }
GOOD_SHA=aaaa1111bbbb2222cccc3333dddd4444eeee5555

# run <label> <expected exit> [args...]
run() {
  local label=$1 want=$2; shift 2
  local got
  PATH="$T/bin:$PATH" GH_META="$T/meta.json" GH_ART="${GH_ART:-1}" GH_VERDICT="$T/verdict.txt" \
    bash "$P" "$@" > "$T/out.txt" 2>&1
  got=$?
  if [ "$got" = "$want" ]; then
    echo "PASS: $label"
  else
    echo "FAIL: $label (wanted exit $want, got $got)"; sed 's/^/    /' "$T/out.txt"; fails=$((fails+1))
  fi
}

args=(--repo aethongroup/aethon-desktop --run 111 --version 1.0.26 --version-code 10026 --store https://almahdy-store-gate.pages.dev --commit $GOOD_SHA)
green_meta() { meta completed success $GOOD_SHA "Almahdy Android build, gate and publish"; }
good_verdict() { verdict verdict=PASS version=1.0.26 version_code=10026 store=almahdy-store-gate.pages.dev commit=$GOOD_SHA passed=22 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0; }

green_meta; good_verdict
run "a completed gate-store run whose verdict is PASS for this exact cut permits the publish" 0 "${args[@]}"

good_verdict; verdict verdict=COULD-NOT-MEASURE version=1.0.26 version_code=10026 store=almahdy-store-gate.pages.dev commit=$GOOD_SHA passed=20 failed=0 could_not_measure=2
run "a gate-store verdict of COULD-NOT-MEASURE does not stand in for a pass" 1 "${args[@]}"

verdict verdict=FAILED version=1.0.26 version_code=10026 store=almahdy-store-gate.pages.dev commit=$GOOD_SHA passed=20 failed=1
run "a red row on the gate store refuses the publish" 1 "${args[@]}"

good_verdict
meta completed failure $GOOD_SHA "Almahdy Android build, gate and publish"
run "a gate-store run that finished red refuses the publish, whatever its verdict file says" 1 "${args[@]}"

green_meta
meta completed success 9999888877776666555544443333222211110000 "Almahdy Android build, gate and publish"
run "a gate-store run of a different commit is not this cut" 1 "${args[@]}"

green_meta; good_verdict; verdict verdict=PASS version=1.0.26 version_code=10025 store=almahdy-store-gate.pages.dev commit=$GOOD_SHA passed=22 failed=0
run "a gate-store run of a different version code is not this cut" 1 "${args[@]}"

good_verdict; verdict verdict=PASS version=1.0.26 version_code=10026 store=almahdy-store.pages.dev commit=$GOOD_SHA passed=22 failed=0
run "a gate-store run on the publishing store is not the fixture's measurement" 1 "${args[@]}"

good_verdict; verdict verdict=PASS version=1.0.26 version_code=10026 store=almahdy-store-gate.pages.dev passed=22 failed=0
run "a verdict that names no commit cannot be tied to this cut" 3 "${args[@]}"

good_verdict; GH_ART=0
run "a gate-store run that left no verdict artifact is could-not-run, not a refusal about the app" 3 "${args[@]}"
GH_ART=1

green_meta; good_verdict
run "a publish that names no gate-store run is could-not-run" 3 --repo aethongroup/aethon-desktop --version 1.0.26 --version-code 10026 --store almahdy-store-gate.pages.dev --commit $GOOD_SHA

# The two dispatches do not have to be the same commit, so the difference is read rather than assumed.
# A stub git answers the fetch and the diff, and each case below is one way the reading can go.
OTHER_SHA=bbbb1111cccc2222dddd3333eeee4444ffff5555
cat > "$T/bin/git" <<'GITSTUB'
#!/usr/bin/env bash
set -u
case "$1" in
  fetch) [ "${GH_FETCH:-1}" = "1" ] || exit 1 ;;
  diff)
    case "$*" in
      *--quiet*) [ "${GH_DIFF:-clean}" = "clean" ] && exit 0 || exit 1 ;;
      *--name-only*) [ "${GH_DIFF:-clean}" = "clean" ] || printf 'almahdy-android-src/gate/run.sh\n' ;;
    esac ;;
  *) exit 0 ;;
esac
GITSTUB
chmod +x "$T/bin/git"

# A verdict is about the commit the run measured, so on a moved main the run measures OTHER_SHA and its
# verdict names OTHER_SHA while the publish ships GOOD_SHA. That is the case --source exists to bridge.
# Until 2026-12-19 this case planted a verdict naming GOOD_SHA - the shipping commit - and expected exit 0,
# which asked the check to accept a verdict about a commit the run never measured. The check was right and
# the fixture was stale; the case below is the one the header describes.
green_meta; verdict verdict=PASS version=1.0.26 version_code=10026 store=almahdy-store-gate.pages.dev commit=$OTHER_SHA passed=22 failed=0 could_not_run=0 could_not_measure=0 not_applicable=0
meta completed success $OTHER_SHA "Almahdy Android build, gate and publish"
run "commits that differ with an unchanged app source still permit the publish" 0 "${args[@]}" --source almahdy-android-src

# The mirror: the run measured OTHER_SHA and its verdict claims GOOD_SHA. A verdict is about the commit it
# measured and about no other, so this refuses even though --source would bridge the two.
meta completed success $OTHER_SHA "Almahdy Android build, gate and publish"
good_verdict
run "a verdict naming the shipping commit when the run measured another is refused" 1 "${args[@]}" --source almahdy-android-src

GH_DIFF=dirty run "an app source that changed between the two commits refuses the publish" 1 "${args[@]}" --source almahdy-android-src
GH_DIFF=clean
run "commits that differ and no source named to show the app is unchanged refuses" 1 "${args[@]}"
GH_FETCH=0 run "a measured commit that cannot be fetched is could-not-run" 3 "${args[@]}" --source almahdy-android-src
GH_FETCH=1

[ "$fails" = "0" ] && echo "SELF-TEST PASS: a green gate-store run for this cut permits the publish; a verdict that is not PASS, a red row, a failed run, a different commit, a different version code, the wrong store, an unnamed commit, a missing artifact, a missing run, a changed app source and an unreadable measured commit all refuse or say they could not read"
exit "$([ "$fails" = 0 ] && echo 0 || echo 1)"
