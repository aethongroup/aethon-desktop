#!/bin/bash
# Build gate: refuse to sign an APK that would fail at runtime.
# See check_links.py for what it checks and why (1.0.0 shipped a missing jar).
# Usage: check-links.sh <apk> <jar> [jar...]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
exec python3 "$HERE/check_links.py" "$@"
