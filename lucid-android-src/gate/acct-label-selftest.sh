#!/usr/bin/env bash
# Does the account-control reader fire on a control that exists only as pixels, and stay quiet on one
# that carries a name?
#
# Six fixtures, no emulator. This is the half of the guard that can be checked in a second, and it is
# the half that was missing on 15 December: the sign-in gate searched text=" only, so its "NOT FOUND IN
# THE ACCESSIBILITY TREE" was a statement about its own search and not about the app. A reader that is
# only ever run against the app is a reader nobody has tested; the two answers that matter are the one
# where it finds the control and the one where it does not, and both have to be seen.
#
#   labelled-en.xml        content-desc="Sign in"        -> found, SRC=content-desc
#   labelled-ar.xml        content-desc="تسجيل الدخول"   -> found, SRC=content-desc
#   labelled-text.xml      text="Sign in"                -> found, SRC=text
#   pixel-only.xml         clickable, no text, no desc   -> NOT FOUND (1), and this is the FAIL the gate
#                                                           now reports instead of tapping a guess
#   signin-with-google.xml "Sign in with Google"         -> NOT FOUND (1): a whole-name match, so the
#                                                           sheet's other button cannot be mistaken for it
#   unreadable.xml         empty                         -> COULD NOT MEASURE (3), not a fault in the app
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
FIX="$HERE/fixtures/acct-label"
. "$HERE/acct-label.sh"
FAILS=0
say() { printf '%s\n' "$*"; }
ok() { say "PASS: $*"; }
no() { say "FAIL: $*"; FAILS=$((FAILS+1)); }

# expect NAME FIXTURE WANT_RC [WANT_LABEL] [WANT_SRC]
expect() {
  local name=$1 file=$2 want=$3 wlabel=${4-} wsrc=${5-}
  local out rc
  out=$(acct_label_find "$(cat "$FIX/$file")"); rc=$?
  if [ "$rc" != "$want" ]; then
    no "$name: $file answered $rc, expected $want (out: ${out:-<none>})"
    return
  fi
  if [ -n "$wlabel" ]; then
    case "$out" in
      *"LABEL=$wlabel"*) ;;
      *) no "$name: found, but the label is not \"$wlabel\" (out: $out)"; return ;;
    esac
  fi
  if [ -n "$wsrc" ]; then
    case "$out" in
      *"SRC=$wsrc"*) ;;
      *) no "$name: found, but not from $wsrc (out: $out)"; return ;;
    esac
  fi
  # The bounds are parsed by the caller, so their shape is part of the contract. Asserted on every
  # fixture that is expected to be found, because a bare number is what made the gate exit 3 on a
  # control it had just found.
  if [ "$want" = 0 ]; then
    case "$out" in
      *'BOUNDS="'*) ;;
      *) no "$name: found, but the bounds are not quoted, so a caller cannot parse them (out: $out)"; return ;;
    esac
  fi
  ok "$name: $file -> exit $rc ${out:+($out)}"
}

# The tree this reader is actually pointed at, captured from 1.10.61 on the emulator (run 49597129951).
# It is here because a synthetic fixture cannot show the shape a WebView really publishes.
expect "the real tree from 1.10.61"    real-1.10.61.xml       0 "Sign in"          text
case "$(acct_label_find "$(cat "$FIX/real-1.10.61.xml")")" in
  *'BOUNDS="779 189 931 283"'*) ok "the real tree's bounds are read exactly as the device printed them" ;;
  *) no "the real tree's bounds are not the ones in the dump ($(acct_label_find "$(cat "$FIX/real-1.10.61.xml")"))" ;;
esac

# The arithmetic the gate uses on that line, tested on the same real capture: a control at
# [779,189][931,283] is tapped at 855,236 and is 152x94.
POINT=$(acct_label_point "$(acct_label_find "$(cat "$FIX/real-1.10.61.xml")")")
if [ "$POINT" = "855 236 152 94" ]; then ok "the tap point and the span are read from the real tree ($POINT)"
else no "the tap point is '$POINT', expected '855 236 152 94'"; fi
if ! acct_label_point 'LABEL=x SRC=text BOUNDS=""' >/dev/null; then ok "a line with no bounds is refused (3), so the gate cannot tap at 0,0"
else no "a line with no bounds was accepted"; fi

# The two answers the gate depends on.
expect "a labelled control, English"  labelled-en.xml        0 "Sign in"          content-desc
expect "a labelled control, Arabic"   labelled-ar.xml        0 "تسجيل الدخول"     content-desc
expect "a control that draws its label as text" labelled-text.xml 0 "Sign in"     text

# The two the gate must refuse to call a pass.
expect "a control that exists only as pixels" pixel-only.xml  1
expect "a different button whose label contains the words" signin-with-google.xml 1

# And the one that is neither: the instrument could not see a tree at all.
expect "no tree at all"               unreadable.xml         3

# The reader has to be able to list what it looked at, or a reader that finds nothing is unreadable too.
LISTED=$(acct_label_list "$(cat "$FIX/labelled-en.xml")")
case "$LISTED" in
  *'content-desc="Sign in"'*) ok "the dump it read is listed back, so a miss can be checked by a person" ;;
  *) no "acct_label_list did not print the labelled node it was given (got: ${LISTED:-<none>})" ;;
esac
NODES=$(acct_label_nodes "$(cat "$FIX/labelled-en.xml")")
if [ "$NODES" = 5 ]; then ok "the node count is read out of the dump ($NODES)"
else no "the node count is $NODES, expected 5"; fi
if [ "$(acct_label_nodes "$(cat "$FIX/unreadable.xml")")" = 0 ]; then ok "an empty dump counts zero nodes, which is what makes the gate exit 3"
else no "an empty dump did not count zero nodes"; fi

say "RESULT: $([ "$FAILS" = 0 ] && echo PASS || echo FAIL) ($FAILS failure(s))"
[ "$FAILS" = 0 ] || exit 1
