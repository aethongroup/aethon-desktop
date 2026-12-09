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
if [ "${1:-}" = "--self-test" ]; then
  # Prove the red branch every time the green one runs. This script exists to catch a check that cannot
  # go red, and its own first version could not go red: it compared sums that never changed and printed
  # PASS while the build inside it had failed. A guard whose negative branch is a memory is not a guard.
  #
  # The break is the defect it is built for: remove one blanking rule from the derivation so the id
  # hashes itself, and the second build writes different bytes. The derivation is restored immediately,
  # not by a trap, so an interrupt cannot leave it broken.
  bid=../../tools/release/build-id.py
  cp "$bid" /tmp/build-id.bak || { echo "self-test: FAIL - cannot copy $bid"; exit 1; }
  python3 - "$bid" <<'PYB'
import sys
p = sys.argv[1]
s = open(p).read()
old = '            if rel in ("version.json", "manifest-files.json"):'
new = '            if rel == "version.json":'
assert old in s, "the blanking rule this self-test removes is not in build-id.py any more"
open(p, 'w').write(s.replace(old, new, 1))
PYB
  rc=0
  out=$(./tools/stamp-twice.sh 2>&1) || rc=$?
  cp /tmp/build-id.bak "$bid"
  if [ "$rc" = 0 ]; then
    echo "self-test: FAIL - the check passed on a tree whose id hashes itself, so it cannot go red"
    echo "$out" | tail -3
    exit 1
  fi
  echo "self-test: PASS - the check went red on a tree whose id hashes itself"
  exit 0
fi
sums() { find public -type f | sort | xargs sha256sum; }
# Build once first, without recording anything. The checked-out tree is not a reference: it may have been
# built by a different toolchain, and comparing against it tests the toolchain, not the id. The property
# is that two consecutive builds agree, and that a change to the page moves the id.
node build.mjs >/dev/null 2>&1 || true

first=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
build_out=$(node build.mjs 2>&1); build_rc=$?
id1=$(printf '%s\n' "$build_out" | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
# A build that failed printed why, and swallowing it here would make the next reader guess. Print it.
if [ "$build_rc" != 0 ] || [ -z "$id1" ]; then echo "stamp-twice: the build said:"; printf '%s\n' "$build_out" | tail -6; fi
second=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
id2=$(node build.mjs 2>&1 | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
third=$(sums) || { echo "stamp-twice: FAIL - cannot read public/"; exit 1; }
case "$id1" in v[0-9a-z][0-9a-z]*) ;; *) echo "stamp-twice: FAIL - the first build printed no id (\"$id1\"), so nothing was stamped and this check read nothing"; exit 1;; esac
case "$id2" in v[0-9a-z][0-9a-z]*) ;; *) echo "stamp-twice: FAIL - the second build printed no id (\"$id2\")"; exit 1;; esac
if [ "$id1" != "$id2" ]; then echo "stamp-twice: FAIL - the id moved between builds: $id1 then $id2"; exit 1; fi
if [ "$first" != "$second" ]; then echo "stamp-twice: FAIL - the second build changed the bytes"; diff <(printf '%s\n' "$first") <(printf '%s\n' "$second") | head -6; exit 1; fi
if [ "$second" != "$third" ]; then echo "stamp-twice: FAIL - the third build changed the bytes"; exit 1; fi
# The other half of the same property: a tree that changed must not answer to the old name. The id was
# stable while index.html and manifest-files.json moved on a clean runner, and a content-addressed id that
# survives a changed tree is a hand-typed number wearing a derived name.
# The moves below bump index.html's shell cache counter, and the counter only moves forward when the bytes
# move, so it does not come back when the file does. These two are generated: keep their exact bytes and
# put them back at the end, so the test leaves the tree as it found it.
cp public/index.html /tmp/stamp-twice-index-final.bak
cp public/manifest-files.json /tmp/stamp-twice-manifest-final.bak
cp public/app.css /tmp/stamp-twice-app.css.bak
printf '\n/* stamp-twice: one comment, so the tree has changed */\n' >> public/app.css
moved=$(CORTEX_ALLOW_DIRTY=1 node build.mjs 2>&1 | tee /tmp/stamp-twice-moved.log | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
cp /tmp/stamp-twice-app.css.bak public/app.css
restored=$(CORTEX_ALLOW_DIRTY=1 node build.mjs 2>&1 | tee /tmp/stamp-twice-restored.log | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
case "$moved" in v[0-9a-z][0-9a-z]*) ;; *)
  echo "stamp-twice: FAIL - the build after the change printed no id, so nothing was compared:"; tail -4 /tmp/stamp-twice-moved.log; exit 1;; esac
if [ "$moved" = "$id2" ]; then
  echo "stamp-twice: FAIL - a comment added to app.css left the id at $id2, so the id does not describe the tree"
  exit 1
fi
if [ "$restored" != "$id2" ]; then
  echo "stamp-twice: FAIL - restoring the file did not restore the id ($restored, expected $id2)"
  exit 1
fi
echo "stamp-twice: the id moves when the page changes: $id2 -> $moved -> $id2"

# The same case for the file whose exclusion is the widest: index.html has its meta and its ?v= queries
# blanked, and a test that only ever changes app.css cannot see an exclusion that is too wide there.
# A comment in the body is not a carrier, so it must move the id.
cp public/index.html /tmp/stamp-twice-index.bak
printf '<!-- stamp-twice: one comment, so the page has changed -->\n' >> public/index.html
moved2=$(CORTEX_ALLOW_DIRTY=1 node build.mjs 2>&1 | tee /tmp/stamp-twice-moved2.log | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
cp /tmp/stamp-twice-index.bak public/index.html
restored2=$(CORTEX_ALLOW_DIRTY=1 node build.mjs 2>&1 | sed -n 's/^build id: \(v[0-9a-z]*\)$/\1/p' | head -1)
case "$moved2" in v[0-9a-z][0-9a-z]*) ;; *)
  echo "stamp-twice: FAIL - the build after the index.html change printed no id:"; tail -4 /tmp/stamp-twice-moved2.log; exit 1;; esac
if [ "$moved2" = "$id2" ]; then
  echo "stamp-twice: FAIL - a comment in index.html's body left the id at $id2, so the page's exclusion is too wide"
  exit 1
fi
if [ "$restored2" != "$id2" ]; then
  echo "stamp-twice: FAIL - restoring index.html did not restore the id ($restored2, expected $id2)"
  exit 1
fi
echo "stamp-twice: the id moves when the page's own body changes: $id2 -> $moved2 -> $id2"
cp /tmp/stamp-twice-index-final.bak public/index.html
cp /tmp/stamp-twice-manifest-final.bak public/manifest-files.json
echo "stamp-twice: PASS - $id2, $(printf '%s\n' "$third" | wc -l) files byte-identical across three builds"
