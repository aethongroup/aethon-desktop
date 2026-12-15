#!/usr/bin/env bash
# Planted cases for lane_url: the shape that broke (a scheme already in the variable), the bare host,
# a trailing slash, and a path without its leading slash.
set -uo pipefail
cd "$(dirname "$0")"
. ./lane-url.sh
fail=0
check() { if [ "$3" = "$2" ]; then echo "PASS: $1"; else echo "FAIL: $1 (wanted '$2', got '$3')"; fail=1; fi; }
check "the variable already carries the scheme" "https://h.example/version/x" "$(lane_url https://h.example /version/x)"
check "a bare host"                             "https://h.example/version/x" "$(lane_url h.example /version/x)"
check "a host with a trailing slash"            "https://h.example/version/x" "$(lane_url https://h.example/ /version/x)"
check "a path without its slash"                "https://h.example/version/x" "$(lane_url h.example version/x)"
check "http in the variable becomes https"      "https://h.example/version/x" "$(lane_url http://h.example /version/x)"
[ "$fail" = "0" ] && echo "lane url: 5 passed" || { echo "lane url: FAILED"; exit 1; }
