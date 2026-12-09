#!/usr/bin/env bash
# Stamp the web tree twice with the same id and prove the bytes do not move.
#
# The id is a hash of the tree with its id-bearing fields normalised out. If a field that carries the id
# is NOT normalised, the second build hashes the first build's stamp, produces a different id, and writes
# different bytes: the check fails on the second pass. That is the only time it should fail, and it is how
# a missing blanking rule is found before a deploy finds it. (LUCID's equivalent caught its own missing
# field this way.)
set -u
cd "$(dirname "$0")/.." || exit 1
sums() { find public -type f | sort | xargs sha256sum; }
first=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
id1=$(node build.mjs 2>&1 | sed -n 's/^build id: //p' | head -1)
second=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
id2=$(node build.mjs 2>&1 | sed -n 's/^build id: //p' | head -1)
third=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
case "$id1" in v[0-9a-z][0-9a-z]*) ;; *) echo "stamp-twice: FAIL - the first build printed no id (\"$id1\"), so nothing was stamped and this check read nothing"; exit 1;; esac
case "$id2" in v[0-9a-z][0-9a-z]*) ;; *) echo "stamp-twice: FAIL - the second build printed no id (\"$id2\")"; exit 1;; esac
if [ "$id1" != "$id2" ]; then echo "stamp-twice: FAIL - the id moved between builds: $id1 then $id2"; exit 1; fi
if [ "$first" != "$second" ]; then echo "stamp-twice: FAIL - the second build changed the bytes"; diff <(printf '%s\n' "$first") <(printf '%s\n' "$second") | head -6; exit 1; fi
if [ "$second" != "$third" ]; then echo "stamp-twice: FAIL - the third build changed the bytes"; exit 1; fi
echo "stamp-twice: PASS - $id2, $(printf '%s\n' "$third" | wc -l) files byte-identical across three builds"
