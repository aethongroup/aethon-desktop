// DATUM translation worker.
//
// One route, one job: take strings in, give strings out. Every product's build calls this instead of
// a public endpoint, so a rate-limited or dictionary-dumping provider cannot ship English fallbacks
// or phonetic noise into a UI.
//
// POST /translate  {"source":"en","target":"ar","strings":["Settings","Save changes"]}
//   -> {"source":"en","target":"ar","results":[{"in":"Settings","out":"الإعدادات"},{"in":"...","out":null,"rejected":"identical"}]}
// GET  /health     -> {"ok":true,"model":"...","languages":N}
//
// A string that fails a quality guard comes back with out:null and the reason, so the caller falls
// back to English on purpose instead of shipping whatever the model said.

const MODEL = "@cf/meta/m2m100-1.2b";
const MAX_STRINGS = 200;
const MAX_CHARS = 2000;
const CONCURRENCY = 4;
const CACHE_TTL = 60 * 60 * 24 * 30;

// Scripts that a correct answer in that language must contain. Languages not listed are written in
// Latin script and need no script check.
const SCRIPTS = {
  ar: /[\u0600-\u06FF]/, fa: /[\u0600-\u06FF]/, ur: /[\u0600-\u06FF]/,
  he: /[\u0590-\u05FF]/,
  ru: /[\u0400-\u04FF]/, uk: /[\u0400-\u04FF]/, bg: /[\u0400-\u04FF]/, sr: /[\u0400-\u04FF]/,
  el: /[\u0370-\u03FF]/,
  hi: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/,
  th: /[\u0E00-\u0E7F]/,
  ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};

// Product and company names stay as they are in every language, so they are not leftovers.
const BRANDS = new Set(["datum", "aethon", "prism", "forge", "cortex", "lucid", "eon", "sentrix", "omniverse", "redline", "orion"]);

const IPA = /[\u0250-\u02FF\u1D00-\u1D7F]/;
const BRACKETED_PHONETIC = /[[/][^\]/]{1,80}[\u02C8\u02CC\u0259\u0283\u0292\u03B8\u00F0\u014B\u00E6\u0251\u0254\u025B\u026A\u028A\u028C\u025C\u02D0][^\]/]{0,80}[\]/]/;

function guard(input, source, target, out) {
  const t = (out == null ? "" : String(out)).trim();
  if (!t) return "empty";
  if (target !== source && t.toLowerCase() === input.trim().toLowerCase()) return "identical";
  if (IPA.test(t)) return "ipa";
  if (BRACKETED_PHONETIC.test(t)) return "phonetic";
  const visible = t.replace(/\s/g, "");
  const letters = (t.match(/[\p{L}\p{N}]/gu) || []).length;
  if (!letters) return "no_letters";
  if (visible && letters / visible.length < 0.4) return "mostly_punctuation";
  if (t.split("\n").filter((l) => l.trim()).length > 3) return "multiline";
  if ((t.match(/[;,]/g) || []).length >= 4) return "synonym_list";
  const script = SCRIPTS[target];
  if (script && !script.test(t)) return "wrong_script";
  // A non-Latin target that carries an English word straight out of the input was not translated:
  // "Save 変更" and "サイン out" are the shape of that failure, and both are worse than English.
  if (script) {
    const src = new Set((input.match(/[A-Za-z]{2,}/g) || []).map((w) => w.toLowerCase()));
    const leftovers = (t.match(/[A-Za-z]{2,}/g) || []).map((w) => w.toLowerCase()).filter((w) => src.has(w) && !BRANDS.has(w));
    if (leftovers.length) return "untranslated_fragment";
  }
  if (t.length > Math.max(60, input.trim().length * 5)) return "too_long";
  return null;
}

async function digest(key) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// The guard version is part of the key: a stricter guard has to be able to replace answers that
// were cached under a looser one, otherwise tightening the rules changes nothing for a month.
const GUARD_VERSION = "v2";

function cacheKey(source, target, text) {
  return "https://datum-tr.edge-cache/" + GUARD_VERSION + "/" + source + "/" + target + "/" + encodeURIComponent(text);
}

async function translateOne(env, input, source, target) {
  const key = cacheKey(source, target, input);
  const hit = await caches.default.match(key);
  if (hit) {
    const body = await hit.json();
    return { in: input, out: body.out, cached: true, rejected: body.rejected || undefined };
  }
  let out = null;
  let why = null;
  try {
    const r = await env.AI.run(MODEL, { text: input, source_lang: source, target_lang: target });
    out = r && (r.translated_text != null ? r.translated_text : r.response);
  } catch (e) {
    return { in: input, out: null, rejected: "model_error", message: String(e && e.message ? e.message : e) };
  }
  why = guard(input, source, target, out);
  if (why) out = null;
  const body = JSON.stringify({ out, rejected: why });
  await caches.default.put(key, new Response(body, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=" + CACHE_TTL },
  }));
  return why ? { in: input, out: null, rejected: why } : { in: input, out };
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (i < items.length) {
      const at = i++;
      out[at] = await fn(items[at], at);
    }
  });
  await Promise.all(workers);
  return out;
}

function json(obj, status) {
  return new Response(JSON.stringify(obj, null, 1), {
    status: status || 200,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type",
      "cache-control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "content-type",
          "access-control-allow-methods": "POST, GET, OPTIONS",
        },
      });
    }
    if (url.pathname === "/health") {
      return json({ ok: true, model: MODEL, languages: 100, max_strings: MAX_STRINGS, max_chars: MAX_CHARS });
    }
    if (url.pathname !== "/translate") {
      return json({ error: "not_found", paths: ["POST /translate", "GET /health"] }, 404);
    }
    if (request.method !== "POST") {
      return json({ error: "method_not_allowed", use: "POST /translate" }, 405);
    }
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ error: "bad_json" }, 400);
    }
    const source = String(body.source || "").toLowerCase();
    const target = String(body.target || "").toLowerCase();
    const strings = Array.isArray(body.strings) ? body.strings : null;
    if (!source || !target) return json({ error: "missing_language", need: ["source", "target"] }, 400);
    if (!strings) return json({ error: "missing_strings", need: "strings: []" }, 400);
    if (strings.length > MAX_STRINGS) return json({ error: "too_many_strings", max: MAX_STRINGS }, 400);
    const clean = strings.map((s) => String(s == null ? "" : s));
    if (clean.some((s) => s.length > MAX_CHARS)) return json({ error: "string_too_long", max_chars: MAX_CHARS }, 400);

    const results = await pool(clean, CONCURRENCY, (s) => (s.trim() ? translateOne(env, s, source, target) : Promise.resolve({ in: s, out: s })));
    const translated = results.filter((r) => r.out != null).length;
    return json({ source, target, model: MODEL, requested: clean.length, translated, results });
  },
};
