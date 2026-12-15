#!/usr/bin/env bash
# The one place a CORTEX desktop release becomes public.
#
# Why this is a script and not a step in the mac workflow: a gate that lives in one platform's job
# makes that platform's runner a requirement for every other platform. On 2026-12-10 two macOS
# dispatches died for want of a runner while the Windows and Linux builds were fine, and 5.87.1
# could not publish at all. So the gate runs where a runner is always available, and the mac workflow
# calls the same script so there is one implementation and not two.
#
# Usage: publish-gate.sh <tag> <version> [allow_missing]
#
# Exit codes, because a gate that refuses and exits 0 tells every caller it is fine. Until today the
# check printed NOT PUBLISHING and exited 0 on every release: its patterns named files nothing in this
# repo has ever produced, so it could never pass, and it said so in words that read like patience.
# 5.87.0 went public by hand because of it.
#   0  every required platform is on the tag, and the release is published
#   3  WAITING: the patterns are sound and a leg has not published to this tag yet
#   1  FAIL: this gate cannot pass, or publishing would put a lie on the page
set -euo pipefail

# --self-test: the gate's own verdicts, reached against a stub gh. Nothing is read from a repository and
# nothing is written, so it runs anywhere, including on a machine with no token. Every refusal below is
# proved here rather than by the next release that trips over it.
if [ "${1:-}" = "--self-test" ]; then
  exec bash "$(cd "$(dirname "$0")" && pwd)/../ci/publish-gate-selftest.sh"
fi

TAG="${1:-}"; VERSION="${2:-}"; ALLOW="${3:-}"
# VERIFY_ONLY=true: run every check and write nothing. For proving the gate against a release that is already
# public: it reports what the note check wanted instead of writing it.
VERIFY="${VERIFY_ONLY:-false}"
case "$VERIFY" in true|false) ;; *) echo "::error::FAIL: VERIFY_ONLY is '$VERIFY', not true or false"; exit 1;; esac
test -n "$TAG" -a -n "$VERSION" || { echo "::error::FAIL: usage: publish-gate.sh <tag> <version> [allow_missing]"; exit 1; }
REPO="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
# No default endpoint. A helper that falls back to production measures production when the caller meant a
# fixture, and a missing value is a caller's mistake, not a licence to read the live feed.
FEED_BASE="${FEED_BASE:?FAIL: FEED_BASE is not set. The caller names the feed this gate reads; there is no default, so nothing is checked against production by accident.}"
# The verification status, not the reason. "We have no Mac" is about us; a person deciding whether to
# download needs to know the build is unsigned and has not been run on Apple hardware.
MAC_UNRUN_NOTE="${MAC_UNRUN_NOTE:-The macOS build is unsigned and has not been verified on Apple hardware.}"
# Resolved before the cd below, because it is a path to this script's own tree.
HERE=$(cd "$(dirname "$0")" && pwd)
# Scratch files live in a temp dir: a gate should not leave its working files in the tree it judges.
WORK=$(mktemp -d)
cd "$WORK"

case "$ALLOW" in
  ''|mac) ;;
  *) echo "::error::FAIL: allow_missing is '$ALLOW'; the only platform this release note can describe as missing is mac, so nothing else may be declared missing"; exit 1 ;;
esac

# Read, then decide. A failed read is about the token or the network, not about the release: it is not "no
# such release" and not "not a draft".
gh release view "$TAG" --repo "$REPO" --json assets,isDraft,tagName > rel.json 2> rel.err \
  || { echo "::error::FAIL: could not read $TAG: $(cat rel.err). That is a failed read, not proof that the release is absent."; exit 1; }
ISDRAFT=$(jq -r '.isDraft' rel.json)
case "$ISDRAFT" in true|false) ;; *) echo "::error::FAIL: reading isDraft of $TAG returned '$ISDRAFT', not true or false"; exit 1;; esac
echo "draft-status read: $TAG isDraft=$ISDRAFT"
# The tag this release carries, read with the rest. A draft whose tag_name is a placeholder is a release
# associated with no ref, and publishing it produces a public release whose every asset URL answers 404:
# Al-Hayat desktop 2.6.20 on 2026-12-14, where the mac leg never got a runner, finalize refused, the tag ref
# existed and tag_name stayed "untagged-e4cf8f8bc68bcfc182c5". The asset count was complete the whole time, so
# every check below passed on a release that could not serve a file.
TAGNAME=$(jq -r '.tagName // ""' rel.json)
echo "tag name read: $TAG release carries tag_name='${TAGNAME:-<none>}'"
case "$TAGNAME" in
  '') echo "::error::FAIL: the tag name of $TAG could not be read, so whether this release is associated with its tag is unknown. Nothing is published."; exit 1 ;;
  untagged-*)
    echo "::error::FAIL: $TAG is a draft whose tag_name is the placeholder '$TAGNAME', so publishing it would give a public release whose assets answer 404 - the release is associated with no ref. Create or finalize the tag $TAG first, then run this gate again. Nothing is published."
    exit 1 ;;
esac
[ "$TAGNAME" = "$TAG" ] || {
  echo "::error::FAIL: this release's tag_name is '$TAGNAME' and the tag it is meant to carry is '$TAG', so a download link built from the tag would point at a different release. Patch the release's tag_name to $TAG and run this gate again. Nothing is published."
  exit 1
}
jq -r '.assets[].name' rel.json > assets.txt
echo "endpoint: feed $FEED_BASE | verify_only=$VERIFY"
echo "on $TAG:"; cat assets.txt

# The names this repo actually writes: CORTEX-Setup-<v>-<n>.exe and its .sha256,
# CORTEX-Linux-<v>-<arch>.AppImage / .deb and their .sha256, CORTEX-macOS-<arch>.dmg and
# CORTEX-<v>-mac.sha256.
winpats=( '\.exe$' '\.exe\.sha256$' )
linuxpats=( '\.AppImage$' '\.AppImage\.sha256$' '\.deb$' '\.deb\.sha256$' )
macpats=( '\.dmg$' '-mac\.sha256$' )
# Windows is not on the version tag: its workflow publishes one tag per build, cortex-desktop-v<version>-r<N>,
# and that tag is the source of truth for the Windows binary. It is verified on its own below, never copied
# onto this tag, because a copy could name a different commit than the build it came from.
if [ "$ALLOW" = "mac" ]; then
  required=( "${linuxpats[@]}" )
else
  required=( "${linuxpats[@]}" "${macpats[@]}" )
fi

# Before asking whether an asset is there, ask whether the question can ever be answered yes. A
# pattern is sound when it names a file this product has actually published; checked across the last
# ten published releases rather than one, because a single old release can predate a naming change
# (5.85.0 carries "deb.sha256", 5.87.0 carries "...deb.sha256").
: > sample.txt
nsample=0
while read -r t; do
  [ -n "$t" ] || continue
  [ "$t" = "$TAG" ] && continue
  if gh release view "$t" --repo "$REPO" --json assets --jq '.assets[].name' >> sample.txt 2>/dev/null; then
    nsample=$((nsample+1))
  fi
  [ "$nsample" -ge 10 ] && break
done < <(gh release list --repo "$REPO" --limit 400 --json tagName,isDraft \
           --jq '[.[]|select(.isDraft==false)|.tagName|select(startswith("cortex-desktop-v"))]|.[0:12][]' || true)
if [ "$nsample" -gt 0 ]; then
  echo "checked $nsample published releases for the names this product writes"
  for pat in "${required[@]}" "${winpats[@]}"; do
    if ! grep -qE -- "$pat" sample.txt; then
      echo "--- names those releases carry:"; sort -u sample.txt
      echo "::error::FAIL: no release this product has published carries a name matching '$pat'. This gate can never pass: it would leave every release a draft however many legs publish. Nothing is published on a gate that cannot pass."
      exit 1
    fi
  done
else
  echo "there is no published cortex-desktop-v release to check the patterns against, so a missing asset below is treated as a leg that is owed rather than as a broken gate"
fi

# A note that says macOS did not publish while the release carries a dmg is a note that lies.
if [ "$ALLOW" = "mac" ]; then
  for pat in "${macpats[@]}"; do
    if grep -qE -- "$pat" assets.txt; then
      echo "::error::FAIL: allow_missing says macOS did not publish, but $TAG carries an asset matching $pat - the note would say macOS is missing while it is there"
      exit 1
    fi
  done
fi

# --- Windows: the exact per-build tag, its source commit, and its asset against its sidecar.
# Only the newest -r tag for this version is accepted. An older build of the same version is a different
# binary and is not what this release is finishing.
vre=$(printf '%s' "$VERSION" | sed 's/\./\\./g')
WTAGS=$(gh release list --repo "$REPO" --limit 400 --json tagName,isDraft \
  --jq '.[]|select(.isDraft==false)|.tagName' | grep -E "^cortex-desktop-v${vre}-r[0-9]+\$" || true)
WTAG=""
if [ -n "$WTAGS" ]; then
  WTAG=$(printf '%s\n' "$WTAGS" | sed -E 's/.*-r([0-9]+)$/\1 &/' | sort -n | tail -1 | cut -d' ' -f2)
  [ "$(printf '%s\n' "$WTAGS" | wc -l | tr -d ' ')" -gt 1 ] && echo "older Windows builds of $VERSION exist and are not accepted: $(printf '%s\n' "$WTAGS" | grep -vxF "$WTAG" | tr '\n' ' ')"
fi
winfail=""
if [ -z "$WTAG" ]; then
  winfail=waiting
  echo "WAITING: no published Windows release cortex-desktop-v$VERSION-r<N> yet"
else
  WN="${WTAG##*-r}"
  gh release view "$WTAG" --repo "$REPO" --json assets,body,isDraft --jq '.assets[].name' > wassets.txt
  exe="CORTEX-Setup-$VERSION-$WN.exe"
  grep -qxF "$exe" wassets.txt && grep -qxF "$exe.sha256" wassets.txt || {
    echo "::error::FAIL: $WTAG does not carry exactly $exe and $exe.sha256 (it carries: $(tr '\n' ' ' < wassets.txt))"; exit 1; }
  mkdir -p wdl
  WERR=$(mktemp)
  gh release download "$WTAG" --repo "$REPO" --pattern "$exe" --pattern "$exe.sha256" -D wdl --clobber
  want=$(awk '{print $1}' "wdl/$exe.sha256" | head -1)
  got=$(sha256sum "wdl/$exe" | awk '{print $1}')
  [ -n "$want" ] && [ "$want" = "$got" ] || { echo "::error::FAIL: $exe hashes to $got and its sidecar says ${want:-nothing}"; exit 1; }
  # Source commit: the commit the tag points at must carry this version and the same web build the
  # release says it packaged. Read from the tag's own commit, not from main.
  WC=$(gh api "repos/$REPO/git/ref/tags/$WTAG" --jq .object.sha) || { echo "::error::FAIL: cannot read the commit $WTAG points at"; exit 1; }
  WTYPE=$(gh api "repos/$REPO/git/ref/tags/$WTAG" --jq .object.type)
  [ "$WTYPE" = "commit" ] || { echo "::error::FAIL: $WTAG points at a $WTYPE, not a commit"; exit 1; }
  # Read through the API, not from the local clone. actions/checkout fetches one commit, so
  # `git show <that commit>:cortex/desk-src/package.json` failed in CI and the gate reported a version
  # mismatch for a read it never performed - "carries CORTEX desktop <unreadable>, not 5.87.1" on
  # 2026-12-11, while the commit behind cortex-desktop-v5.87.1-r29 carried 5.87.1 and both dmgs were
  # already on the release. A failed read is not a wrong version, and the two exit differently.
  # The raw media type asks for the file itself: no base64 step, so no `base64 -d`/`-D` difference between
  # GNU and the BSD base64 on the macos-15-intel runner that runs this, and no decode failure to explain.
  # stderr is kept, because "no such path", "this token cannot see the repo", "rate limited" and "network
  # down" all look the same once it is thrown away, and the operator's next move differs for each.
  CVRAW=$(gh api "repos/$REPO/contents/cortex/desk-src/package.json?ref=$WC" -H "Accept: application/vnd.github.raw" 2>"$WERR") || CVRAW=""
  [ -n "$CVRAW" ] || { echo "::error::FAIL: could not read cortex/desk-src/package.json at $WC, the commit behind $WTAG: $(head -1 "$WERR" 2>/dev/null || true). That is a failed read, not proof the version is wrong."; exit 1; }
  CV=$(printf '%s' "$CVRAW" | jq -r .version 2>/dev/null) || CV=""
  [ -n "$CV" ] || { echo "::error::FAIL: $WC carries a cortex/desk-src/package.json with no readable version"; exit 1; }
  [ "$CV" = "$VERSION" ] || { echo "::error::FAIL: the commit $WC behind $WTAG carries CORTEX desktop $CV, not $VERSION"; exit 1; }
  # Same rule as the version above, for the same reason: the local clone has one commit and this file
  # lives at another. Unreadable is reported as unreadable, with gh's own first line, never as a disagreement.
  CBRAW=$(gh api "repos/$REPO/contents/cortex/site-src/public/version.json?ref=$WC" -H "Accept: application/vnd.github.raw" 2>"$WERR") || CBRAW=""
  [ -n "$CBRAW" ] || { echo "::error::FAIL: could not read cortex/site-src/public/version.json at $WC, the commit behind $WTAG: $(head -1 "$WERR" 2>/dev/null || true). That is a failed read, not proof the web build disagrees."; exit 1; }
  CB=$(printf '%s' "$CBRAW" | jq -r .build 2>/dev/null) || CB=""
  [ -n "$CB" ] || { echo "::error::FAIL: $WC carries a cortex/site-src/public/version.json with no readable build"; exit 1; }
  # `|| true`, because this script runs under set -e: a notes body that does not carry the sentence makes grep
  # exit 1, and the pipeline took the whole gate down with it - exit 1, nothing printed, and the check on the
  # next line that exists to say "these notes do not name the web build" was never reached. Found by the fixture
  # that finally reaches this line; the sentence is now reported by the check, not by a silent death.
  RB=$(gh release view "$WTAG" --repo "$REPO" --json body --jq .body | grep -oE 'packages live web build `[^`]+`' | head -1 | sed -E 's/.*`([^`]+)`.*/\1/' || true)
  [ -n "$RB" ] || { echo "::error::FAIL: $WTAG's notes do not say which web build the installer packages"; exit 1; }
  [ "$CB" = "$RB" ] || { echo "::error::FAIL: $WTAG packages web build $RB but its commit's site tree is $CB"; exit 1; }
  echo "Windows: $WTAG, commit $WC, $exe matches its sidecar ($got), version $CV, web build $RB"
  [ -z "${GITHUB_OUTPUT:-}" ] || echo "windows_tag=$WTAG" >> "$GITHUB_OUTPUT"
fi

missing=()
for pat in "${required[@]}"; do
  grep -qE -- "$pat" assets.txt || missing+=( "$pat" )
done
if [ "${#missing[@]}" -gt 0 ] || [ -n "$winfail" ]; then
  echo "WAITING: $TAG carries no asset matching: ${missing[*]:-<none>}${winfail:+; Windows is not published}"
  echo "Nothing is published and nothing is wrong with this gate: every pattern above names a file this product has published before, so a leg has simply not published to $TAG yet. Re-run this when it has."
  exit 3
fi
if [ "$ALLOW" != "mac" ]; then
  n=$(grep -cE -- '\.dmg$' assets.txt || true)
  [ "$n" -ge 2 ] || { echo "::error::FAIL: $n dmg(s) on $TAG; the mac build makes arm64 and x64, so one dmg is half a macOS release and the page would offer one architecture as if it were both"; exit 1; }
fi
echo "every required platform's assets are on $TAG"

# The missing-platform sentence is generated from the feed, so it names the version a macOS user
# actually gets instead. FEED_BASE is named here rather than defaulted in release-notes.sh: a default
# pointing at the live host makes a check measure production when it meant to measure a fixture. An
# unreadable feed fails closed - nothing is published on a guess.
extra=""
if [ "$ALLOW" = "mac" ]; then
  sent=$(FEED_BASE="$FEED_BASE" bash "$HERE/../../gate-common/release-notes.sh" missing cortex "$VERSION" mac "Windows and Linux") || {
    echo "::error::FAIL: the macOS sentence could not be generated from the feed, so no note can say what a macOS user gets instead - nothing is published"; exit 1; }
  echo "generated: $sent"
  # The shared sentence names the products it was written for. Hold it to this release: a note that
  # says Android is on the tag when it is not is a wrong sentence, not a missing one.
  case "$sent" in
    *[Aa]ndroid*)
      grep -qiE -- '\.apk$' assets.txt || {
        echo "::error::FAIL: the generated sentence names Android, and $TAG carries no Android asset. The sentence is shared with the other products and hard-codes their platform list; CORTEX desktop ships Windows and Linux. Nothing is published with a note that names a platform this release does not have."
        exit 1; } ;;
  esac
  extra="$sent"
fi
# Only when macOS is the platform that did not publish. On an ordinary release every platform is
# present and a sentence about an unverified macOS build would be noise about nothing.
if [ "$ALLOW" = "mac" ] && [ -n "$MAC_UNRUN_NOTE" ]; then
  extra="${extra:+$extra }${MAC_UNRUN_NOTE}"
fi
if [ -n "$extra" ]; then
  body=$(gh release view "$TAG" --repo "$REPO" --json body --jq .body)
  [ -n "$body" ] || { echo "::error::FAIL: $TAG carries no body to add the sentence to, and a note written here would be the only thing it says"; exit 1; }
  case "$body" in
    *"$extra"*) echo "note check: the note already carries the expected sentence" ;;
    *) if [ "$VERIFY" = true ]; then
         echo "note check: the note does NOT carry the sentence this gate would write. It wants: $extra"
         echo "verify_only: nothing written"; exit 4
       fi
       gh release edit "$TAG" --repo "$REPO" --notes "$body $extra"
       echo "note now reads:"; gh release view "$TAG" --repo "$REPO" --json body --jq .body ;;
  esac
fi
if [ "$VERIFY" = true ]; then
  [ "$ISDRAFT" = false ] || { echo "verify_only: $TAG is still a draft, and this run does not undraft it"; exit 4; }
  echo "verify_only: every check passed; $TAG is already public and nothing was written"; exit 0
fi
gh release edit "$TAG" --repo "$REPO" --draft=false
# Now that it is public, read one asset's own download URL back. A draft's download URL 404s by design, so this
# cannot be asked before the flip - what the checks above can prove is that the release is associated with its
# tag, which is what made 2.6.20's assets 404. This proves the other half: that the URL a person clicks answers.
# One asset, not all: the payload readback is where every asset is hashed.
FIRST=$(head -1 assets.txt)
if [ -n "$FIRST" ]; then
  DL="https://github.com/$REPO/releases/download/$TAG/$FIRST"
  # Three outcomes, not two. A definite refusal means the release is public and broken, so it is pulled back to
  # draft - a dead link visible to anyone holding it is worse than a release that is not published yet. A
  # non-answer is not a verdict on the release: a timeout or a 5xx says nothing about whether the file is there,
  # and hiding a public release on the strength of a blip is the same mistake as publishing on one. The
  # classification lives in assert-asset-url.sh so it can be proved without a release; this step decides only
  # what a definite failure means for the release's public state.
  set +e
  bash "$HERE/assert-asset-url.sh" "$DL" > /tmp/asset-readback.txt 2>&1
  AR=$?
  set -e
  cat /tmp/asset-readback.txt
  case "$AR" in
    0) ;;
    1)
      echo "::error::FAIL: $TAG is public and its asset $FIRST does not exist at $DL. The release was associated with its tag and still hands out a dead link, so it is being pulled back to draft."
      if gh release edit "$TAG" --repo "$REPO" --draft=true > /dev/null 2>&1; then
        echo "the release is a draft again: nothing a person can reach is broken. Fix the asset or the tag association and run this gate again."
      else
        echo "WARNING: pulling $TAG back to draft FAILED. It is public with a dead asset link and needs a person now."
      fi
      exit 1 ;;
    *)
      echo "::error::COULD-NOT-RUN: $TAG is public and whether its asset $FIRST is there was not measured, so its public state is unknown. The release was left exactly as it is - a non-answer is not a reason to hide a public release, and it is not a reason to call one broken either. Read $DL by hand."
      exit 3 ;;
  esac
fi
if [ "$ALLOW" = "mac" ]; then
  echo "$TAG is published with Windows and Linux; the macOS build did not publish and the note says what a Mac user gets instead"
else
  echo "$TAG carries every platform and is public"
fi
