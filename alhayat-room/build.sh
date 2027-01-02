#!/usr/bin/env bash
# Builds the deploy zip from this tree. Nothing is hand-assembled outside it.
set -euo pipefail
cd "$(dirname "$0")"
# THE WORKER HAS TO PARSE BEFORE ANYTHING ELSE IS ASKED ABOUT IT. Measured 2026-12-22 on run 50999642967:
# a method was added inside post()'s body, every check below passed because they run the node server, and the
# failure only appeared in wrangler's esbuild - "Expected => but found (" at src/room.js:351 - after the
# deploy job had already started. A parse check costs a second and moves that red into the build.
for f in deploy/src/*.js; do node --check "$f" || { echo "FAIL: $f does not parse"; exit 1; }; done
node check/routes.mjs
node check/two-writers.mjs
node check/chat-section.mjs
# NOTES TO YOURSELF ARE PRIVATE OR THEY ARE NOTHING. The section's own promise is that no other student can read or
# delete a note, so the check is written as the attack - a second real account asking, deleting and listing - and it
# carries the planted case that proves the isolation line can fail.
node check/self-notes.mjs || exit 1
# THE CLASS'S DOOR, IN BOTH DIRECTIONS AND FOR BOTH PEOPLE. A send before the end lands, a student's send after it is
# refused with a sentence, and the teacher's closing note still lands; a room that refuses everything would pass one
# case and fail the other two, which is why the check carries all of them.
node check/session-gate.mjs || exit 1
# THE LANGUAGE PACKS AND THE PICKER ARE THE SAME PROMISE. i18n-LANGUAGES.md has said since 2026-12-23 that the
# picker shows a language only when its key set is complete, and named a build check as the promise; there was
# none until 2026-12-25. It plants each defect in a scratch copy first, because a gate nobody has seen fail is
# the gate that lied to you, and it exits 3 rather than green when it read no blocks at all.
node check/i18n-langs.mjs --self-test >/dev/null || { node check/i18n-langs.mjs --self-test; exit 1; }
node check/i18n-langs.mjs || exit 1
# one stray brace once closed the phone media block early and the page drew the desk on a phone; this is the
# cheap catch, and it runs where a red can stop a package
# THE RULES ARE PROVED ABLE TO FAIL BEFORE THEY JUDGE THE STYLESHEET. A check whose only reds have been accidents
# has no red side: this one went red once because the product grew a third row action and once because its own
# matcher mis-read a comment, and neither was a planted case. The self-test runs first and drives the same rules
# against stylesheets that must come back red.
node check/phone-css.mjs --selftest || exit 1
node check/phone-css.mjs || exit 1
# AND WHERE A WORD SITS INSIDE ITS BUTTON. «في برنامج الحياة اظبط مكان كل كلمة في أي زر» (27 Dec): one block at the end
# of the stylesheet places every label, and this holds the two halves a build can see - the block and its four
# properties, every padded control accounted for by it, and no control padded under 4px beside its word. The browser
# half is check/button-label-sweep.mjs, which measures the ink on the real page; it needs a browser, so it runs where
# one exists rather than here, and its thresholds are the numbers this check's floor comes from.
node check/button-labels.mjs --self-test >/dev/null || { node check/button-labels.mjs --self-test; exit 1; }
node check/button-labels.mjs || exit 1
# AND NO SCREEN PRINTS ITS OWN MARKUP. On 1.5.321 the room's next-lesson line read «الدرس الجاي · <bdi
# dir="ltr">English</bdi>» on both shells, because bidi()'s markup was escaped downstream. This holds both halves of
# the shape a build can see: bidi() escapes what it wraps, and nothing escapes what it returns.
# check/rendered-markup-sweep.mjs is the browser half that walks the real screens for a visible tag.
node check/rendered-markup.mjs --self-test >/dev/null || { node check/rendered-markup.mjs --self-test; exit 1; }
node check/rendered-markup.mjs || exit 1
# A shell swallows prompt/confirm/alert - the phone's WebView has no prompt, so a button wired to it does
# nothing at all, which is what «+ مجلد» was. The gate has its own planted cases so the shape of a catch is
# known, then it reads the page's own scripts.
node check/no-native-dialogs.mjs --self-test >/dev/null || { node check/no-native-dialogs.mjs --self-test; exit 1; }
node check/no-native-dialogs.mjs || exit 1
# THE PIN PATH: a pepper from the Worker env, an iteration count that fits the plan, and the two older forms still
# logging in and upgrading. Planted cases, because each one is a way to lock a student out of their own account.
node check/account-hash.mjs
# DELETING AN ACCOUNT IS A DECISION ABOUT A PERSON, so the five cases it was asked for are measured, not assumed:
# a student token refused, a staff token accepted, a second call a success no-op, a deleted name that cannot sign in,
# and a purge after the window that leaves nothing behind - plus the message that keeps its text and loses its sender.
node check/account-delete.mjs || exit 1
# AND THE SAME CASES WHERE IT DEPLOYS: a Durable Object behind a Worker, under Miniflare's workerd. The Node check
# proves the logic; this one proves the storage. It prints a SKIPPED line and exits 0 when miniflare is not installed
# here, so the gap is visible in the log instead of being assumed away.
node check/account-delete-worker.mjs || exit 1
# NO LIST INHERITS A SURFACE IT DID NOT ASK FOR. Twice on 2026-12-23 a shared rule landed on a list it was never
# written for, the second time putting a 140px card on the oldest message in the office thread. The rule now
# requires .lead, every list declares lead or plain, and this check fails the build when one does not - with its
# own planted cases, because a check that has never caught anything is a check nobody knows the shape of.
node ../tools/checks/positional-rules.mjs --self-test app/styles.css --markup app/app.js --list-class srows
# THE HARNESS'S OWN RULE, CHECKED WHERE IT IS USED: a number and a frame reported together must come from the same
# page. It was a sentence in the README until 2026-12-23, when the office thread's numbers were right and the frame
# beside them showed the empty thread.
node ../tools/harness/check.mjs
rm -rf deploy/public
cp -r app deploy/public
# AND THE SCREEN FOLLOWS THE DOOR. The server's cases prove the refusal; this drives a real page through the three
# moments - open, ended, reopened - because the defect it was written for passed every static rule in this build: the
# ended markup existed, the state answer arrived, and the composer was still drawn, because the markup had landed in
# the wrong thread. IT RUNS AFTER THE PAGE IS COMPOSED, not before: it drives deploy/public, and on a clean checkout
# that directory does not exist until the two lines above have made it - measured 2026-12-30 on run 52790139249, which
# died with "ENOENT: no such file or directory, scandir .../alhayat-room/deploy/public" from this check at line 40.
# Exit 3 means no browser here: that is said out loud and is not a pass.
# THE NOTE GOES WHERE A READER SEES IT. Measured 2026-12-31: an unanswerable browser made this line print NOTE to the step log and
# nothing else, so a green build read as "the page was checked" to anyone looking at the run summary. A page nobody drove is unmeasured,
# not verified, and the summary says so in its own words.
node check/chat-ended-page.mjs || { rc=$?; if [ "$rc" = "3" ]; then NOTE="chat-ended-page could not run here (no browser answered) - the chat-ended screen was NOT measured by this run"; echo "NOTE: $NOTE"; if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '%s\n' "### NOT MEASURED" "" "$NOTE. A green build does not mean the page was checked." >> "$GITHUB_STEP_SUMMARY"; fi; else exit 1; fi; }

# THE GROUPS OBJECT, DRIVEN DIRECTLY, AND NO EXEMPTION FOR NOT STARTING. This check asserts the room's group routes
# on the object that actually serves them - membership, the isolation of a non-member, the send answer's echoed field -
# and it sat in the tree doing nothing: its storage stand-in predated the SQL side of the object, so it died before its
# first case, and nothing ran it. A check that cannot start is not a check, so this line fails the build on any
# non-zero exit, including the one that means it never got going. Measured 2026-12-31: 17 cases, all passing.
node check/groups-object.mjs || { rc=$?; echo "FAIL: check/groups-object.mjs exited $rc - the room's group routes are unproven in this build, and a check that cannot start proves nothing"; exit 1; }
# TWO FILES, TWO WRITERS, ONE SERVED DOCUMENT.
# app/version.json carries two numbers and the file belongs to neither lane alone: `webVersion` is the page
# stamp and the bump tool moves it; `version` is the number the APK and the pointer can prove, so it moves only
# when that file moves. app/apk.json is the pointer at the published APK and the Android cut owns it. They were
# one file until 2026-12-20, and the two lanes pushed at
# each other: the cut's feed push was rejected three times against the web lane's bumps and 1.5.42 was
# published as a release with no feed behind it. The host still serves one /version.json, composed here, so a
# reader sees the same document it always did and neither lane can block the other's push.
python3 - <<'COMPOSE'
import json, os, subprocess, sys
web = json.load(open("app/version.json"))
ptr = json.load(open("app/apk.json"))
out = dict(web); out.update(ptr)
# THE DOCUMENT HAS TO SAY WHICH BUILD IT IS, or nothing can measure this page.
#
# Until 2026-12-21 the composed /version.json carried a version and a pointer and no id, so
# served-vs-committed could derive what the tree should be (vbee7c28) and had nothing to compare it with:
# the row read "version.json carries no id and no build" and was an UNEXPECTED GAP - a blind spot, not a
# pass. The id comes from the same derivation every other product's tree is measured by, over the tree this
# page is built from, so the two numbers are the same question asked once.
derived = subprocess.run([sys.executable, "../tools/release/build-id.py", "alhayat-room", "--from-tree", "app"],
                         capture_output=True, text=True)
if derived.returncode != 0 or not derived.stdout.strip().startswith("v"):
    sys.exit("COULD-NOT-RUN: the tree's own id could not be derived (%s), so the composed version.json would "
             "name no build and nothing could measure this page" % (derived.stderr.strip() or "no output"))
out["build"] = derived.stdout.strip()
out["id"] = derived.stdout.strip()
out["id_def"] = 4
# THE COMMIT THOSE BYTES WERE COMMITTED IN, WHICH THE DERIVED ID IS NOT. `id` above answers "is this the
# same tree", from the tree's own bytes; nothing on the served document answered "which commit is this",
# and on 2026-12-31 the only witness to that was the CI run that deployed it, which expires off the page.
# So the room shipped and its own feed could not say what it shipped.
commit = os.environ.get("AH_BUILD_COMMIT", "").strip()
if not commit and os.environ.get("CI", "").lower() in ("1", "true"):
    print("COULD-NOT-RUN: AH_BUILD_COMMIT is not set, so this deploy would publish a version.json that names "
          "no source_commit and the served page could not say which tree it is", file=sys.stderr)
    sys.exit(3)
if commit:
    if len(commit) != 40 or any(c not in "0123456789abcdef" for c in commit):
        print("COULD-NOT-RUN: AH_BUILD_COMMIT is %r, which is not a full 40-character lowercase hex sha" % commit, file=sys.stderr)
        sys.exit(3)
    out["source_commit"] = commit
open("deploy/public/version.json", "w").write(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
print("composed version.json carries build " + out["build"])
COMPOSE
# THE PAGE NAMES THE BUILD IT IS, NOT THE NUMBER SOMEONE TYPED. On 2026-12-27 the fleet's served-document
# checker began reding a page that prints a display stamp where a content id belongs, and the room's page was
# printing alhayat-room-web-1.5.320 - a name that says which release a human cut, and nothing about the bytes.
# The id is derived here, before the stamp needs it, and the same derivation feeds /version/web.json below: one
# derivation in this file, so the page and the document it is served with cannot name two builds. The number a
# person reads stays where people read it - the alhayat-web marker written a few lines down, version.json, and
# the release notes - and only the meta changes meaning.
WEB_ID=$(python3 ../tools/release/build-id.py alhayat-room --from-tree app 2>/dev/null | tail -1)
[ -n "$WEB_ID" ] || {
  echo "COULD-NOT-RUN: the content id of this tree could not be derived, so the page would print no build and the deploy's own read-back would have nothing to compare"
  exit 3
}
# The build stamp: the served page names the build it is, derived from the tree so it cannot be typed. An
# installed app says which served page it wraps; the shared desktop release refuses to package a page it cannot
# identify.
WEB_ID="$WEB_ID" node -e '
const fs = require("fs");
const ahDoc = JSON.parse(fs.readFileSync("app/version.json", "utf8"));
// `version` is what an APK can prove: it names the file the pointer serves, so it only moves when that
// file does. `webVersion` is the page stamp and moves with the web payload. They were one field until
// 2026-12-16, and one field cannot be both - the pointer was left advertising a version no asset carried.
const v = ahDoc.webVersion || ahDoc.version;
// THE ID, NOT THE VERSION. A page that prints its release number here answers "which cut was this" when the
// question is "which bytes are these", and two deploys of one number answer it identically. The checker reads
// this field against the build field of the version document the same deploy writes, so the two are one value
// from one derivation (build-id.py over app/).
const id = (process.env.WEB_ID || "").trim();
if (!/^v[0-9a-f]{7,}$/.test(id)) throw new Error("the derived content id is " + JSON.stringify(id) + ", which is not a v-plus-hex id, so the page would print a name nothing can compare");
const p = "deploy/public/index.html";
let s = fs.readFileSync(p, "utf8");
if (s.indexOf("name=\"build\"") !== -1) throw new Error("build stamp found in app/index.html - it must come from build-id.py only");
if (s.indexOf("</head>") === -1) throw new Error("no </head> in index.html to carry the build stamp");
s = s.replace("</head>", `<meta name="build" content="${id}">` + "\n" + "</head>");
fs.writeFileSync(p, s);
console.log("build stamp: " + id + " (page version alhayat-web-" + v + ")");
'
# AND EVERY LOCAL SCRIPT ASKS FOR THE BUILD IT BELONGS TO. A browser holding an old app.js under the same URL
# can pair it with a new index.html, and the pair throws instead of drawing - a student who sees that does not
# reload, they tell the teacher the app is broken. The stamp comes from the page's own meta build, written in the
# step above, so it cannot disagree with it; the script is idempotent and rewrites a stamp rather than doubling it.
node ../build/version-scripts.mjs deploy/public/index.html
# The service worker names the same build, from the same file. A cache name typed by hand is how the
# room once shipped a new page behind a worker that still said alhayat-1.5.11: the browser had no
# reason to install it, and the cache-first handler kept serving the old shell.
# THE LABEL WIDTH COMES FROM THE ONE DECLARATION, not from this line. It was 8 typed here until
# 2026-12-29, while tools/payload-stamp-check.mjs typed the same 8 in its matcher - writer and reader
# agreeing by luck rather than by a rule, and the day one moved the other would have gone on matching
# nothing in silence.
LABEL_HEX=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1], encoding="utf-8")); print(d.get("label_hex", ""))' ../tools/release/content-id.json)
case "$LABEL_HEX" in
  ''|*[!0-9]*) echo "FAIL: tools/release/content-id.json declares no usable label_hex, so the worker cache name cannot carry a label width" >&2; exit 1 ;;
esac
WEB_ID="$WEB_ID" LABEL_HEX="$LABEL_HEX" node -e '
const fs = require("fs");
const ahDoc = JSON.parse(fs.readFileSync("app/version.json", "utf8"));
// `version` is what an APK can prove: it names the file the pointer serves, so it only moves when that
// file does. `webVersion` is the page stamp and moves with the web payload. They were one field until
// 2026-12-16, and one field cannot be both - the pointer was left advertising a version no asset carried.
const v = ahDoc.webVersion || ahDoc.version;
const src = fs.readFileSync("app/sw.js", "utf8");
const m = src.match(/const VERSION = "([^"]*)";/);
if (!m) throw new Error("app/sw.js carries no VERSION line for the build to fill");
if (m[1] !== "__BUILD__") throw new Error("app/sw.js names VERSION=" + m[1] + " by hand while the page is " + v + ": the cache name must come from app/version.json, or a deploy leaves the browser no reason to install a new worker");
const out = "deploy/public/sw.js";
const s = fs.readFileSync(out, "utf8");
const line = "const VERSION = \"__BUILD__\";";
if (s.indexOf(line) === -1) throw new Error("the copied sw.js lost its placeholder before the build could fill it");
// CONTENT-ADDRESSED, NOT JUST VERSIONED. The name carries a hash of the built payload as well as the
// version, so a deploy that changes a file without bumping the number still gives the browser a reason to
// install a new worker. With the version alone, a page edited without a bump was served from the old cache
// for ever, and the worker could not tell that deploy from the last one - measured on the fleet 2026-12-22.
const crypto = require("crypto");
/* THE PACKS ARE PART OF THE SHELL S IDENTITY. The name hashed the four files the page is made of and nothing else,
   so a deploy that changed only a language pack left the cache name where it was: the worker had no reason to
   install, and a device kept serving the old pack from the cache under a name nothing had moved. That is the same
   defect this block already fixed once for the version-only name, one level down - the version moved and the
   payload was never in the name at all.
   The list is the app s own LANGS, read from the built app.js, not the directory listing: a pack the app does not
   read must not move the name, and a language added later must. */
const packNames = () => {
  const src = fs.readFileSync("deploy/public/app.js", "utf8");
  const m = src.match(/const LANGS = \[([^\]]*)\]/);
  if (!m) throw new Error("app/app.js no longer declares LANGS, so the cache name cannot know which packs the app reads");
  return m[1].split(",").map((x) => x.replace(/[^A-Za-z-]/g, "")).filter(Boolean);
};
const shellDigest = (mutatePack) => {
  const h = crypto.createHash("sha256");
  for (const f of ["index.html", "app.js", "styles.css", "i18n.js"]) {
    try { h.update(fs.readFileSync("deploy/public/" + f)); } catch (e) { h.update(f); }
  }
  const packs = packNames();
  for (const l of packs) {
    let bytes;
    try { bytes = fs.readFileSync("deploy/public/i18n/" + l + ".json"); } catch (e) { bytes = Buffer.from("i18n/" + l); }
    if (mutatePack && l === packs[0]) bytes = Buffer.concat([bytes, Buffer.from("x")]);
    h.update(bytes);
  }
  return h.digest("hex");
};
/* THE FIXTURE. One pack byte changed must move the name; if it does not, the packs are not in the digest and this
   build would ship a cache nothing can invalidate. */
if (shellDigest(true) === shellDigest(false)) {
  throw new Error("the cache name does not change when a pack changes: the packs are not in the digest, so a deploy that changes only a pack leaves every device on the old one");
}
const h = { digest: () => shellDigest(false) };
// THE NAME CARRIES THE IDENTITY OF THE PAGE AS WELL AS THE VERSION. The page prints the content id in its meta
// and this worker name has to describe the same build, or the host says two things about one deploy - which is
// the check-worker-stamp question, and the fleet reads a page naming an id against a worker naming only a
// version as a disagreement. The payload hash stays: the id is derived from the committed tree, and a generated
// file that changed without the tree moving would otherwise leave a phone holding the old shell.
const w = Number(process.env.LABEL_HEX);
if (!Number.isInteger(w) || w < 4) throw new Error("the label width is " + JSON.stringify(process.env.LABEL_HEX) + ", not a width read from tools/release/content-id.json");
const stamp = v + "-" + (process.env.WEB_ID || "") + "-" + h.digest("hex").slice(0, w);
fs.writeFileSync(out, s.replace(line, "const VERSION = \"" + stamp + "\";"));
console.log("service worker cache: alhayat-" + stamp);
'
# The page reads its own version from a marker the build writes into the head, the same marker the
# Android bundler writes into the packaged page. One mechanism, so a served page and a packaged page
# cannot disagree about what they are, and nothing is typed twice: before this the build filled a
# constant into app.js, and the page compared it with !==, so a feed and a page that merely differed
# showed a banner nobody could clear.
node -e '
const fs = require("fs");
const ahDoc = JSON.parse(fs.readFileSync("app/version.json", "utf8"));
// `version` is what an APK can prove: it names the file the pointer serves, so it only moves when that
// file does. `webVersion` is the page stamp and moves with the web payload. They were one field until
// 2026-12-16, and one field cannot be both - the pointer was left advertising a version no asset carried.
const v = ahDoc.webVersion || ahDoc.version;
if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error("version.json names " + JSON.stringify(v) + ", which is not a x.y.z version");
const src = fs.readFileSync("app/app.js", "utf8");
const lit = src.match(/const APP_VERSION = "[^"]*";/);
if (lit) throw new Error("app/app.js names APP_VERSION by hand (" + lit[0] + "): it must come from the alhayat-web marker the build writes");
if (src.indexOf("alhayat-web-(\\d+\\.\\d+\\.\\d+)") === -1) throw new Error("app/app.js no longer reads the alhayat-web marker, so the page cannot know its own version");
const p = "deploy/public/index.html";
let h = fs.readFileSync(p, "utf8");
if (h.indexOf("alhayat-web-") !== -1) throw new Error("the source index.html already carries an alhayat-web marker - it must come from version.json only");
if (h.indexOf("<head>") === -1) throw new Error("no <head> in index.html to carry the version marker");
h = h.replace("<head>", "<head>\n<!-- alhayat-web-" + v + " -->");
fs.writeFileSync(p, h);
console.log("page version marker: alhayat-web-" + v);
'
# The web payload's own version document, at /version/web.json.
#
# /version.json is the Android pointer: apk, sha256, size, versionCode. A guard that reads it as the web
# payload's version compares the Android build against the web tree and invents collisions instead of
# finding them. So the web build names itself, from the same version.json the rest of the build reads,
# with the two markers the deploy is already proved by: the page's build meta and the service worker's
# cache name. Nothing here is typed twice, and a deploy that lands can be told from the last one by
# reading one document.
# The id, derived from app/ - the committed tree this deploy is cut from - and not from deploy/public, which
# is generated and gitignored: build-id.py refuses a directory it cannot read through git rather than hashing
# whatever is on disk ("a disk walk would hash untracked files and give the same commit two ids").
#
# Until this existed the document named its build from the version ("alhayat-room-web-1.5.19"), which agrees
# with the tree whenever the versions agree - including when the bytes moved - so the bytes guard could not see
# a rebuild with the same commit, and the comparison it shipped with had to be an interim that compared
# commits. A tree whose id cannot be derived stops the build rather than writing a document naming no build.
# The id itself is derived above, where the page stamp needs it; this step reads the same variable, so the
# page's meta and this document's build are one value and not two derivations that happen to agree today.
WEB_ID="$WEB_ID" node -e '
const fs = require("fs");
const ahDoc = JSON.parse(fs.readFileSync("app/version.json", "utf8"));
// `version` is what an APK can prove: it names the file the pointer serves, so it only moves when that
// file does. `webVersion` is the page stamp and moves with the web payload. They were one field until
// 2026-12-16, and one field cannot be both - the pointer was left advertising a version no asset carried.
const v = ahDoc.webVersion || ahDoc.version;
if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error("version.json names " + JSON.stringify(v) + ", which is not a x.y.z version");
const sha = (process.env.GITHUB_SHA || "").trim();
let commit = sha.slice(0, 40);
if (!commit) {
  try { commit = require("child_process").execSync("git rev-parse HEAD", { cwd: __dirname }).toString().trim(); } catch (e) { commit = ""; }
}
// WHICH REPOSITORY PUBLISHED THIS. A document that names a commit and not the repository the commit
// is in has to be read by guessing one; on 2026-12-21 a check guessed and reported a page 1604 commits
// behind a repository it had been published from all along. GITHUB_REPOSITORY is the identity of the
// job that writes this file, so it cannot drift the way a literal can.
const repo = (process.env.GITHUB_REPOSITORY || "").trim() || "aethongroup/aethon-desktop";
const doc = {
  product: "alhayat-room",
  os: "web",
  repository: repo,
  version: v,
  build: process.env.WEB_ID,
  page: "alhayat-web-" + v,
  serviceWorker: "alhayat-" + v,
  commit: commit,
  generated: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  source: "build"
};
fs.mkdirSync("deploy/public/version", { recursive: true });
const WEB_BODY = JSON.stringify(doc, null, 1) + "\n";
fs.writeFileSync("deploy/public/version/web.json", WEB_BODY);
// AND THE SAME DOCUMENT AT A PATH THE RELEASE TOOLING READS. Every other product answers /version.json and the tooling
// reads that path for all of them; the room cannot, because /version.json here is the ANDROID POINTER (apk, sha256,
// size, versionCode) and an installed app may read it to find its own update. So the web build document also appears at
// /version/build.json, written from this one object in this one step: additive, nothing changes meaning, and the two
// copies cannot drift because there is one body.
fs.writeFileSync("deploy/public/version/build.json", WEB_BODY);
console.log("web version document: /version/web.json " + doc.build + (doc.commit ? " at " + doc.commit.slice(0, 8) : ""));
'
node check/build-stamp.mjs deploy/public
# the sheet must parse to its last rule, and every ghost class the templates use must have a rule that wins:
# 2026-12-26 a comment closed itself early, the page shipped 982 of 1088 rules, and two rounds of pictures were
# taken of a build that did not contain the change.
node check/css-parses.mjs deploy/public/styles.css || exit 1
node check/ghost-classes.mjs app deploy/public/styles.css || exit 1
cp server/room-server.js deploy/room-server.js

# AND THE COPY MUST BE THE SOURCE, BYTE FOR BYTE. Unlike the inbox's copy, this one is TRACKED in git, so a copy
# that is one commit behind sits in the tree looking exactly like source - measured 2026-01-01, when the rename
# delivered -> echoed landed in the source and the Durable Object but not in deploy/room-server.js, and the tree
# had to be read twice to find out whether production was answering the old field. Runs where the copy is made,
# and says which two files and which two digests disagree when they do.
node check/room-server-copy-identity.mjs || { rc=$?; if [ "$rc" = "3" ]; then echo "COULD-NOT-RUN: the published room server has no source to be compared with - nothing about the published copy was established"; fi; exit $rc; }
# THE INBOX TRAVELS WITH THE WORKER, NOT BESIDE IT. wrangler's main lives in deploy/, and a module outside
# that directory is not bundled with it - so the inbox's worker/ and server/ are copied in. Both, because
# worker.mjs imports the shared decision engine and the channel adapter from ../server/. Its web/ assets are
# already inlined into worker/static.mjs by the inbox's own build, so they travel inside the bundle and no
# static server is needed for them.
# The object's class carries copies of the schema and the demo seed; check-maktab-copy.mjs refuses a build where
# they differ from the .sql files in the tree.
node check-maktab-copy.mjs || exit 1
# ...and the inbox's own web/ has to become worker/static.mjs here, or the deploy ships whatever static.mjs was
# last written by hand. It was five days stale on 2026-12-22: the served app.js was the 20 December build, so a
# change to web/app.js would have been green in the build and absent from the host.
node maktab/worker/build.mjs || exit 1
rm -rf deploy/maktab
mkdir -p deploy/maktab
cp -r maktab/worker maktab/server deploy/maktab/
# THE PUBLISHED COPY MUST BE THE SOURCE, BYTE FOR BYTE. wrangler's entry imports ../maktab/worker/worker.mjs,
# which is this copy; a tree built before a change keeps the old bytes, and a deploy that skips this script
# would ship them. Measured 2026-12-22: a working tree held the pre-fix worker.mjs with `x-room-user || 'u1'`
# while the source carried the fix. Exit 3 means could-not-run, never a pass.
node check/maktab-copy-identity.mjs || exit $?
cp SHELLS.md deploy/SHELLS.md
(cd deploy && zip -qr ../alhayat-room-deploy.zip . -x 'node_modules/*')
echo "built alhayat-room-deploy.zip"
