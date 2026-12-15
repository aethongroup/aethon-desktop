#!/usr/bin/env bash
# Planted cases for resolve_app_bin in deb-sandbox-proof.sh.
#
# The rule: the command a package installs is the executable its own file list names, not the first word
# of its desktop entry. The case that made this necessary is a product whose name has a space in it -
# "Al-Hayat Room" - where the Exec line reads /opt/Al-Hayat Room/al-hayat-room and a first-word parse
# produces /opt/Al-Hayat, a directory.
set -uo pipefail
cd "$(dirname "$0")"
SRC=deb-sandbox-proof.sh
TMP=$(mktemp -d); FN="$TMP/fn.sh"; trap 'rm -rf "$TMP"' EXIT
sed -n '/^resolve_app_bin() {/,/^}/p' "$SRC" > "$FN" || true
[ -s "$FN" ] || { echo "FAIL: resolve_app_bin is not in $SRC"; exit 1; }
mkdir -p "$TMP/apps" "$TMP/bin"
cat > "$TMP/bin/dpkg" <<'EOF'
#!/usr/bin/env bash
# dpkg -L <pkg>  -> the planted file list; dpkg -S <path> -> the planted owner
case "$1" in
  -L) cat "$DPKG_LIST" 2>/dev/null ;;
  -S) printf '%s: %s\n' "${DPKG_PKG:-planted}" "$2" ;;
esac
EOF
chmod +x "$TMP/bin/dpkg"

# A real executable with a space in its path, so "is it executable" is a real question.
APP="$TMP/apps/Al-Hayat Room/al-hayat-room"; mkdir -p "$(dirname "$APP")"
printf '#!/bin/sh\nexit 0\n' > "$APP"; chmod +x "$APP"

desk() { printf '[Desktop Entry]\nName=%s\nExec=%s\n' "$1" "$2" > "$TMP/apps/x.desktop"; printf '%s' "$TMP/apps/x.desktop"; }

run() { PATH="$TMP/bin:$PATH" FN="$FN" bash -c '. "$FN"; resolve_app_bin "$1" "$2"' _ "$1" "$2"; }

fail=0
check() { if [ "$3" = "$2" ]; then echo "PASS: $1"; else echo "FAIL: $1 (wanted '$2', got '$3')"; fail=1; fi; }

D=$(desk "Al-Hayat Room" "\"$APP\" %U");       check "quoted Exec with a space in the path" "$APP" "$(run "$D" '')"
D=$(desk "Al-Hayat Room" "$APP %U");           check "unquoted Exec whose path has a space" "$APP" "$(run "$D" '')"
D=$(desk "Thing" "/usr/bin/does-not-exist %U")
printf '%s\n' "/opt/Thing/thing" "/opt/Thing/chrome-sandbox" > "$TMP/list"; echo "$APP" >> "$TMP/list"
DPKG_LIST="$TMP/list" ; export DPKG_LIST
check "an Exec that does not resolve falls back to the package's own file list" "$APP" "$(run "$D" planted)"
printf '%s\n' "/opt/Thing/chrome-sandbox" > "$TMP/list2"; DPKG_LIST="$TMP/list2" ; export DPKG_LIST
check "a package with no executable file resolves to nothing" "" "$(run "$D" planted)"
check "no desktop entry and no package resolves to nothing" "" "$(run '' '')"

[ "$fail" = "0" ] && echo "deb bin: 5 passed" || { echo "deb bin: FAILED"; exit 1; }
