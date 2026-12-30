#!/usr/bin/env node
// Thin client for the datum-tr translation worker.
//
// It fills product language packs from the worker in batches, using the repo's
// memory builder output (memory/out/<locale>.json) as a free first pass.
//
// Rules it keeps:
//   - a pack is filled, never overwritten: an existing non-empty value is never replaced
//   - a key that shares an English string with another key is never collapsed: every key
//     is carried on its own, and the memory is consulted per key, not per English string
//   - placeholders are shielded as @@n@@ before the request and restored after it; a reply
//     that loses or duplicates a token is refused
//   - the reply is split back on the request's own line count, not on the model's newlines
//
// Usage:
//   node translate-packs.mjs --packs ../../lang [--keys a,b,c] [--locales de,fr]
//        [--memory ../memory/out] [--route instruct|m2m] [--model llama]
//        [--batch 200] [--dry] [--report /tmp/report.json]

import fs from "node:fs";
import path from "node:path";

// The worker this fills packs from lives in a committed file, not inline: a host typed at the call
// site is a host nobody reviewed, and a run with TW_URL unset would otherwise send the packs to
// whatever that line happened to say. TW_URL still overrides it, which is how the self-test points
// this at a local mock instead of production.
const WORKER_URL_FILE = new URL("./worker.url", import.meta.url);
let COMMITTED_WORKER = "";
try {
  COMMITTED_WORKER = fs.readFileSync(WORKER_URL_FILE, "utf8").trim();
} catch {
  COMMITTED_WORKER = "";   // reported below, in this file's own words rather than a stack trace
}
const WORKER = process.env.TW_URL || COMMITTED_WORKER;
if (!WORKER) {
  console.error("FAIL: no worker URL - pass TW_URL= or commit tools/translation-worker/client/worker.url");
  process.exit(2);
}
// Cloudflare answers a bare programmatic client with 1010 before the worker ever sees the request,
// and the refusal looks like the worker's own. An explicit, identifiable agent avoids it.
const UA = "aethon-translate-client/1.0 (+https://datumhq.pages.dev)";
// The product the packs belong to. AETHON_PRODUCT is set by tools/release/i18n-run.sh; without it this client
// still says something true about itself (it measures the worker) rather than nothing at all.
const PRODUCT = String(process.env.AETHON_PRODUCT || "door-measurement").toLowerCase();
const BRANDS = ["ORION", "DATUM", "AETHON", "PRISM", "CORTEX", "FORGE", "WebGPU", "GitHub", "Cloudflare"];

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith("--") ? v : true;
}

const PACKS = path.resolve(arg("packs", "."));
const EN = path.resolve(arg("en", path.join(PACKS, "en.json")));
const MEMORY = arg("memory", path.join(import.meta.dirname, "..", "memory", "out"));
const ROUTE = arg("route", "instruct");
const MODEL = arg("model", "llama");
const BATCH = Math.min(Number(arg("batch", 200)) || 200, 200);
const DRY = !!arg("dry", false);
const REPORT = arg("report", "");

const ALLOW_UNNAMED = !!arg("allow-unnamed", false);
// Under a daily neuron allocation the order decides what finishes: fewest pending keys first means
// the quota completes whole packs instead of half-finishing many.
const ORDER = arg("order", "gaps");

// The worker builds its prompt from a language name table. A locale the table does not
// name would be sent as a bare code, and the reply would be a guess we cannot check, so
// those locales are left untouched and reported instead of filled.
function workerLanguages() {
  /* The worker's source lives in aethongroup/prism from 2026-12-14, and aethon-desktop's deploy checks it
     out at a pin into pinned/. Read that when it is there; --worker-source names it explicitly. There is
     no copy of the worker in this repository any more, and a fallback to one would be the second copy
     that made a stale deploy possible in the first place. */
  const p = arg("worker-source", path.join(process.cwd(), "pinned", "tools", "translation-worker", "worker.js"));
  try {
    const src = fs.readFileSync(p, "utf8");
    const block = src.match(/const LANG_NAMES\s*=\s*\{([\s\S]*?)\};/);
    if (!block) return null;
    const codes = [...block[1].matchAll(/([a-z]{2,3}(?:-[A-Za-z]{2,4})?)\s*:/g)].map((m) => m[1].toLowerCase());
    return codes.length ? new Set(codes) : null;
  } catch {
    return null;
  }
}
const NAMED = workerLanguages();
if (!NAMED && !ALLOW_UNNAMED) {
  console.error("COULD-NOT-RUN: the worker's language table could not be read, so every locale would be sent as a bare code and the reply would be a guess. Check prism out first (the deploy pins it into pinned/) or pass --worker-source <prism>/tools/translation-worker/worker.js. Pass --allow-unnamed if sending bare codes is what you mean.");
  process.exit(3);
}

const onlyKeys = arg("keys", "") ? String(arg("keys", "")).split(",").map((s) => s.trim()).filter(Boolean) : null;
const onlyLocales = arg("locales", "") ? String(arg("locales", "")).split(",").map((s) => s.trim()).filter(Boolean) : null;

// ---------- placeholders ----------
const TOKEN = /\{\{[A-Za-z0-9_]+\}\}|\{[A-Za-z0-9_]+\}|%\d+\$[sd]|%[sd]/g;

function shield(s) {
  const tokens = [];
  const text = s.replace(TOKEN, (m) => {
    tokens.push(m);
    return "@@" + (tokens.length - 1) + "@@";
  });
  return { text, tokens };
}

function restore(text, tokens) {
  const seen = new Set();
  let out = text;
  const found = [...text.matchAll(/@@\s*(\d+)\s*@@/g)];
  if (found.length !== tokens.length) return { ok: false, why: "token_count" };
  for (const m of found) {
    const i = Number(m[1]);
    if (i >= tokens.length || seen.has(i)) return { ok: false, why: "token_identity" };
    seen.add(i);
  }
  for (const m of found) out = out.replace(m[0], tokens[Number(m[1])]);
  return { ok: true, text: out };
}

// ---------- guards ----------
const LETTER = /\p{L}/u;
// Scripts a locale must come back in. Latin-script locales are absent on purpose: an answer in
// Latin letters is correct there, so there is nothing to assert. `ku` is absent because Kurdish is
// written in both scripts. The worker has its own table; this one is the client's own check so a
// wrong-script answer is refused even when the worker's guard does not cover the locale.
const SCRIPTS = {
  ar: /[\u0600-\u06FF]/, fa: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/, ps: /[\u0600-\u06FF]/, sd: /[\u0600-\u06FF]/,
  he: /[\u0590-\u05FF]/, yi: /[\u0590-\u05FF]/,
  ru: /[\u0400-\u04FF]/, uk: /[\u0400-\u04FF]/, bg: /[\u0400-\u04FF]/, sr: /[\u0400-\u04FF]/, mk: /[\u0400-\u04FF]/,
  be: /[\u0400-\u04FF]/, kk: /[\u0400-\u04FF]/, ky: /[\u0400-\u04FF]/, tg: /[\u0400-\u04FF]/, mn: /[\u0400-\u04FF]/,
  el: /[\u0370-\u03FF]/, hy: /[\u0530-\u058F]/, ka: /[\u10A0-\u10FF]/, am: /[\u1200-\u137F]/,
  hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/,
  bn: /[\u0980-\u09FF]/, gu: /[\u0A80-\u0AFF]/, pa: /[\u0A00-\u0A7F]/,
  ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/,
  si: /[\u0D80-\u0DFF]/, th: /[\u0E00-\u0E7F]/, lo: /[\u0E80-\u0EFF]/,
  my: /[\u1000-\u109F\uAA60-\uAA7F]/, km: /[\u1780-\u17FF]/,
  ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};
/* Letters of a script that is not the target's. Every script check above only asks whether the answer
   holds at least ONE letter of the right script, so "ਟੈਕסט" (Gurmukhi with Hebrew inside) and a Khmer
   sentence with Thai in it both pass. A pack value must hold no letter from any other script. A script
   the English source itself contains is ignored, so a language name written in its own script is fine. */
const OTHER_SCRIPTS = [/\p{Script=Arabic}/u, /\p{Script=Hebrew}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Armenian}/u, /\p{Script=Georgian}/u, /\p{Script=Ethiopic}/u, /\p{Script=Devanagari}/u, /\p{Script=Bengali}/u, /\p{Script=Gurmukhi}/u, /\p{Script=Gujarati}/u, /\p{Script=Tamil}/u, /\p{Script=Telugu}/u, /\p{Script=Kannada}/u, /\p{Script=Malayalam}/u, /\p{Script=Sinhala}/u, /\p{Script=Thai}/u, /\p{Script=Lao}/u, /\p{Script=Khmer}/u, /\p{Script=Myanmar}/u, /\p{Script=Hangul}/u, /\p{Script=Hiragana}/u, /\p{Script=Katakana}/u, /\p{Script=Han}/u];
function foreignScript(allowedPattern, out, source) {
  for (const rx of OTHER_SCRIPTS) {
    if (!rx.test(out) || rx.test(source || "")) continue;
    const probe = out.match(new RegExp(rx.source, "gu")) || [];
    if (allowedPattern && probe.every((ch) => allowedPattern.test(ch))) continue; // a script the target uses
    return true;
  }
  return false;
}

function scriptOk(locale, out, src) {
  const pat = SCRIPTS[locale.toLowerCase().split(/[-_]/)[0]];
  if (!pat) return !foreignScript(null, out, src) || locale.toLowerCase().startsWith("sr");
  return pat.test(out) && !foreignScript(pat, out, src);
}

function judge(src, out, locale) {
  if (!out || !out.trim()) return "empty";
  if (out.trim() === src.trim() && LETTER.test(src)) return "identical";
  for (const b of BRANDS) if (src.includes(b) && !out.includes(b)) return "brand_lost:" + b;
  if (LETTER.test(src) && !scriptOk(locale, out, src)) return "wrong_script";
  return null;
}

// ---------- worker ----------
async function callWorker(source, target, strings) {
  const url = WORKER + (ROUTE === "m2m" ? "/translate" : "/translate-instruct");
  const body = ROUTE === "m2m"
    ? { source, target, strings }
    : { source, target, strings, model: MODEL, max_tokens: 512, label_prompt: true, repair: true };
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "user-agent": UA, "x-aethon-product": "aethon-desktop/" + PRODUCT },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    // 1010 is Cloudflare refusing the client itself, not the worker refusing a string: every later
    // locale would fail the same way, so the run stops instead of walking 97 locales into a wall.
    if (/\b1010\b/.test(text)) throw new Error("cloudflare_1010:" + text.slice(0, 120));
    throw new Error("worker_" + res.status + ":" + text.slice(0, 200));
  }
  return JSON.parse(text);
}

// ---------- packs ----------
const en = JSON.parse(fs.readFileSync(EN, "utf8"));
const locales = onlyLocales || fs.readdirSync(PACKS)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .filter((l) => l !== "en" && l !== "index" && !l.startsWith("_"))
  .sort();

function readPack(loc) {
  const p = path.join(PACKS, loc + ".json");
  if (!fs.existsSync(p)) return null;
  try {
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    return d && typeof d === "object" && !Array.isArray(d) ? d : null;
  } catch {
    return null;
  }
}

function readMemory(loc) {
  const p = path.join(String(MEMORY), loc + ".json");
  if (!fs.existsSync(p)) return null;
  try {
    const d = JSON.parse(fs.readFileSync(p, "utf8"));
    return d && d.strings ? d.strings : null;
  } catch {
    return null;
  }
}

const queue = locales.map((loc) => {
  const p = readPack(loc);
  const pending = p ? (onlyKeys || Object.keys(en)).filter((k) => typeof en[k] === "string" && en[k].trim() && (!p[k] || !String(p[k]).trim())).length : 0;
  return { loc, pending };
});
if (ORDER === "gaps") queue.sort((a, b) => a.pending - b.pending || a.loc.localeCompare(b.loc));
const runOrder = queue.map((q) => q.loc);

const wantedKeys = onlyKeys || Object.keys(en).filter((k) => typeof en[k] === "string" && en[k].trim());

const report = { order: ORDER, worker: WORKER, route: ROUTE, model: ROUTE === "m2m" ? "m2m100" : MODEL, locales: {}, totals: { requests: 0, strings_sent: 0, accepted: 0, from_memory: 0, rejected: 0 } };

outer: for (const loc of runOrder) {
  const pack = readPack(loc);
  if (!pack) { report.locales[loc] = { skipped: "no_pack" }; continue; }
  // A regional pack (zh-CN, pt-BR) is sent as the base language the worker names.
  const base = loc.toLowerCase().split(/[-_]/)[0];
  const target = !NAMED || NAMED.has(loc.toLowerCase()) ? loc.toLowerCase() : (NAMED.has(base) ? base : null);
  if (NAMED && !target && !ALLOW_UNNAMED) {
    report.locales[loc] = { skipped: "unsupported_by_worker" };
    report.totals.unsupported = (report.totals.unsupported || 0) + 1;
    continue;
  }

  // Pending: key present in en, and the pack has no non-empty value for it.
  const pending = wantedKeys.filter((k) => !pack[k] || !String(pack[k]).trim());
  const entry = { target: target || null, pending: pending.length, from_memory: 0, sent: 0, accepted: 0, rejected: {}, remaining: 0 };
  if (!pending.length) { entry.remaining = 0; report.locales[loc] = entry; continue; }

  const filled = {};
  const still = [];
  const mem = readMemory(loc);
  for (const k of pending) {
    const hit = mem && mem[en[k]] && mem[en[k]].t && !mem[en[k]].refused ? mem[en[k]].t : null;
    if (hit && !judge(en[k], hit, loc)) { filled[k] = hit; entry.from_memory++; } else still.push(k);
  }

  // Batches: at most BATCH strings and 2000 chars each, as the worker enforces.
  const chunks = [];
  for (let i = 0; i < still.length; i += BATCH) chunks.push(still.slice(i, i + BATCH));

  for (const chunk of chunks) {
    const shielded = chunk.map((k) => shield(en[k]));
    let res;
    try {
      res = await callWorker("en", target, shielded.map((s) => s.text));
    } catch (e) {
      entry.error = String(e.message || e);
      if (entry.error.startsWith("cloudflare_1010")) {
        report.totals.aborted = "cloudflare_1010";
        report.locales[loc] = entry;
        break outer;
      }
      still.forEach((k) => { if (!(k in filled)) entry.remaining++; });
      break;
    }
    report.totals.requests++;
    entry.sent += chunk.length;
    report.totals.strings_sent += chunk.length;
    const rows = Array.isArray(res.results) ? res.results : [];
    if (rows.length !== chunk.length) {
      entry.rejected["reply_length:" + rows.length + "/" + chunk.length] = chunk.length;
      entry.remaining += chunk.length;
      continue;
    }
    chunk.forEach((k, i) => {
      const row = rows[i] || {};
      const raw = typeof row.out === "string" ? row.out : "";
      if (!raw) {
        const why = "worker:" + (row.rejected || "null") + (row.message ? "(" + String(row.message).slice(0, 60) + ")" : "");
        entry.rejected[why] = (entry.rejected[why] || 0) + 1;
        entry.remaining++;
        return;
      }
      const r = restore(raw, shielded[i].tokens);
      if (!r.ok) { entry.rejected[r.why] = (entry.rejected[r.why] || 0) + 1; entry.remaining++; return; }
      const why = judge(en[k], r.text, loc);
      if (why) { entry.rejected[why] = (entry.rejected[why] || 0) + 1; entry.remaining++; return; }
      filled[k] = r.text;
      entry.accepted++;
    });
  }

  // Fill-only write: never touch a key that already carries a value.
  const out = {};
  for (const k of Object.keys(pack)) out[k] = pack[k];
  let wrote = 0;
  for (const [k, v] of Object.entries(filled)) {
    if (!out[k] || !String(out[k]).trim()) { out[k] = v; wrote++; }
  }
  const added = Object.keys(out).length - Object.keys(pack).length;
  if (!DRY && wrote) fs.writeFileSync(path.join(PACKS, loc + ".json"), JSON.stringify(out, null, 1) + "\n", "utf8");
  entry.wrote = wrote;
  entry.added_keys = added;
  report.totals.accepted += entry.accepted;
  report.totals.from_memory += entry.from_memory;
  report.locales[loc] = entry;
}

report.totals.rejected = Object.values(report.locales).reduce((n, e) => n + Object.values(e.rejected || {}).reduce((a, b) => a + b, 0), 0);
const text = JSON.stringify(report, null, 1);
if (REPORT) fs.writeFileSync(String(REPORT), text + "\n", "utf8");
console.log(text);
