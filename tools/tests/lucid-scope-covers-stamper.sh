#!/usr/bin/env bash
# LUCID's deploy scope must treat a change to the tool that writes its version document as something the site
# serves. On 2026-12-21 it did not: a change to tools/release/stamp-build.mjs - which composes /version.json -
# was read as "nothing the site serves changed", the deploy was skipped, and the field would have sat unserved
# until some unrelated lucid-web push.
#
# The pattern is read out of the workflow rather than copied here, so this fails if the list loses the stamper.
set -uo pipefail
cd "$(dirname "$0")/.." && cd ..
W=.github/workflows/lucid-web-deploy.yml
PASS=0; FAIL=0
ok()  { echo "PASS: $*"; PASS=$((PASS+1)); }
bad() { echo "FAIL: $*"; FAIL=$((FAIL+1)); }

RE=$(sed -n "s/.*TOOLS=\$(printf '%s\\\\n' \"\$CHANGED\" | grep -E '\(.*\)' || true).*/\1/p" "$W" | head -1)
if [ -z "$RE" ]; then bad "the TOOLS pattern could not be read out of $W"; echo "---- $PASS passed, $FAIL failed"; exit 1; fi

matches() { printf '%s\n' "$1" | grep -qE "$RE"; }

for f in tools/release/stamp-build.mjs tools/release/lucid-stamp.mjs tools/release/site-zip.mjs tools/release/verify-site.mjs tools/release/lucid-build-line.mjs .github/workflows/lucid-web-deploy.yml; do
  if matches "$f"; then ok "$f counts under the TOOLS list as a change the site serves"; else bad "$f is not on the TOOLS list, so a deploy that changes the document would be skipped"; fi
done
for f in lucid-web/index.html README.md tools/release/deploy-prism.sh tools/release/stamp-build-other.mjs; do
  if matches "$f"; then bad "$f is on the TOOLS list but is not a served change"; else ok "$f is not on the TOOLS list"; fi
done

echo "---- $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
