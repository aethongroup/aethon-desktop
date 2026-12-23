#!/usr/bin/env bash
# A REDLINE desktop cut needs Windows and Linux; macOS may be declared missing, in words.
#
# Run 51331866997 (2026-12-23, 12:41 UTC) finished with linux and win green, mac cancelled with "The job was
# not acquired by Runner of type hosted even after multiple attempts", and the release job skipped: one
# refused runner took the whole cut. The ORION-family cut had carried allow_missing for a week; this workflow
# never got it. This is the rule that keeps it, and it fails if any part of the shape is removed.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1
W=.github/workflows/redline-desktop-release.yml
fails=0
say() { if [ "$1" -eq 0 ]; then echo "pass: $2"; else echo "FAIL: $2"; fails=$((fails+1)); fi; }

# 1. The three inputs exist and default to empty.
for input in allow_missing others_phrase mac_unrun_note; do
  grep -qE "^      $input:" "$W"; say $? "input $input is declared"
done
grep -A4 -E "^      allow_missing:" "$W" | grep -q "default: ''"; say $? "allow_missing defaults to empty, so an ordinary cut is unchanged"

# 2. The mac leg is not scheduled when the cut is declared finished without it.
grep -q "if: inputs.allow_missing != 'mac'" "$W"; say $? "the mac job is skipped when allow_missing names mac"

# 3. The release job needs Windows and Linux and tolerates a mac that did not run - and still needs both.
grep -q "needs.win.result == 'success'" "$W"; say $? "the release requires a successful Windows leg"
grep -q "needs.linux.result == 'success'" "$W"; say $? "the release requires a successful Linux leg"
grep -q "needs.mac.result == 'success' || inputs.allow_missing == 'mac'" "$W"; say $? "the release accepts a mac that did not run, only when it was declared missing"
grep -q "always() &&" "$W"; say $? "the release runs on always(), so a skipped mac leg does not skip it by default"

# 4. Nothing but mac may be declared missing, and declaring it needs the sentence and the other platforms.
grep -q "the only platform this release note can describe as missing is mac" "$W"; say $? "a non-mac allow_missing is refused"
grep -q 'allow_missing=mac needs others_phrase' "$W"; say $? "allow_missing=mac without others_phrase is refused"
grep -q 'allow_missing=mac needs mac_unrun_note' "$W"; say $? "allow_missing=mac without the sentence is refused"

# 5. The artifact check asks for the dmgs only when they are expected.
grep -q 'if \[ "$ALLOW" = "mac" \]' "$W"; say $? "the mac artifact checks are conditional on allow_missing"
awk '/Every artifact the build produced is here/,/exit \$miss/' "$W" | grep -q "check '\*mac-arm64.dmg'"; say $? "the mac arm64 dmg is still demanded when macOS is expected"

# 6. The note names both sides.
grep -q 'This release carries \$OTHERS' "$W"; say $? "the note names what shipped"
grep -q 'macOS: \$MAC_NOTE' "$W"; say $? "the note names what did not"

# 7. A planted copy with the release condition weakened must be caught, so this is a check that can fail.
tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT
sed "s/|| inputs.allow_missing == 'mac'//" "$W" > "$tmp"
if grep -q "needs.mac.result == 'success' || inputs.allow_missing == 'mac'" "$tmp"; then
  echo "FAIL: the planted copy still carries the tolerant condition, so this test proves nothing"; fails=$((fails+1))
else
  echo "pass: a copy without the tolerant condition no longer matches it"
fi

if [ "$fails" -ne 0 ]; then echo "$fails case(s) failed"; exit 1; fi
echo "all redline allow_missing cases pass"
