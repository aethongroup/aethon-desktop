#!/usr/bin/env bash
# Builds the deploy zip from this tree. Nothing is hand-assembled outside it.
set -euo pipefail
cd "$(dirname "$0")"
node check/routes.mjs
rm -rf deploy/public
cp -r app deploy/public
cp server/room-server.js deploy/room-server.js
cp SHELLS.md deploy/SHELLS.md
(cd deploy && zip -qr ../alhayat-room-deploy.zip . -x 'node_modules/*')
echo "built alhayat-room-deploy.zip"
