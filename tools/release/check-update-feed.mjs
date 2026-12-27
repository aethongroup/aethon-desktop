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

/* WHICH ROWS A RELEASE'S UPDATER DOCUMENT HAS TO ANSWER FOR, read from the tag and the assets.
 *
 * A tag can name one os - alhayat-room-desktop-v1.5.82, ident-android-v2.2.86 - and then the row is that os. A tag
 * can name none: ident's desktop cuts are "ident-v2.2.93", product and version, because one release carries the
 * Windows installer and both Linux packages. On 2026-12-25 that shape reded this check with "its tag does not name a
 * product and an os" on ident-v2.2.93, a release whose /version/ident/windows and /version/ident/linux both answered
 * with a build - a gate failing on grammar, which teaches everyone that red means nothing. The rows are therefore
 * read from the ASSETS, the bytes that would be installed, and not from the name.
 */
export function updaterRows(tagName, assets) {
  const withOs = /^(.+?)-(desktop|mac|win|windows|linux|android)-v(\d[\w.-]*)$/.exec(tagName);
  const osFor = { desktop: "windows", win: "windows", windows: "windows", mac: "mac", linux: "linux", android: "android" };
  if (withOs) return { product: withOs[1], os: osFor[withOs[2]] || withOs[2], rows: null };
  const noOs = /^(.+?)-v(\d[\w.-]*)$/.exec(tagName);
  if (!noOs) return null;
  const names = [...assets];
  const rows = [];
  if (names.some((a) => /\.(exe|msi)$/i.test(a))) rows.push("windows");
  if (names.some((a) => /\.AppImage$/i.test(a))) rows.push("linux");
  if (names.some((a) => /\.deb$/i.test(a))) rows.push("linux-deb");
  if (names.some((a) => /\.(dmg|pkg)$/i.test(a))) rows.push("mac");
  if (names.some((a) => /\.(apk|appx|msix)$/i.test(a))) rows.push("android");
  return { product: noOs[1], os: null, rows };
}

/* The product's own rows, each asked the way the app asks it. Testable on its own so a fixture can plant a row that
   answers, a row that answers nothing, and a row that cannot be reached - the three endings this has to keep apart. */
export async function checkRows({ product, rows, tag: tagName, fetchDoc = defaultFetchDoc }) {
  const lines = [];
  lines.push(`shape: the fleet's own updater, and a tag that names no os - so the rows are the ones this release installs on: ${rows.join(", ")}`);
  for (const os of rows) {
    const url = `https://datum-dl.pages.dev/version/${product}/${os}`;
    let doc = null, status = 0;
    try {
      const r = await fetchDoc(url);
      status = r.status;
      if (r.ok) doc = await r.json();
    } catch (e) {
      return { code: 3, lines: [...lines, `COULD-NOT-RUN: ${url} could not be reached (${e && e.message ? e.message : e}), so whether ${product}/${os} can update itself was not measured.`] };
    }
    if (!doc || !doc.version) {
      return { code: 1, lines: [...lines, `FAIL: ${tagName} carries no latest.yml, so it updates through the fleet's own updater - and that updater's document ${url} answered ${status} with nothing that names a build. An installed copy on ${os} cannot update itself, so this release is unreachable for it.`] };
    }
    lines.push(`${product}/${os} answers ${status}: on ${doc.version} (${doc.tag || "no tag named"}), file ${doc.file || "not named"}`);
    if (doc.tag === tagName) lines.push(`  ${product}/${os} names this release`);
    else lines.push(`  ${product}/${os} names ${doc.tag || doc.version} - this release is ${tagName}. The document is rebuilt from the release list on its own cadence, so it can name the previous build for a while; that is a lag, not a defect.`);
  }
  lines.push(`ok: ${tagName}: every row this release installs on answers with a build (${rows.join(", ")}), and each row is named above with the build it answered`);
  return { code: 0, lines };
}

async function defaultFetchDoc(url) {
  return fetch(url, { headers: { accept: "application/json" } });
}

/* The cases, in both directions: the grammar reads the rows from the bytes, and each ending of the row read is kept
   apart from the others. Run before anything touches the network. */
async function selfTest() {
  let n = 0, bad = 0;
  const ok = (c, m) => { n += 1; if (c) console.log(`PASS self-test: ${m}`); else { bad += 1; console.log(`FAIL self-test: ${m}`); } };
  const assets = new Set(["IDENT-Setup-2.2.93.exe", "IDENT-Setup-2.2.93.exe.sha256", "IDENT-Linux-x64-2.2.93.AppImage", "IDENT-Linux-x64-2.2.93.deb"]);
  const none = updaterRows("ident-v2.2.93", assets);
  ok(none && none.product === "ident" && none.os === null, "a tag with no os word still names a product");
  ok(none && none.rows.join(",") === "windows,linux,linux-deb", "and its rows come from the assets the release carries (" + (none && none.rows.join(",")) + ")");
  const one = updaterRows("ident-android-v2.2.86", new Set(["IDENT-Android-2.2.86.apk"]));
  ok(one && one.product === "ident" && one.os === "android" && one.rows === null, "a tag that names an os is still read from the tag, one row, no list");
  ok(updaterRows("not-a-release-name", assets) === null, "a tag that names neither a product nor a version is still refused");

  /* THE PAYLOAD, IN THREE DIRECTIONS: the release under check, another release, and no release at all. The middle
     one is the case that shipped as a 403 on a release that was fine. */
  const mine = payloadAssets({ release: { tag_name: "ident-v2.2.93", assets: [{ name: "IDENT-Setup-2.2.93.exe" }, { name: "x.exe.sha256" }] } }, "ident-v2.2.93");
  ok(mine && mine.assets && mine.assets.size === 2 && !mine.mismatch, "a payload for the release under check answers its assets, so no API read is made");
  const other = payloadAssets({ release: { tag_name: "some-other-release", assets: [{ name: "a.exe" }] } }, "ident-v2.2.93");
  ok(other && other.mismatch && other.mismatch.asked === "ident-v2.2.93" && other.mismatch.carried === "some-other-release", "a payload for another release names BOTH tags rather than answering with the wrong assets");
  ok(payloadAssets({ action: "workflow_dispatch" }, "ident-v2.2.93") === null, "a payload that names no release is not a mismatch - the API read is the right fallback for it");

  /* A STORE SUBMISSION, IN THREE DIRECTIONS: the tag and the body agree there is no updater; the tag says store
     and the body does not; and a tag that is not a store submission at all. */
  const storeBody = "The in-app updater is off in this build. ... this build makes no update check, downloads nothing and installs nothing. The store delivers updates.";
  const storeOk = storeSubmission("ident-android-store-v2.2.94", storeBody);
  ok(storeOk && storeOk.store && storeOk.hasBody && storeOk.corroborated, "a store tag whose body says the updater is off is a store submission, corroborated");
  const storeBare = storeSubmission("ident-android-store-v2.2.94", "IDENT 2.2.94, some release notes with no such sentence");
  ok(storeBare && storeBare.hasBody && !storeBare.corroborated, "a store tag whose body does NOT say the updater is off is named as a contradiction, not waved through");
  ok(storeSubmission("ident-android-v2.2.94", storeBody) === null, "a tag that is not a store submission is left to the ordinary arms");

  const answers = (docs) => async (url) => {
    const os = url.split("/").pop();
    const d = docs[os];
    if (d === "throw") throw new Error("ENOTFOUND");
    return { status: d ? 200 : 404, ok: Boolean(d), json: async () => d };
  };
  const rows = ["windows", "linux"];
  const pass = await checkRows({ product: "ident", rows, tag: "ident-v2.2.93", fetchDoc: answers({ windows: { version: "2.2.92", tag: "ident-v2.2.92", file: "IDENT-Setup-2.2.92.exe" }, linux: { version: "2.2.92", tag: "ident-v2.2.92", file: "IDENT-Linux-x64-2.2.92.AppImage" } }) });
  ok(pass.code === 0 && pass.lines.some((l) => l.includes("ident/windows answers 200")) && pass.lines.some((l) => l.includes("ident/linux answers 200")), "both rows answering a build is a pass, and each row is named with what it answered");
  ok(pass.lines.some((l) => l.includes("lag, not a defect")), "a row naming the previous build is called a lag, not a red");
  const failRow = await checkRows({ product: "ident", rows, tag: "ident-v2.2.93", fetchDoc: answers({ windows: { version: "2.2.92" }, linux: null }) });
  ok(failRow.code === 1 && failRow.lines.some((l) => l.startsWith("FAIL:") && l.includes("ident/linux")), "a row that answers nothing is a FAIL that names the row");
  const unreachable = await checkRows({ product: "ident", rows, tag: "ident-v2.2.93", fetchDoc: answers({ windows: { version: "2.2.92" }, linux: "throw" }) });
  ok(unreachable.code === 3 && unreachable.lines.some((l) => l.startsWith("COULD-NOT-RUN:")), "a row that cannot be reached is COULD-NOT-RUN (3), not a pass and not a red");
  /* THE ZERO-ASSET DECISION, IN ALL FOUR DIRECTIONS. It used to be three inline process.exit calls, so the NOT YET
     JUDGEABLE side was written, reasoned about and never run - which is how a check that could not tell a filling
     release from an empty one got shipped. Measured 2026-12-27: run 52086793471 read ci-build-52086523434 while its win
     and linux legs were still building and called it "carries no assets at all". */
  const notCi = zeroAssetVerdict("ident-v2.2.97", null);
  ok(notCi.code === 1 && notCi.line.includes("carries no assets at all"), "a tag that is not a ci-build is still a plain FAIL when it carries nothing");
  const noRun = zeroAssetVerdict("ci-build-1", null);
  ok(noRun.code === 3 && noRun.line.startsWith("COULD-NOT-RUN"), "a ci-build whose run cannot be read is COULD-NOT-RUN, never a verdict about the release");
  const filling = zeroAssetVerdict("ci-build-1", { status: "in_progress", conclusion: null });
  ok(filling.code === 3 && filling.line.startsWith("NOT YET JUDGEABLE"), "a ci-build whose run is still going is NOT YET JUDGEABLE, not a failure");
  const empty = zeroAssetVerdict("ci-build-1", { status: "completed", conclusion: "failure" });
  ok(empty.code === 1 && empty.line.includes("completed (failure)"), "a ci-build whose run completed with no assets is the FAIL it always was, and says which run");

  console.log(`\nself-test: ${n - bad}/${n} passed`);
  process.exit(bad ? 1 : 0);
}

if (process.argv.includes("--self-test")) await selfTest();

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
/* WHICH ASSETS A RELEASE EVENT PAYLOAD HOLDS, AND WHETHER THEY ARE THE RELEASE UNDER CHECK.
 *
 * Three answers, and the middle one used to be silent. A payload for the tag being checked answers the assets and
 * saves the API read. A payload that names NO release is not a release event, and the API read is the right
 * fallback for it. A payload that names a DIFFERENT tag used to fall through to the API read as if it were no
 * payload at all - so on a rate-limited hour the run died with a 403 and the red landed on a release that had
 * nothing wrong with it. Measured 2026-12-25 on lucid-web-v1.10.163-3a9358d-sc067e0a: run 51812074811 red at
 * 16:08:49Z on a web payload the check itself calls "nothing here to update", and the same check exits 0 when it
 * is handed that release's own payload. A 403 wearing the face of a bad release is the same defect as a check
 * that answers a question nobody asked. */
export function payloadAssets(payload, tagName) {
  const rel = payload && payload.release ? payload.release : null;
  if (!rel) return null;
  if (rel.tag_name === tagName && Array.isArray(rel.assets)) return { assets: new Set(rel.assets.map((a) => a.name)), body: rel.body || null };
  return { mismatch: { asked: tagName, carried: rel.tag_name || null } };
}

/* A STORE SUBMISSION HAS NO IN-APP UPDATER, ON PURPOSE.
 *
 * Measured 2026-12-25 on ident-android-store-v2.2.94: the release body says "The in-app updater is off in this
 * build ... this build makes no update check, downloads nothing and installs nothing. The store delivers
 * updates", and the reason is AppGallery review guideline 3.9. This check asked which updater it ships, found
 * an APK and no latest.yml, looked for /version/<product>/<os> and reded a release that is behaving exactly as
 * it was built to. The tag says -store- and the body says it; both are read, and a tag that says store while
 * the body claims an updater is a contradiction worth failing on. */
export function storeSubmission(tagName, body) {
  if (!/-store-v\d/.test(String(tagName || ''))) return null;
  const text = String(body || '');
  const off = /in-app updater is off|makes no update check|store delivers updates/i.test(text);
  return { store: true, hasBody: text.length > 0, corroborated: off };
}

let assets;
let fromPayload = null;
try {
  const payload = process.env.GITHUB_EVENT_PATH ? JSON.parse(require("node:fs").readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : null;
  fromPayload = payloadAssets(payload, tag);
  if (fromPayload && fromPayload.assets) {
    assets = fromPayload.assets;
    console.log(`assets from the release event payload (${assets.size}), so no API read was made for them`);
  }
} catch { /* a payload that cannot be read is not an answer; the API read below is */ }
if (!assets && fromPayload && fromPayload.mismatch) {
  /* THE PAYLOAD IS ABOUT ANOTHER RELEASE, SO IT ANSWERS NOTHING ABOUT THIS ONE - AND NEITHER DOES AN API READ WHOSE
     FAILURE WOULD WEAR THIS RELEASE'S NAME. Both tags are named, because "the payload did not match" without them
     sends a reader to look at the release. */
  const { asked, carried } = fromPayload.mismatch;
  console.error(`COULD-NOT-RUN: this run was started by a release event for ${carried || 'a release that names no tag'}, and it was asked to check ${asked}. The payload holds another release's assets, so ${asked} was not checked and no API read was made in its place. That says nothing about ${asked} or its update feed.`);
  process.exit(3);
}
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
if (!latest) {
  const store = storeSubmission(tag, fromPayload && fromPayload.body ? fromPayload.body : null);
  if (store) {
    if (store.hasBody && !store.corroborated) {
      console.error(`FAIL: ${tag} names a store submission, but its own body does not say the in-app updater is off - so either the tag is wrong or the build ships an updater nobody declared. Neither can be checked from the assets alone.`);
      process.exit(1);
    }
    console.log(`shape: a store submission - ${[...assets].join(", ")}, and ${store.hasBody ? "its body says the in-app updater is off and the store delivers updates" : "no body was available to corroborate the tag"}`);
    console.log(`ok: ${tag}: this build makes no update check by design, so the updater question does not apply to it - the store delivers updates`);
    process.exit(0);
  }
}
/**
 * zeroAssetVerdict: what a release with no assets means, given the run that owns its tag.
 *
 * Pure on purpose. The branch below used to be three inline process.exit calls, which meant the only way to exercise it was
 * to make a live release and a live run - so the NOT YET JUDGEABLE side was written, reasoned about and never run. It is the
 * distinction the whole check turns on: a release a run is still filling and a release that shipped nothing look identical
 * from the assets alone, and only the run can tell them apart.
 *
 * run is {status, conclusion} or null when the run could not be read.
 */
export function zeroAssetVerdict(tag, run) {
  const owner = /^ci-build-(\d+)$/.exec(String(tag || ''));
  if (!owner) {
    return { code: 1, line: `FAIL: ${tag} carries no assets at all, so there is nothing to install, nothing to serve and nothing to check` };
  }
  const runId = owner[1];
  const state = run && run.status ? run.status : null;
  if (!state) {
    return { code: 3, line: `COULD-NOT-RUN: ${tag} carries no assets and the run that owns it (${runId}) could not be read, so whether it is still filling or shipped nothing was not measured.` };
  }
  if (state !== 'completed') {
    return { code: 3, line: `NOT YET JUDGEABLE: ${tag} carries no assets and the run that owns it (${runId}) is ${state}, so this release is still being filled - the question this check asks cannot be answered until that run ends.` };
  }
  return { code: 1, line: `FAIL: ${tag} carries no assets at all and the run that owns it (${runId}) is completed (${run.conclusion}), so this release shipped nothing to install, serve or check` };
}

if (!latest && assets.size === 0) {
  /* A RELEASE A RUN IS STILL FILLING IS NOT A RELEASE THAT SHIPPED NOTHING. Measured 2026-12-27: run 52086793471's check
     read ci-build-52086523434 at 09:16:38 and failed with "carries no assets at all" while that build-only run's win and
     linux legs were still building; three minutes later the same release carried 3 assets. The decision lives in
     zeroAssetVerdict so it can be exercised without a live release. */
  const owner = /^ci-build-(\d+)$/.exec(String(tag || ''));
  let run = null;
  if (owner) {
    try { run = JSON.parse(gh(["api", `repos/${repo}/actions/runs/${owner[1]}`])); } catch (e) { run = null; }
  }
  const v = zeroAssetVerdict(tag, run);
  console.error(v.line);
  process.exit(v.code);
}
if (!latest) {
  /* the shared updater's document, addressed the way the app addresses it */
  /* ANDROID IS AN OPERATING SYSTEM THIS FLEET SHIPS, AND ITS RELEASES CARRY NO latest.yml BY DESIGN: the phone
     app updates by reading the APK URL, not an electron-updater manifest. Measured 2026-12-24 on
     alhayat-room-android-v1.5.176, published with the APK and its sha256 and nothing else: this check called it a
     failure because the tag grammar below did not know the word android, and its message blamed the release for a
     file an Android release is not supposed to have. The question the check asks is the right one - does the
     updater the app actually carries answer - and /version/alhayat-room/android answers. */
  const parsed = updaterRows(tag, assets);
  if (!parsed || (!parsed.os && (!parsed.rows || !parsed.rows.length))) {
    console.error(`FAIL: ${tag} carries no latest.yml and its tag does not name a product and an os, so which updater it ships - and what that updater reads - cannot be told from the release.`);
    process.exit(1);
  }
  /* A TAG WITH NO OS WORD ASKS THE PRODUCT'S OWN ROWS, and says which row it read. The question this check exists
     to ask - does the updater the app carries answer - does not change because a tag names no operating system. */
  if (parsed.rows) {
    const verdict = await checkRows({ product: parsed.product, rows: parsed.rows, tag });
    for (const line of verdict.lines) (verdict.code === 0 ? console.log : console.error)(line);
    process.exit(verdict.code);
  }
  const product = parsed.product;
  const os = parsed.os;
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
