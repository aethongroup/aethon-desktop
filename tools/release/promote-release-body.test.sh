#!/usr/bin/env bash
# promote-release-body.test.sh - the promote refuses to publish a body that names no commit, and asks for the
# reading when it does publish. Measured 2027-01-02: three PRISM web releases and two desktop cuts went public
# with bodies that named no commit, because the sentence lived in a step of the lane that BUILT the release.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
pass=0; fail=0
ok() { echo "  ok   - $1"; pass=$((pass+1)); }
no() { echo "  FAIL - $1"; fail=$((fail+1)); }

# The script under test, with every sibling it calls replaced by a stub in the same directory.
mkdir -p "$work/tools/release"
cp "$here/promote-release.sh" "$work/tools/release/"
printf 'process.exit(0)\n' > "$work/tools/release/assert-version-forward.mjs"
printf '#!/usr/bin/env bash\nexit 0\n' > "$work/tools/release/publish-platforms.sh"
printf '#!/usr/bin/env python3\nimport sys\nprint("{}" if "--json" in sys.argv else "device-gate table ok")\n' > "$work/tools/release/check-gate-table.py"
cat > "$work/tools/release/name-the-commit.sh" <<'STUB'
#!/usr/bin/env bash
echo "name-the-commit $*" >> "$WORK/namer"
[ "${NAMER_RC:-0}" = "0" ] && exit 0
echo "FAIL: the body would name no commit" >&2; exit 1
STUB
mkdir -p "$work/bin"
cat > "$work/bin/gh" <<'STUB'
#!/usr/bin/env bash
echo "gh $*" >> "$WORK/calls"
case "$*" in
  *"assets[] | select"*) : ;;
  *"releases?per_page=100"*".id"*) echo 77 ;;
  *"releases?per_page=100"*) printf '[{"id":77,"tag_name":"prism-web-vabc","draft":true,"body":"PRISM web build vabc","assets":[]}]\n' ;;
  *"-X PATCH"*) echo '{"id":77,"draft":false}' ;;
  *"releases/77"*"--jq .body"*) printf '%s' "${BODY_NOW:-PRISM web build vabc}" ;;
  *"releases/77"*) echo "false" ;;
  *"workflow run release-body-commit.yml"*) [ "${DISPATCH_RC:-0}" = "0" ] && exit 0 || exit 1 ;;
  *) echo '{}' ;;
esac
STUB
chmod +x "$work/tools/release/"*.sh "$work/tools/release/"*.mjs "$work/bin/gh"
export PATH="$work/bin:$PATH" WORK="$work"
run() { bash "$work/tools/release/promote-release.sh" prism-web-vabc --repo acme/repo; }

echo "1. a body that cannot be made to name its commit is not published"
: > "$work/calls"; : > "$work/namer"
out=$(NAMER_RC=1 run 2>&1); rc=$?
[ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'REFUSED' && ! grep -q -- '-X PATCH' "$work/calls" \
  && ok "exit 1, the refusal is named, and nothing was published" || no "rc=$rc calls=$(tr '\n' '|' < "$work/calls") out=$out"

echo "2. a body that does name its commit is published, and the reading is asked for"
: > "$work/calls"; : > "$work/namer"
out=$(run 2>&1); rc=$?
[ "$rc" = 0 ] && grep -q -- '-X PATCH' "$work/calls" && grep -q 'workflow run release-body-commit.yml' "$work/calls" \
  && ok "exit 0, published, and the reading was dispatched" || no "rc=$rc calls=$(tr '\n' '|' < "$work/calls") out=$out"

echo "3. the commit reaches the namer: --commit when the lane knows it, --from-identity otherwise"
: > "$work/namer"
run >/dev/null 2>&1
grep -q -- '--from-identity' "$work/namer" && ok "no --commit means the identity documents decide" || no "namer=$(cat "$work/namer")"
: > "$work/namer"
bash "$work/tools/release/promote-release.sh" prism-web-vabc --repo acme/repo --commit 959b29de5696d0348ff26dfb2f297bc35e5092e8 >/dev/null 2>&1
grep -q -- '--commit 959b29de5696d0348ff26dfb2f297bc35e5092e8' "$work/namer" && ok "--commit is passed through" || no "namer=$(cat "$work/namer")"

echo "4. a body that already names its commit is published without being rewritten"
: > "$work/calls"; : > "$work/namer"
out=$(BODY_NOW='Built from aethongroup/aethon-desktop at 959b29de5696d0348ff26dfb2f297bc35e5092e8, audited.' run 2>&1); rc=$?
[ "$rc" = 0 ] && [ ! -s "$work/namer" ] && grep -q -- '-X PATCH' "$work/calls" \
  && ok "exit 0, published, and the namer was not called" || no "rc=$rc namer=$(cat "$work/namer") out=$out"

echo "5. a refused reading dispatch does not fail the publish"
: > "$work/calls"
out=$(DISPATCH_RC=1 run 2>&1); rc=$?
[ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN' && grep -q -- '-X PATCH' "$work/calls" \
  && ok "exit 0, published, and the missing reading is named" || no "rc=$rc out=$out"

echo
echo "promote-release-body: $pass passed, $fail failed"
[ "$fail" = 0 ]
