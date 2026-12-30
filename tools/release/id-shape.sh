#!/usr/bin/env bash
# HOW WIDE IS THIS PRODUCT'S ID, AND IS THIS VALUE ONE OF THEM?
#
# THE WIDTH IS DECLARED, NOT TYPED. tools/release/content-id.json holds a width per product and the rule that
# a width may not change once a product has shipped, because every id that product has published was sliced to
# that width. A guard that types its own number is a second declaration of the same fact and the two are free to
# disagree - which is what happened twice in one night: cortex-android-build.yml pinned a build id to exactly
# seven hex while the site emitted twelve, so run 52637413912 printed the same stamp twice and then refused it
# ("packaged web build: vdbb5110ba951 | live web build: vdbb5110ba951" / "FAIL: the packaged page's stamp is not
# a build id: vdbb5110ba951"), and eon-android-build.yml pins the ?v= label at eight where the record declares
# label_hex. A guard narrower than the thing it guards does not check the build, it stops every build.
#
# Three identities live in that record and they are not interchangeable:
#   content  the id a page and the package built from it share   width = products[product] or .hex   v optional
#   label    the ?v= cache-buster on asset URLs                  width = .label_hex                  no prefix
#   payload  the id of a published payload                       width = payload_products[product] or .payload_hex, p optional
#
# Usage:
#   tools/release/id-shape.sh --width content --product cortex        -> prints 12
#   tools/release/id-shape.sh --kind content --product cortex --value vdbb5110ba951   -> accept (exit 0)
#   tools/release/id-shape.sh --kind label --value 1a2b3c4d           -> accept (exit 0)
#
# Exit 0 accept, 1 refuse (with the sentence a log needs), 3 could-not-run (the record or the width could not be
# read - an inability to read the declaration is never a pass).
set -uo pipefail

KIND=""; PRODUCT=""; VALUE=""; WIDTH_ONLY=0
RECORD="tools/release/content-id.json"
while [ $# -gt 0 ]; do
  case "$1" in
    --kind) KIND="${2:-}"; shift 2 ;;
    --product) PRODUCT="${2:-}"; shift 2 ;;
    --value) VALUE="${2:-}"; shift 2 ;;
    --record) RECORD="${2:-}"; shift 2 ;;
    --width) WIDTH_ONLY=1; shift ;;
    *) echo "id-shape: unknown argument $1" >&2; exit 3 ;;
  esac
done

if [ ! -f "$RECORD" ]; then
  echo "COULD-NOT-RUN: $RECORD is not in this checkout, so no id width can be read and nothing is claimed about '${VALUE}'" >&2
  exit 3
fi

# The record is JSON and jq is not guaranteed on every runner; node is, because every other tool in this
# directory is a node script.
W=$(node -e '
const fs = require("fs");
const [rec, kind, product] = process.argv.slice(1);
let d;
try { d = JSON.parse(fs.readFileSync(rec, "utf8")); } catch (e) { console.error("COULD-NOT-RUN: " + rec + " is not JSON (" + e.message + ")"); process.exit(3); }
const num = (v) => (Number.isInteger(v) && v > 0 ? v : null);
let w = null;
if (kind === "label") w = num(d.label_hex);
else if (kind === "payload") w = num((d.payload_products || {})[product]) || num(d.payload_hex);
else w = num((d.products || {})[product]) || num(d.hex);
if (!w) { console.error("COULD-NOT-RUN: " + rec + " declares no " + kind + " width for '" + (product || "-") + "'"); process.exit(3); }
process.stdout.write(String(w));
' "$RECORD" "${KIND:-content}" "$PRODUCT") || exit 3

if [ "$WIDTH_ONLY" = "1" ]; then printf '%s\n' "$W"; exit 0; fi

if [ -z "$KIND" ] || [ -z "$VALUE" ]; then
  echo "COULD-NOT-RUN: id-shape needs --kind and --value (or --width)" >&2; exit 3
fi

case "$KIND" in
  content)
    # A content id is hex at the declared width with an optional leading v. The fourteen-digit form is a
    # timestamp a product stamps instead of a hash, and it is accepted because it is not a hex id at all.
    if printf '%s' "$VALUE" | grep -Eq "^v?[0-9a-f]{$W}$" || printf '%s' "$VALUE" | grep -Eq '^[0-9]{14}$'; then
      exit 0
    fi
    echo "REFUSED: '${VALUE}' is not the content id this product declares - ${PRODUCT:-this product} publishes ${W} hex with an optional leading v (tools/release/content-id.json), and this value is not that shape" >&2
    exit 1 ;;
  label)
    if printf '%s' "$VALUE" | grep -Eq "^[0-9a-f]{$W}$"; then exit 0; fi
    echo "REFUSED: '${VALUE}' is not a label at the declared width ${W} (tools/release/content-id.json label_hex)" >&2
    exit 1 ;;
  payload)
    if printf '%s' "$VALUE" | grep -Eq "^p?[0-9a-f]{$W}$"; then exit 0; fi
    echo "REFUSED: '${VALUE}' is not a payload id at the declared width ${W} (tools/release/content-id.json)" >&2
    exit 1 ;;
  *)
    echo "COULD-NOT-RUN: unknown --kind '${KIND}': use content, label or payload" >&2; exit 3 ;;
esac
