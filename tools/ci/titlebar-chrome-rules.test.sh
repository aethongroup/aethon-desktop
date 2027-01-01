#!/usr/bin/env bash
# THE WINDOW DOTS ARE DRAWN ONLY WHERE THE HOST DRAWS NONE, AND BOTH HALVES OF THAT SENTENCE ARE CHECKED.
#
# The rule came from a measurement, not a preference: the packaged 5.162.45 AppImage was driven over CDP on
# 2027-01-01 (run 53124231683) and the window chrome answered {"os":"linux","hasWcs":true,"dots":3,"shown":3,
# "wcsDisplay":"flex"} - the host draws its own caption buttons and the app was painting three more into the
# same window. A rule that only ever HIDES dots would pass a one-sided check by never drawing them anywhere,
# and that is a window nobody can close on the platform the check never looks at. So this asserts both:
#   * every os where the host draws caption buttons hides the app's group and reserves the corner, and
#   * the group exists in the markup with three buttons, and no rule hides it for the platform that has none.
# The live proof is cortex-linux-uitest.js on a real renderer, per platform; this is the check that the CSS
# decision itself has not been dropped or flipped while nobody was running a desktop leg.
set -uo pipefail
FILE="${1:-cortex/desk-src/titlebar.html}"
bad=0; n=0
say() { echo "$*"; }
check() { # $1 = description, $2 = pattern (extended), $3 = yes|no
  n=$((n+1))
  if grep -Eq "$2" "$FILE"; then got=yes; else got=no; fi
  if [ "$got" = "$3" ]; then
    say "ok   $1"
  else
    say "FAIL $1: expected $3, the file says $got ($2)"
    bad=$((bad+1))
  fi
}
[ -f "$FILE" ] || { say "COULD-NOT-RUN: $FILE is not here, so nothing about the window dots was measured"; exit 3; }

# 1. The host draws caption buttons on these two, so the app draws none of its own.
check 'linux hides the app dot group, because the host draws the caption buttons' \
      'html\[data-os="linux"\] \.wcs\{display:none\}' yes
check 'win32 hides the app dot group, because the host draws the caption buttons' \
      'html\[data-os="win32"\] \.wcs\{display:none\}' yes
check 'linux reserves the corner the system buttons draw into' \
      'html\[data-os="linux"\] #bar\{padding-inline-end:150px\}' yes
check 'win32 reserves the corner the system buttons draw into' \
      'html\[data-os="win32"\] #bar\{padding-inline-end:1[0-9][0-9]px\}' yes

# 2. The platform that has no host chrome keeps its own dots: no rule hides them there, and the group is in
#    the markup with the three buttons the drawn case needs. Without this half, hiding everywhere would pass.
check 'darwin does not hide the app dot group' 'html\[data-os="darwin"\] \.wcs\{display:none\}' no
# The markup writes its attributes unquoted (<span class=wcs><button id=x>), so both spellings count.
check 'the dot group is in the markup' 'class="?wcs"?' yes
for id in x m z; do
  check "the markup carries the $id dot" "id=\"?$id\"?" yes
done

if [ "$bad" = 0 ]; then say "PASS: $n rule(s) - the dots are hidden exactly where the host draws controls, and drawn where it does not"; exit 0; fi
say "FAILED: $bad of $n rule(s) did not hold"
exit 1
