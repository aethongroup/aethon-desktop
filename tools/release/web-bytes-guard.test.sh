#!/usr/bin/env bash
# THE GUARD THAT WAS A DEADLOCK, BOTH HALVES.
#
# Measured 2027-01-02, CORTEX's repair: the site served a foreign tree and could not say which version it was -
# "version <none> build 20270101183819" - and web-bytes-guard.sh answered COULD-NOT-RUN for anything unreadable,
# so the deploy that would have replaced the wrong tree was refused for as long as the wrong tree was served.
#
# The rule now splits by side, and this fixture holds both halves plus the post-read:
#   (a) an unreadable HOST does not refuse: the deploy proceeds and the run log says which value was unreadable
#       and what the host answered instead;
#   (b) an unreadable TREE still refuses (exit 3) - our own bytes are the half we can always measure;
#   (c) the POST-read is where the verdict is earned: a host that cannot answer as data fails it, so a run may
#       proceed on an unreadable before-state and may never report success on an unreadable after-state.
#
# Exit 0 when all three hold, 1 when one does not, 3 when the fixture could not be built.

set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
GUARD="$ROOT/tools/release/web-bytes-guard.sh"
API="$ROOT/tools/release/assert-pages-api.sh"
for f in "$GUARD" "$API"; do [ -r "$f" ] || { echo "COULD-NOT-RUN: $f is not readable"; exit 3; }; done

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin" "$TMP/tree"
fails=0
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; fails=$((fails+1)); }

# THE HOST, AS A STUB CURL: one file per path, and anything else answers nothing. A stub rather than a server
# so the case cannot depend on a port, a clock or the network.
cat > "$TMP/bin/curl" <<'STUBCURL'
#!/usr/bin/env bash
url=""
for a in "$@"; do case "$a" in http*) url="$a" ;; esac; done
case "$url" in
  *"/build.json"*) printf '{"build":"20270101183819"}' ;;
  *"/version.json"*) printf '{}' ;;
  *"/api/health"*) printf 'this is the shell page, not data' ;;
  *"/sw.js"*) printf 'const BUILD="20270101183819";' ;;
  *) printf '' ;;
esac
STUBCURL
chmod +x "$TMP/bin/curl"
printf '{"version":"5.162.46"}\n' > "$TMP/tree/version.json"

run_guard() { PATH="$TMP/bin:$PATH" bash "$GUARD" cortex --site https://host.invalid \
  --tree "$TMP/tree" --tree-version "$TMP/tree/version.json" "$@" 2>&1; }

# (a) THE CORTEX SHAPE: a build, no version. Proceed, and say which value was unreadable.
out=$(run_guard --tree-build v1953ca08078d); rc=$?
if [ "$rc" = "0" ] && printf '%s' "$out" | grep -q "THE HOST'S OWN IDENTITY COULD NOT BE READ"; then
  ok "an unreadable host proceeds (exit 0) and names what it could not read"
else
  bad "an unreadable host did not proceed as the rule requires: exit $rc, said: $(printf '%s' "$out" | head -3 | tr '\n' ' ')"
fi
printf '%s' "$out" | grep -q "version '<none>'" \
  && ok "the sentence names the unreadable value and what the host answered" \
  || bad "the sentence did not name the value: $(printf '%s' "$out" | head -3 | tr '\n' ' ')"

# (b) THE OTHER HALF: the tree unreadable still refuses. No --tree-build, and a directory build-id.py cannot
# derive, so the guard has no id for our own bytes.
rm -f "$TMP/tree/version.json"
out=$(PATH="$TMP/bin:$PATH" bash "$GUARD" cortex --site https://host.invalid --tree "$TMP/tree" 2>&1); rc=$?
if [ "$rc" = "3" ]; then
  ok "an unreadable tree still refuses (exit 3)"
else
  bad "an unreadable tree did not refuse: exit $rc, said: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"
fi

# (c) THE POST-READ. The read after the publish is where the run earns its verdict, and it must be red when the
# host cannot be read at all - otherwise "proceed on unreadable" would be a hole rather than a moved proof.
# served-files.mjs is the step cortex-web-deploy.yml runs after the deploy, so this is the real reader and not a
# stand-in. host.invalid never answers, which is the unreadable case in its plainest form; bounded, because a
# fixture that can hang is a fixture nobody runs.
timeout 40 node "$ROOT/tools/release/served-files.mjs" --base https://host.invalid --root "$ROOT" \
  --prefix cortex/site-src/public --commit-from https://host.invalid/build.json > "$TMP/post.out" 2>&1; rc=$?
if [ "$rc" = "0" ]; then
  bad "the post-read passed on a host that answers nothing at all"
elif [ "$rc" = "124" ]; then
  bad "the post-read did not finish in 40s against a host that answers nothing, which is not a pass"
else
  ok "the post-read is red on a host that cannot be read (exit $rc)"
fi

[ "$fails" = "0" ] && { echo "web-bytes-guard: 4 case(s) pass, the before-read may proceed on an unreadable host and the after-read may not"; exit 0; }
echo "web-bytes-guard: $fails case(s) failed"; exit 1
