#!/usr/bin/env bash
# EVERY PRODUCT'S OWN PACK READER, AGAINST EVERY PACK IT SHIPS. One line per reader.
#
# Why this exists: on 2026-12-22 the i18n lane added a `_meta` object to all 105 packs, every pack parsed as
# JSON, and LUCID's site deploy went red - "value for \"_meta\" is not a string" 105 times - because LUCID's own
# reader requires every pack value to be a string. The break reached a deploy because nothing checked the packs
# against the readers that consume them; each product's deploy checked its own, after the commit had landed.
#
# So this calls each product's OWN reader - not a reimplementation, and not a generic JSON parse, which would
# have called all 105 packs fine. A reader that is not in the tree is COULD-NOT-RUN, never a pass: a product
# whose reader cannot be found is a product nothing here measured.
#
# Exit: 0 every reader passed; 1 a reader refused; 3 nothing refused but at least one reader could not run.
set -uo pipefail
command -v node >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no node on this machine, so no pack was read by any reader"; exit 3; }

fail=0; cnr=0; pass=0
run() {
  label="$1"; shift
  out=$("$@" 2>&1); rc=$?
  case "$rc" in
    0) echo "PASS  $label"; pass=$((pass+1)) ;;
    3) why=$(printf '%s\n' "$out" | grep -m1 -E 'COULD-NOT-RUN' || printf '%s\n' "$out" | tail -1)
       echo "COULD-NOT-RUN  $label  - ${why:0:200}"; cnr=$((cnr+1)) ;;
    *) echo "FAIL  $label"
       printf '%s\n' "$out" | grep -E '^(FAIL|RED)' | tail -3 | sed 's/^/        /'
       fail=$((fail+1)) ;;
  esac
}

# LUCID: the parser its deploy runs, then the gate that a pack actually translates something, then the reader
# sliced out of LUCID's own app.js - which exits 3 if that code moves, so a refactor cannot quietly retire it.
run "lucid: the site's own pack parser (pack-parse-gate)" node tools/release/pack-parse-gate.mjs --dir lucid-web/i18n
run "lucid: a pack that loads and leaves the interface English (i18n-pack-gate)" node tools/i18n-pack-gate.mjs --web lucid-web --all --brands
if [ -f tests/lucid-pack-meta-reader.mjs ]; then
  run "lucid: the reader sliced out of app.js (lucid-pack-meta-reader)" node tests/lucid-pack-meta-reader.mjs
else
  echo "COULD-NOT-RUN  lucid: the reader sliced out of app.js (lucid-pack-meta-reader)  - tests/lucid-pack-meta-reader.mjs is not in this tree, so the reader LUCID actually ships was not exercised here"
  cnr=$((cnr+1))
fi

# PRISM: the gate its deploy runs, against the app tree in this repository. NOTED, because a pass here is not
# coverage for a new pack field: as of 2026-12-22 the packs PRISM serves carry no _meta, so its new exclusion is
# unexercised by this line and the fixture that exercises it is the i18n lane's to add.
if [ -f prism/desk-src/app/index.html ]; then
  run "prism: every offered locale against the keys the app asks for (i18n_served_gate)" node tools/release/i18n_served_gate.mjs prism/desk-src/app --max-report 2
else
  echo "COULD-NOT-RUN  prism: every offered locale against the keys the app asks for (i18n_served_gate)  - prism/desk-src/app is not in this tree, and the gate measures a built app"
  cnr=$((cnr+1))
fi

echo "pack readers: ${pass} passed, ${fail} refused, ${cnr} could not run"
if [ "$fail" -gt 0 ]; then
  echo "FAIL: a product's own pack reader refused the packs in this tree. Fix the packs or the reader - a field the reader cannot accept breaks that product's site, which is what this gate exists to catch before the deploy does."
  exit 1
fi
if [ "$cnr" -gt 0 ]; then
  echo "COULD-NOT-RUN: no reader refused, and at least one was not exercised - this is not a pass."
  exit 3
fi
echo "PASS: every product's own reader accepted every pack in this tree"
exit 0
