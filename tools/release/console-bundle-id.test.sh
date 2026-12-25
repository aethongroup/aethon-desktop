#!/usr/bin/env bash
# console-bundle-id.test.sh - the Worker's `bundle` field is real only if a SRC-ONLY change moves it and
# leaves the page's `version` alone. That is the whole point of the field: before it, a handler or a route
# could change and the console still answered the same version, because the only identity it carried was
# the page's digest.
#
# What this does, and why it is a build rather than a grep: it builds the tree twice - once as it stands,
# once in a detached worktree with one comment line appended to a src file that is not the page - and
# compares the two bundles' own ids and page stamps. A grep for the field name would pass on a build that
# writes the same number twice.
set -u
cd "$(dirname "$0")/../.." || exit 1
WT=$(mktemp -d)
trap 'git worktree remove --force "$WT" >/dev/null 2>&1; rm -rf "$WT"' EXIT

id_of() { sed -n 's/.*var IDENT_BUNDLE_SHA = "\([0-9a-f]\{64\}\)".*/\1/p' "$1" | head -1; }
stamp_of() { sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' "$1" | head -1; }

node ident-console/build.mjs --bundle-out /tmp/cbid-a.mjs >/tmp/cbid-a.log 2>&1 || { echo "FAIL: the tree does not build"; tail -3 /tmp/cbid-a.log; exit 1; }

git worktree add --detach "$WT" HEAD >/dev/null 2>&1 || { echo "FAIL: could not make a worktree at HEAD"; exit 1; }
# The worktree is HEAD; this test runs against the working tree, so the two files this change touches are
# copied across. Without this the second build is the OLD builder and its "no id at all" would pass a
# "the id moved" comparison by being empty - which is exactly the shape of a test that proves nothing.
cp ident-console/build.mjs "$WT/ident-console/build.mjs"
cp ident-console/src/214-buildDoc.mjs "$WT/ident-console/src/214-buildDoc.mjs"
printf '\n// src-only change: this line moves the Worker and touches no page byte\n' >> "$WT/ident-console/src/212-handler.mjs"
( cd "$WT" && node ident-console/build.mjs --bundle-out /tmp/cbid-b.mjs >/tmp/cbid-b.log 2>&1 ) || { echo "FAIL: the modified tree does not build"; tail -3 /tmp/cbid-b.log; exit 1; }

A_ID=$(id_of /tmp/cbid-a.mjs); B_ID=$(id_of /tmp/cbid-b.mjs)
A_ST=$(stamp_of /tmp/cbid-a.mjs); B_ST=$(stamp_of /tmp/cbid-b.mjs)

rc=0
[ -n "$A_ID" ] && echo "PASS: the built Worker carries its own id ($A_ID)" || { echo "FAIL: the built Worker carries no IDENT_BUNDLE_SHA"; rc=1; }
[ -n "$B_ID" ] || { echo "FAIL: the second build carries no id at all, so this comparison proved nothing"; exit 1; }
[ "$A_ID" != "$B_ID" ] && echo "PASS: a src-only change moves the Worker's id ($A_ID -> $B_ID)" || { echo "FAIL: a src-only change left the Worker's id at $A_ID, so the field is not derived from the bytes"; rc=1; }
[ -n "$A_ST" ] && [ "$A_ST" = "$B_ST" ] && echo "PASS: the page stamp is unchanged by a src-only change ($A_ST), so version and bundle are different facts" || { echo "FAIL: the page stamp moved with a src-only change ($A_ST -> $B_ST)"; rc=1; }
[ "$A_ID" != "$A_ST" ] && echo "PASS: version ($A_ST) and bundle ($A_ID) are not the same number" || { echo "FAIL: version and bundle are the same value, so one of them is not what it claims"; rc=1; }
exit $rc
