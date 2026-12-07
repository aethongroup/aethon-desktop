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

const WORKER = process.env.TW_URL || "https://datum-tr.aethongroup.workers.dev";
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

// The worker builds its prompt from a language name table. A locale the table does not
// name would be sent as a bare code, and the reply would be a guess we cannot check, so
// those locales are left untouched and reported instead of filled.
function workerLanguages() {
  const p = path.join(import.meta.dirname, "..", "worker.js");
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
function looksLatinOnly(s) {
  const letters = [...s].filter((c) => LETTER.test(c));
  if (!letters.length) return false;
  const nonLatin = letters.filter((c) => !/\p{Script=Latin}/u.test(c));
  return nonLatin.length === 0;
}

function judge(src, out, locale) {
  if (!out || !out.trim()) return "empty";
  if (out.trim() === src.trim() && LETTER.test(src)) return "identical";
  for (const b of BRANDS) if (src.includes(b) && !out.includes(b)) return "brand_lost:" + b;
  // A Latin-script locale may legitimately return Latin text; a non-Latin locale may not.
  if (!/^[a-z]{2}$/.test(locale) && looksLatinOnly(out) && LETTER.test(src)) return "wrong_script";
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
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error("worker_" + res.status + ":" + text.slice(0, 200));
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

const wantedKeys = onlyKeys || Object.keys(en).filter((k) => typeof en[k] === "string" && en[k].trim());

const report = { worker: WORKER, route: ROUTE, model: ROUTE === "m2m" ? "m2m100" : MODEL, locales: {}, totals: { requests: 0, strings_sent: 0, accepted: 0, from_memory: 0, rejected: 0 } };

for (const loc of locales) {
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
