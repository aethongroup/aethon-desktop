#!/usr/bin/env bash
# Kept as a caller, because this path is named in run logs, in the deploy workflow's history and in the
# lessons file. The comparison itself moved to tools/release/web-bytes-guard.sh when the same defect turned
# up on CORTEX's and PRISM's web trees: one rule, one file, three callers, rather than three copies of a
# comparison that can drift apart.
#
#   bash tools/release/lucid-bytes-guard.sh          # same as web-bytes-guard.sh lucid
#   LUCID_SITE=... LUCID_TREE=... PREVIEW=1         # the same overrides the shared guard takes
#
# Exit: 0 the bytes and the version agree with the site, or the bytes did not move
#       1 the bytes move and the version does not
#       3 nothing could be read, so nothing was compared
set -uo pipefail
args=(lucid)
[ -n "${LUCID_SITE:-}" ] && args+=(--site "$LUCID_SITE")
[ -n "${LUCID_TREE:-}" ] && args+=(--tree "$LUCID_TREE")
[ "${PREVIEW:-0}" = "1" ] && args+=(--preview)
exec bash "$(dirname "$0")/web-bytes-guard.sh" "${args[@]}"
