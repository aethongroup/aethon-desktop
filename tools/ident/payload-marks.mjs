#!/usr/bin/env node
// The IDENT app's icon set, written from the one place the marks are decided: the console source the
// worker serves them from.
//
// Why this exists, measured 2026-12-15: 2.2.56 store published with the clover on the launcher, the clover
// in the page's header and the clover on the served page - and the RIBBON on the opening screen, because
// android/sentrix/assets held hand-made copies of icon-192/512/maskable/apple-touch and splash_icon that
// nobody regenerated when the mark changed. A committed copy is a second source, and a second source is
// the thing that goes stale. The icons the worker serves come out of `var ICONS` in
// ident-console/src/063-console_default.mjs and `MARK_B64` in 071-MARK_B64.mjs, both in this repository, so
// the app's copies are written from those two files and a --check refuses a tree that has drifted.
//
//   node tools/ident/payload-marks.mjs --write     write the payload's icons from the console source
//   node tools/ident/payload-marks.mjs --check     exit 1, naming the file, when any of them has drifted
//   node tools/ident/payload-marks.mjs --where     print the file each output is written to and its size
//
// The opening mark itself is not written here: tools/splash/splash-mark.sh cuts splash_mark and
// splash_icon from the icon-512 this writes, so the two are the same drawing by construction.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { productIcons } from "../brand/icon-set.mjs";
import { dirname, join } from "node:path";

const ROOT = process.cwd();
const ICONS_SRC = join(ROOT, "ident-console/src/063-console_default.mjs");
const MARK_SRC = join(ROOT, "ident-console/src/071-MARK_B64.mjs");
const ASSETS = join(ROOT, "android/sentrix/assets");

// The four the worker serves under these paths, and what the payload calls them. apple-touch-icon.png is
// the worker's icon-180.
const FROM_ICONS = [
  ["icon-192", "icon-192.png"],
  ["icon-512", "icon-512.png"],
  ["icon-maskable", "icon-maskable.png"],
  ["icon-180", "apple-touch-icon.png"],
];
// icon.png is the page's plain icon and sentrix-mark.png is the header mark the page asks for by name.
const FROM_MARK = ["sentrix-mark.png", "icon.png"];

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}

/* THE ICONS ARE THE BRAND SET, AND THIS TOOL WAS STILL READING THE COPY OF THEM.
 *
 * Until 2026-12-22 ident-console/src/063-console_default.mjs held a `var ICONS = {...}` of four base64 PNGs.
 * 2ed67f50a ("the icons are the brand set, read at build time") replaced it with tools/brand/icon-set.mjs, and
 * this tool kept looking for the block that commit removed. From that commit on it could only ever fail, and on
 * 2026-12-23 it failed IDENT's Android cut at "The marks are the console's own, not copies somebody made once":
 * "063-console_default.mjs has no 'var ICONS = {'". The source moved; the reader did not. Reading an embedded
 * copy here would also be the second master that tools/ci/console-icons-from-brand.test.mjs exists to prevent,
 * so the set is read the way the console build reads it. */
function iconsMap() {
  try {
    return new Map(Object.entries(productIcons("sentrix", ROOT)));
  } catch (e) {
    fail(`the brand set could not be read (${String((e && e.message) || e).slice(0, 200)}), so the payload marks were not compared`);
  }
}

function markB64() {
  const src = readFileSync(MARK_SRC, "utf8");
  const m = src.match(/var MARK_B64\s*=\s*"([A-Za-z0-9+/=]+)"/);
  if (!m) fail(`${MARK_SRC} has no MARK_B64 string - the header mark is not where this tool reads it`);
  return m[1];
}

const sha = (b) => createHash("sha256").update(b).digest("hex");

function wanted() {
  const icons = iconsMap();
  const mark = markB64();
  const files = new Map();
  for (const [key, name] of FROM_ICONS) {
    const b64 = icons.get(key);
    if (!b64) fail(`the brand set has no "${key}", so ${name} cannot be written from it`);
    files.set(name, Buffer.from(b64, "base64"));
  }
  for (const name of FROM_MARK) files.set(name, Buffer.from(mark, "base64"));
  for (const [name, buf] of files) {
    // A mark that is not a PNG is not a mark. This costs nothing and catches a truncated base64.
    if (!(buf.length > 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG"))
      fail(`${name} decoded from the console source is not a PNG (${buf.length} bytes)`);
  }
  return files;
}

const mode = process.argv[2] || "--check";
const files = wanted();

if (mode === "--where") {
  for (const [name, buf] of files) console.log(`${join(ASSETS, name)} ${buf.length} ${sha(buf).slice(0, 16)}`);
  process.exit(0);
}

if (mode === "--write") {
  mkdirSync(ASSETS, { recursive: true });
  for (const [name, buf] of files) {
    const p = join(ASSETS, name);
    const before = existsSync(p) ? sha(readFileSync(p)) : null;
    writeFileSync(p, buf);
    console.log(`${name}: ${before === sha(buf) ? "already the console's" : "written from the console source"} (${buf.length} bytes)`);
  }
  console.log(`PASS: ${files.size} payload icon(s) come from the brand set (brand/icons/sentrix) and ${MARK_SRC.replace(ROOT + "/", "")}`);
  process.exit(0);
}

if (mode === "--check") {
  let bad = 0;
  for (const [name, buf] of files) {
    const p = join(ASSETS, name);
    if (!existsSync(p)) { console.error(`FAIL: ${p} is missing; run --write`); bad++; continue; }
    const got = sha(readFileSync(p));
    if (got !== sha(buf)) {
      console.error(`FAIL: ${p} is not the mark the console source serves (${got.slice(0, 16)} here, ${sha(buf).slice(0, 16)} in the source); run --write`);
      bad++;
    }
  }
  if (bad) process.exit(1);
  console.log(`PASS: ${files.size} payload icon(s) are the console source's own, byte for byte`);
  process.exit(0);
}

fail(`unknown mode '${mode}': use --write, --check or --where`);
