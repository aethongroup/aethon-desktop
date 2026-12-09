#!/bin/bash
# usage: bash run.sh <test.py>   - starts the mock API + 6 sites, runs the test, stops everything
cd "$(dirname "$0")"
python3 mock_api.py >/dev/null 2>&1 & P0=$!
PIDS="$P0"
for pair in site_orig:8001 site_patched:8002 site_csp_orig:8003 site_csp_patched:8004 site_guard_orig:8005 site_guard_patched:8006; do
  (cd "${pair%%:*}" && python3 -m http.server "${pair##*:}" --bind 127.0.0.1 >/dev/null 2>&1) & PIDS="$PIDS $!"
done
sleep 1.5
timeout 300 python3 "$@"; RC=$?
kill $PIDS 2>/dev/null; pkill -f "http.server 800" 2>/dev/null; pkill -f mock_api.py 2>/dev/null; pkill -x geckodriver 2>/dev/null
exit $RC
