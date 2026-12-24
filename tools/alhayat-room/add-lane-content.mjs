#!/usr/bin/env node
/* Add one lane's subjects into an existing app/content-items.js without touching the others.
 *
 *   node tools/alhayat-room/add-lane-content.mjs --from <lane file> [--into app/content-items.js]
 *                                                 [--out <merged file>] [--replace]
 *
 * The target keeps its leading comment and every subject it already has, byte for byte after
 * re-serialisation; the lane's subjects are added beside them. If a subject key already exists
 * the script stops and lists the clash instead of overwriting it - pass --replace only when you
 * mean to overwrite that subject on purpose. Writes in place unless --out is given.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const fromPath = arg("--from");
const intoPath = resolve(arg("--into", resolve(root, "app", "content-items.js")));
const outPath = resolve(arg("--out", intoPath));
const replace = process.argv.includes("--replace");
if (!fromPath) {
  console.error("usage: add-lane-content.mjs --from <lane file> [--into <target>] [--out <file>] [--replace]");
  process.exit(2);
}

function load(file) {
  const text = readFileSync(file, "utf8");
  const sandbox = { window: {} };
  createContext(sandbox);
  runInContext(text, sandbox, { filename: file });
  if (!sandbox.window.CONTENT_ITEMS) throw new Error(`${file} does not set window.CONTENT_ITEMS`);
  return { text, data: sandbox.window.CONTENT_ITEMS };
}

const count = (topics) =>
  Object.values(topics || {}).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);

let target;
try {
  target = load(intoPath);
} catch (e) {
  // No target yet: the lane file becomes the whole file.
  const lane = load(fromPath);
  writeFileSync(outPath, `window.CONTENT_ITEMS = ${JSON.stringify(lane.data, null, 1)};\n`);
  console.log(`created ${outPath} with ${Object.keys(lane.data).join(", ")}`);
  process.exit(0);
}
const lane = load(fromPath);

const clashes = Object.keys(lane.data).filter((k) => k in target.data);
if (clashes.length && !replace) {
  console.error(`refusing to overwrite existing subject(s): ${clashes.join(", ")}`);
  console.error("nothing was written. Use --replace only if overwriting is intended.");
  process.exit(1);
}

const merged = { ...target.data };
for (const [subject, topics] of Object.entries(lane.data)) merged[subject] = topics;

// Keep the target's leading comment, refuse to guess if the file holds more than the object.
const marker = "window.CONTENT_ITEMS";
const at = target.text.indexOf(marker);
if (at < 0) {
  console.error(`${intoPath} does not assign window.CONTENT_ITEMS; not touching it.`);
  process.exit(1);
}
const tail = target.text.slice(at);
const close = tail.lastIndexOf(";");
if (close < 0 || tail.slice(close + 1).trim()) {
  console.error(`${intoPath} has statements after the assignment; merge it by hand.`);
  process.exit(1);
}
const head = target.text.slice(0, at);

writeFileSync(outPath, `${head}window.CONTENT_ITEMS = ${JSON.stringify(merged, null, 1)};\n`);

const row = (k, d) => `${k.padEnd(12)}${String(count(d)).padStart(7)}`;
console.log("SUBJECT        ITEMS   (before -> after)");
for (const k of Object.keys(merged)) {
  const before = k in target.data ? count(target.data[k]) : 0;
  const after = count(merged[k]);
  console.log(`${k.padEnd(12)}${String(after).padStart(7)}   ${before} -> ${after}${k in lane.data ? "  (this lane)" : ""}`);
}
console.log(`\nwrote ${outPath}`);
