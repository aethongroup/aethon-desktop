#!/usr/bin/env node
/* THE STAMPED WIDTH MUST BE THE DECLARED WIDTH, AND THIS IS THE FIXTURE THAT SAYS SO.
 *
 * Measured 2026-12-29: tools/sync-builds.mjs stamped the APK's build id with its own slice(0, 8) while
 * tools/release/content-id.json declared eon at 12, so EON 1.12.38's step 15 refused the package -
 * "the packaged page's build meta is 1.12.38+e2be3796, not 1.12.38+<12 hex>". A stamper carrying its own
 * width is a second declaration of one fact, and the two are free to disagree. The fix is the tool reading
 * the record; this file is the reason the next disagreement is caught by a test rather than by a phone gate.
 *
 * THE EXPECTATION IS THE DECLARATION ITSELF, read fresh from tools/release/content-id.json, and the planted
 * cases prove the tool follows it in BOTH directions - a checked-in expected number would pass while the
 * record moved, which is exactly how a table of page copies went stale this morning. Nothing here is a saved
 * copy of a stamp: case 1 asks the tool what it will write, case 2 changes the record and asks again, case 3
 * asks for a width no id can have and requires a refusal.
 *
 *   node tools/ci/sync-builds-width.test.mjs
 */
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = new URL(".", import.meta.url).pathname;
const REPO = join(HERE, "..", "..");
const TOOL = join(REPO, "tools", "sync-builds.mjs");
const RECORD = join(REPO, "tools", "release", "content-id.json");

let failed = 0;
const say = (ok, label, detail) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -> ${detail}` : ""}`);
  if (!ok) failed++;
};

const ask = (product, recordFile) => {
  const env = { ...process.env, SYNC_BUILDS_PRODUCT: product };
  if (recordFile) env.SYNC_BUILDS_CONTENT_ID = recordFile;
  try {
    return { out: execFileSync("node", [TOOL, "--print-id-width"], { env, encoding: "utf8" }).trim(), rc: 0 };
  } catch (e) {
    return { out: (e.stdout || "").trim(), err: (e.stderr || "").trim(), rc: e.status };
  }
};

const record = JSON.parse(readFileSync(RECORD, "utf8"));
const products = Object.keys(record.products || {});

say(products.length > 0, "the record names products", `${products.length} of them`);

for (const product of products) {
  const want = String(record.products[product]);
  const got = ask(product);
  say(got.rc === 0 && got.out === want,
    `${product}: the stamper writes the width the record declares`,
    `declared ${want}, stamper says ${got.out || got.err}`);
}

/* THE PLANTED CASE, AND IT IS THE ONE THAT MATTERS: change the record and the stamper must follow. If the
   width ever goes back to being a constant in the tool, this reds for whichever product it is planted on. */
const tmp = mkdtempSync(join(tmpdir(), "content-id-"));
const planted = JSON.parse(JSON.stringify(record));
const probe = "eon";
planted.products[probe] = 8;
const plantedFile = join(tmp, "content-id.json");
writeFileSync(plantedFile, JSON.stringify(planted, null, 2));
const followed = ask(probe, plantedFile);
say(followed.rc === 0 && followed.out === "8",
  `${probe}: a record that says 8 makes the stamper write 8, so the width is read and not carried`,
  `stamper says ${followed.out || followed.err}`);

/* A width no id can have is refused by name rather than written. */
const bad = JSON.parse(JSON.stringify(record));
bad.products[probe] = 0;
const badFile = join(tmp, "content-id-bad.json");
writeFileSync(badFile, JSON.stringify(bad, null, 2));
const refused = ask(probe, badFile);
say(refused.rc === 3 && /not a width this stamper will write/.test(refused.err || ""),
  "a width of 0 is refused with a sentence, not written",
  `exit ${refused.rc}: ${(refused.err || "").split("\n")[0]}`);

console.log(`\n${failed === 0 ? "PASS" : "FAIL"}: ${products.length + 3} case(s), ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
