#!/bin/sh
# The ways this gate can read nothing, and the ways an allowlist entry can fail to be a ruling.
#
# Every one of them is COULD-NOT-RUN: exit 3. Exit 1 means the gate read the packs and found English
# where nobody ruled, and a reader is entitled to that distinction - "I was never able to look" and
# "I looked and it is wrong" are different answers, and a checker that returns 1 for both teaches
# people to read a red as noise. Run from the repository root: sh tools/release/i18n_english_identical_fixtures.sh
set -u
GATE=i18n_english_identical.mjs
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0

# A runner-shaped cwd: the gate and the two files it reads beside it, at tools/release/.
stage() { # stage <dir> [allowlist-json]
  mkdir -p "$1/tools/release"
  cp tools/release/$GATE "$1/tools/release/"
  cp tools/release/i18n-effect-names.json "$1/tools/release/"
  [ $# -ge 2 ] && printf '%s' "$2" > "$1/tools/release/i18n-identical-allowlist.json"
  return 0
}
app() { # app <dir> <inline-json> <pack-key> <pack-value>
  mkdir -p "$1/i18n"
  printf '<script>const I18N=%s;</script>' "$2" > "$1/index.html"
  printf '{"%s":"%s"}' "$3" "$4" > "$1/i18n/de.json"
}
run() { # run <name> <wanted-exit> <cwd> <app-dir>
  out=$( cd "$3" && node tools/release/$GATE "$4" 2>&1 ); code=$?
  if [ "$code" = "$2" ]; then printf 'ok   %-38s exit %s\n' "$1" "$code"
  else printf 'FAIL %-38s exit %s, wanted %s\n' "$1" "$code" "$2"; printf '%s\n' "$out" | tail -2; fail=1; fi
}

GOOD='{"de::Apply":"class: loanword; ruled: fleet; Apply is the German word here, so the pack keeps it."}'

# 1. No dictionary to ask.
mkdir -p "$tmp/c1/i18n" "$tmp/a1/i18n"; printf '{"Apply":"Apply"}' > "$tmp/a1/i18n/de.json"
stage "$tmp/c1" "$GOOD"; run "no inline dictionary" 3 "$tmp/c1" "$tmp/a1"

# 2. No allowlist: the pass would compare every ruled cell against nothing.
mkdir -p "$tmp/a2/i18n"; printf '<script>const I18N={"en":{"Apply":"Apply"}};</script>' > "$tmp/a2/index.html"; printf '{"Apply":"Apply"}' > "$tmp/a2/i18n/de.json"
stage "$tmp/c2"; run "no allowlist" 3 "$tmp/c2" "$tmp/a2"

# 3. No pack to check.
mkdir -p "$tmp/a3"; printf '<script>const I18N={"en":{"Apply":"Apply"}};</script>' > "$tmp/a3/index.html"; mkdir -p "$tmp/a3/i18n"
stage "$tmp/c3" "$GOOD"; run "no pack in the app" 3 "$tmp/c3" "$tmp/a3"

# 4. The dictionary asks for nothing.
mkdir -p "$tmp/a4/i18n"; printf '<script>const I18N={"en":{}};</script>' > "$tmp/a4/index.html"; printf '{"Apply":"Apply"}' > "$tmp/a4/i18n/de.json"
stage "$tmp/c4" "$GOOD"; run "dictionary asks for 0 keys" 3 "$tmp/c4" "$tmp/a4"

# 5. An entry that does not say who ruled it.
stage "$tmp/c5" '{"de::Apply":"Same word in the target language, so the pack is right to keep it."}'
run "entry with no ruled: field" 3 "$tmp/c5" "$tmp/a2"

# 6. The old shape: a prose prefix and nothing that says where the ruling came from.
stage "$tmp/c6" '{"de::Apply":"Fleet ruling: Apply is the German word here, so the pack keeps it."}'
run "prose prefix, no ruled: field" 3 "$tmp/c6" "$tmp/a2"

# 7. A tag with no sentence after it is not a ruling.
stage "$tmp/c7" '{"de::Apply":"class: loanword; ruled: fleet;"}'
run "tag only, no reason" 3 "$tmp/c7" "$tmp/a2"

# 8. A class outside the six.
stage "$tmp/c8" '{"de::Apply":"class: vibes; ruled: fleet; Apply is the German word here, so the pack keeps it."}'
run "class outside the six" 3 "$tmp/c8" "$tmp/a2"

# 9. The control: a well-formed ruling passes the allowlist and the run reaches the packs.
stage "$tmp/c9" "$GOOD"
run "well-formed ruling" 0 "$tmp/c9" "$tmp/a2"

exit $fail
