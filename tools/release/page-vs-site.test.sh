#!/usr/bin/env bash
# page-vs-site.test.sh - the one question every desktop leg asks, proved on both shell kinds, both ways.
#
# Why this exists: the comparison was inline in three copies of one step, only the linux copy carried it,
# and the copy that carried it compared a content id with a semver - so it failed by construction on a
# healthy site and two legs passed by never asking. A fixture over the one implementation is not enough
# on its own: it must also prove that all three legs call it, or the next edit puts the copies back.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
tool="$here/page-vs-site.py"
wf="$repo/.github/workflows/desktop-release.yml"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fails=0
check() { # check <name> <expected-rc> <expected-first-word> <actual-rc> <output>
  local name=$1 want_rc=$2 want_word=$3 got_rc=$4 out=$5 got_word
  got_word=$(printf '%s\n' "$out" | head -1 | cut -d: -f1)
  if [ "$got_rc" = "$want_rc" ] && [ "$got_word" = "$want_word" ]; then
    echo "ok   $name (exit $got_rc, $got_word)"
  else
    echo "FAIL $name: expected exit $want_rc and $want_word, got exit $got_rc and '$got_word'"
    printf '%s\n' "$out" | sed 's/^/       /'
    fails=$((fails + 1))
  fi
}
page() { printf '<html><head><meta name="build" content="%s"></head><body>%s</body></html>\n' "$1" "$2" > "$work/$3"; }

# --- content-id kind: the identity the package records is the page's own 12-hex build id
page e58977f81e2d ok p-agree.html
page 000000000000 stale p-stale.html
printf '{"version":"0.6.15","build":"e58977f81e2d","buildDigest":"e58977f81e2d"}\n' > "$work/v-agree.json"
printf '{"version":"0.6.15","build":"aaaaaaaabbbb"}\n' > "$work/v-other.json"
printf '{"version":"0.6.15"}\n' > "$work/v-nobuild.json"
out=$("$tool" --page "$work/p-agree.html" --site https://example.invalid --kind content-id --version-json "$work/v-agree.json" 2>&1); rc=$?
check "content-id, agreeing pair passes" 0 page "$rc" "$out"
out=$("$tool" --page "$work/p-stale.html" --site https://example.invalid --kind content-id --version-json "$work/v-agree.json" 2>&1); rc=$?
check "content-id, disagreeing pair fails" 1 FAIL "$rc" "$out"
out=$("$tool" --page "$work/p-agree.html" --site https://example.invalid --kind content-id --version-json "$work/v-other.json" 2>&1); rc=$?
check "content-id, a site that names another build fails" 1 FAIL "$rc" "$out"
out=$("$tool" --page "$work/p-agree.html" --site https://example.invalid --kind content-id --version-json "$work/v-nobuild.json" 2>&1); rc=$?
check "content-id, a document with no build id is COULD-NOT-RUN" 3 COULD-NOT-RUN "$rc" "$out"

# --- stamp kind: the rule the linux copy carried before this file, kept for products whose shell is a stamp
page nur-web-v283 ok p-stamp.html
page nur-web-v282 stale p-stamp-stale.html
printf '{"version":"1.0.16","webVersion":"nur-web-v283"}\n' > "$work/v-stamp.json"
out=$("$tool" --page "$work/p-stamp.html" --site https://example.invalid --kind '' --version-json "$work/v-stamp.json" 2>&1); rc=$?
check "stamp, agreeing pair passes" 0 page "$rc" "$out"
out=$("$tool" --page "$work/p-stamp-stale.html" --site https://example.invalid --kind '' --version-json "$work/v-stamp.json" 2>&1); rc=$?
check "stamp, disagreeing pair fails" 1 FAIL "$rc" "$out"

# --- the page named in `stamp`, which is NUR's shape and the one that cost three legs a run on 2027-01-02.
# Its version.json carries stamp=nur-web-v324 beside version=1.0.24 and no webVersion, so the display branch fell
# through to the app's number and compared 1.0.24 against a page stamp: "this cut fetched the page nur-web-v324 and
# the site names 1.0.24 (version) now", three attempts, on a page that was exactly the one the site served.
page nur-web-v324 ok p-stampfield.html
printf '{"version":"1.0.24","stamp":"nur-web-v324"}\n' > "$work/v-stampfield.json"
out=$("$tool" --page "$work/p-stampfield.html" --site https://example.invalid --kind '' --version-json "$work/v-stampfield.json" 2>&1); rc=$?
check "stamp, a document that names its page in stamp passes" 0 page "$rc" "$out"
printf '{"version":"1.0.24","stamp":"nur-web-v323"}\n' > "$work/v-stampfield-stale.json"
out=$("$tool" --page "$work/p-stampfield.html" --site https://example.invalid --kind '' --version-json "$work/v-stampfield-stale.json" 2>&1); rc=$?
check "stamp, a document whose stamp names another page fails" 1 FAIL "$rc" "$out"
printf '{"version":"1.0.24"}\n' > "$work/v-versiononly.json"
out=$("$tool" --page "$work/p-stampfield.html" --site https://example.invalid --kind '' --version-json "$work/v-versiononly.json" 2>&1); rc=$?
check "stamp, a document carrying only the app's version is COULD-NOT-RUN, not a stale-page FAIL" 3 COULD-NOT-RUN "$rc" "$out"
# AND THE PRODUCT WHOSE PAGE BUILD REALLY IS ITS VERSION STILL PASSES. maktab-library names dd2d8591bdaf in both,
# so a document with no stamp is not automatically unm easurable - only a document whose name cannot appear in the
# page is.
page dd2d8591bdaf ok p-versioninbuild.html
printf '{"version":"dd2d8591bdaf"}\n' > "$work/v-versioninbuild.json"
out=$("$tool" --page "$work/p-versioninbuild.html" --site https://example.invalid --kind '' --version-json "$work/v-versioninbuild.json" 2>&1); rc=$?
check "stamp, a product whose page build is its version still passes" 0 page "$rc" "$out"

# --- the three cases that are not a comparison
out=$("$tool" --page "$work/missing.html" --site https://example.invalid --kind content-id 2>&1); rc=$?
check "an unreadable page is COULD-NOT-RUN" 3 COULD-NOT-RUN "$rc" "$out"
page "" nometa p-nometa.html
out=$("$tool" --page "$work/p-nometa.html" --site https://example.invalid --kind content-id 2>&1); rc=$?
check "a page with no build id fails" 1 FAIL "$rc" "$out"
out=$("$tool" --page "$work/p-agree.html" --site '' --kind content-id 2>&1); rc=$?
check "a product with no site has nothing to compare" 0 page "$rc" "$out"
out=$("$tool" --page "$work/p-agree.html" --site https://127.0.0.1:1 --kind content-id 2>&1); rc=$?
check "an unreachable site is COULD-NOT-RUN" 3 COULD-NOT-RUN "$rc" "$out"

# --- and the part a fixture over the implementation cannot prove: that every leg asks it
calls=$(grep -c 'python3 "$GITHUB_WORKSPACE/tools/release/page-vs-site.py"' "$wf")
if [ "$calls" = "3" ]; then
  echo "ok   all three legs call the one implementation ($calls call sites)"
else
  echo "FAIL the workflow has $calls call site(s) for page-vs-site.py, not 3: a leg that does not call it is a leg that passes by not asking"
  fails=$((fails + 1))
fi
if grep -q "d.get('webVersion')" "$wf"; then
  echo "FAIL the workflow still carries the inline comparison in at least one leg - the copies are back"
  fails=$((fails + 1))
else
  echo "ok   no inline copy of the comparison is left in the workflow"
fi

if [ "$fails" = "0" ]; then echo "page-vs-site: all checks passed"; exit 0; fi
echo "page-vs-site: $fails check(s) failed"; exit 1
