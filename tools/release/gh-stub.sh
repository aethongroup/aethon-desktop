#!/usr/bin/env bash
# A stub `gh` for android-follow.test.sh. It keeps all state in $STUB_STATE:
#   body            the desktop release's body
#   dispatched      one line per workflow run dispatched
#   releases        one tag per line that "exists"
#   fail_edit       if present, `release edit` fails
set -uo pipefail
S="${STUB_STATE:?STUB_STATE not set}"
mkdir -p "$S"

cmd="$1 $2"; shift 2 || true
case "$cmd" in
  "release view")
    tag="$1"; shift
    # existence probe (no --json) vs body read (--json body)
    if printf '%s\n' "$@" | grep -q -- '--json'; then
      if grep -qx "$tag" "$S/releases" 2>/dev/null; then
        cat "$S/body" 2>/dev/null || true
        exit 0
      fi
      echo "release not found" >&2; exit 1
    fi
    grep -qx "$tag" "$S/releases" 2>/dev/null && exit 0
    echo "release not found" >&2; exit 1
    ;;
  "release edit")
    tag="$1"; shift
    if [ -f "$S/fail_edit" ]; then echo "edit refused" >&2; exit 1; fi
    while [ $# -gt 0 ]; do
      case "$1" in --notes) printf '%s' "$2" > "$S/body"; shift 2;; *) shift;; esac
    done
    exit 0
    ;;
  "release list")
    cat "$S/releases" 2>/dev/null | while read -r t; do printf '%s\n' "$t"; done
    exit 0
    ;;
  "workflow run")
    wf="$1"; shift
    printf '%s %s\n' "$wf" "$*" >> "$S/dispatched"
    exit 0
    ;;
  *)
    echo "stub gh: unsupported: $cmd" >&2; exit 1
    ;;
esac
