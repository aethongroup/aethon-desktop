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
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.env.EON_ROOT || "eon-android-src/www";
const SHELL = ["eon.css", "eon-open.js", "federation-crypto.js", "eon.js"];

const args = process.argv.slice(2);
const check = args.includes("--check");
const buildArg = args.indexOf("--build");
let build = process.env.EON_BUILD || "";
if (buildArg !== -1 && args[buildArg + 1]) build = args[buildArg + 1];
if (!build) {
  try {
    build = JSON.parse(readFileSync("eon-android-src/package.json", "utf8")).version || "";
  } catch {
    build = "";
  }
}
if (!build) build = "0.0.0";

const sha8 = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 8);

const index = join(ROOT, "index.html");
const swPath = join(ROOT, "sw.js");
let html = readFileSync(index, "utf8");
const sw = readFileSync(swPath, "utf8");

const problems = [];
const hashes = {};
for (const name of SHELL) {
  const bytes = readFileSync(join(ROOT, name));
  hashes[name] = sha8(bytes);
}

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

// 3. cache name
const nameHash = sha8(Buffer.from(stamped + "|" + SHELL.map((n) => hashes[n]).join(","), "utf8"));
const cacheName = `eon-${build}-${nameHash}`;
const cacheRe = /var CACHE = '[^']*';/;
const currentCache = sw.match(cacheRe);
if (!currentCache) problems.push("sw.js has no var CACHE");
else if (currentCache[0] !== `var CACHE = '${cacheName}';`) problems.push(`sw.js cache name is ${currentCache[0]}, the stamped name is '${cacheName}'`);

if (check) {
  if (problems.length) {
    console.error("sync-builds --check: the tree is not stamped for its bytes");
    for (const p of problems) console.error("  " + p);
    process.exit(1);
  }
  console.log(`sync-builds: stamped - cache ${cacheName}`);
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
if (stillWrong.length) {
  console.error("sync-builds: the written tree does not read back");
  for (const p of stillWrong) console.error("  " + p);
  process.exit(1);
}
console.log(`sync-builds: stamped - cache ${cacheName}`);
for (const n of SHELL) console.log(`  ${n}?v=${hashes[n]}`);
console.log(`  precache: ${urls.join(" ")}`);
