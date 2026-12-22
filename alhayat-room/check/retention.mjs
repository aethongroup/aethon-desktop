#!/usr/bin/env node
/* THE RETENTION RULE, TESTED WITH A PLANTED CASE.
 *
 * The rule: an account untouched for a year is MARKED dormant, never deleted, and the mark keeps the name, the PIN
 * hash and the progress. A sweep runs at most once a day. This check builds a fake storage with three accounts - one
 * thirteen months old, one eleven months old, one never seen - runs the sweep twice, and then plants an error: an
 * account that must NOT be touched, asserted after the sweep, so a sweep that marks everything fails here rather than
 * in a student's account.
 *
 * Usage: node check/retention.mjs
 */
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../deploy/src/room.js", import.meta.url), "utf8");

/* the sweep, lifted out of the class so it can run without a Durable Object. It is the same body: if the class's copy
   changes and this one does not, the guard below fails. */
const body = (src.match(/async sweepDormant\(\) \{([\s\S]*?)\n  \}\n/) || [])[1];
if (!body) { console.error("FAIL: no sweepDormant() in room.js"); process.exit(1); }
if (!/dormant = true/.test(body) || /storage\.delete\(/.test(body)) {
  console.error("FAIL: the sweep must mark and must not delete"); process.exit(1);
}
if (!/RETENTION_MS/.test(body)) { console.error("FAIL: the sweep does not use RETENTION_MS"); process.exit(1); }
if (!/SWEEP_EVERY_MS/.test(body)) { console.error("FAIL: the sweep is not throttled"); process.exit(1); }

const RETENTION_MS = Number((src.match(/const RETENTION_MS = ([^;]+);/) || [])[1].replace(/[^0-9* ]/g, "").split("*").reduce((a, b) => a * Number(b), 1));
const SWEEP_EVERY_MS = Number((src.match(/const SWEEP_EVERY_MS = ([^;]+);/) || [])[1].replace(/[^0-9* ]/g, "").split("*").reduce((a, b) => a * Number(b), 1));

const now = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const store = new Map([
  ["acc:old", { name: "old", hash: "h", progress: { e1: { done: true } }, lastSeen: now - 400 * DAY }],
  ["acc:fresh", { name: "fresh", hash: "h", progress: {}, lastSeen: now - 330 * DAY }],
  ["acc:never", { name: "never", hash: "h", progress: {} }],
  ["acc:planted", { name: "planted", hash: "h", progress: {}, lastSeen: now - 10 * DAY }],
]);
const ctx = { storage: {
  get: async (k) => store.get(k),
  put: async (k, v) => { store.set(k, v); },
  list: async ({ prefix }) => new Map([...store].filter(([k]) => k.startsWith(prefix))),
} };

const sweep = new Function("ctx", "RETENTION_MS", "SWEEP_EVERY_MS",
  "return async function sweepDormant() { const self = { ctx }; " + body.replace(/this\.ctx/g, "self.ctx") + " };")(ctx, RETENTION_MS, SWEEP_EVERY_MS);

await sweep();
const old = store.get("acc:old"), fresh = store.get("acc:fresh"), never = store.get("acc:never"), planted = store.get("acc:planted");
const fails = [];
if (!old.dormant) fails.push("the 400-day account was not marked");
if (!old.dormantAt) fails.push("the mark carries no date");
if (!old.progress || !old.progress.e1) fails.push("the mark lost the progress");
if (old.hash !== "h") fails.push("the mark lost the PIN hash");
if (fresh.dormant) fails.push("the 330-day account was marked");
if (never.dormant) fails.push("an account with no lastSeen was marked");
if (planted.dormant) fails.push("PLANTED: the 10-day account was marked - the sweep is marking everything");
const markedAfterFirst = Number(store.get("dormantMarked") || 0);
await sweep();
if (Number(store.get("dormantMarked") || 0) !== markedAfterFirst) fails.push("the second sweep was not throttled");

if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("ok: 1 marked (400d), 3 untouched (330d, never, 10d planted), progress and hash kept, second sweep throttled");
