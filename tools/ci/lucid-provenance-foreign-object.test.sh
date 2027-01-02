#!/usr/bin/env bash
# The provenance tool's own verdict, driven end to end with a stubbed gh and a stubbed verify.
#
# The wiring fixture beside this one (lucid-control-provenance-cut.test.sh) proves that the control gate now
# TELLS the tool which commit it publishes for. This one proves the answer the tool gives once it is told,
# because the wiring being right is not the same as the verdict being right: the case that protects a release
# is an object that names a foreign commit, and it has to refuse.
#
# Measured 2027-01-02 on run 53276041562: the object named fa4e53b (the cut), the control run's head was
# ae91174 (the dispatch ref), and the tool refused a correct object because nothing had told it the cut.
# With the cut declared, that object passes and a foreign one still refuses - both cases are below.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 3
TOOL=tools/release/provenance-step.sh
TAG=lucid-android-v1.10.189
CUT=fa4e53b72ba474aef36750567d398fc6ecd8ca03
FOREIGN=1111111111111111111111111111111111111111
bad=0
ok(){ printf '%s %s\n' "$( [ "$1" = 0 ] && echo ok || echo FAIL )" "$2"; [ "$1" = 0 ] || bad=$((bad+1)); }

D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
cat > "$D/gh" <<'SH'
#!/usr/bin/env bash
# Just enough gh for provenance-step.sh: the release object's target and dates, the commit lookup, the run.
case "$*" in
  *"release view"*"json createdAt"*) echo "${OBJECT_CREATED:-2027-01-02T09:04:00Z}" ;;
  *"release view"*"json targetCommitish"*) echo "${OBJECT_TARGET:?}" ;;
  *"api"*"/commits/"*"committer.date"*) echo "${COMMIT_DATE:-2027-01-01T15:00:00Z}" ;;
  *"api"*"/commits/"*) echo '{"sha":"resolved"}' ;;
  *"actions/runs/"*".id"*) echo "${RUN_ID:-53276041562}" ;;
  *"actions/runs/"*"run_started_at"*) echo "${RUN_STARTED:-2027-01-02T09:01:19Z}" ;;
  *) echo '{}' ;;
esac
SH
chmod +x "$D/gh"
printf '#!/usr/bin/env bash\nexit 0\n' > "$D/verify.sh"; chmod +x "$D/verify.sh"

drive(){ # <object target> <commit or empty> -> sets RC and OUT
  local args=()
  [ -n "${2:-}" ] && args=(--commit "$2")
  OUT=$(PROVENANCE_GH="$D/gh" PROVENANCE_VERIFY="$D/verify.sh" GH_TOKEN=stub \
        OBJECT_TARGET="$1" GITHUB_SHA="${GITHUB_SHA_SET:-}" GITHUB_RUN_ID=53276041562 \
        bash "$TOOL" "$TAG" --repo aethongroup/aethon-desktop "${args[@]}" 2>&1); RC=$?
}

# 1. THE CASE THAT PROTECTS A RELEASE, written first: an object naming a foreign commit must refuse.
drive "$FOREIGN" "$CUT"
ok $([ "$RC" -eq 5 ] && echo 0 || echo 1) "a foreign object refuses (exit $RC, wanted 5)"
case "$OUT" in *"RELEASE OBJECT IS NOT THIS BUILD'S"*) ok 0 "and names the two commits";; *) ok 1 "and names the two commits: $OUT";; esac

# 2. The same object, told the cut it was built from: it passes.
drive "$CUT" "$CUT"
ok $([ "$RC" -eq 0 ] && echo 0 || echo 1) "the object the cut names passes (exit $RC, wanted 0)"

# 3. Nothing declares the cut: refuse, never fall back to a head that is the dispatch ref.
drive "$FOREIGN" ""
ok $([ "$RC" -eq 5 ] && echo 0 || echo 1) "an undeclared cut refuses rather than guessing (exit $RC, wanted 5)"
case "$OUT" in *"CANNOT NAME ITS OWN HEAD"*) ok 0 "and says it could not name its own head";; *) ok 1 "and says it could not name its own head: $OUT";; esac

# 4. THE FIXTURE CAN FAIL: with the object made to match the declared cut, case 1 must NOT refuse. If it did,
#    the fixture would be asserting a constant rather than the rule.
drive "$CUT" "$CUT"
ok $([ "$RC" -ne 5 ] && echo 0 || echo 1) "a matching object does not refuse (exit $RC) - so case 1 measures the rule, not a constant"

if [ "$bad" -eq 0 ]; then echo; echo "all cases pass"; else echo; echo "$bad case(s) failed"; fi
exit $([ "$bad" -eq 0 ] && echo 0 || echo 1)
