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
# The service worker names the same build, from the same file. A cache name typed by hand is how the
# room once shipped a new page behind a worker that still said alhayat-1.5.11: the browser had no
# reason to install it, and the cache-first handler kept serving the old shell.
node -e '
const fs = require("fs");
const v = JSON.parse(fs.readFileSync("app/version.json", "utf8")).version;
const src = fs.readFileSync("app/sw.js", "utf8");
const m = src.match(/const VERSION = "([^"]*)";/);
if (!m) throw new Error("app/sw.js carries no VERSION line for the build to fill");
if (m[1] !== "__BUILD__") throw new Error("app/sw.js names VERSION=" + m[1] + " by hand while the page is " + v + ": the cache name must come from app/version.json, or a deploy leaves the browser no reason to install a new worker");
const out = "deploy/public/sw.js";
const s = fs.readFileSync(out, "utf8");
const line = "const VERSION = \"__BUILD__\";";
if (s.indexOf(line) === -1) throw new Error("the copied sw.js lost its placeholder before the build could fill it");
fs.writeFileSync(out, s.replace(line, "const VERSION = \"" + v + "\";"));
console.log("service worker cache: alhayat-" + v);
'
# The page names its own version, from the same file. Until 2026-12-16 APP_VERSION was typed by hand and
# the live page shipped "1.5.11" while version.json said 1.5.16, so the site showed a permanent "update
# ready" banner and Settings showed a version that was not the one it was. The source carries a
# placeholder; a literal there is a version typed twice, which is how the two drifted apart.
node -e '
const fs = require("fs");
const v = JSON.parse(fs.readFileSync("app/version.json", "utf8")).version;
const src = fs.readFileSync("app/app.js", "utf8");
const m = src.match(/const APP_VERSION = "([^"]*)";/);
if (!m) throw new Error("app/app.js carries no APP_VERSION line for the build to fill");
if (m[1] !== "__BUILD__") throw new Error("app/app.js names APP_VERSION=" + m[1] + " by hand while the page is " + v + ": it must come from app/version.json, or the page and the feed disagree again");
const out = "deploy/public/app.js";
const s = fs.readFileSync(out, "utf8");
const line = "const APP_VERSION = \"__BUILD__\";";
if (s.indexOf(line) === -1) throw new Error("the copied app.js lost its APP_VERSION placeholder before the build could fill it");
fs.writeFileSync(out, s.replace(line, "const APP_VERSION = \"" + v + "\";"));
if (fs.readFileSync(out, "utf8").indexOf("__BUILD__") !== -1) throw new Error("the built app.js still carries a placeholder");
console.log("page version: " + v);
'
node check/build-stamp.mjs deploy/public
cp server/room-server.js deploy/room-server.js
cp SHELLS.md deploy/SHELLS.md
(cd deploy && zip -qr ../alhayat-room-deploy.zip . -x 'node_modules/*')
echo "built alhayat-room-deploy.zip"
