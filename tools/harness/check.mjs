#!/usr/bin/env node
/* THE HARNESS'S OWN RULE, AS A CHECK.
 *
 * "A number and a frame reported together must come from the same page" is a sentence in README.md; this is the
 * thing that keeps it true. run.mjs used to call shoot() for its screenshot, and shoot() navigates - so the
 * measurement and the picture were two page loads. Measured 2026-12-23: the office thread's heights were right
 * (68,68,68,68,68,67) and the frame showed the empty thread.
 *
 * Fails if:
 *   - run.mjs imports or calls shoot() (the navigating path), or has no same-page capture;
 *   - seed-shot.mjs navigates after it has measured;
 *   - serve.mjs cannot stub a path (the ability that makes a state reachable at all).
 *
 * Usage: node tools/harness/check.mjs
 */
import { readFileSync } from "node:fs";

const dir = new URL(".", import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");  /* comments talk about the old path; the code is what matters */
const run = strip(read("run.mjs")), seed = strip(read("seed-shot.mjs")), serve = strip(read("serve.mjs"));
const fails = [];
if (/\bshoot\s*\(/.test(run) || /import\s*\{[^}]*\bshoot\b[^}]*\}/.test(run)) fails.push("run.mjs still calls shoot(), which navigates before it photographs");
if (!/Page\.captureScreenshot/.test(run)) fails.push("run.mjs has no in-page capture");
if (!/taken from the page that was measured/.test(run)) fails.push("run.mjs does not print that the frame came from the measured page");
const seedNav = (seed.match(/Page\.navigate/g) || []).length;
if (seedNav !== 1) fails.push(`seed-shot.mjs navigates ${seedNav} times; a seeded state only survives one navigation`);
if (!/HSTUB_PATH/.test(serve)) fails.push("serve.mjs cannot stub a chosen file, so a state cannot be reached on purpose");
if (!/HEXPECT/.test(run)) fails.push("run.mjs has no HEXPECT assertion, so a run cannot be an acceptance test");
if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("ok: the frame comes from the page that was measured, a seeded state survives to its capture, and a run can assert the element it is testing for");
