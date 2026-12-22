#!/usr/bin/env node
/* The page and the service worker have to name the same build.
 *
 * A deploy that changes the page and leaves sw.js's cache name alone gives the browser no reason to
 * install a new worker, and this worker is cache-first: a phone that had the old shell keeps serving
 * it, however good the new build is. So the built output is read here, and a disagreement stops the
 * deploy naming both numbers rather than shipping a build that cannot arrive.
 *
 * Usage: node check/build-stamp.mjs [dir]        (default: deploy/public)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || "deploy/public";
const page = readFileSync(join(dir, "index.html"), "utf8");
const sw = readFileSync(join(dir, "sw.js"), "utf8");

const pageStamp = (page.match(/<meta name="build" content="([^"]*)"/) || [])[1];
const versionLine = (sw.match(/const VERSION = "([^"]*)";/) || [])[1];
const derivesCache = /const CACHE = "alhayat-" \+ VERSION;/.test(sw);

const fails = [];
if (!pageStamp) fails.push('the built page carries no <meta name="build">, so it names no build at all');
if (!versionLine) fails.push('the built sw.js carries no const VERSION line');
if (versionLine === "__BUILD__") fails.push('the built sw.js still carries the placeholder __BUILD__, so this deploy never stamped it');
if (versionLine && !derivesCache) fails.push(`the built sw.js names VERSION=${versionLine} but does not derive the cache name from it`);
const want = pageStamp ? pageStamp.replace(/^alhayat-room-web-/, "") : null;
/* THE CACHE NAME MUST BEGIN WITH THE PAGE'S VERSION, not equal it. Since 2026-12-22 the name carries a hash
   of the built payload after the version (1.5.132-d9cfa80c), so that a deploy which changes a file without
   bumping the number still installs a new worker. Equality was the old rule and it is now the wrong one; the
   prefix is the part that has to agree, and the suffix is what makes a stale build impossible to keep. */
if (want && versionLine && versionLine !== "__BUILD__" && versionLine !== want && !versionLine.startsWith(want + "-")) {
  fails.push(`the page is ${pageStamp} but the service worker cache is alhayat-${versionLine}: the cache name must begin with the page's version, or a phone that cached the old shell would never install this build`);
}

if (fails.length) {
  for (const f of fails) console.error("FAIL: " + f);
  process.exit(1);
}
console.log(`build stamp ok: page ${pageStamp} and service worker cache alhayat-${versionLine} name the same build`);
