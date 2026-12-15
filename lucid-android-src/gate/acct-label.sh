#!/usr/bin/env bash
# Is LUCID's account control in the accessibility tree, under a name a person can hear?
#
# One reader, because the sign-in gate asked this question with a search that could only see half the
# answer. On 15 December run 49593684123 grepped the uiautomator dump for text="..." only, found nothing,
# printed "NOT FOUND IN THE ACCESSIBILITY TREE", tapped a coordinate and passed. The control is a WebView
# button whose name is an aria-label, and a WebView publishes an aria-label as content-desc, not as text.
# So that run never looked at the attribute that would have answered it, and the line it printed read as a
# finding about the app. A reader that cannot see a class of node must say so, not report its absence.
#
# What a node can carry, and what this reads:
#   text="..."          the visible label (the control draws "Sign in", or the signed-in address)
#   content-desc="..."  the accessible name (the control carries aria-label; Chrome maps it here)
# Both are read, and the name is compared whole, not by substring: "Sign in with Google" is a different
# control inside the sign-in sheet, and a substring match would tap it and call the sheet a success.
#
# The names it accepts are the ones the control can actually carry, in both languages, in each of its
# forms: the full label, the short form ("In" / "دخول" when the header runs out of room), and the
# signed-in form. They are the same words datum-account.js paints into the button and its aria-label.
#
# Usage:
#   . lucid-android-src/gate/acct-label.sh
#   out=$(acct_label_find "$dump"); rc=$?
#   # 0  found      -> prints LABEL=<name> SRC=text|content-desc BOUNDS="x1 y1 x2 y2"
#   #    The quotes around BOUNDS are load-bearing: the caller parses them, and a reader that printed the
#   #    bounds bare made the gate read an empty string and exit 3 on a control it had just found
#   #    (run 49597129951). The self-test now asserts the whole line, not just the label.
#   # 1  not found  -> the tree was read, and no node carries any name for this control
#   # 3  unreadable -> there was no tree to read, so nothing was looked at and nothing is claimed
#
# The caller decides what 1 and 3 mean for its own verdict. Neither is a pass.

# The names the control can carry, one per line. Lowercase for comparison; Arabic is compared as written.
acct_label_names() {
  printf '%s\n' \
    'sign in' \
    'sign-in' \
    'تسجيل الدخول' \
    'datum account' \
    'حساب datum' \
    'in' \
    'دخول'
}

# The whole dump on stdin, or as the first argument. Prints the match and returns 0/1/3 as above.
acct_label_find() {
  local dump="${1-}"
  [ -n "$dump" ] || dump=$(cat 2>/dev/null || true)
  # Nothing but whitespace, or no node tags at all: this is not a tree, so it is 3 and not 1. An empty
  # dump is the shape that made this project's other gates report a fault in the app when the instrument
  # was the thing that failed.
  if [ -z "$(printf '%s' "$dump" | tr -d '[:space:]')" ]; then return 3; fi
  case "$dump" in *'<node'*) ;; *) return 3 ;; esac

  local names
  names=$(acct_label_names)
  printf '%s' "$dump" | grep -o '<node[^>]*>' | awk -v names="$names" '
    BEGIN { n = split(names, want, "\n") }
    {
      node = $0
      bounds = ""
      if (match(node, /bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"/)) {
        b = substr(node, RSTART + 8, RLENGTH - 9)
        gsub(/\]\[/, " ", b); gsub(/[\[\],]/, " ", b)
        gsub(/^ +| +$/, "", b); gsub(/  +/, " ", b)
        bounds = b
      }
      found = 0; src = ""; val = ""
      for (k = 1; k <= 2 && !found; k++) {
        attr = (k == 1) ? "text" : "content-desc"
        if (!match(node, attr "=\"[^\"]*\"")) continue
        v = substr(node, RSTART, RLENGTH)
        sub("^" attr "=\"", "", v); sub("\"$", "", v)
        if (v == "") continue
        lv = tolower(v)
        for (i = 1; i <= n; i++) {
          if (lv == tolower(want[i])) { found = 1; src = attr; val = v; break }
        }
      }
      if (found) { printf "LABEL=%s SRC=%s BOUNDS=\"%s\"\n", val, src, bounds; exit 0 }
    }
    END { if (!found) exit 1 }
  '
}

# Every labelled node, for a log that shows what the reader was looking at. Not a verdict; this is the
# dump made readable so a person can check the claim without pulling the artifact apart.
acct_label_list() {
  local dump="${1-}"
  [ -n "$dump" ] || dump=$(cat 2>/dev/null || true)
  printf '%s' "$dump" | grep -o '<node[^>]*>' | awk '
    {
      node = $0; t = ""; d = ""; b = ""
      if (match(node, /text="[^"]*"/))      { t = substr(node, RSTART + 6, RLENGTH - 7) }
      if (match(node, /content-desc="[^"]*"/)) { d = substr(node, RSTART + 14, RLENGTH - 15) }
      if (match(node, /bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"/)) { b = substr(node, RSTART, RLENGTH) }
      if (t != "" || d != "") printf "    text=\"%s\" content-desc=\"%s\" %s\n", t, d, b
    }'
}

# How many nodes the tree has. Zero is the answer that says the tree is not being exposed at all, which
# is a fact about the instrument and the image, not about the app.
acct_label_nodes() {
  local dump="${1-}"
  [ -n "$dump" ] || dump=$(cat 2>/dev/null || true)
  printf '%s' "$dump" | grep -o '<node' | wc -l | tr -d ' '
}

# Where to tap, and how big the control is, from the reader's own line: prints "X Y W H".
# One implementation, because the gate and the self-test both need this arithmetic, and a second copy of
# it is how run 49597129951 came back with an empty bounds string on a control it had just found.
acct_label_point() {
  local line="${1-}" b
  b=$(printf '%s' "$line" | sed -n 's/.*BOUNDS="\([^"]*\)".*/\1/p')
  # shellcheck disable=SC2086
  set -- $b
  if [ $# -ne 4 ]; then return 3; fi
  echo "$(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 )) $(( $3 - $1 )) $(( $4 - $2 ))"
}
