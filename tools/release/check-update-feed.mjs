#!/usr/bin/env node
/* THE UPDATE FILE MUST NAME A FILE THE RELEASE ACTUALLY CARRIES.
 *
 * electron-updater reads latest.yml, takes its `path` (and every `files[].url`) and fetches that asset from the
 * same release. Measured 2026-12-23 on alhayat-room-desktop-v1.5.75: latest.yml named "Al-Hayat Room-1.5.75-x64.exe"
 * with spaces, the release carried "Al-Hayat.Room-1.5.75-x64.exe" with dots, and the updater's own URL answered
 * 404 - so every installed copy of that build could never update itself.
 *
 * The check that was supposed to catch it, inside desktop-release.yml, was
 *     grep -qE -- "- url: $EXE_RE$" latest.yml
 * built from the same $EXE variable that wrote the line. A pattern made from the value it checks can never fail,
 * which is the same defect class as a check that reads exit 3 as success.
 *
 * So this reads the OTHER side: the asset list the release publishes, from the API, and compares. It runs on every
 * published release and can be pointed at one release on demand.
 *
 * usage: node tools/release/check-update-feed.mjs --repo owner/name --tag <tag>
 *        (GH_TOKEN or gh's own auth is used)
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const repo = arg("--repo", "aethongroup/aethon-desktop");
const tag = arg("--tag", "");
if (!tag) { console.error("usage: check-update-feed.mjs --repo owner/name --tag <tag>"); process.exit(2); }

/* A 403 FROM THE INSTALLATION IS NOT A FAILED CHECK. Measured 2026-12-23 07:45 on run 51278963778: this
   script raised "API rate limit exceeded for installation ... status 403" and the run went red as if
   alhayat-room-desktop-v1.5.82's update feed were wrong. A rate-limited run and a missing asset looked
   identical in the run list, which is how a real defect gets dismissed next time as "just the quota".
   main's instruction, 2026-12-23 09:47: a 403 prints as rate limited, not checked, and exits 3 - the same
   could-not-run the rest of this tree uses. */
const RATE_LIMITED = /rate limit|API rate limit exceeded|status 403/i;
function gh(args) {
  try {
    return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    const said = String((e && (e.stderr || e.stdout || e.message)) || "");
    if (RATE_LIMITED.test(said)) {
      console.error(`COULD-NOT-RUN: the GitHub API refused this check with a rate limit (gh ${args.slice(0, 2).join(" ")}), so ${tag} was not checked. That says nothing about the release or its update feed.`);
      process.exit(3);
    }
    throw e;
  }
}

/* THE RELEASE EVENT ALREADY CARRIES THE ASSETS, SO DO NOT ASK FOR THEM AGAIN. This runs on
   release:published, where the payload names the release and every asset it holds; re-querying
   repos/<repo>/releases/tags/<tag> spends a call from an installation quota shared by every workflow in
   the same window for an answer the event already gave. The API read stays as the fallback for a run that
   is not a release event (a hand dispatch, a re-run). */
let assets;
try {
  const payload = process.env.GITHUB_EVENT_PATH ? JSON.parse(require("node:fs").readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : null;
  const rel0 = payload && payload.release;
  if (rel0 && rel0.tag_name === tag && Array.isArray(rel0.assets)) {
    assets = new Set(rel0.assets.map((a) => a.name));
    console.log(`assets from the release event payload (${assets.size}), so no API read was made for them`);
  }
} catch { /* a payload that cannot be read is not an answer; the API read below is */ }
if (!assets) {
  const rel = JSON.parse(gh(["api", `repos/${repo}/releases/tags/${tag}`]));
  assets = new Set(rel.assets.map((a) => a.name));
}
/* NO latest.yml IS NOT THE SAME AS NO UPDATER, AND THE DIFFERENCE IS MEASURED INSIDE THE INSTALLERS.
 *
 * Two shapes ship in this fleet. A product on electron-updater reads latest.yml out of its own release. A product on
 * the fleet's own vendored updater - update-check.cjs, apply-update.cjs, updatelog.cjs, ota-card.js - does not read
 * latest.yml at all: it asks the Worker at https://datum-dl.pages.dev/version/<product>/<os> and takes the answer.
 * Measured from inside two shipped installers on 2026-12-24: FORGE 1.0.59 carries no electron-updater and no
 * node_modules at all, PRISM 1.0.155's app.asar is the same shape. So "carries no latest.yml" said about those two is
 * a true sentence with a false conclusion, and the check below used to draw exactly that conclusion - it printed "no
 * update feed to check" and left it there, which is a red nobody could see or a pass nobody earned, depending on how
 * it was read.
 *
 * So the question is now the one that matters: does the app carry an updater, and does THAT updater's document answer?
 * The shape is named in the output, and the only red is a release that neither shape can reach.
 */
/* A WEB PAYLOAD IS NOT AN INSTALLER, AND "WHICH UPDATER IT SHIPS" IS NOT A QUESTION ABOUT IT.
 *
 * Measured 2026-12-24 on lucid-web-v1.10.158-vb5d264c-sf869492: a web tree the site deploys and the router
 * serves, carrying a zip and its digest and nothing else. The check below asked which updater it ships and
 * reded it for carrying no latest.yml - a true sentence with a false conclusion, exactly the one this file's
 * own comment above warns about for FORGE and PRISM. Nothing installs a web zip: the page IS the app, and the
 * thing to compare for a web payload is its version.json against the site, which is a different check.
 *
 * So the question is asked only of a release that carries something an operating system installs. The test is
 * the assets, not the tag: a tag convention is a name, and the bytes are the evidence.
 */
const INSTALLABLE = /\.(exe|msi|dmg|pkg|AppImage|deb|rpm|snap|apk|appx|msix)$/i;
const installables = [...assets].filter((a) => INSTALLABLE.test(a));
const webOnly = assets.size > 0 && installables.length === 0;
const latest = assets.has("latest.yml") ? { name: "latest.yml" } : null;
if (!latest && webOnly) {
  console.log(`shape: a web payload - ${[...assets].join(", ")} and no installer, so no updater ships with it and there is nothing here to update`);
  console.log(`ok: ${tag}: nothing is installed from this release, so the updater question does not apply to it (its version.json against the site is the check that does)`);
  process.exit(0);
}
if (!latest && assets.size === 0) {
  console.error(`FAIL: ${tag} carries no assets at all, so there is nothing to install, nothing to serve and nothing to check`);
  process.exit(1);
}
if (!latest) {
  /* the shared updater's document, addressed the way the app addresses it */
  /* ANDROID IS AN OPERATING SYSTEM THIS FLEET SHIPS, AND ITS RELEASES CARRY NO latest.yml BY DESIGN: the phone
     app updates by reading the APK URL, not an electron-updater manifest. Measured 2026-12-24 on
     alhayat-room-android-v1.5.176, published with the APK and its sha256 and nothing else: this check called it a
     failure because the tag grammar below did not know the word android, and its message blamed the release for a
     file an Android release is not supposed to have. The question the check asks is the right one - does the
     updater the app actually carries answer - and /version/alhayat-room/android answers. */
  const m = /^(.+?)-(desktop|mac|win|windows|linux|android)-v(\d[\w.-]*)$/.exec(tag);
  const osFor = { desktop: "windows", win: "windows", windows: "windows", mac: "mac", linux: "linux", android: "android" };
  const product = m ? m[1] : "";
  const os = m ? (osFor[m[2]] || m[2]) : "";
  if (!product || !os) {
    console.error(`FAIL: ${tag} carries no latest.yml and its tag does not name a product and an os, so which updater it ships - and what that updater reads - cannot be told from the release.`);
    process.exit(1);
  }
  const url = `https://datum-dl.pages.dev/version/${product}/${os}`;
  let doc = null, status = 0;
  try {
    const r = await fetch(url, { headers: { accept: "application/json" } });
    status = r.status;
    if (r.ok) doc = await r.json();
  } catch (e) {
    console.error(`COULD-NOT-RUN: ${url} could not be reached (${e && e.message ? e.message : e}), so whether ${product}/${os} can update itself was not measured.`);
    process.exit(3);
  }
  if (!doc || !doc.version) {
    console.error(`FAIL: ${tag} carries no latest.yml, so it updates through the fleet's own updater - and that updater's document ${url} answered ${status} with nothing that names a build. Neither shape can reach this release, so an installed copy cannot update itself.`);
    process.exit(1);
  }
  console.log(`shape: the fleet's own updater (no electron-updater, no latest.yml in the package)`);
  console.log(`${url} answers ${status}: ${product}/${os} is on ${doc.version} (${doc.tag || "no tag named"}), file ${doc.file || "not named"}`);
  if (doc.tag === tag) {
    console.log(`ok: ${tag}: the updater's document names this release`);
  } else {
    /* NOT A RED. The document is rebuilt from the release list on its own cadence - measured 2026-12-24: up to
       ninety minutes behind a fresh release - so a document naming an earlier build is a lag, not a defect. A red
       here would fire on every cut and teach everyone to ignore this check. */
    console.log(`ok: ${tag}: the updater's document answers and names ${doc.tag || doc.version} - this release is ${tag}. The document is rebuilt from the release list on its own cadence, so it can name the previous build for a while; that is a lag, not a defect.`);
  }
  process.exit(0);
}
console.log("shape: electron-updater (latest.yml is in the release and in the package)");

const body = gh(["release", "download", tag, "--repo", repo, "--pattern", "latest.yml", "--output", "-", "--clobber"]);
const named = [...body.matchAll(/^\s*(?:-\s*url|path):\s*(.+?)\s*$/gm)].map((m) => m[1].replace(/^["']|["']$/g, ""));
if (!named.length) { console.error(`FAIL: ${tag}'s latest.yml names no file at all`); process.exit(1); }

const missing = named.filter((n) => !assets.has(n));
console.log(`assets: ${[...assets].filter((a) => !a.endsWith(".sha256") && a !== "latest.yml").join(", ")}`);
console.log(`latest.yml names: ${[...new Set(named)].join(", ")}`);
if (missing.length) {
  console.error(`FAIL: ${tag}: latest.yml names ${missing.length} file(s) the release does not carry:`);
  for (const m of missing) {
    const near = [...assets].find((a) => a.replace(/[.\s]/g, "") === m.replace(/[.\s]/g, ""));
    console.error(`  - "${m}"${near ? `  (the release carries "${near}" - the same name with different punctuation)` : ""}`);
  }
  console.error("  The in-app updater fetches exactly the name in latest.yml, so it would answer 404 and no installed copy could update itself.");
  process.exit(1);
}
console.log(`ok: ${tag}: every name in latest.yml is an asset this release carries`);
