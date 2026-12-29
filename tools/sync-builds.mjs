#!/usr/bin/env node
// Stamp the EON web shell for the bytes that are about to be packaged.
//
// Three things move together, in this order, because each one depends on the
// one before it:
//
//   1. every shell asset's ?v= in index.html becomes the first eight hex digits
//      of that file's SHA-256, so a changed file is a changed URL and a stale
//      cached copy cannot be served for it
//   2. the service worker's precache list is stamped from that index, so the
//      worker caches exactly the URLs the page asks for - the defect that made
//      EON's first offline test pass on the WebView's HTTP cache instead of the
//      worker's cache was a precache list that named none of them
//   3. the cache name becomes eon-<build>-<hash8>, where the hash covers the
//      stamped index and the shell hashes, so a real build change drops the old
//      cache in activate() instead of waiting for a revalidation to catch up
//
// --check verifies the tree is already stamped and exits non-zero instead of
// repairing it, so a build can fail rather than silently rewrite.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
const HERE = dirname(fileURLToPath(import.meta.url));
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.env.EON_ROOT || "eon-android-src/www";

/* THE WIDTH OF THE CONTENT ID IS THE PRODUCT'S, AND THE RECORD DECIDES IT - the rule tools/release/build-id.py
   has followed since it landed (it reads content-id.json from beside itself). This file carried its own eight
   at sha8 and at the build id, so the APK's build meta disagreed with the declaration and
   tools/payload-stamp-check.mjs - which does read the record - refused the package. Measured 2026-12-29 on
   EON 1.12.38, step 15: "the packaged page's build meta is <meta name="build" content="1.12.38+e2be3796">, not
   1.12.38+<12 hex> (width declared in tools/release/content-id.json)". A stamper that carries its own width is
   a second declaration of one fact, and the two are free to disagree - which is what happened.
   The ?v= values stay at eight: they version one file against its own hash, they are not the build's identity,
   and payload-stamp-check asserts eight for them on purpose. */
const CONTENT_ID_FILE = process.env.SYNC_BUILDS_CONTENT_ID || join(HERE, "release", "content-id.json");
const CONTENT_ID = JSON.parse(readFileSync(CONTENT_ID_FILE, "utf8"));
const PRODUCT = process.env.SYNC_BUILDS_PRODUCT || "eon";
const ID_HEX = Number(Object.prototype.hasOwnProperty.call(CONTENT_ID.products || {}, PRODUCT)
  ? CONTENT_ID.products[PRODUCT]
  : CONTENT_ID.hex);
if (!Number.isInteger(ID_HEX) || ID_HEX < 4 || ID_HEX > 64) {
  console.error(`sync-builds: content-id.json declares ${JSON.stringify(ID_HEX)} for ${PRODUCT}, which is not a width this stamper will write`);
  process.exit(3);
}
/* --print-id-width: the width this stamper will use, so a test can hold it to the declaration without
   building a tree. It prints one number and nothing else. */
if (process.argv.includes("--print-id-width")) {
  process.stdout.write(`${ID_HEX}\n`);
  process.exit(0);
}
const idHex = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, ID_HEX);

// The stamp has to cover every file the build ships, and it used to cover four:
// eon.css, eon-open.js, federation-crypto.js and eon.js. A change to anything else - a
// worker, a data file, a stylesheet a script pulls in - left the build identity identical,
// so "the stamp changed, therefore the deploy landed" passed on a build the stamp had never
// looked at. (The Nur agent found the same shape in its own stamp tonight.) index.html and
// sw.js are the two files this script rewrites, so they are the only ones left out: their
// content is derived from the hashes below, and both are asserted separately.
const SKIP = new Set(["index.html", "sw.js"]);
function shippedFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...shippedFiles(p));
    else out.push(relative(ROOT, p).split(sep).join("/"));
  }
  return out.sort();
}
const SHIPPED = shippedFiles(ROOT).filter((n) => !SKIP.has(n));

// The files the page itself loads are the ones that get a ?v= tag: read from the page, not
// from a list, for the same reason.
const html0 = readFileSync(join(ROOT, "index.html"), "utf8");
const SHELL = [...new Set([...html0.matchAll(/(?:src|href)\s*=\s*"([^"?#]+\.[a-z0-9]+)\?v=[^"]*"/gi)]
  .map((m) => m[1])
  .filter((n) => !/^(?:[a-z]+:|\/\/|\/)/i.test(n) && /\.(?:js|css)$/i.test(n))
  .map((n) => n.replace(/^\.\//, ""))
  .filter((n) => !SKIP.has(n)))];
if (!SHELL.length) {
  console.error("FAIL: index.html names no script or style, so there is nothing to stamp");
  process.exit(1);
}

const args = process.argv.slice(2);
const check = args.includes("--check");
const buildArg = args.indexOf("--build");
let build = process.env.EON_BUILD || "";
if (buildArg !== -1 && args[buildArg + 1]) build = args[buildArg + 1];
/* No --build means the site tree, and the site's build id is the tree's own bytes rather than the app
   version. It was a typed number ("0.91") until 12 Dec 2026, which made cache invalidation depend on
   somebody remembering to change it in three files. The derivation is tools/release/build-id.py - the
   same definition every other product uses - so the site and the payload cannot disagree about what
   the build is. An APK still passes --build and keeps its own <version>+<hash8> identity, which the
   note below calls the one stamp allowed to differ from the site. */
const siteMode = !build && buildArg === -1 && !process.env.EON_BUILD;
if (!build) {
  if (siteMode) {
    const derived = execFileSync("python3", [join(HERE, "release", "build-id.py"), "eon", "--from-tree", ROOT], { encoding: "utf8" }).trim();
    if (!/^v[0-9a-z]+$/.test(derived)) {
      console.error(`sync-builds: the derivation answered "${derived}", which is not an id - an unmeasured build and a build id must not look the same`);
      process.exit(3);
    }
    build = derived;
  } else {
    try {
      build = JSON.parse(readFileSync("eon-android-src/package.json", "utf8")).version || "";
    } catch {
      build = "";
    }
  }
}
if (!build) build = "0.0.0";

const sha8 = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 8);


const index = join(ROOT, "index.html");
const swPath = join(ROOT, "sw.js");
let html = readFileSync(index, "utf8");
const sw = readFileSync(swPath, "utf8");

const problems = [];
// The page must be able to say which build it is, so an APK can be asked
// rather than inferred from a filename. The value is the same identity the
// worker's cache carries: <version>+<hash8>.
const metaRe = /<meta name="build" content="([^"]*)">/;
const hashes = {};
for (const name of SHELL) {
  const bytes = readFileSync(join(ROOT, name));
  hashes[name] = sha8(bytes);
}
const shippedHashes = SHIPPED.map((n) => `${n}:${sha8(readFileSync(join(ROOT, n)))}`);

// The page's build identity is the app's, not the payload's: <app version>+<hash of what this APK
// packages>. It is the one stamp allowed to differ from the site.
const nameHash = idHex(Buffer.from(build + "|" + shippedHashes.join(","), "utf8"));

// 1. index.html versions
let stamped = html;
for (const name of SHELL) {
  const re = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\?v=([0-9a-zA-Z]+)`, "g");
  const want = `${name}?v=${hashes[name]}`;
  const found = [...html.matchAll(re)].map((m) => m[0]);
  if (found.length === 0) problems.push(`index.html does not load ${name}`);
  for (const f of found) {
    if (f !== want) problems.push(`index.html loads ${f}, the file's hash is ${want}`);
  }
  stamped = stamped.replace(re, want);
}

// 2. precache list, from the stamped index
const urls = ["./", ...SHELL.map((n) => `${n}?v=${hashes[n]}`)];
const precache = `['${urls.join("', '")}']`;
const precacheRe = /Promise\.all\(\[[^\]]*\]\.map/;
const currentPrecache = sw.match(precacheRe);
if (!currentPrecache) {
  problems.push("sw.js has no Promise.all([...]) precache list");
} else {
  const listLine = `Promise.all(${precache}.map`;
  if (currentPrecache[0] !== listLine) problems.push(`sw.js precaches ${currentPrecache[0].slice(0, 90)}..., the stamped list is ${precache}`);
}

// 3. cache name - the payload's own, read from the payload's version.json
// The name identifies the bytes being cached, so it is a property of the payload and not of the
// app that packages it. 1.12.15 shipped 'eon-1.12.15-5aef45ab' around a payload whose own
// version.json said 'eon-0.88-854a9f61', which is what the site serves: same bytes, two names.
// Reading it also removes the need to reproduce the build's file set, which is not the packaged
// file set - Capacitor adds cordova.js and cordova_plugins.js after this script runs, so a name
// recomputed from the packaged tree can never equal the one the payload already carries.
const payloadVersion = JSON.parse(readFileSync(join(ROOT, "version.json"), "utf8"));
const cacheName = payloadVersion.cache || "";
if (!/^(?:eon-[0-9.]+-[0-9a-f]{8}|eon-v[0-9a-z]+)$/.test(cacheName)) {
  problems.push(`version.json names no usable cache ('${cacheName}'), so the worker cannot be named for its payload`);
}
const cacheRe = /var CACHE = '[^']*';/;
const currentCache = sw.match(cacheRe);
if (!currentCache) problems.push("sw.js has no var CACHE");
else if (cacheName && currentCache[0] !== `var CACHE = '${cacheName}';`) problems.push(`sw.js cache name is ${currentCache[0]}, the payload's own is '${cacheName}'`);

// 4. the build identity in the page
/* The site names its build with the id alone: the id already covers the bytes, so appending a second
   hash of the same bytes would be two names for one fact. The APK keeps <version>+<hash8>. */
const buildId = siteMode ? build : `${build}+${nameHash}`;
const metaLine = `<meta name="build" content="${buildId}">`;
const metaFound = stamped.match(metaRe);
if (!metaFound) {
  const anchor = /<meta name="theme-color"[^>]*>\n/;
  if (anchor.test(stamped)) stamped = stamped.replace(anchor, (m) => m + metaLine + "\n");
  else stamped = stamped.replace(/<head>/i, (m) => m + "\n" + metaLine);
  problems.push(`index.html had no <meta name="build">, added ${buildId}`);
} else if (metaFound[1] !== buildId) {
  problems.push(`index.html says build ${metaFound[1]}, this build is ${buildId}`);
  stamped = stamped.replace(metaRe, metaLine);
}

if (check) {
  if (problems.length) {
    console.error("sync-builds --check: the tree is not stamped for its bytes");
    for (const p of problems) console.error("  " + p);
    process.exit(1);
  }
  console.log(`sync-builds: stamped - cache ${cacheName}, build ${buildId}`);
  for (const n of SHELL) console.log(`  ${n}?v=${hashes[n]}`);
  process.exit(0);
}

if (problems.length) {
  console.log("sync-builds: stamping");
  for (const p of problems) console.log("  fixed: " + p);
}

let newSw = sw.replace(precacheRe, `Promise.all(${precache}.map`).replace(cacheRe, `var CACHE = '${cacheName}';`);
writeFileSync(index, stamped);
writeFileSync(swPath, newSw);

// prove it: the written files must pass --check
const verifyHtml = readFileSync(index, "utf8");
const verifySw = readFileSync(swPath, "utf8");
const stillWrong = [];
for (const name of SHELL) {
  if (!verifyHtml.includes(`${name}?v=${hashes[name]}`)) stillWrong.push(`index.html lost ${name}?v=${hashes[name]}`);
}
if (!verifySw.includes(`var CACHE = '${cacheName}';`)) stillWrong.push("sw.js did not take the cache name");
if (!verifySw.includes(precache)) stillWrong.push("sw.js did not take the precache list");
if (!verifyHtml.includes(metaLine)) stillWrong.push(`index.html did not take ${metaLine}`);
if (stillWrong.length) {
  console.error("sync-builds: the written tree does not read back");
  for (const p of stillWrong) console.error("  " + p);
  process.exit(1);
}
console.log(`sync-builds: stamped - cache ${cacheName}, build ${buildId}`);
for (const n of SHELL) console.log(`  ${n}?v=${hashes[n]}`);
console.log(`  precache: ${urls.join(" ")}`);
