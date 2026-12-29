#!/usr/bin/env bash
# platform-set-guard.test.sh - the fixture the rule needs before it is trusted.
#
# THE CASE THAT MATTERS is case 1: the shape the publish step carried until 2026-12-30 (a body read through
# the tag endpoint) against a release that is still a draft. It fails here, which is what makes this fixture
# able to catch the defect that stopped nur-android-v1.0.21's first cut - a finished, gated, signed build
# held because the guard could not read the record the run had just written. A fixture that only passed on
# the fix would prove the fix works and nothing about whether the defect was the thing being fixed.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo_root=$(cd "$here/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

# A stub gh that behaves like the real one on the two readers in play: a draft release answers `release view`,
# and the tag endpoint answers 404 for it. STUB_BODY says what the release says; STUB_UNREADABLE makes even
# `release view` fail, which is the case where the guard must not report a verdict.
mkdir -p "$work/bin"
cat > "$work/bin/gh" <<'GH'
#!/usr/bin/env bash
set -uo pipefail
if [ -n "${STUB_UNREADABLE:-}" ]; then echo "gh: server error (HTTP 502)" >&2; exit 1; fi
case "$1 $2" in
  "release view")
    tag="$3"; shift 3
    if printf '%s\n' "$@" | grep -q -- '--json'; then cat "${STUB_BODY:?}"; exit 0; fi
    exit 0 ;;
  "api "*) echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;;
  *) echo "gh: unexpected call: $*" >&2; exit 1 ;;
esac
GH
chmod +x "$work/bin/gh"

complete=$work/complete.md
cat > "$complete" <<'MD'
نور 1.0.21 for Android.
<!-- platform-set:start -->
Platforms on this release, read from its own assets:
- android: Nour.apk (12.3 MB)
<!-- platform-set:end -->
MD
missing=$work/missing.md
cat > "$missing" <<'MD'
نور 1.0.21 for Android.
<!-- platform-set:start -->
Platforms on this release, read from its own assets:
- android: MISSING (Nour.apk not on the release)
<!-- platform-set:end -->
MD
empty=$work/empty.md
: > "$empty"

export PATH="$work/bin:$PATH"
guard() { # guard <body-file>
  STUB_BODY="$1" bash "$here/platform-set-guard.sh" nur-android-v1.0.21 --repo acme/repo
}

echo "1. the shape this replaced cannot see a draft (the defect)"
out=$(gh api "repos/acme/repo/releases/tags/nur-android-v1.0.21" --jq .body 2>&1); rc=$?
if [ "$rc" != 0 ] && printf '%s' "$out" | grep -q 404; then
  ok "the tag endpoint answers 404 for a draft, so a guard built on it stops a finished build"
else
  no "the tag endpoint answered a draft (rc=$rc), so this fixture cannot show the defect"
fi

echo "2. a draft whose set names nothing missing passes and prints the block"
out=$(guard "$complete"); rc=$?
[ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'android: Nour.apk' \
  && ok "exit 0 with the block printed" || no "exit $rc, output: $out"

echo "3. a draft whose set names a missing platform refuses, and names it"
out=$(guard "$missing"); rc=$?
[ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'android: MISSING' \
  && ok "exit 1 with the missing platform printed" || no "exit $rc, output: $out"

echo "4. a body that cannot be read is could-not-run, not a pass"
out=$(STUB_UNREADABLE=1 guard "$complete"); rc=$?
case "$out" in *COULD-NOT-RUN*) ;; *) rc=99 ;; esac
[ "$rc" = 3 ] && ok "exit 3 with a named reason" || no "exit $rc, output: $out"

echo "5. an empty body is could-not-run, not a set with nothing missing"
out=$(guard "$empty"); rc=$?
case "$out" in *COULD-NOT-RUN*) ;; *) rc=99 ;; esac
[ "$rc" = 3 ] && ok "exit 3 on an empty read" || no "exit $rc, output: $out"

echo "6. the publish step calls the guard and no longer reads the tag endpoint"
# Scoped to the publish step: the same file reads a PUBLISHED baseline release through the tag endpoint on
# purpose, because a tag exists only for a published release, and that read is not this defect.
wf="$repo_root/.github/workflows/nur-android.yml"
step_publish=$(awk '/- name: Publish the APK to its release/{f=1} f&&/- name:/&&!/Publish the APK/{f=0} f' "$wf")
if printf '%s' "$step_publish" | grep -q 'tools/release/platform-set-guard.sh' \
   && ! printf '%s' "$step_publish" | grep -q 'releases/tags/\$TAG'; then
  ok "the publish step calls the guard and carries no tag-endpoint body read"
else
  no "the publish step still reads the body through the tag endpoint, or does not call the guard"
fi

echo "7. a failed guard read still stops the publish"
step=$(sed -n '/platform-set-guard.sh/,$p' "$wf" | head -20)
case "$step" in
  *"exit 3"*) ok "the step exits 3 when the guard cannot look" ;;
  *) no "the step does not exit 3 when the guard cannot look" ;;
esac

echo
echo "platform-set-guard: $pass passed, $fail failed"
[ "$fail" = 0 ]
