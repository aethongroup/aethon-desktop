#!/usr/bin/env bash
# Builds the deploy zip from this tree. Nothing is hand-assembled outside it.
set -euo pipefail
cd "$(dirname "$0")"
node check/routes.mjs
rm -rf deploy/public
cp -r app deploy/public
# The build stamp: the served page names itself and the version it is, taken from version.json
# so the version is typed once. An installed app says which served page it wraps; the shared
# desktop release refuses to package a page it cannot identify.
node -e '
const fs = require("fs");
const v = JSON.parse(fs.readFileSync("app/version.json", "utf8")).version;
const p = "deploy/public/index.html";
let s = fs.readFileSync(p, "utf8");
if (s.indexOf("name=\"build\"") !== -1) throw new Error("build stamp found in app/index.html - it must come from version.json only");
if (s.indexOf("</head>") === -1) throw new Error("no </head> in index.html to carry the build stamp");
s = s.replace("</head>", `<meta name="build" content="alhayat-room-web-${v}">` + "\n" + "</head>");
fs.writeFileSync(p, s);
console.log("build stamp: alhayat-room-web-" + v);
'
cp server/room-server.js deploy/room-server.js
cp SHELLS.md deploy/SHELLS.md
(cd deploy && zip -qr ../alhayat-room-deploy.zip . -x 'node_modules/*')
echo "built alhayat-room-deploy.zip"
