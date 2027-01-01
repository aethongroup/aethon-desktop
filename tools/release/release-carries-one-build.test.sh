#!/usr/bin/env bash
# release-carries-one-build.test.sh - every ending, each planted, and the two that must refuse are refusals.
#
# A fixture that only ever says "the release is fine" proves nothing: the defect this check exists for is a
# release that carried one build under one version and was filled by another. So the disagreeing case is
# planted with real documents, and the agreeing case with the same documents naming this run's build, and the
# two are asserted to differ in exit code AND in sentence.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/release-carries-one-build.sh"
pass=0; fail=0
ok() { if [ "$1" = "$2" ]; then pass=$((pass+1)); echo "  ok   $3"; else fail=$((fail+1)); echo "  FAIL $3 (got $1, wanted $2)"; fi; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"

cat > "$tmp/bin/gh" <<'FAKE'
#!/usr/bin/env bash
case "$1 $2" in
  "release view")
    case "$FAKE_GH_MODE" in
      absent) echo "release not found" >&2; exit 1 ;;
      unreadable) echo "gh: HTTP 502" >&2; exit 4 ;;
      no-identity) echo "CORTEX-5.0.0-x86_64.AppImage"; exit 0 ;;
      agree|disagree|doc-without-build)
        echo "build-identity-mac.json"; echo "build-identity-mac.json.sha256"; echo "CORTEX-5.0.0-x86_64.AppImage"; exit 0 ;;
    esac ;;
  "release download")
    # -D <dir> is where the documents land; the mode decides what is inside them.
    dir=""; prev=""
    for a in "$@"; do [ "$prev" = "-D" ] && dir="$a"; prev="$a"; done
    mkdir -p "$dir"
    case "$FAKE_GH_MODE" in
      agree) printf '{"build":"v111111111111","version":"5.0.0"}\n' > "$dir/build-identity-mac.json"; exit 0 ;;
      disagree) printf '{"build":"v222222222222","version":"5.0.0"}\n' > "$dir/build-identity-mac.json"; exit 0 ;;
      doc-without-build) printf '{"version":"5.0.0"}\n' > "$dir/build-identity-mac.json"; exit 0 ;;
      *) echo "download failed" >&2; exit 1 ;;
    esac ;;
esac
exit 1
FAKE
chmod +x "$tmp/bin/gh"
export PATH="$tmp/bin:$PATH"

run() { FAKE_GH_MODE="$1" RELEASE_GH="$tmp/bin/gh" GH_TOKEN="${2-tok}" bash "$SCRIPT" TAGX --repo owner/repo --build v111111111111 2>&1; echo "exit=$?"; }

echo "a release that does not exist yet is the first cut, not a disagreement"
out=$(run absent); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"nothing has been cut for this version"*) ok yes yes "says this is the first cut" ;; *) ok no yes "says this is the first cut" ;; esac

echo "a release carrying no identity document records no build yet"
out=$(run no-identity); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"carries no build-identity document yet"*) ok yes yes "says no build is recorded" ;; *) ok no yes "says no build is recorded" ;; esac

echo "the same build on the release passes"
out=$(run agree); code=${out##*exit=}
ok "$code" 0 "exit 0"
case "$out" in *"every build recorded on TAGX is v111111111111"*) ok yes yes "says the builds agree" ;; *) ok no yes "says the builds agree" ;; esac

echo "a different build under the same version is refused, and both ids are named"
out=$(run disagree); code=${out##*exit=}
ok "$code" 1 "exit 1"
case "$out" in *"RELEASE CARRIES A DIFFERENT BUILD"*) ok yes yes "refuses in words" ;; *) ok no yes "refuses in words" ;; esac
case "$out" in *v222222222222*) ok yes yes "names the build already on the release" ;; *) ok no yes "names the build already on the release" ;; esac
case "$out" in *v111111111111*) ok yes yes "names this run's build" ;; *) ok no yes "names this run's build" ;; esac

echo "a document that names no build is COULD-NOT-RUN, not a pass"
out=$(run doc-without-build); code=${out##*exit=}
ok "$code" 3 "exit 3"
case "$out" in *"names no build"*) ok yes yes "says the document names no build" ;; *) ok no yes "says the document names no build" ;; esac

echo "an unreadable release is COULD-NOT-RUN, not 'nothing recorded'"
out=$(run unreadable); code=${out##*exit=}
ok "$code" 3 "exit 3"
case "$out" in *COULD-NOT-RUN*) ok yes yes "says it could not look" ;; *) ok no yes "says it could not look" ;; esac

echo "no token is COULD-NOT-RUN before gh is called at all"
out=$(FAKE_GH_MODE=agree RELEASE_GH="$tmp/bin/gh" env -u GH_TOKEN -u GITHUB_TOKEN bash "$SCRIPT" TAGX --repo owner/repo --build v111111111111 2>&1); code=$?
ok "$code" 3 "exit 3"
case "$out" in *"no token"*) ok yes yes "names the missing token" ;; *) ok no yes "names the missing token" ;; esac

echo "no --build is a question with no subject, and it is refused rather than answered"
out=$(RELEASE_GH="$tmp/bin/gh" GH_TOKEN=tok bash "$SCRIPT" TAGX --repo owner/repo 2>&1); code=$?
ok "$code" 3 "exit 3"
case "$out" in *"no --build was given"*) ok yes yes "names the missing build" ;; *) ok no yes "names the missing build" ;; esac

echo
echo "release-carries-one-build: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
