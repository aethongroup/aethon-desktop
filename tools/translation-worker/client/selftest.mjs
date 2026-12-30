#!/usr/bin/env node
// Self-test for translate-packs.mjs. Runs the real client against a local mock worker so the
// memory path, the fill-only write, placeholder shielding, the guards and the request count are
// proved without spending a single neuron.
//
//   node selftest.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tw-selftest-"));
const packs = path.join(dir, "lang");
const mem = path.join(dir, "memory");
fs.mkdirSync(packs, { recursive: true });
fs.mkdirSync(mem, { recursive: true });

fs.writeFileSync(path.join(packs, "en.json"), JSON.stringify({
  k1: "Keep the screen on",
  k2: "Storage full",
  k3: "Window {v1} closed",
  k4: "Save changes",
  k5: "ORION is ready",
}, null, 1));

// k2 already carries a value and must survive untouched; k1 is empty; k3 and k5 are absent.
fs.writeFileSync(path.join(packs, "de.json"), JSON.stringify({ k1: "", k2: "Speicher voll" }, null, 1));

// Memory answers k1 for free, and also holds a wrong value for k2 that must never win.
fs.writeFileSync(path.join(mem, "de.json"), JSON.stringify({
  locale: "de",
  strings: {
    "Keep the screen on": { t: "Bildschirm eingeschaltet lassen" },
    "Storage full": { t: "MEMORY MUST NOT WIN" },
  },
}));

const seen = [];
const uaSeen = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const q = JSON.parse(body || "{}");
    uaSeen.push(req.headers["user-agent"] || "");
    seen.push(q);
    const results = (q.strings || []).map((s) => {
      if (s === "Save changes") return { in: s, out: "Save changes" };            // identical -> refused
      if (s === "ORION is ready") return { in: s, out: "Bereit" };                // brand lost -> refused
      if (s === "Window @@0@@ closed") return { in: s, out: "Fenster @@0@@ geschlossen" };
      if (s === "Quit") return { in: s, out: "Quit now" };
      return { in: s, out: "x" };                                                 // unreachable here
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ source: q.source, target: q.target, results }));
  });
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port;
const report = path.join(dir, "report.json");

// The mock server lives in this process, so the client must run async: a blocking spawn
// would hold the event loop and the mock could never answer.
const child = spawn(process.execPath, [
  path.join(import.meta.dirname, "translate-packs.mjs"),
  "--packs", packs, "--memory", mem, "--keys", "k1,k2,k3,k4,k5",
  "--locales", "de", "--report", report,
], { env: { ...process.env, TW_URL: url } });
let stderr = "";
child.stderr.on("data", (c) => (stderr += c));
const code = await new Promise((r) => child.on("close", r));
server.close();

const pack = JSON.parse(fs.readFileSync(path.join(packs, "de.json"), "utf8"));
const rep = JSON.parse(fs.readFileSync(report, "utf8"));
const e = rep.locales.de || {};

// Scenario 2: a Gujarati pack must refuse a Latin-only answer, because the script table says so.
const packs2 = path.join(dir, "lang2");
fs.mkdirSync(packs2, { recursive: true });
fs.writeFileSync(path.join(packs2, "en.json"), JSON.stringify({ k9: "Quit" }, null, 1));
fs.writeFileSync(path.join(packs2, "gu.json"), JSON.stringify({}, null, 1));
const report2 = path.join(dir, "report2.json");
const server2 = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    const q = JSON.parse(b || "{}");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ results: (q.strings || []).map((s) => ({ in: s, out: "Quit now" })) }));
  });
});
await new Promise((r) => server2.listen(0, "127.0.0.1", r));
const url2 = "http://127.0.0.1:" + server2.address().port;
const child2 = spawn(process.execPath, [
  path.join(import.meta.dirname, "translate-packs.mjs"),
  "--packs", packs2, "--memory", mem, "--keys", "k9", "--locales", "gu", "--report", report2,
], { env: { ...process.env, TW_URL: url2 } });
await new Promise((r) => child2.on("close", r));
server2.close();
const pack2 = JSON.parse(fs.readFileSync(path.join(packs2, "gu.json"), "utf8"));
const rep2 = JSON.parse(fs.readFileSync(report2, "utf8"));

// Scenario 3: a Cloudflare 1010 must stop the run at the first locale, not walk every pack into
// the same wall and report 97 identical failures.
const packs3 = path.join(dir, "lang3");
fs.mkdirSync(packs3, { recursive: true });
fs.writeFileSync(path.join(packs3, "en.json"), JSON.stringify({ k1: "Keep the screen on" }, null, 1));
for (const l of ["de", "fr", "it"]) fs.writeFileSync(path.join(packs3, l + ".json"), JSON.stringify({}, null, 1));
const report3 = path.join(dir, "report3.json");
const server3 = http.createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    res.writeHead(403, { "content-type": "text/plain" });
    res.end("error code: 1010");
  });
});
await new Promise((r) => server3.listen(0, "127.0.0.1", r));
const url3 = "http://127.0.0.1:" + server3.address().port;
const child3 = spawn(process.execPath, [
  path.join(import.meta.dirname, "translate-packs.mjs"),
  "--packs", packs3, "--memory", mem, "--keys", "k1", "--locales", "de,fr,it", "--report", report3,
], { env: { ...process.env, TW_URL: url3 } });
await new Promise((r) => child3.on("close", r));
server3.close();
const rep3 = JSON.parse(fs.readFileSync(report3, "utf8"));

const checks = [
  ["memory answered before any request", pack.k1 === "Bildschirm eingeschaltet lassen"],
  ["filled value never overwritten", pack.k2 === "Speicher voll"],
  ["placeholder restored exactly", pack.k3 === "Fenster {v1} geschlossen"],
  ["identical reply refused", pack.k4 === undefined && e.rejected && e.rejected.identical === 1],
  ["brand lost reply refused", pack.k5 === undefined && e.rejected && Object.keys(e.rejected).some((k) => k.startsWith("brand_lost"))],
  ["one request carried the three unresolved keys", rep.totals.requests === 1 && rep.totals.strings_sent === 3],
  ["memory hit counted, not sent", e.from_memory === 1 && e.accepted === 1],
  ["wrote only the new keys", e.wrote === 2 && e.added_keys === 1],
  ["batch carried the English, not the key names", seen.length === 1 && seen[0].strings.join("|") === "Window @@0@@ closed|Save changes|ORION is ready"],
  ["every request names the client", uaSeen.length === 1 && uaSeen[0] === "aethon-translate-client/1.0 (+https://datumhq.pages.dev)"],
  ["a 1010 stops the run at the first locale that needs a request", rep3.totals.aborted === "cloudflare_1010" && String(rep3.locales.fr.error || "").startsWith("cloudflare_1010") && rep3.locales.it === undefined],
  ["Latin answer refused for a Gujarati pack", pack2.k9 === undefined && rep2.locales.gu.rejected.wrong_script === 1],
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + name);
  if (!ok) failed++;
}
console.log("\n" + (failed ? failed + " FAILED" : "all " + checks.length + " checks passed") + "  (workdir " + dir + ")");
if (failed) console.log("client exit " + code + " stderr:\n" + stderr.slice(0, 800));
process.exit(failed ? 1 : 0);
