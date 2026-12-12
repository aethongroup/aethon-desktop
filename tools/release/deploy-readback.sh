#!/usr/bin/env bash
# Ask the deployment this run made what it published, and say which of three things is true.
#
# Why this exists: four deploy paths on 2026-12-12 graded the alias instead of the deployment, and one
# of them piped wrangler into `tail -3`, so the line carrying the deployment's own address was thrown
# away and the step's only evidence was an exit code and three lines that read identically whether a
# Functions bundle went up or not. A deploy that published a static tree with no API passed those steps.
#
# The address comes from wrangler's captured output. What it answers is corroboration, and during an
# account-wide outage it measures the account rather than the deployment - on 2026-12-12 every Pages
# Function on the account answered the site's HTML 404 for hours, including deployments that had served
# /api/health as data an hour earlier. So this script separates the deployment's own evidence from the
# account's state instead of folding them into one verdict:
#
#   no address, or a missing output file          -> FAIL        (nothing can be asked; CANNOT MEASURE 3 if the file is gone)
#   --expect-functions yes and no upload line     -> FAIL        (the bundle provably did not ship)
#   upload line, probe answers 200 JSON           -> VERIFIED    (exit 0)
#   upload line, probe answers anything else      -> NOT VERIFIED (exit 0, and says why)
#   --expect-functions no, probe answers 200      -> VERIFIED    (exit 0)
#   --expect-functions no, probe answers anything -> FAIL        (a static project's pages are the thing that must answer)
#
# One implementation so four scripts cannot drift apart.
#
# Usage:
#   tools/release/deploy-readback.sh --address https://abc12345.prism.pages.dev \
#     --output /tmp/deploy.txt --probe /api/health
#   tools/release/deploy-readback.sh --address ... --output ... --expect-functions no \
#     --probe / --probe /prism/
# Exit: 0 verified or not verified, 1 failed, 3 could not measure.
set -uo pipefail
ADDR=""; OUT=""; EXPECT="yes"; PROBES=()
while [ $# -gt 0 ]; do
  case "$1" in
    --address) ADDR=${2:-}; shift 2 ;;
    --output) OUT=${2:-}; shift 2 ;;
    --probe) PROBES+=("${2:-}"); shift 2 ;;
    --expect-functions) EXPECT=${2:-yes}; shift 2 ;;
    *) echo "CANNOT MEASURE: unknown argument $1"; exit 3 ;;
  esac
done
case "$EXPECT" in yes|no) ;; *) echo "CANNOT MEASURE: --expect-functions is '$EXPECT', not yes or no"; exit 3 ;; esac
[ -n "$ADDR" ] || { echo "FAIL: no deployment address was given, so nothing here can be asked what it published"; exit 1; }
[ -n "$OUT" ] || { echo "CANNOT MEASURE: no --output file was given, so the upload line cannot be counted"; exit 3; }
[ -f "$OUT" ] || { echo "CANNOT MEASURE: $OUT does not exist, so this deploy's own output cannot be read and nothing here knows whether a bundle shipped"; exit 3; }
[ "${#PROBES[@]}" -gt 0 ] || { echo "CANNOT MEASURE: no --probe path was given, so the deployment would never be asked anything"; exit 3; }
UPLOAD=$(grep -c 'Uploading Functions bundle' "$OUT" || true)
[ -n "$UPLOAD" ] || UPLOAD=0
if [ "$EXPECT" = "yes" ] && [ "$UPLOAD" = "0" ]; then
  echo "FAIL: wrangler's own output for this deploy carries no 'Uploading Functions bundle' line, so the bundle provably did not ship - and the probes below would be grading a deployment that has no Functions to answer them."
  exit 1
fi
MISSED=0
for p in "${PROBES[@]}"; do
  URL="$ADDR$p"
  RES=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' --max-time 25 "$URL" 2>/dev/null || true)
  CODE=${RES%% *}
  TYPE=${RES#* }
  [ "$TYPE" = "$RES" ] && TYPE=none
  echo "   $URL -> ${CODE:-no answer}, content-type '${TYPE:-none}', 'Uploading Functions bundle' x$UPLOAD in this deploy's output"
  # What counts as answered depends on what the project is. A Functions project must answer as data -
  # a 200 that is the site's own page is the failure this whole script exists to name. A static project
  # has no API to answer with, so its own page at 200 is exactly right, and requiring JSON there would
  # red a healthy deploy.
  if [ "$EXPECT" = "yes" ]; then
    case "$CODE $TYPE" in "200 "*json*) ;; *) MISSED=$((MISSED + 1)) ;; esac
  else
    case "$CODE" in "200") ;; *) MISSED=$((MISSED + 1)) ;; esac
  fi
done
if [ "$MISSED" = "0" ]; then
  if [ "$EXPECT" = "yes" ]; then
    echo "VERIFIED: every probe above answered 200 as JSON on the deployment this run made, not on the alias."
  else
    echo "VERIFIED: every probe above answered 200 on the deployment this run made, not on the alias. This project carries no Functions by design, so its own pages are the answer."
  fi
  exit 0
fi
if [ "$EXPECT" = "yes" ]; then
  echo "NOT VERIFIED: this deploy's own output says the Functions bundle shipped (x$UPLOAD) and the deployment did not answer as data at $MISSED of ${#PROBES[@]} probe path(s). That is the account's state being measured, not this deployment's: the bundle is in the upload and the endpoint could not be reached. Not a red, not a green."
  exit 0
fi
echo "FAIL: this project has no Functions, so its own pages are the thing that must answer, and $MISSED of ${#PROBES[@]} probe path(s) on the deployment this run made did not."
exit 1
