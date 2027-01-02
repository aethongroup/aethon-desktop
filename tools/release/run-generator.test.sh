#!/usr/bin/env bash
# Four answers, and the one that matters most is the third: a generator that runs and writes nothing must not
# leave the next check to refuse with "no file to read", because that sentence sends the reader to the file.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$HERE/run-generator.sh"
pass=0; fail=0
ok() { if [ "$1" = "$2" ]; then pass=$((pass+1)); echo "  ok   $3"; else fail=$((fail+1)); echo "  FAIL $3 (got $1, wanted $2)"; fi; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/tools/release" "$tmp/web/public"

plant() { python3 - "$tmp" "$1" <<'PYGEN'
import json,sys
root, gen = sys.argv[1], sys.argv[2]
json.dump({'products':{'x':{'web':{'build':{'stamped_in_tree':True,'generator':gen}}}}}, open(root+'/tools/release/products.json','w'))
PYGEN
}

echo "a product with no generator is not a failure"
plant ""; out=$(bash "$SCRIPT" --product x --root "$tmp" --tree web 2>&1); code=$?
ok "$code" 0 "exit 0"; case "$out" in *"declares none"*) ok yes yes "says there is nothing to generate" ;; *) ok no yes "says there is nothing to generate" ;; esac

echo "a generator that writes the carrier is a pass"
plant "printf '{\"build\":\"vabc\"}' > web/public/version.json"
out=$(bash "$SCRIPT" --product x --root "$tmp" --tree web 2>&1); code=$?
ok "$code" 0 "exit 0"; case "$out" in *"is present"*) ok yes yes "says the carrier is there" ;; *) ok no yes "says the carrier is there" ;; esac

echo "a generator that fails is a loud failure, not a missing file"
plant "echo 'boom: dependency missing' >&2; exit 1"
out=$(bash "$SCRIPT" --product x --root "$tmp" --tree web 2>&1); code=$?
ok "$code" 1 "exit 1"; case "$out" in *"FAIL: the generator"*) ok yes yes "names the generator as failed" ;; *) ok no yes "names the generator as failed" ;; esac

echo "a generator that succeeds and writes nothing is COULD-NOT-RUN with the reason"
rm -f "$tmp/web/public/version.json"; plant "true"
out=$(bash "$SCRIPT" --product x --root "$tmp" --tree web 2>&1); code=$?
ok "$code" 3 "exit 3"; case "$out" in *"neither"*"exists"*) ok yes yes "says the generator wrote nothing, naming both places it looked" ;; *) ok no yes "says the generator wrote nothing, naming both places it looked" ;; esac

echo "THE CALL THE WORKFLOW ACTUALLY MAKES: --tree is the SERVED directory, because that is what the pack reads"
# release-payload.yml passes --tree "$WEBDIR", and WEBDIR is products.json's web.dir - cortex/site-src/public.
# This script used to append the served subtree name to that again and look for public/public/version.json, so
# every CORTEX payload refused after a build that had written the file. The fixture missed it because it only
# ever called the script with the site directory.
mkdir -p "$tmp/served"; rm -f "$tmp/web/public/version.json"
plant "printf '{\"build\":\"vabc\"}' > served/version.json"
out=$(bash "$SCRIPT" --product x --root "$tmp" --tree served 2>&1); code=$?
ok "$code" 0 "exit 0 when the carrier sits directly in the tree the caller named"
case "$out" in *"served/version.json is present"*) ok yes yes "names the file it found" ;; *) ok no yes "names the file it found" ;; esac
echo "-- planted fault: the served-directory candidate removed, so only the site-directory shape is looked for"
cp "$SCRIPT" "$tmp/good.sh"
python3 - "$SCRIPT" <<'PLANT'
import sys
p = sys.argv[1]; s = open(p).read()
old = '  for cand in "$ROOT/$TREE/version.json" "$ROOT/$TREE/$SUBTREE/version.json"; do'
assert old in s, "the candidate loop this fault plants on has moved"
open(p, 'w').write(s.replace(old, '  for cand in "$ROOT/$TREE/$SUBTREE/version.json"; do'))
PLANT
out=$(bash "$SCRIPT" --product x --root "$tmp" --tree served 2>&1); code=$?
ok "$code" 3 "the served-directory call goes red without that candidate"
cp "$tmp/good.sh" "$SCRIPT"; chmod +x "$SCRIPT"

echo; echo "run-generator: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
