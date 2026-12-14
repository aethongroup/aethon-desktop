// DATUM translation worker.
//
// One route, one job: take strings in, give strings out. Every product's build calls this instead of
// a public endpoint, so a rate-limited or dictionary-dumping provider cannot ship English fallbacks
// or phonetic noise into a UI.
//
// POST /translate  {"source":"en","target":"ar","strings":["Settings","Save changes"]}
//   -> {"source":"en","target":"ar","results":[{"in":"Settings","out":"الإعدادات"},{"in":"...","out":null,"rejected":"identical"}]}
// GET  /health     -> {"ok":true}   (alive, and nothing about how to use the route)
//
// A string that fails a quality guard comes back with out:null and the reason, so the caller falls
// back to English on purpose instead of shipping whatever the model said.

const MODEL = "@cf/meta/m2m100-1.2b";

/* The languages this model actually has, copied from its own refusal.

   It answers for a closed list of names and codes, and it refuses anything else with
   `8006 ... "haw" is not one of [...]`. The worker used to pass the caller's code straight through,
   so every locale a product ships with a region - ar-EG, pt-BR, zh-CN, and eighty-two more of LUCID's
   one hundred and five - failed with a model error while the same language without its region worked.
   On 2026-12-12 that was 85 of 105 locales failing for a reason that had nothing to do with the string:
   the caller's code, not the model's.

   Two fixes, both here rather than at every caller: the region is stripped before the model is asked,
   and a language the model does not have is refused by name - `unsupported_language` - instead of
   arriving as a model error string a caller can only count as "nothing". */
const MODEL_LANGS = new Set(("af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn tr uk ur uz vi wo xh yi yo zh zu").split(" "));
/* Codes that are not the model's own but name a language it has. */
const LANG_ALIASES = { nb: "no", nn: "no", fil: "tl", iw: "he", in: "id", ji: "yi", mo: "ro", tlh: "tl" };

function langFor(code) {
  const raw = String(code || "").trim().toLowerCase();
  if (!raw) return null;
  const base = raw.split(/[-_]/)[0];
  const mapped = LANG_ALIASES[base] || base;
  return MODEL_LANGS.has(mapped) ? mapped : null;
}
const MAX_TARGETS = 25;
const MAX_STRINGS = 200;
const MAX_CHARS = 2000;
const CONCURRENCY = 4;
const CACHE_TTL = 60 * 60 * 24 * 30;

/* ---- what a stranger may take ---------------------------------------------------------------
   The route is public on purpose - every product's build calls it and none of them holds a key - so
   the only thing between the account's 10,000 daily neurons and anyone who finds the URL is this
   block. On 2026-12-11 a day's ration went between 00:01Z and 01:09Z with no fill of ours running,
   and the day before the worker took 11,778 requests with nothing recording who asked. "Nobody
   would" is not a bound.

   Three bounds, each with the number it came from:
     - one address may spend 2,000 estimated neurons an hour and make 400 requests an hour. A PRISM
       fill is about 110 requests and about 825 neurons on this route - requests counted from the fill
       script on 2026-12-11, neurons priced at 0.28 a cell from the measured run of that date and the
       published m2m100 rate read the same day - so 2,000 is 2.4x one fill and 400 is 3.6x one fill: a
       fill cannot reach either number, and a drive-by cannot pass it;
     - the route may spend 4,000 estimated neurons a day, under half the account's 10,000, because
       the account is shared with every other product. A stranger can then deny us the rest of the
       day - annoying, and visible in the refusal - but cannot take the ration;
     - the per-request shape is unchanged at 200 strings x 25 targets, and that whole request is now
       charged before a single model call, so the 5,000-cell amplifier is priced at 2,500 neurons and
       refused rather than served.
   Cells are priced at the top of the measured range per route, 0.5 neurons for an m2m100 cell and 20
   for an instruct cell, so the cap errs towards refusing early. Those two numbers are the cap's
   currency, not a measurement: the measured m2m100 cost on 2026-12-11 was 0.28 a cell, from a run that
   bought 1,100 cells before the day's allocation ran out, and the instruct figure is a prompt-and-answer
   estimate that has not been measured end to end. When a rate is quoted here it says what it is a rate
   of and when it was read, because a number with no date is how 10,000 neurons became a plan.

   The counters live in the isolate. That makes them per-isolate rather than global, which is the
   honest limit of a Worker with no KV and no Durable Object: the ceiling is real per colo, and a
   caller with many addresses gets several of them. It is a cap, not a wall, and it is stated here so
   nobody reads a green cap as a locked door. */
const IP_WINDOW_MS = 60 * 60 * 1000;
const IP_MAX_REQUESTS = 400;
const IP_MAX_NEURONS = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_MAX_NEURONS = 4000;
const CELL_NEURONS = { translate: 0.5, instruct: 20 };

const IP_USAGE = new Map();          // address -> { windowStart, requests, neurons }
let DAY = { dayStart: 0, neurons: 0 };

function callerOf(request) {
  const cf = (request && request.cf) || {};
  return String(request.headers.get("cf-connecting-ip") || cf.clientIp || "unknown");
}

function quotaMessage() {
  return "the account's daily Workers AI allocation is spent, so nothing can be translated until it "
    + "resets; this is the account's quota, not a problem with the strings";
}

/* Charge a request against both budgets before any model call, or refuse it. Returns a Response to
   send, or null to continue. */
function chargeOrRefuse(request, route, cells) {
  const neurons = Math.max(0, cells) * (CELL_NEURONS[route] || 1);
  const now = Date.now();
  if (!DAY.dayStart || now - DAY.dayStart >= DAY_MS) DAY = { dayStart: now, neurons: 0 };
  if (DAY.neurons + neurons > DAY_MAX_NEURONS) {
    return json({
      error: "daily_cap_reached",
      message: "this route's daily ceiling on the account's shared Workers AI allocation is spent; "
        + "it is a cap on this endpoint, not a problem with the strings, and it resets on the next UTC day",
      cap_neurons: DAY_MAX_NEURONS,
      spent_neurons: Number(DAY.neurons.toFixed(1)),
    }, 429);
  }
  const ip = callerOf(request);
  let u = IP_USAGE.get(ip);
  if (!u || now - u.windowStart >= IP_WINDOW_MS) u = { windowStart: now, requests: 0, neurons: 0 };
  if (u.requests + 1 > IP_MAX_REQUESTS) {
    IP_USAGE.set(ip, u);
    return json({
      error: "rate_limited",
      message: "too many requests from this address in an hour",
      window: "1h", limit_requests: IP_MAX_REQUESTS,
    }, 429);
  }
  if (u.neurons + neurons > IP_MAX_NEURONS) {
    IP_USAGE.set(ip, u);
    return json({
      error: "rate_limited",
      message: "this address has spent its hourly share of the account's Workers AI allocation",
      window: "1h", limit_neurons: IP_MAX_NEURONS, spent_neurons: Number(u.neurons.toFixed(1)),
    }, 429);
  }
  u.requests += 1;
  u.neurons += neurons;
  IP_USAGE.set(ip, u);
  if (IP_USAGE.size > 5000) {
    for (const [k, v] of IP_USAGE) if (now - v.windowStart >= IP_WINDOW_MS) IP_USAGE.delete(k);
  }
  DAY.neurons += neurons;
  return null;
}

/* Test seam: the counters are module state, and a test that cannot start from zero is a test that
   passes because of the test before it. */
export function __test_reset() { IP_USAGE.clear(); DAY = { dayStart: 0, neurons: 0 }; }

// Scripts that a correct answer in that language must contain. Languages not listed are written in
// Latin script and need no script check.
const CYR = /[\u0400-\u04FF]/;
const ARABIC = /[\u0600-\u06FF]/;
const SCRIPTS = {
  ar: ARABIC, fa: ARABIC, ur: ARABIC, ps: ARABIC, sd: ARABIC, ug: ARABIC,
  // ku is Kurmanji, Latin script, settled 2026-12-10: it needs no entry here, and an Arabic-script
  // answer for it is caught by the foreign-script check instead of being expected.
  he: /[\u0590-\u05FF]/, yi: /[\u0590-\u05FF]/,
  ru: CYR, uk: CYR, bg: CYR, sr: CYR, mk: CYR, be: CYR, ky: CYR, tg: CYR, mn: CYR, kk: CYR, ba: CYR, ce: CYR,
  el: /[\u0370-\u03FF]/,
  hi: /[\u0900-\u097F]/, mr: /[\u0900-\u097F]/, ne: /[\u0900-\u097F]/, bn: /[\u0980-\u09FF]/, as: /[\u0980-\u09FF]/,
  pa: /[\u0A00-\u0A7F]/, gu: /[\u0A80-\u0AFF]/, or: /[\u0B00-\u0B7F]/,
  ta: /[\u0B80-\u0BFF]/, te: /[\u0C00-\u0C7F]/, kn: /[\u0C80-\u0CFF]/, ml: /[\u0D00-\u0D7F]/,
  th: /[\u0E00-\u0E7F]/,
  my: /[\u1000-\u109F\uAA60-\uAA7F]/, km: /[\u1780-\u17FF]/, lo: /[\u0E80-\u0EFF]/,
  si: /[\u0D80-\u0DFF]/, ka: /[\u10A0-\u10FF]/, hy: /[\u0530-\u058F]/, am: /[\u1200-\u137F]/, ti: /[\u1200-\u137F]/,
  dv: /[\u0780-\u07BF]/,
  ja: /[\u3040-\u30FF\u4E00-\u9FFF]/, zh: /[\u4E00-\u9FFF]/, ko: /[\uAC00-\uD7AF\u1100-\u11FF]/,
};

// Product and company names stay as they are in every language, so they are not leftovers.
const BRANDS = new Set([
  // product and company names
  "datum", "aethon", "prism", "forge", "cortex", "lucid", "eon", "sentrix", "omniverse", "redline", "orion",
  // platforms, protocols and formats: a translation keeps these in Latin script on purpose, so a value
  // that carries one is translated, not half-translated. Without them "No iOS build yet" read as English.
  "ios", "iphone", "ipad", "ipados", "macos", "osx", "android", "windows", "linux", "ubuntu", "chrome", "safari",
  "firefox", "edge", "web", "www", "http", "https", "url", "uri", "api", "apis", "apk", "ipa", "sdk", "sso",
  "json", "xml", "html", "css", "js", "pdf", "csv", "png", "jpg", "jpeg", "svg", "gif", "webp", "mp3", "mp4",
  "wav", "webm", "zip", "gpu", "cpu", "ram", "ssd", "usb", "wifi", "bluetooth", "nfc", "sms", "mms", "otp",
  "pin", "id", "uuid", "rtmp", "obs", "ai", "llm", "ocr", "tts", "stt", "2fa", "qr", "vpn", "dns", "ssl", "tls",
]);

// The IPA range starts at U+0250. U+02B0-U+02FF is spacing modifier letters, which are ordinary
// orthography: Hawaiian and Samoan write the okina as U+02BB, and the old range flagged every
// Hawaiian answer as a phonetic transcription.
const IPA = /[\u0250-\u02AF\u1D00-\u1D7F]/;
// Languages whose alphabet contains a letter from the IPA range: schwa is a vowel in Azerbaijani.
const ORTHOGRAPHY_SCHWA = new Set(["az"]);
const BRACKETED_PHONETIC = /[[/][^\]/]{1,80}[\u02C8\u02CC\u0259\u0283\u0292\u03B8\u00F0\u014B\u00E6\u0251\u0254\u025B\u026A\u028A\u028C\u025C\u02D0][^\]/]{0,80}[\]/]/;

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

function guard(input, source, target, out) {
  const t = (out == null ? "" : String(out)).trim();
  if (!t) return "empty";
  if (target !== source && t.toLowerCase() === input.trim().toLowerCase()) return "identical";
  // The IPA range overlaps letters that are ordinary orthography: schwa (U+0259) is how Azerbaijani
  // writes its own vowel, so "xəbərdarlıqlar" was refused as a phonetic transcription. For a language
  // whose alphabet uses a character in this range, that character alone is not evidence of IPA.
  const ipaEvidence = IPA.test(t.replace(/ə/g, (m) => (ORTHOGRAPHY_SCHWA.has(String(target).split("-")[0]) ? "" : m)));
  if (ipaEvidence) return "ipa";
  if (BRACKETED_PHONETIC.test(t)) return "phonetic";
  const visible = t.replace(/\s/g, "");
  const letters = (t.match(/[\p{L}\p{N}]/gu) || []).length;
  if (!letters) return "no_letters";
  // The ratio test only holds for scripts where a letter is one code point. Burmese, Khmer, Thai
  // and the Indic scripts stack combining marks, which count as visible but not as letters, so
  // "အော်ရိုရာ (စံအနေအထား)" scored as punctuation. Those scripts have their own check above.
  if (!SCRIPTS[target] && visible && letters / visible.length < 0.4) return "mostly_punctuation";
  if (t.split("\n").filter((l) => l.trim()).length > 3) return "multiline";
  if ((t.match(/[;,]/g) || []).length >= 4) return "synonym_list";
  // A region-tagged code asks for the same script as its language: zh-CN and zh-TW are Han, sr-RS is
  // Cyrillic. Looking up only the full tag left script undefined, and the foreign-script check then read
  // the target's own script as foreign - which is how a correct Chinese answer was refused as mixed_script.
  const script = SCRIPTS[target] || SCRIPTS[String(target).split("-")[0]];
  if (script && !script.test(t)) return "wrong_script";
  if (foreignScript(script, t, input)) return "mixed_script";
  // A value that carries English words straight out of the input was not translated: "Save 変更" and
  // "サイン out" are the shape of that failure, and both are worse than English. This runs for every
  // target, not only the non-Latin ones: "No iOS build yet - lihat semua platform" is half English in
  // a Latin-script language and used to pass because the check was scoped to scripts.
  // One borrowed word is not a fragment (fr keeps "build", es keeps "no"); a run of two or more
  // source words in a row is. Brand, platform and format tokens are dropped before the run is measured.
  {
    const src = new Set((input.match(/[A-Za-z]{2,}/g) || []).map((w) => w.toLowerCase()));
    const words = (t.match(/[A-Za-z]{2,}/g) || []).map((w) => w.toLowerCase()).filter((w) => !BRANDS.has(w));
    let run = 0, worst = 0;
    for (const w of words) {
      if (src.has(w)) { run++; worst = Math.max(worst, run); } else run = 0;
    }
    if (script ? worst >= 1 : worst >= 2) return "untranslated_fragment";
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
const GUARD_VERSION = "v9-orthography-schwa";

function shortHash(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

function cacheKey(source, target, text) {
  return "https://datum-tr.edge-cache/" + GUARD_VERSION + "/" + source + "/" + target + "/" + encodeURIComponent(text);
}

async function translateOne(env, input, source, target, product) {
  /* Refused by name before the model is asked: a language it does not have is not a model failure, and
     a caller that receives "model_error" for it can only count it as nothing. */
  const targetLang = langFor(target);
  if (!targetLang) {
    return {
      in: input, out: null, rejected: "unsupported_language",
      message: "the translation model has no " + String(target) + ". This is a language the route cannot serve, not a failure on this string: the caller should mark the cell untranslatable rather than retry it."
    };
  }
  const key = cacheKey(source, target, input);
  let hit = null;
  try {
    hit = await caches.default.match(key);
  } catch (e) {
    hit = null;  // a cache problem must never fail the translation itself
  }
  if (hit) {
    try {
      const body = await hit.json();
      return { in: input, out: body.out, cached: true, rejected: body.rejected || undefined };
    } catch (e) {}
  }
  let out = null;
  let why = null;
  try {
    // The model's own code for the language, not the caller's: ar-EG is arabic to this model, and it
    // says so in as many words when it is handed the region.
    const r = await env.AI.run(MODEL, { text: input, source_lang: langFor(source) || source, target_lang: targetLang });
    spendPoint(env, product, MODEL, "translate", r && r.usage && r.usage.neurons);
    out = r && (r.translated_text != null ? r.translated_text : r.response);
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    if (/4006/.test(msg)) return { in: input, out: null, rejected: "account_quota", message: quotaMessage() };
    return { in: input, out: null, rejected: "model_error", message: msg };
  }
  why = guard(input, source, target, out);
  if (why) out = null;
  const body = JSON.stringify({ out, rejected: why });
  try {
    await caches.default.put(key, new Response(body, {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=" + CACHE_TTL },
    }));
  } catch (e) {}
  return why ? { in: input, out: null, rejected: why } : { in: input, out };
}


// ---- instruct route -------------------------------------------------------------------------
// m2m100 is a translation model but not a localizer: it returns wrong senses in the right script
// (Greek "Squircle" -> "Σκάρδαλο") and leaves English words inside Burmese. The instruct models
// take an instruction and can be told what a UI label is, so they are the second opinion, and a
// back-translation gate catches wrong sense, which no script or identical-text guard can see.
// Live catalog as of this build: the llama-3 / llama-3.1 non-fp8 ids and qwen1.5 are retired
// (error 5028 on 2026-05-30 and 2025-10-01), so these are the current ids for the same families.
const INSTRUCT = {
  llama: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  qwen: "@cf/qwen/qwen2.5-coder-32b-instruct",
  scout: "@cf/meta/llama-4-scout-17b-16e-instruct",
};
const DEFAULT_INSTRUCT = "llama";

const LANG_NAMES = {
  en: "English", ar: "Arabic", bg: "Bulgarian", bn: "Bengali", cs: "Czech", da: "Danish",
  de: "German", el: "Greek", es: "Spanish", fa: "Persian", fi: "Finnish", fr: "French",
  he: "Hebrew", hi: "Hindi", hu: "Hungarian", id: "Indonesian", it: "Italian", ja: "Japanese",
  km: "Khmer", ko: "Korean", lo: "Lao", ms: "Malay", my: "Burmese", nl: "Dutch", no: "Norwegian",
  pl: "Polish", pt: "Portuguese", ro: "Romanian", ru: "Russian", sk: "Slovak", sr: "Serbian",
  sv: "Swedish", ta: "Tamil", te: "Telugu", th: "Thai", tr: "Turkish", uk: "Ukrainian",
  ur: "Urdu", vi: "Vietnamese", zh: "Chinese", zu: "Zulu",
  // The rest of ORION's locales: named so the worker builds a real prompt for them.
  af: "Afrikaans", am: "Amharic", az: "Azerbaijani", be: "Belarusian", bs: "Bosnian", ca: "Catalan",
  ceb: "Cebuano", cy: "Welsh", eo: "Esperanto", et: "Estonian", eu: "Basque", fy: "Frisian",
  ga: "Irish", gl: "Galician", gu: "Gujarati", ha: "Hausa", haw: "Hawaiian", hr: "Croatian",
  ht: "Haitian Creole", hy: "Armenian", ig: "Igbo", is: "Icelandic", ka: "Georgian", kk: "Kazakh",
  kn: "Kannada", ku: "Kurmanji Kurdish (Latin script)", ky: "Kyrgyz", la: "Latin", lb: "Luxembourgish", lt: "Lithuanian",
  lv: "Latvian", mg: "Malagasy", mk: "Macedonian", ml: "Malayalam", mn: "Mongolian", mr: "Marathi",
  mt: "Maltese", ne: "Nepali", ny: "Chichewa", pa: "Punjabi", ps: "Pashto", rw: "Kinyarwanda",
  sd: "Sindhi", si: "Sinhala", sl: "Slovenian", sm: "Samoan", sn: "Shona", so: "Somali",
  sq: "Albanian", sw: "Swahili", tg: "Tajik", tl: "Tagalog", uz: "Uzbek", xh: "Xhosa",
  yi: "Yiddish", yo: "Yoruba",
  // Picker locales the instruct route was asked for without a name, so the prompt said "to as".
  as: "Assamese", co: "Corsican", dv: "Dhivehi", mi: "Māori", tk: "Turkmen", ug: "Uyghur",
};

function langName(code) { return LANG_NAMES[code] || code; }

/* The names a translation must never touch, and the one place this file gets them. The repo's list is
   tools/release/i18n-invariant-tokens.json; a Worker cannot read the repo at runtime, so this is a
   copy, and tools/translation-worker/test-invariant-names.mjs fails when the copy and the file differ.
   It drifted once: the prompt carried a shorter, older list that had no "Code Canvas", so the fill was
   told to keep names it never named, and 205 values in 71 packs came back with a translated product
   name. A list in a prompt is only a rule if it is the same list the sweep checks. */
const INVARIANT_NAMES = ["DATUM TECHNOLOGY GROUP", "Al-Hayat", "Al-Mahdi", "DATUM HQ", "LUCID AI", "ORION OS", "REDLINE", "SENTRIX", "CORTEX", "BENCH", "DATUM", "FORGE", "IDENT", "KELMO", "LUCID", "MAVIX", "ORION", "PRISM", "ROOMS", "APK", "EON", "NUR", "AETHON", "OMNIVERSE", "Code Canvas"];
/* Platform and tool names that stay as written but are not product names, so the repo's invariant list
   does not carry them. AETHON and OMNIVERSE used to sit here or in the old hardcoded list; both are in
   the repo's file now, because a name the prompt protects and the sweep does not check is a name nobody
   is measuring. */
const PLATFORM_NAMES = ["Android", "Windows", "Visual Studio", "Developer Studio", "cortex://"];
const KEEP_AS_WRITTEN = INVARIANT_NAMES.concat(PLATFORM_NAMES).join(", ");

function instruction(source, target) {
  return "You are a software localizer. Translate the user's string from " + langName(source) +
    " to " + langName(target) + ". Reply with the translation only: no quotes, no notes, no " +
    "alternatives, no romanization, no explanation. Use the wording a native product interface " +
    "would use for that exact control or sentence, in " + langName(target) + " script. Keep " +
    "product and brand names (" + KEEP_AS_WRITTEN + ") " +
    "exactly as written, in Latin letters, in every language.";
}

// A bare word carries no context, and OFF/ON/Allow/Trash are the words a UI shows most. For a label
// of three content words or fewer the prompt names the job, which is the cheapest thing that can
// move the most visible class of string.
function contentCount(input) { return senseWords(input).length; }

function instructionFor(source, target, input) {
  if (contentCount(input) > 3) return instruction(source, target);
  return "You are localizing one short software interface label from " + langName(source) + " to " +
    langName(target) + ". The string is a toggle state, a button label, a menu item or a field " +
    "name. Reply with exactly the text a native " + langName(target) + " product interface shows " +
    "for that control: one word or a short phrase, in " + langName(target) + " script, no " +
    "explanation, no alternatives, no romanization, no quotes. Keep product and brand names " +
    "(" + KEEP_AS_WRITTEN + ") exactly as written, in Latin letters, in every language.";
}

async function instructRaw(env, modelId, sys, text, maxTokens, product) {
  const r = await env.AI.run(modelId, {
    messages: [{ role: "system", content: sys }, { role: "user", content: text }],
    max_tokens: maxTokens || 512,
    // Determinism is a feature here: two builds of the same string must not differ, so the
    // instruct route runs greedy. The cache then keeps that one answer for the life of the key.
    temperature: 0,
  });
  spendPoint(env, product, modelId, "instruct", r && r.usage && r.usage.neurons);
  const out = r && (r.response != null ? r.response : r.translated_text);
  return out == null ? null : String(out);
}

function cleanInstruct(s) {
  let t = String(s).trim();
  t = t.replace(/<think[\s\S]*?<\/think>/gi, "").trim();  // reasoning models think out loud
  t = t.replace(/^<\/?think>/i, "").trim();
  t = t.replace(/^```[a-z]*\n?/i, "").replace(/```$/, "").trim();
  t = t.replace(/^(translation|output|answer)\s*:\s*/i, "").trim();
  if (t.length > 1 && /^["'\u201c\u201d\u2018\u2019\u00ab\u00bb]/.test(t) && /["'\u201c\u201d\u2018\u2019\u00ab\u00bb]$/.test(t)) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

// Back-translation gate: translate the answer back to the source language and check the sense
// survived. "Hex gold" -> "hexagon gold" passes (hexagon keeps "hex"); "Squircle" -> "scandal"
// does not. Compared by word, with a short shared prefix standing for a stem, never by equality.
const STOP = new Set(["the", "a", "an", "to", "of", "in", "on", "and", "or", "is", "are", "your",
  "you", "it", "this", "that", "for", "with", "as", "at", "by", "be", "from", "not", "has", "have"]);

function senseWords(s) {
  return (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w));
}

function near(a, b) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 3) return false;
  const k = Math.min(4, n);
  return a.slice(0, k) === b.slice(0, k) || a.startsWith(b) || b.startsWith(a);
}

function senseKept(src, back) {
  const S = senseWords(src);
  const B = senseWords(back);
  if (!S.length) return true;
  const hit = S.filter((w) => B.some((b) => near(w, b))).length;
  // A label of three words or fewer has to come back whole: half of "Cyber Yellow" surviving as
  // "Cybernetic Green" is a wrong colour, not a reworded one. A sentence is allowed to be reworded.
  if (S.length <= 3) return hit === S.length;
  return hit / S.length >= 0.5;
}

// Back-translation is the sense test: the round trip has to come back to the same meaning. Compared
// by word with a short shared prefix standing for a stem, never by string equality, so "hexagon
// gold" for "Hex gold" passes and "scandal" for "Squircle" does not. An embedding was tried for
// this and dropped: on single words bge-m3 rates "Discard" for Trash (0.52) below "outside" for
// OFF (0.63), so cosine cannot separate a synonym from a wrong sense at label length.
// Short labels only: a long sentence back-translates with its own drift and would be rejected for
// being reworded. Single short tokens (ON, OFF, PDF) have no stable back-translation either.
// Short labels do not round-trip. "Video" comes back as something else and "Lineage" as a synonym,
// and a gate that demands a round trip refuses correct work forever. The owner's rule: drift is
// accepted only when the source is two words or fewer AND the answer is three words or fewer. Every
// string that takes this path is reported with its back-translation so the list can be read.
function shortLabel(input, out) {
  const src = senseWords(input).length;
  const ans = senseWords(out == null ? "" : out).length;
  return src > 0 && src <= 2 && ans > 0 && ans <= 3;
}

function needsBackcheck(input) {
  const t = String(input).trim();
  if (t.length > 48) return false;
  const ws = senseWords(t);
  if (!ws.length) return false;
  if (ws.length === 1 && ws[0].length < 5) return false;
  return true;
}

async function instructOne(env, modelId, source, target, input, maxTokens, opts, product) {
  const useLabel = !opts || opts.label !== false;
  const useRepair = !opts || opts.repair !== false;
  // The key carries the guard version, the model id and the token budget: a run that ran out of
  // budget answered nothing and must not be served to a later call that asked for more, and a
  // string translated by one model must not come back as another model's answer.
  // The instruction itself is in the key, hashed: it carries the language name from LANG_NAMES, so
  // renaming a language (ku from "Kurdish" to "Kurmanji Kurdish") invalidates the answers written under
  // the old name without anyone having to remember to bump a version. A cache entry is an answer a guard
  // already approved; when the question changes, the answer has to go with it.
  const sys = useLabel ? instructionFor(source, target, input) : instruction(source, target);
  const key = cacheKey(source, target, "i9/" + GUARD_VERSION + "/" + modelId + "/" + (maxTokens || 512) + "/" + (useRepair ? "r" : "-") + (useLabel ? "l" : "-") + "/" + shortHash(sys) + "/" + input);
  let hit = null;
  try {
    hit = await caches.default.match(key);
  } catch (e) {
    hit = null;
  }
  if (hit) {
    try {
      const b = await hit.json();
      return { in: input, out: b.out, raw: b.raw, back: b.back, repaired: b.repaired, short_label: b.short_label || undefined, cached: true, rejected: b.rejected || undefined };
    } catch (e) {}
  }
  let raw = null;
  let out = null;
  let back = null;
  let why = null;
  let shortLabelBack = null;
  try {
    raw = await instructRaw(env, modelId, sys, input, maxTokens, product);
    out = raw == null ? null : cleanInstruct(raw);
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    if (/4006/.test(msg)) return { in: input, out: null, rejected: "account_quota", message: quotaMessage() };
    return { in: input, out: null, rejected: "model_error", message: msg };
  }
  why = guard(input, source, target, out);
  if (!why && needsBackcheck(input)) {
    try {
      const b = await instructRaw(env, modelId, instruction(target, source), String(out), maxTokens, product);
      back = b == null ? null : cleanInstruct(b);
    } catch (e) {
      back = null;
    }
    if (back == null) why = "back_translation_failed";
    else if (!senseKept(input, back)) {
      /* A short label whose sense did not survive is refused like any other drift, and the candidate
         travels in `candidate` rather than in `out`. Until 2026-12-12 this set a note and returned the
         value anyway: a caller that reads `out` wrote a label nobody had proved, with this route's own
         back-check standing over it as if it had. A label is the cell a person reads first. */
      if (shortLabel(input, out)) { shortLabelBack = back; why = "short_label_drift"; }
      else why = "back_translation_drift";
    }
  }
  // Repair pass: the model translated the sentence but left an English word inside it. That is the
  // cheapest failure to fix, so it gets one extra call that shows the model its own answer, and the
  // result is taken only if it passes the same guards as a first attempt.
  let repaired = false;
  if (why === "untranslated_fragment" && useRepair && out) {
    try {
      const fixed = await instructRaw(env, modelId,
        instruction(source, target) + " Your previous answer left English words inside it. Translate every word; keep only product and brand names exactly as written.",
        "Source: " + input + "\nPrevious answer: " + String(out) + "\nCorrected translation:", maxTokens, product);
      const cand = fixed == null ? null : cleanInstruct(fixed);
      if (cand) {
        const w2 = guard(input, source, target, cand);
        if (!w2) {
          let ok = true;
          let back2 = null;
          if (needsBackcheck(input)) {
            try {
              const b2 = await instructRaw(env, modelId, instruction(target, source), cand, maxTokens, product);
              back2 = b2 == null ? null : cleanInstruct(b2);
            } catch (e) { back2 = null; }
            ok = back2 != null && senseKept(input, back2);
            if (back2 != null && !senseKept(input, back2) && shortLabel(input, cand)) shortLabelBack = back2;
          }
          if (ok) { out = cand; raw = cand; why = null; repaired = true; if (back2) back = back2; }
        }
      }
    } catch (e) {}
  }
  /* What the model offered is kept when the answer is refused, so a person can read the label that was
     rejected without asking the model again. It is never written by a caller that reads `out`. */
  const candidate = why && out ? out : null;
  if (why) out = null;
  try {
    await caches.default.put(key, new Response(JSON.stringify({ out, raw, back, repaired, short_label: shortLabelBack, candidate, rejected: why }), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=" + CACHE_TTL },
    }));
  } catch (e) {}
  return { in: input, out, raw: raw == null ? undefined : raw, back: back == null ? undefined : back, repaired: repaired || undefined, short_label: shortLabelBack || undefined, candidate: candidate || undefined, rejected: why || undefined };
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

export { guard, BRANDS, shortLabel };

// How many model calls run at once. Two is a safe default; a large pack is mostly latency, so the
// caller may ask for more. Clamped so one request cannot open a hundred calls on the account.
const MAX_CONCURRENCY = 8;
function wantConcurrency(body, fallback) {
  const n = Number(body && body.concurrency);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(MAX_CONCURRENCY, Math.max(1, Math.round(n)));
}


/* One datapoint per request, so the caller of this worker can be named instead of inferred. On
   2026-12-10 this script took 11,778 requests and nothing recorded who asked; the hourly shape said
   "a batch job" and no more. Same shape as the download router's dl_requests: route, status, user
   agent, country, ASN and the caller's address in the last blob, sampled so a fill cannot spend the
   analytics quota it is meant to save. */
const TR_SAMPLE = 5;
/* One row per model call, in the dataset that answers "which product spent what".
   TR_ANALYTICS counts requests and cannot name a product: the account's own Workers AI dataset has no
   product, zone or script dimension and its per-request tag is empty for every request this account has
   ever made, so attribution has to be made at the call site and written here. A deploy that drops the
   SPEND_ANALYTICS binding turns this into a silent no-op, which is why the binding is in wrangler.toml
   and why /spend answers even when the dataset is missing rather than failing the caller. */
function spendPoint(env, product, model, route, neurons) {
  const a = env && env.SPEND_ANALYTICS;
  if (!a || typeof a.writeDataPoint !== "function") return;
  /* Lowercased here, not only in the handlers: a caller posting to /spend with "CORTEX" and the same
     product calling /translate would otherwise be two rows in one GROUP BY, and the split would look
     like two products rather than one sloppy caller. */
  const p = String(product || "unknown").toLowerCase().slice(0, 40);
  const n = Number(neurons);
  a.writeDataPoint({
    indexes: [p],
    blobs: [p, String(model || "").slice(0, 80), String(route || "").slice(0, 24)],
    doubles: [Number.isFinite(n) && n > 0 ? n : 0],
  });
}

function record(env, request, res, started) {
  const a = env && env.TR_ANALYTICS;
  if (!a || typeof a.writeDataPoint !== "function") return;
  let u;
  try { u = new URL(request.url); } catch (e) { return; }
  const route = u.pathname === "/health" ? "/health" : u.pathname === "/translate" ? "/translate"
    : u.pathname === "/translate-instruct" ? "/translate-instruct" : u.pathname === "/spend" ? "/spend" : "/other";
  if (route !== "/other" && Math.random() * TR_SAMPLE >= 1) return;
  const cf = request.cf || {};
  a.writeDataPoint({
    indexes: [route],
    blobs: [
      route,
      String(request.method || ""),
      String((res && res.status) || 0),
      String(request.headers.get("user-agent") || "").slice(0, 120),
      String(cf.country || request.headers.get("cf-ipcountry") || "").slice(0, 4),
      String(cf.asn || "").slice(0, 12),
      String(cf.colo || "").slice(0, 8),
      String(request.headers.get("cf-connecting-ip") || "").slice(0, 45),
    ],
    doubles: [route === "/other" ? 1 : TR_SAMPLE, Date.now() - started],
  });
}

export default {
  async fetch(request, env) {
    const started = Date.now();
    let res;
    try {
      res = await handle(request, env);
    } catch (e) {
      res = json({ error: "worker_exception", message: String(e && e.stack ? e.stack.split("\n")[0] : e) }, 500);
    }
    try { record(env, request, res, started); } catch (e) { /* analytics must never fail a request */ }
    return res;
  },
};

async function handle(request, env) {
  {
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
    if (url.pathname === "/spend") {
      /* For a call site outside this worker that spends the same allowance: it says what it spent and
         who it was. The row is the point; the answer is only that the row was written. */
      if (request.method !== "POST") return json({ error: "method_not_allowed", use: "POST /spend" }, 405);
      let b;
      try {
        b = await request.json();
      } catch (e) {
        return json({ error: "bad_json" }, 400);
      }
      spendPoint(env, b.product, b.model, b.route, b.neurons);
      return json({ ok: true });
    }
    if (url.pathname === "/health") {
      /* Alive, and nothing else. This used to publish the model list, the language count and every
         limit - which told anyone who found the URL exactly how to fill a single request to its
         maximum. A health endpoint answers one question. */
      return json({ ok: true });
    }
    if (url.pathname === "/translate-instruct") return await handleInstruct(request, env);
    if (url.pathname !== "/translate") {
      return json({ error: "not_found", paths: ["POST /translate", "POST /translate-instruct", "GET /health"] }, 404);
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
    /* Who is spending. Every caller names itself; a caller that does not is booked as "unknown" and its
       spend is then indistinguishable from every other silent caller's, which is the state this route was
       built to end. */
    const product = String(body.product || "unknown").toLowerCase().slice(0, 40);
    const source = String(body.source || "").toLowerCase();
    const target = String(body.target || "").toLowerCase();
    const strings = Array.isArray(body.strings) ? body.strings : null;
    const targets = Array.isArray(body.targets)
      ? [...new Set(body.targets.map((t) => String(t || "").toLowerCase()).filter(Boolean))]
      : null;
    if (!source) return json({ error: "missing_language", need: targets ? ["source", "targets"] : ["source", "target"] }, 400);
    if (!targets && !target) return json({ error: "missing_language", need: ["source", "target"] }, 400);
    if (targets && targets.length > MAX_TARGETS) return json({ error: "too_many_targets", max: MAX_TARGETS }, 400);
    if (!strings) return json({ error: "missing_strings", need: "strings: []" }, 400);
    if (strings.length > MAX_STRINGS) return json({ error: "too_many_strings", max: MAX_STRINGS }, 400);
    const clean = strings.map((s) => String(s == null ? "" : s));
    if (clean.some((s) => s.length > MAX_CHARS)) return json({ error: "string_too_long", max_chars: MAX_CHARS }, 400);

    /* Priced before the work, not after: the whole request is charged at its cell count, so a request
       that asks for 5,000 cells is refused before it spends anything. */
    const cells = clean.filter((s) => s.trim()).length * (targets ? targets.length : 1);
    const refused = chargeOrRefuse(request, "translate", cells);
    if (refused) return refused;

    const conc = wantConcurrency(body, CONCURRENCY);
    if (targets) {
      /* Several target languages in one request. Each language is still its own model call, so this
         saves requests, not work: a fill asking 97 locales for one key spent 97 requests and now
         spends ceil(97 / MAX_TARGETS). */
      const byTarget = {};
      for (const t of targets) {
        const r = await pool(clean, conc, (s) => (s.trim() ? translateOne(env, s, source, t, product) : Promise.resolve({ in: s, out: s })));
        byTarget[t] = { target: t, requested: clean.length, translated: r.filter((x) => x.out != null).length, results: r };
      }
      return json({ source, targets, model: MODEL, requested: clean.length, concurrency: conc, byTarget });
    }
    const results = await pool(clean, conc, (s) => (s.trim() ? translateOne(env, s, source, target, product) : Promise.resolve({ in: s, out: s })));
    const translated = results.filter((r) => r.out != null).length;
    return json({ source, target, model: MODEL, requested: clean.length, translated, concurrency: conc, results });
  }
}

async function handleInstruct(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed", use: "POST /translate-instruct" }, 405);
  }
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: "bad_json" }, 400);
  }
  const product = String(body.product || "unknown").toLowerCase().slice(0, 40);
  const source = String(body.source || "").toLowerCase();
  const target = String(body.target || "").toLowerCase();
  const strings = Array.isArray(body.strings) ? body.strings : null;
  const want = String(body.model || DEFAULT_INSTRUCT).toLowerCase();
  const modelId = INSTRUCT[want] || (want.startsWith("@cf/") ? want : null);
  if (!source || !target) return json({ error: "missing_language", need: ["source", "target"] }, 400);
  if (!strings) return json({ error: "missing_strings", need: "strings: []" }, 400);
  if (!modelId) return json({ error: "unknown_model", models: Object.keys(INSTRUCT) }, 400);
  if (strings.length > MAX_STRINGS) return json({ error: "too_many_strings", max: MAX_STRINGS }, 400);
  const clean = strings.map((s) => String(s == null ? "" : s));
  if (clean.some((s) => s.length > MAX_CHARS)) return json({ error: "string_too_long", max_chars: MAX_CHARS }, 400);

  const refused = chargeOrRefuse(request, "instruct", clean.filter((s) => s.trim()).length);
  if (refused) return refused;

  // Instruct calls cost more than m2m100, so a smaller pool: the free tier is per day, not per second.
  const maxTokens = Math.min(2048, Math.max(64, Number(body.max_tokens) || 512));
  const opts = { repair: body.repair !== false, label: body.label_prompt !== false };
  const conc = wantConcurrency(body, 2);
  const results = await pool(clean, conc, (s) => (s.trim() ? instructOne(env, modelId, source, target, s, maxTokens, opts, product) : Promise.resolve({ in: s, out: s })));
  const translated = results.filter((r) => r.out != null).length;
  return json({
    source, target, model: modelId, model_alias: want,
    requested: clean.length, translated, concurrency: conc,
    gate: "script+identical+back_translation(short labels)+repair(untranslated_fragment)",
    // Every string that was accepted despite a drifted back-translation, with what came back, so a
    // caller can record it per language and a bad one can be caught by reading the list.
    short_label_path: results.filter((r) => r.short_label).map((r) => ({ in: r.in, out: r.out, back: r.short_label })),
    options: opts,
    results,
  });
}
