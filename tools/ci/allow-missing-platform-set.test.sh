#!/usr/bin/env bash
# A DECLARED GAP NEEDS A PLATFORM SET, AND A SILENT ONE IS STILL REFUSED.
#
# On 2026-12-23 redline-desktop-v0.8.58 was cut with allow_missing=mac because the hosted macOS runner was
# never acquired, and the publish refused: "WAITING: redline-desktop-v0.8.58 is missing mac and its body
# carries no platform set at all. Nothing was published." Nothing on that path wrote the block the publisher
# reads, because until that day no leg of it could be absent.
#
# Two cases, both against the real tools with a stub gh, one for each side of the line - main's condition:
# if only the first is tested, the rule stops catching the silent gap it was written for.
#   (a) assets with windows and linux and no mac, allow_missing=mac, and the block annotate-platforms.sh
#       writes from those assets -> publish-platforms.sh accepts it and says it is publishing with the gap;
#   (b) the same assets and a body with no block -> publish-platforms.sh still refuses, naming the silence.
#
# Exit 0 when both hold, 1 when one does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ANN="$ROOT/tools/release/annotate-platforms.sh"
PUB="$ROOT/tools/release/publish-platforms.sh"
for f in "$ANN" "$PUB"; do [ -r "$f" ] || { echo "COULD-NOT-RUN: $f is not readable"; exit 3; }; done
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no jq here"; exit 3; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

TAG="redline-desktop-v0.8.58"
REPO="aethongroup/redline-downloads"

# THE STUB ANSWERS THE THREE QUESTIONS THE TOOLS ASK, and stores the body it is told to write.
mkdir -p "$TMP/bin" "$TMP/state"
cat > "$TMP/state/body.md" <<'BODY'
REDLINE 0.8.58

What changed: the Aurora Glass look.
BODY
cat > "$TMP/bin/gh" <<'GH'
#!/usr/bin/env bash
S="$STUB_STATE"
echo "$*" >> "$S/calls.log"
body() { cat "$S/body.md"; }
assets() { echo '[{"name":"REDLINE-Setup-0.8.58.exe","size":1000},{"name":"REDLINE-0.8.58.AppImage","size":2000},{"name":"REDLINE-0.8.58-amd64.deb","size":3000}]'; }
# gh applies --jq itself, so the stub does too: a stub that ignored it would answer the caller in a shape the
# caller never sees from the real tool, and the fixture would pass or fail for the wrong reason.
apply_jq() { # <json>
  local json="$1" expr="" prev=""
  for a in "$@"; do [ "$prev" = "--jq" ] && expr="$a"; prev="$a"; done
  # -c, because gh prints one compact object per line for --jq and a caller that json-parses the result is
  # reading exactly that shape.
  if [ -n "$expr" ]; then printf '%s' "$json" | jq -c "$expr"; else printf '%s\n' "$json"; fi
}
case "$1 $2" in
  "release view")
    case "$*" in
      *"--json databaseId"*) echo 42 ;;
      *"--json isDraft"*) echo false ;;
      *"--json assets,body"*) apply_jq "$(jq -n --argjson a "$(assets)" --arg b "$(body)" '{assets:$a,body:$b}')" "$@" ;;
      *) echo '{}' ;;
    esac ;;
  "release edit")
    prev=""; for a in "$@"; do [ "$prev" = "--notes-file" ] && cp "$a" "$S/body.md"; prev="$a"; done; echo edited ;;
  "api --paginate")
    apply_jq '[{"tag_name":"redline-desktop-v0.8.57","draft":false,"prerelease":false,"published_at":"2026-12-20T11:31:11Z"}]' "$@" ;;
  "api repos/"*"releases/42")
    jq -n --argjson a "$(assets)" --arg b "$(body)" '{id:42,draft:true,assets:$a,body:$b}' ;;
  "api "*)
    echo '[]' ;;
  "run list"*) echo "" ;;
  *) echo '{}' ;;
esac
GH
chmod +x "$TMP/bin/gh"
export STUB_STATE="$TMP/state" PATH="$TMP/bin:$PATH"

# (a) THE BLOCK IS WRITTEN FROM THE ASSETS, AND THE PUBLISHER ACCEPTS IT.
out=$(bash "$ANN" "$TAG" --repo "$REPO" 2>&1)
case "$(cat "$TMP/state/body.md")" in
  *'<!-- platform-set:start -->'*) ok "annotate-platforms writes a platform-set block onto the release";;
  *) bad "no platform-set block was written: $(printf '%s' "$out" | tail -3)";;
esac
case "$(cat "$TMP/state/body.md")" in
  *'mac'*MISSING*) ok "and the block names mac missing, read from the assets rather than the dispatch";;
  *) bad "the block does not name mac missing: $(grep -i mac "$TMP/state/body.md" | head -2)";;
esac
out=$(bash "$PUB" "$TAG" --repo "$REPO" --family redline-desktop --allow-missing mac 2>&1)
case "$out" in
  *"PUBLISHING WITH mac DECLARED MISSING"*) ok "publish-platforms accepts the declared gap the block names";;
  *"carries no platform set at all"*) bad "the publisher still says the body carries no platform set";;
  *) bad "the publisher did not reach its declared-gap branch: $(printf '%s' "$out" | tail -4)";;
esac

# (b) THE SILENT GAP IS STILL REFUSED.
cat > "$TMP/state/body.md" <<'BODY'
REDLINE 0.8.58

What changed: the Aurora Glass look.
BODY
out=$(bash "$PUB" "$TAG" --repo "$REPO" --family redline-desktop --allow-missing mac 2>&1)
rc=$?
case "$out" in
  *"carries no platform set at all"*) ok "a body with no platform set is still refused, naming the silence";;
  *) bad "a silent gap was not refused: $(printf '%s' "$out" | tail -4)";;
esac
[ "$rc" != "0" ] && ok "and the refusal is a non-zero exit ($rc)" || bad "the silent gap exited 0"

if [ "$fails" = "0" ]; then echo "fixture passed: 5 case(s), the real annotate and publish tools, a stub gh"; exit 0; fi
echo "FIXTURE FAILED: $fails case(s)"; exit 1
