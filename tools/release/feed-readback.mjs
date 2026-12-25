#!/usr/bin/env node
// Read the download feed back after asking it to rebuild.
//
// On 2026-12-12 the LUCID mac leg's step "Ask the download feed to rebuild" reported
// completed/success while /version/lucid/macos still named 1.10.21 after 1.10.22 was published.
// The ask was accepted; the document did not change; the step went green. That is the same shape
// as a dispatch that 403s and is swallowed: a step saying a thing happened is not the thing
// happening, and only reading the feed back tells the two apart.
//
// This script asks nothing. It reads, and it fails. Wiring it directly after the ask makes the ask
// mean what its name says, for every product, instead of each lane trusting its own step.
//
// Usage:
//   node tools/release/feed-readback.mjs --product lucid --os mac --version 1.10.22
//   node tools/release/feed-readback.mjs --product lucid --os android --version 1.10.22 \
//        --file LUCID-1.10.22-release.apk --sha256 b17369b0...      (stricter, optional)
//   node tools/release/feed-readback.mjs --product lucid --os windows --version 1.10.22 \
//        --wait 600 --interval 20                                     (wait for a cron to catch up)
//   node tools/release/feed-readback.mjs --product lucid --os mac --version 1.10.22 \
//        --base https://example.test/version                          (a different host)
//   node tools/release/feed-readback.mjs --self-test                  (planted faults, both ways)
//
// Exit codes:
//   0  the feed names the version (and file/sha256 when given) that was asked for
//   1  it names a different version, and it printed both - wrong rather than late
//   3  the feed could not be read at all - which is not a pass
//   4  the feed is readable and still names an older version: behind, not wrong. On 2026-12-16 the mac
//      leg of 1.10.64 published both dmgs, the feed caught up a few minutes later, and the run's badge
//      read failure because this case was 3. A person can act on a blind instrument; nobody can act on
//      a pointer that is simply late, so the two are told apart here and the step wrapper decides.
//
// --wait is a bound, not a hope: the loop stops at the deadline and reports what the feed said.

// ITS TWO FAILURES ARE DIFFERENT FACTS, and everywhere that reads this instrument has to know it. Measured
// 2026-12-17 against the live feed for eon/windows, which resolved 1.12.29:
//   asked for 1.12.30 -> 4, "NOT-YET ... the feed names 1.12.29 ... the pointer is behind rather than wrong;
//   that is lateness past the bound, not a failed publish". The manifest is AHEAD of its feed row.
//   asked for 1.12.28 -> 1, "FAIL ... the feed names 1.12.29 ... the feed answered something this publish
//   cannot explain". The manifest names an OLDER version than the feed serves - a downgrade.
//   asked for 1.12.29 -> 0, "PASS". The same version, which is the case on every release with more than one
//   leg: the second leg publishes minutes after the first, and the feed already resolves what it names.
// A reader that treats 4 as "wrong" turns lateness into a failure; a reader that treats 1 as "behind" waits
// for a pointer that will never arrive. tools/release/manifest-after-feed.sh refuses both and says which.

import { freshRead } from "./fresh-read.mjs";

const DEFAULT_BASE = "https://datum-dl.pages.dev/version";


function parseArgs(argv) {
  const out = { wait: 0, interval: 15, base: DEFAULT_BASE, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const take = () => argv[++i];
    if (a === "--product") out.product = take();
    else if (a === "--os") out.os = take();
    else if (a === "--version") out.version = take();
    else if (a === "--file") out.file = take();
    else if (a === "--sha256") out.sha256 = take();
    else if (a === "--base") out.base = take().replace(/\/+$/, "");
    else if (a === "--wait") out.wait = Number(take());
    else if (a === "--interval") out.interval = Number(take());
    else if (a === "--self-test") out.selfTest = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

// The comparison, separated from the network so it can be proved both ways on fixtures.
// Returns null when the feed says what was asked for, or a sentence naming the difference.
/* Numeric comparison of dotted versions, so "the feed is behind" can be told from "the feed is wrong".
   A pointer still naming the previous version is lateness - the route converges in about six minutes and
   this waits five. A pointer naming anything else is a broken pointer, and that is a fact. */
function olderVersion(got, want) {
  const a = String(got || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const b = String(want || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x < y;
  }
  return false;
}
function difference(feed, want) {
  if (!feed || typeof feed !== "object") return "the feed body is not an object";
  const got = feed.version == null ? "(no version field)" : String(feed.version);
  if (got !== want.version) {
    const d = `asked for ${want.product}/${want.os} ${want.version}, the feed names ${got}` +
      (feed.file ? ` (file ${feed.file}` : "") +
      (feed.published_at || feed.published ? `, published ${feed.published_at || feed.published})` : feed.file ? ")" : "");
    /* Marked so the caller can decide: behind is lateness, anything else is a wrong pointer. */
    if (olderVersion(got, want.version)) return { behind: true, text: d };
    return d;
  }
  if (want.file && String(feed.file || "") !== want.file) {
    return `asked for ${want.product}/${want.os} ${want.version} file ${want.file}, the feed names ${feed.file || "(no file field)"}`;
  }
  if (want.sha256 && String(feed.sha256 || "").toLowerCase() !== want.sha256.toLowerCase()) {
    return `asked for ${want.product}/${want.os} ${want.version} sha256 ${want.sha256}, the feed names ${feed.sha256 || "(no sha256 field)"}`;
  }
  return null;
}

async function readFeed(url) {
  const res = await freshRead(url, { headers: { "user-agent": "lucid-feed-readback" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`the body is not JSON: ${text.slice(0, 120)}`);
  }
}

function selfTest() {
  const want = { product: "lucid", os: "mac", version: "1.10.22", file: "LUCID-1.10.22-arm64.dmg" };
  const cases = [
    ["a matching row passes", { version: "1.10.22", file: "LUCID-1.10.22-arm64.dmg" }, true],
    ["the previous version fails", { version: "1.10.21", file: "LUCID-1.10.21-arm64.dmg", published_at: "x" }, false],
    ["the right version with the wrong file fails", { version: "1.10.22", file: "LUCID-1.10.22-x64.dmg" }, false],
    ["a missing version field fails", { file: "LUCID-1.10.22-arm64.dmg" }, false],
    ["a missing body fails", null, false],
  ];
  let bad = 0;
  for (const [name, feed, shouldPass] of cases) {
    const diff = difference(feed, want);
    const passed = diff === null;
    if (passed !== shouldPass) {
      bad++;
      console.log(`FAIL  ${name}: expected ${shouldPass ? "pass" : "fail"}, got ${passed ? "pass" : `fail (${diff})`}`);
    } else {
      console.log(`ok    ${name}${diff ? ` -> ${diff}` : ""}`);
    }
  }
  console.log(bad === 0 ? "self-test: PASS (a green here is the comparator working, not the feed agreeing)" : `self-test: FAIL (${bad} case(s))`);
  return bad === 0 ? 0 : 1;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.log(`feed-readback: FAIL ${e.message}`);
    return 1;
  }
  if (args.help) {
    console.log("see the comment at the top of tools/release/feed-readback.mjs");
    return 0;
  }
  if (args.selfTest) return selfTest();

  for (const k of ["product", "os", "version"]) {
    if (!args[k]) {
      console.log(`feed-readback: FAIL --${k} is required (exit 3: nothing was measured)`);
      return 3;
    }
  }

  const url = `${args.base}/${args.product}/${args.os}?cb=${Date.now()}`;
  const deadline = Date.now() + Math.max(0, args.wait) * 1000;
  let lastDiff = null;
  let lastErr = null;

  for (;;) {
    try {
      const feed = await readFeed(url);
      lastDiff = difference(feed, args);
      lastErr = null;
      if (lastDiff === null) {
        console.log(`feed-readback: PASS ${args.product}/${args.os} names ${args.version}` +
          (args.file ? ` as ${args.file}` : "") + ` (${url.split("?")[0]})`);
        return 0;
      }
    } catch (e) {
      lastErr = e.message;
    }
    if (Date.now() + args.interval * 1000 > deadline) break;
    await new Promise((r) => setTimeout(r, args.interval * 1000));
  }

  if (lastDiff && lastDiff.behind) {
    /* Readable feed, still naming the previous version. That is the same observation whether the
       publisher is slow or stuck, and this run cannot tell them apart - so it says what it saw and
       stops. A FAIL here trains everyone to ignore red, which is the disease this file exists to cure. */
    console.log(`feed-readback: NOT-YET ${lastDiff.text}`);
    console.log(`feed-readback: read ${url.split("?")[0]} for ${args.wait}s and the pointer is behind rather than wrong; that is lateness past the bound, not a failed publish`);
    /* 4, not 3. Behind and unreadable are different observations: one is a pointer that has not caught
       up with a release that is already published, the other is an instrument that could not see. The
       step wrapper turns 4 into "published, feed pending" and leaves 3 red, because a person can act on
       a blind instrument and nobody can act on a pointer that is simply late. */
    return 4;
  }
  if (lastDiff) {
    console.log(`feed-readback: FAIL ${typeof lastDiff === "string" ? lastDiff : lastDiff.text}`);
    console.log(`feed-readback: read ${url.split("?")[0]} after ${args.wait}s; the feed answered something this publish cannot explain`);
    return 1;
  }
  console.log(`feed-readback: COULD-NOT-MEASURE ${args.product}/${args.os}: ${lastErr || "no read succeeded"} (${url.split("?")[0]})`);
  return 3;
}

main().then((c) => process.exit(c)).catch((e) => {
  console.log(`feed-readback: COULD-NOT-MEASURE unexpected error: ${e && e.message}`);
  process.exit(3);
});
