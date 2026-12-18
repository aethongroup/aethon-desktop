#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
proof="$root/tools/release/verify-desktop-updater-assets.py"
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
printf 'fixture installer' > "$dir/fixture.exe"
sha=$(openssl dgst -sha512 -binary "$dir/fixture.exe" | base64 -w0)
cat >"$dir/latest.yml" <<MANIFEST
version: 2.6.24
files:
  - url: fixture.exe
    sha512: $sha
    size: 17
path: fixture.exe
sha512: $sha
releaseDate: '2026-12-18T17:15:56.000Z'
MANIFEST
python3 "$proof" "$dir" 2.6.24
if python3 "$proof" "$dir" 2.6.25; then exit 1; fi
printf 'changed installer' > "$dir/fixture.exe"
if python3 "$proof" "$dir" 2.6.24; then exit 1; fi
mv "$dir/fixture.exe" "$dir/other.exe"
if python3 "$proof" "$dir" 2.6.24; then exit 1; fi
