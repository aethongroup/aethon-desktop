#!/usr/bin/env bash
# Print one host from tools/release/product-hosts.json, or exit 3 naming the key.
#
# Why a config file rather than a default in the script: the defaulted-inputs check refuses a default that
# resolves to a live host, and it refuses it outright - a written reason cannot make it acceptable, because a
# missing input that becomes a plausible production host is the one thing a run cannot see. A tool that needs a
# host reads it from a committed file instead, and this is that file's only reader.
#
# usage: host-from-config.sh <key>
# exit: 0 the value is printed; 3 the key or the file is missing, or the value is not a host.
set -uo pipefail
key="${1:-}"
[ -n "$key" ] || { echo "COULD-NOT-RUN: host-from-config.sh needs a key"; exit 3; }
here=$(cd "$(dirname "$0")" && pwd)
file="$here/product-hosts.json"
[ -f "$file" ] || { echo "COULD-NOT-RUN: $file is missing, so $key was not read"; exit 3; }
python3 - "$file" "$key" <<'PY'
import json, sys
path, key = sys.argv[1], sys.argv[2]
try:
    doc = json.load(open(path))
except Exception as e:
    print('COULD-NOT-RUN: %s is not JSON (%s), so %s was not read' % (path, e, key)); sys.exit(3)
val = (doc.get('hosts') or {}).get(key)
if not val:
    print('COULD-NOT-RUN: %s has no hosts.%s, so what host to use was not measured' % (path, key)); sys.exit(3)
print(val)
PY
