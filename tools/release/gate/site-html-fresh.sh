#!/bin/sh
# Is the recorded ORION shell snapshot older than the deployed shell?
#
# This is the gate, not the recorder. tools/release/record-site-html.mjs keeps site.html a copy of the
# deployed shell on a schedule; this is the row that goes red when it has not. A snapshot with a writer
# and no gate is a snapshot that can be a week behind while every run is green - which is exactly what
# site.html was before it had a writer at all.
#
# It answers one question and one only: is the file on disk byte-for-byte what the host serves now? It
# does not write, does not fetch a second time, and does not care why they differ. The recorder's own
# --check is the same question; this wrapper exists so a workflow can call a gate by name and so the
# message names the remedy.
#
# Exit codes:
#   0  the snapshot is the deployed shell
#   1  the snapshot is behind the deployed shell - run the recorder
#   2  the host could not be asked, or answered with something that is not the shell (COULD-NOT-RUN)
#
# usage: tools/release/gate/site-html-fresh.sh [--url <url>]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
cd "$ROOT" || exit 2

out=$(node tools/release/record-site-html.mjs --check "$@" 2>&1)
rc=$?
printf '%s\n' "$out"
case "$rc" in
  0) echo "site-html-fresh: ok - site.html is the deployed shell"; exit 0 ;;
  1) echo "site-html-fresh: FAIL - the recorded snapshot is older than the deployed shell; run node tools/release/record-site-html.mjs and commit site.html with tools/release/site-html-record.json"; exit 1 ;;
  *) echo "site-html-fresh: COULD-NOT-RUN - the recorder could not read the shell (exit $rc); an unread page is not a clean one"; exit 2 ;;
esac
