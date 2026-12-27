#!/usr/bin/env bash
# A WebViewAssetLoader path that does not end in "/" crashes the app in onCreate. The rule that catches it
# is a property of the source text, and a rule nobody has seen fail is a sentence, so this fixture makes it
# fail on purpose - in all three of its endings, including the one that must refuse to judge.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
GUARD="$ROOT/tools/ci/webview-path-guard.py"
TMP=$(mktemp -d "${TMPDIR:-/tmp}/wvpath.XXXXXX")
trap 'rm -rf "$TMP"' EXIT
fail() { echo "FAIL: $*"; exit 1; }

command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3, so the guard could not be run at all"; exit 3; }
[ -f "$GUARD" ] || { echo "COULD-NOT-RUN: $GUARD is not in this tree"; exit 3; }

# 1. A clean tree is accepted, and the count says what was read.
mkdir -p "$TMP/clean/src/main/java/dev/aethongroup/prism"
cat > "$TMP/clean/src/main/java/dev/aethongroup/prism/MainActivity.java" <<'JAVA'
class MainActivity {
    void build() {
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this));
    }
}
JAVA
out=$(python3 "$GUARD" "$TMP/clean/src" 2>&1); rc=$?
[ "$rc" = 0 ] || fail "a clean tree was refused (exit $rc): $out"
case "$out" in
  *'1 handler(s) in 1 source file(s)'*) ;;
  *) fail "the clean run did not say what it read: $out" ;;
esac

# 2. The defect this rule exists for: the exact registration that shipped in 1.0.97-1.0.156.
mkdir -p "$TMP/bad/src/main/java/dev/aethongroup/prism"
cat > "$TMP/bad/src/main/java/dev/aethongroup/prism/MainActivity.java" <<'JAVA'
class MainActivity {
    void build() {
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .addPathHandler("/assets/sw.js", new WebViewAssetLoader.AssetsPathHandler(this));
    }
}
JAVA
out=$(python3 "$GUARD" "$TMP/bad/src" 2>&1); rc=$?
[ "$rc" = 1 ] || fail "the crash that shipped in 1.0.97 was not refused (exit $rc): $out"
case "$out" in
  *'"/assets/sw.js"'*) ;;
  *) fail "the refusal did not quote the path that would crash the app: $out" ;;
esac
case "$out" in
  *'MainActivity.java:5'*) ;;
  *) fail "the refusal did not name the line: $out" ;;
esac

# 3. A path the tool cannot read as a literal is NOT CHECKED, not a pass and not a failure.
mkdir -p "$TMP/const/src"
cat > "$TMP/const/src/Handler.kt" <<'KT'
class Handler {
    fun build(root: String) {
        builder.addPathHandler(root, AssetsPathHandler(context))
    }
}
KT
out=$(python3 "$GUARD" "$TMP/const/src" 2>&1); rc=$?
[ "$rc" = 0 ] || fail "a non-literal path was refused as if it were the defect (exit $rc): $out"
case "$out" in
  *'NOT CHECKED'*) ;;
  *) fail "a non-literal path was passed without saying it was not read: $out" ;;
esac

# 4. A tree with no source at all says so, and does not read as a pass.
mkdir -p "$TMP/empty/src"
out=$(python3 "$GUARD" "$TMP/empty/src" 2>&1); rc=$?
[ "$rc" = 3 ] || fail "an empty tree was not COULD-NOT-RUN (exit $rc): $out"
case "$out" in
  COULD-NOT-RUN*) ;;
  *) fail "an empty tree did not say COULD-NOT-RUN: $out" ;;
esac

echo "PASS: a clean tree is accepted, the 1.0.97 registration is refused by file and line, a non-literal path is NOT CHECKED, and an empty tree is COULD-NOT-RUN"
