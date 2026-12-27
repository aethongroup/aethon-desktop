#!/usr/bin/env node
/* The page and the service worker have to name the same build.
 *
 * A deploy that changes the page and leaves sw.js's cache name alone gives the browser no reason to
 * install a new worker, and this worker is cache-first: a phone that had the old shell keeps serving
 * it, however good the new build is. So the built output is read here, and a disagreement stops the
 * deploy naming both numbers rather than shipping a build that cannot arrive.
 *
 * SINCE 2026-12-27 THE PAGE NAMES A CONTENT ID, NOT ITS RELEASE NUMBER. The fleet's served-document
 * checker reds a page that prints a display stamp where a content id belongs, so build.sh writes the id
 * derived by tools/release/build-id.py into <meta name="build"> and keeps the release number in the
 * alhayat-web marker beside it. That moves this check's question: the page's stamp is compared with the
 * build field of the version document the same deploy writes (one derivation, two readers), and the
 * worker's cache name is required to carry that same id after the version. The version is read from the
 * document rather than from the page, because the page no longer prints it in a form this check could
 * compare against a cache name that also carries a payload hash.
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
if (versionLine === "__BUILD__") fails.push('the built sw.js still carries the placeholder __BUILD__, so this deploy never stamped it');
if (versionLine && !derivesCache) fails.push(`the built sw.js names VERSION=${versionLine} but does not derive the cache name from it`);

/* THE ID, IN THE SHAPE THE FLEET DECLARES. content-id.json owns the width so no checker types it; this one
   only refuses a stamp that is obviously not an id (a release number, a word), because a page printing
   alhayat-room-web-1.5.320 is the exact defect this check was moved for. */
const CONTENT_ID = /^v[0-9a-f]{7,}$/;
if (pageStamp && !CONTENT_ID.test(pageStamp)) {
  fails.push(`the page's build stamp is ${JSON.stringify(pageStamp)}, which is a display stamp and not a content id - a page names the build it is, and the release number lives in the alhayat-web marker and version.json`);
}

/* THE DOCUMENT THE SAME DEPLOY WRITES HAS TO AGREE WITH THE PAGE. Two readers of one derivation cannot
   disagree unless the derivation ran twice, and that is what this catches. */
let doc = null;
try {
  doc = JSON.parse(readFileSync(join(dir, "version", "web.json"), "utf8"));
} catch (e) {
  fails.push(`the built version/web.json could not be read (${e.message}), so the page's stamp was compared with nothing`);
}
if (doc) {
  if (!doc.build) fails.push('the built version/web.json carries no build, so the page names a build the document does not');
  else if (pageStamp && doc.build !== pageStamp) fails.push(`the page says it is ${pageStamp} and version/web.json says the build is ${doc.build}: the page and the document it is served with disagree`);
  if (!doc.version) fails.push('the built version/web.json carries no version, so the cache name cannot be held to the release it belongs to');
  else if (versionLine && versionLine !== "__BUILD__") {
    /* THE CACHE NAME BEGINS WITH THE RELEASE AND CARRIES THE ID. Since 2026-12-27 the name is
       <version>-<content id>-<payload hash>: the release first so a human reading sw.js still sees which cut
       this is, the id so the host names one build the way the page does, the hash so a deploy that changes a
       generated file without moving the tree still installs a new worker. */
    const wantPrefix = doc.version + "-";
    if (!versionLine.startsWith(wantPrefix)) {
      fails.push(`the page is release ${doc.version} but the service worker cache is alhayat-${versionLine}: the cache name must begin with the release, or a phone that cached the old shell would never install this build`);
    } else if (pageStamp && !versionLine.includes("-" + pageStamp + "-") && !versionLine.endsWith("-" + pageStamp)) {
      fails.push(`the page says it is ${pageStamp} but the service worker cache is alhayat-${versionLine}, which does not carry that id: the two names describe one build or the phone cannot tell which one it holds`);
    }
  }
}

if (fails.length) {
  for (const f of fails) console.error("FAIL: " + f);
  process.exit(1);
}
console.log(`build stamp ok: page ${pageStamp} is the build version/web.json names, and the service worker cache alhayat-${versionLine} carries it`);
