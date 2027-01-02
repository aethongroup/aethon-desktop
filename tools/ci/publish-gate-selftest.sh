#!/usr/bin/env bash
# publish-gate.sh's self-test: every verdict it can reach, reached against a stub gh instead of a release.
#
# The gate decides whether a desktop release becomes public, and its own history is the argument for this file:
# for weeks it printed NOT PUBLISHING and exited 0 on every release, and nothing noticed because the only way to
# run it was against production. A gate whose refusals have never been seen to fire is a gate whose refusals are
# a guess.
#
# THIS FILE WAS GREEN AGAINST A GATE THAT NO LONGER EXISTS. On 2026-12-23 it failed 6 of 6 cases with "unknown
# argument lucid-desktop-v9.9.9": it called the gate with three positional arguments, and the gate had moved to
# --tag/--version/--expect on 2026-12-18 when the identity assertions arrived. A self-test that cannot reach the
# gate is worse than none, because it is read as coverage. So this is rewritten against the contract the gate
# prints in its own header, and every verdict it can now reach is a case below.
#
# What it does NOT cover, said here so nobody reads more into a green run: the --apply path (promote-release.sh,
# the version-forward guard and the body rewrite) is not exercised here - no case passes --apply, so the flip
# itself is still only ever proved by publishing.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
GATE="$HERE/../release/publish-gate.sh"
STUB="$HERE/stub-gh.sh"
[ -x "$STUB" ] || chmod +x "$STUB" 2>/dev/null || { echo "COULD-NOT-RUN: $STUB is not executable and could not be made so, so no case below would exercise anything"; exit 3; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
SC="$TMP/sc"
mkdir -p "$TMP/bin" "$SC"
ln -sf "$STUB" "$TMP/bin/gh"
fails=0; cases=0
say() { printf '%s\n' "$*"; }

# THE TAG NAMES THE PRODUCT AND THE FIXTURES HAVE TO AGREE WITH IT. The unblock gate reads the product from the
# tag and cross-checks the asset names, so a fixture whose tag said cortex and whose installers said LUCID is a
# release that contradicts itself - and the gate refuses it, correctly. Measured 2026-12-27: two cases went red
# on that disagreement the moment the tag became the source.
TAG="lucid-desktop-v9.9.9"; V="9.9.9"
SHA="0123456789abcdef0123456789abcdef01234567"

# run_case <name> <want exit> <want regex> [extra gate args...]
run_case() {
  local name="$1" want_rc="$2" want_text="$3"; shift 3
  : > "$SC/calls.log"
  # A BODY WRITTEN BY THE PREVIOUS CASE IS NOT THIS CASE'S RELEASE. The stub serves the last --notes-file as the
  # release's body, which is what makes a write-then-read-back provable; carrying one across cases would let case N
  # answer with case N-1's text.
  rm -f "$SC/body.out"
  local out rc
  out=$(cd "$TMP" && PATH="$TMP/bin:$PATH" GH_STUB_DIR="$SC" GITHUB_REPOSITORY="aethongroup/aethon-desktop" \
        bash "$GATE" --tag "$TAG" --version "$V" --expect "$SC/expect.json" "$@" 2>&1)
  rc=$?
  cases=$((cases + 1))
  if [ "$rc" != "$want_rc" ]; then
    say "  FAIL $name: exit $rc, wanted $want_rc"
    say "$out" | sed 's/^/      /'
    fails=$((fails + 1)); return
  fi
  if ! printf '%s' "$out" | grep -qE -- "$want_text"; then
    say "  FAIL $name: exit $rc as expected, but nothing matched /$want_text/"
    say "$out" | sed 's/^/      /'
    fails=$((fails + 1)); return
  fi
  say "  ok   $name"
}

# ---- fixtures shared by the cases ----------------------------------------------------------------
ident() { printf '{"version":"%s","container":"%s","build":"%s","source_commit":"%s"}\n' "$1" "$2" "$3" "$SHA"; }
ident "$V" win v1234567 > "$SC/build-identity-win.json"
ident "$V" linux v1234567 > "$SC/build-identity-linux.json"
ident "$V" mac v1234567 > "$SC/build-identity-mac.json"

# THE PRODUCT IS IN THE FIXTURE BECAUSE THE GATE READS IT. Since 37c1931f4 the gate hands unblock-gate.sh the
# product from these expectations, and a fixture without one answers COULD-NOT-RUN - so two cases that want a
# pass were failing on a missing field rather than on the gate. Measured 2026-12-27: 2 of 18 failed at
# origin/main for exactly this, and a self-test that is red on arrival is read as coverage it does not have.
cat > "$SC/expect.json" <<'J'
[{"container":"windows","asset":"LUCID.Setup.9.9.9.exe","identity":"build-identity-win.json","identity_container":"win","product":"LUCID"},
 {"container":"linux","asset":"LUCID-9.9.9.AppImage","identity":"build-identity-linux.json","identity_container":"linux","product":"LUCID"},
 {"container":"mac","asset":"LUCID-9.9.9-arm64.dmg","identity":"build-identity-mac.json","identity_container":"mac","product":"LUCID"}]
J
cat > "$SC/expect-nomac.json" <<'J'
[{"container":"windows","asset":"LUCID.Setup.9.9.9.exe","identity":"build-identity-win.json","identity_container":"win","product":"LUCID"},
 {"container":"linux","asset":"LUCID-9.9.9.AppImage","identity":"build-identity-linux.json","identity_container":"linux","product":"LUCID"}]
J

# THE UNBLOCK NAMES CARRY THE VERSION, and this file was red for six days because they did not. The duplicate-name
# audit of 2027-01-01 made every release asset name the release it belongs to, so the unblock gate began asking for
# LUCID-windows-unblock-9.9.9.txt while these fixtures still carried LUCID-windows-unblock.txt - and the three cases
# that publish (or stop just short of it) refused for a reason the fixture invented. Measured 2027-01-02: 16 ok, 3 FAIL,
# on main, for six days, in a suite nobody was reading. The assertion was right; the fixture was stale. Renamed rather
# than exempted: an exemption here would have taught the next reader that a red in this file can be waved away.
# A release carrying every container, identity included.
cat > "$SC/full.json" <<'J'
{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","body":"CORTEX 9.9.9\n","assets":[
{"name":"LUCID.Setup.9.9.9.exe"},{"name":"LUCID.Setup.9.9.9.exe.sha256"},{"name":"build-identity-win.json"},
{"name":"LUCID-9.9.9.AppImage"},{"name":"LUCID_9.9.9_amd64.deb"},{"name":"build-identity-linux.json"},
{"name":"LUCID-9.9.9-arm64.dmg"},{"name":"LUCID-9.9.9-arm64.dmg.sha256"},{"name":"build-identity-mac.json"},
{"name":"LUCID-windows-unblock-9.9.9.txt"},{"name":"LUCID-windows-unblock-9.9.9.cmd"},
{"name":"LUCID-linux-unblock-9.9.9.txt"},{"name":"LUCID-linux-unblock-9.9.9.sh"},
{"name":"LUCID-macos-unblock-9.9.9.txt"},{"name":"LUCID-macos-unblock-9.9.9.command"}]}
J
# The same, with mac absent: the shape the billing limit produces.
cat > "$SC/nomac.json" <<'J'
{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","body":"CORTEX 9.9.9\n","assets":[
{"name":"LUCID.Setup.9.9.9.exe"},{"name":"LUCID.Setup.9.9.9.exe.sha256"},{"name":"build-identity-win.json"},
{"name":"LUCID-9.9.9.AppImage"},{"name":"LUCID_9.9.9_amd64.deb"},{"name":"build-identity-linux.json"},
{"name":"LUCID-windows-unblock-9.9.9.txt"},{"name":"LUCID-windows-unblock-9.9.9.cmd"},
{"name":"LUCID-linux-unblock-9.9.9.txt"},{"name":"LUCID-linux-unblock-9.9.9.sh"}]}
J

# 1. The read is refused. A refused read is about the token, so the gate must not conclude anything about the
#    release: exit 3, COULD-NOT-RUN.
printf 'release view\t1\terr.txt\n' > "$SC/responses"
printf 'gh: API rate limit exceeded for installation (HTTP 403)\n' > "$SC/err.txt"
cp "$SC/expect.json" "$SC/expect.bak"
run_case "a refused read is could-not-run, not an absent release" 3 "could not be read"

# 2. The read answers without the field the gate needs. A missing isDraft is not false.
printf 'release view\t0\tnodraft.json\n' > "$SC/responses"
printf '{"assets":[]}\n' > "$SC/nodraft.json"
run_case "an unreadable isDraft is refused, not read as false" 3 "cannot tell a draft from a published release"

# 3. Already public. A published release may be in someone's hands; this gate does not touch one.
printf 'release view\t0\tpublic.json\n' > "$SC/responses"
printf '{"isDraft":false,"tagName":"lucid-desktop-v9.9.9","assets":[]}\n' > "$SC/public.json"
run_case "a release that is already public is left alone" 1 "already public"

# 4. A non-mac container with no artifact. Windows, Linux or Android missing is a hard refusal, always.
printf 'release view\t0\tnowin.json\trepeat\nrelease download\t0\t-\tdownload,repeat\n' > "$SC/responses"
printf '{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","assets":[{"name":"LUCID-9.9.9.AppImage"},{"name":"build-identity-linux.json"}]}\n' > "$SC/nowin.json"
run_case "a missing windows artifact refuses" 1 "windows: NO ARTIFACT"

# 5. A mac container absent with no record to check: not excused. The exception is evidence, never a say-so.
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\n' > "$SC/responses"
run_case "an absent mac with no leg record is refused, not excused" 1 "not told which leg record to check"

# 6. The same release, with the run's own record saying the runner was never acquired: the one shape that is
#    excused, and the release publishes as far as this gate goes (no --apply here, so it stops before the flip).
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\napi repos/aethongroup/aethon-desktop/actions/runs/51287929153/jobs\t0\tjobs.json\trepeat\napi repos/aethongroup/aethon-desktop/check-runs/11/annotations\t0\tann-notacquired.json\trepeat\n' > "$SC/responses"
cat > "$SC/jobs.json" <<'J'
{"jobs":[{"name":"mac / mac","conclusion":"cancelled","started_at":"2026-12-23T08:06:08Z","id":11},
         {"name":"mac / mac-feed","conclusion":"skipped","started_at":"2026-12-23T08:21:11Z","id":22}]}
J
printf '[{"message":"The job was not acquired by Runner of type hosted even after multiple attempts"}]\n' > "$SC/ann-notacquired.json"
run_case "an absent mac is excused only by its own never-acquired annotation" 0 "NOT CARRIED" --mac-not-acquired 51287929153

# 7. The leg RAN and failed. No runner limit excuses a defect in the build - and the note being present too does
#    not launder it, which is the whole point of keying on the conclusion first.
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\napi repos/aethongroup/aethon-desktop/actions/runs/51287929153/jobs\t0\tjobs-failed.json\trepeat\napi repos/aethongroup/aethon-desktop/check-runs/11/annotations\t0\tann-notacquired.json\trepeat\n' > "$SC/responses"
printf '{"jobs":[{"name":"mac / mac","conclusion":"failure","started_at":"2026-12-23T08:06:08Z","id":11}]}\n' > "$SC/jobs-failed.json"
run_case "a mac leg that ran and failed refuses even with the runner note" 1 "RAN and did not succeed" --mac-not-acquired 51287929153

# 8. The record itself cannot be read. Then whether mac was ever given a runner is not measured, and an
#    unmeasured fact is not a licence.
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\napi repos/aethongroup/aethon-desktop/actions/runs\t1\t-\trepeat\n' > "$SC/responses"
run_case "an unreadable leg record refuses instead of excusing" 1 "could not be read, so whether mac" --mac-not-acquired 51287929153

# 9. The record was read, and it carries no mac job at all: the cut was never dispatched for mac. That is a
#    hole the caller dug, not a runner the account refused, and it is refused in those words rather than as a
#    record that could not be read.
printf '{"jobs":[{"name":"win / win","conclusion":"success","started_at":"2026-12-23T08:06:08Z","id":31},{"name":"linux / linux","conclusion":"success","started_at":"2026-12-23T08:07:08Z","id":32}]}\n' > "$SC/jobs-nomacatall.json"
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\napi repos/aethongroup/aethon-desktop/actions/runs/51287929153/jobs\t0\tjobs-nomacatall.json\trepeat\n' > "$SC/responses"
run_case "a cut never dispatched for mac is refused as never dispatched, not excused" 1 "was not dispatched for mac" --mac-not-acquired 51287929153

# 10. The excused mac must not open the door for anything else. Same never-acquired record, windows absent.
printf 'release view\t0\tnomac.json\trepeat\nrelease download\t0\t-\tdownload,repeat\napi repos/aethongroup/aethon-desktop/actions/runs/51287929153/jobs\t0\tjobs.json\trepeat\napi repos/aethongroup/aethon-desktop/check-runs/11/annotations\t0\tann-notacquired.json\trepeat\n' > "$SC/responses"
cp "$SC/expect.json" "$SC/expect.json.tmp"
printf '[{"container":"windows","asset":"LUCID.Setup.9.9.9.exe","identity":"build-identity-win.json","identity_container":"win","product":"LUCID"},{"container":"linux","asset":"LUCID-9.9.9.AppImage","identity":"build-identity-linux.json","identity_container":"linux","product":"LUCID"},{"container":"mac","asset":"LUCID-9.9.9-arm64.dmg","identity":"build-identity-mac.json","identity_container":"mac","product":"LUCID"}]\n' > "$SC/expect.json"
printf '{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","assets":[{"name":"LUCID-9.9.9.AppImage"},{"name":"build-identity-linux.json"}]}\n' > "$SC/nomac.json"
run_case "an excused mac does not excuse a missing windows" 1 "windows: NO ARTIFACT" --mac-not-acquired 51287929153
mv "$SC/expect.json.tmp" "$SC/expect.json"

# 11. The artifact is there but its identity file is not: no identity, no publish.
printf 'release view\t0\tnoident.json\trepeat\nrelease download\t0\t-\tdownload,repeat\n' > "$SC/responses"
cat > "$SC/noident.json" <<'J'
{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","assets":[
{"name":"LUCID.Setup.9.9.9.exe"},{"name":"build-identity-win.json"},
{"name":"LUCID-9.9.9.AppImage"},
{"name":"LUCID-9.9.9-arm64.dmg"},{"name":"build-identity-mac.json"}]}
J
run_case "an artifact with no identity file refuses" 1 "linux: NO IDENTITY"

# 12. An identity naming a different version than the release publishes under.
printf 'release view\t0\tfull.json\trepeat\nrelease download\t0\t-\tdownload,repeat\n' > "$SC/responses"
ident 9.9.8 win v1234567 > "$SC/build-identity-win.json"
run_case "an identity naming another version refuses" 1 "windows: WRONG VERSION"
ident "$V" win v1234567 > "$SC/build-identity-win.json"

# 13. An identity naming another container: the file sits under a leg it does not describe.
ident "$V" linux v1234567 > "$SC/build-identity-win.json"
run_case "an identity naming another container refuses" 1 "windows: WRONG CONTAINER"
ident "$V" win v1234567 > "$SC/build-identity-win.json"

# 14. Two legs from different builds. One release, one build, one source commit.
ident "$V" linux v9999999 > "$SC/build-identity-linux.json"
run_case "a leg from a different build refuses" 1 "linux: DIFFERENT BUILD"
ident "$V" linux v1234567 > "$SC/build-identity-linux.json"

# 15. Every container holds and the gate stops before the flip without --apply. This is the only green case,
#     and it is here so a green run is a measured thing rather than the absence of a refusal.
run_case "every container holding is a pass that publishes nothing without --apply" 0 "every check passed, nothing published"

# 16. A caller that hands the gate an argument it does not take is a usage error, not a verdict.
run_case "an unknown argument is a usage error, not a verdict" 64 "unknown argument" --bogus

# 17. A family that ships every platform together cannot be published on a subset of assertions.
cp "$SC/expect-nomac.json" "$SC/expect.json"
run_case "asserting a subset of a together-family refuses" 1 "ships every platform together"
cp "$SC/expect.bak" "$SC/expect.json"

# 18. THE SEAM THAT COST A RUN. The gate now asks annotate-platforms.sh to write the platform set, because the
#     block publish-platforms.sh reads is <!-- platform-set:start --> ... <!-- platform-set:end --> and the prose
#     this gate used to write was not it: run 51287929153 wrote its sentence, promote-release asked
#     publish-platforms.sh, and that answered "its body carries no platform set at all" about a body that had
#     one. So the writer is run here, its output captured, and the reader's own regex applied to it. A block the
#     reader cannot read is the same defect however true its sentence is.
# ITS OWN SCENARIO DIRECTORY, because this case writes and then reads back: a body.out or a half-consumed responses
# file left by an earlier case would answer the read-back with the wrong release, and the case would fail for the
# fixture's state rather than for the seam. Measured 2027-01-02: on the shared directory the read-back disagreed while
# the same call in a clean directory wrote its block and read it back correctly.
SEAM="$TMP/seam"; rm -rf "$SEAM"; mkdir -p "$SEAM"
# BUILT HERE RATHER THAN COPIED FROM $SC. A release object an earlier case has touched is not this case's release,
# and the seam is about the writer and its reader, not about the fleet of fixtures above.
cat > "$SEAM/nomac.json" <<'J'
{"isDraft":true,"tagName":"lucid-desktop-v9.9.9","body":"CORTEX 9.9.9\n","assets":[
{"name":"LUCID.Setup.9.9.9.exe"},{"name":"LUCID.Setup.9.9.9.exe.sha256"},{"name":"build-identity-win.json"},
{"name":"LUCID-9.9.9.AppImage"},{"name":"LUCID_9.9.9_amd64.deb"},{"name":"build-identity-linux.json"},
{"name":"LUCID-windows-unblock-9.9.9.txt"},{"name":"LUCID-windows-unblock-9.9.9.cmd"},
{"name":"LUCID-linux-unblock-9.9.9.txt"},{"name":"LUCID-linux-unblock-9.9.9.sh"}]}
J
printf 'release view\t0\tnomac.json\trepeat\nrelease edit\t0\t-\trepeat\n' > "$SEAM/responses"
if PATH="$TMP/bin:$PATH" GH_STUB_DIR="$SEAM" GITHUB_REPOSITORY="aethongroup/aethon-desktop" \
   bash "$HERE/../release/annotate-platforms.sh" "$TAG" >/dev/null 2>&1 && [ -s "$SEAM/body.out" ]; then
  cases=$((cases + 1))
  seen=$(python3 - "$SEAM/body.out" <<'PY'
import re, sys
body = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r"<!-- platform-set:start -->(.*?)<!-- platform-set:end -->", body, re.S)
print("NOBLOCK" if not m else " ".join(sorted(re.findall(r"^- \*\*([a-z]+): MISSING\*\*", m.group(1), re.M))))
PY
)
  # The fixture's assets are LUCID-shaped, so the reader also calls windows and linux missing - that is the
  # fixture's business, not the seam's. What the seam has to prove is that the reader FINDS a block at all and
  # that mac is in it, which is the fact promote-release.sh acts on.
  case " $seen " in
  *" mac "*)
    say "  ok   the block the gate writes is the block the publisher reads, and it names mac missing"
    ;;
  *)
    say "  FAIL the block the gate writes is not what the publisher reads: its own reader says '$seen'"
    sed 's/^/      /' "$SEAM/body.out"
    fails=$((fails + 1))
    ;;
  esac
else
  say "  FAIL the platform block could not be written at all, so the seam is unproved"
  fails=$((fails + 1)); cases=$((cases + 1))
fi

# 19. And the gate has to be the one calling that writer. This is a shape check, not a behaviour check, and it is
#     here because the behaviour is only reachable with --apply, which this file does not exercise: the case above
#     proves annotate's block is readable, and this one proves the gate asks annotate rather than the prose writer
#     whose line nothing reads. A revert to the prose would put run 51287929153's refusal back with every
#     behavioural case still green.
cases=$((cases + 1))
if grep -q 'annotate-platforms.sh' "$GATE" && ! grep -q 'publish-gate-body.py" ' "$GATE"; then
  say "  ok   the gate writes the platform set through the script the publisher reads"
else
  say "  FAIL the gate does not call annotate-platforms.sh, or still calls the prose writer nothing reads"
  fails=$((fails + 1))
fi

if [ "$fails" -ne 0 ]; then
  say "SELF-TEST FAILED: $fails of $cases case(s)"
  exit 1
fi
say "self-test: $cases cases, every verdict this gate can reach, each one reached"
exit 0
