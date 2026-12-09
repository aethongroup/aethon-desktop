#!/usr/bin/env bash
# The painted-page check on inline languages (ar) and on the cases that must still fail.
# Run from the repository root: bash tools/release/i18n_english_identical_painted_test.sh
set -u
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/app/i18n"
good='const I18N={en:{hello:"Hello",nest:{a:"Open file"}},ar:{hello:"مرحبا",nest:{a:"فتح ملف"}}};'
bad='const I18N={en:{hello:"Hello",save:"Save the project"},ar:{hello:"مرحبا",save:"Save the project"}};'
echo '{"hello":"Bonjour"}' > "$T/app/i18n/fr.json"
echo '{"lang":"ar","dir":"rtl","lines":["مرحبا","فتح ملف"]}' > "$T/ar.json"
echo '{"lang":"xx","dir":"ltr","lines":["hi"]}' > "$T/xx.json"
echo '{"lang":"en","dir":"ltr","lines":["Hello"]}' > "$T/en.json"
fail=0
run() { # name, html, painted, lang, want-rc
  printf '<script>%s</script>\n' "$2" > "$T/app/index.html"
  node tools/release/i18n_english_identical.mjs "$T/app" --painted "$T/$3.json" --lang "$4" > "$T/out.txt" 2>&1; rc=$?
  if [ "$rc" = "$5" ]; then echo "ok   $1 (rc $rc)"; else echo "FAIL $1: wanted rc $5, got $rc"; sed -n 1,4p "$T/out.txt"; fail=1; fi
}
run "ar painted, inline ar fully translated passes"          "$good" ar ar 0
run "ar painted, inline ar still English in one key fails"   "$bad"  ar ar 1
run "a language that is neither pack nor inline fails"       "$good" xx xx 1
run "en painted has nothing to compare against and fails"    "$good" en en 1
exit $fail
