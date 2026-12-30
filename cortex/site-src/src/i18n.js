import { ENDONYMS } from './langnames.js';
// i18n: English is the source. Dictionaries live at /i18n/<code>.json,
// English sentence as key. RTL list per DATUM standard.
export const RTL_LANGS = ['ar', 'he', 'fa', 'ur', 'ps', 'ku', 'sd', 'yi', 'ug'];
import { LANG_CODES } from './langlist.js';
/* No LANG_COUNT here any more. It was a hand-kept 98 while the corpus has 104 languages, and an
   audit reading the source reported the desktop as shipping 98 because of it. The count that matters
   is the one in public/i18n/index.json, which the site, the APK payload and the desktop all ship. */

// Renamed keys keep resolving. The English sentence IS the key, so renaming one would orphan every
// translation of it; the old sentence maps to the new one in key-aliases.json and t()/tf() follow the
// redirect. "Visual Studio" was Microsoft's product name sitting on our own editor: the feature is
// Studio now, and any stale key still resolves. tools/guard-dictionaries.mjs proves the redirect.
/* with { type: 'json' }: the attribute is what lets Node import this module at all, and Node is where the
   tests that read t() and tn() run. The bundler inlines the object either way. */
import KEY_ALIASES from './key-aliases.json' with { type: 'json' };
const canonical = (k) => (Object.prototype.hasOwnProperty.call(KEY_ALIASES, k) ? KEY_ALIASES[k] : k);

let dict = null;
let lang = 'en';
let index = null;

export function currentLang() { return lang; }

// RTL: every Latin run inside translated text (product names, addresses, versions,
// file paths, shortcut chords, plain English words) is wrapped in LRI/PDI so the bidi
// algorithm renders it in reading order. Done here, once, for every translated string,
// so new strings get it without anyone remembering. Never hand-wrap in the JSON.
const LATIN_RUN = /[A-Za-z0-9][A-Za-z0-9 .,:;\/#?&=+@%_~'\u2019\-*]*[A-Za-z0-9]|[A-Za-z0-9]/g;
// A protocol or URL token has to be isolated as one unit. "cortex://" ends in bidi-neutral
// characters (":" and "/"), so a run that stops at the last letter leaves them outside the
// isolate; the bidi algorithm then reads them with the surrounding right-to-left text and the
// screen shows "//:cortex" instead of "cortex://". This alternative is tried first, so the whole
// token is taken at once. Measured by scripts/rtl-bidi-check.mjs.
const PROTO = /[A-Za-z][A-Za-z0-9+.\-]*:\/\/[A-Za-z0-9\-._~:\/?#\[\]@!$&'()*+,;=%]*/g;
// Numbers carry the same hazard: a range, a version or a size joined by a hyphen, slash, colon or
// dot is one unit, and if each part is isolated separately the parts are ordered right-to-left and
// "1-2" is drawn as "2-1". Taken whole, with an optional short unit after a space ("2.5 GB").
const NUM = /[vV]?\d+(?:[.,:\-\u2013\/]\d+)*(?:\s?[A-Za-z%]{1,4}(?![A-Za-z]))?/g;
const LTR_RUN = new RegExp(PROTO.source + '|' + NUM.source + '|' + LATIN_RUN.source, 'g');
// Pure: no language state. Exported so the bidi checker measures exactly what the app renders.
export function wrapLtrRuns(s) {
  if (!s) return s;
  return s.replace(LTR_RUN, m => '\u2066' + m + '\u2069');
}
export function isolateLatin(s) {
  if (!RTL_LANGS.includes(lang) || !s) return s;
  return wrapLtrRuns(s);
}
/* A COUNT AND ITS NOUN, IN ONE PLACE. Every sentence that printed "3 event(s)" carried the plural problem
 * inside its own string: the "(s)" is a machine's way of refusing to choose, and it reads that way in all 98
 * languages. tn() picks the form for the count and translates the form it picked, so the fix is the rule rather
 * than six strings. A dictionary that has not got the chosen form falls back to English, which is what t() does
 * for any missing key. */
export function tn(n, one, many) { return t(Number(n) === 1 ? one : many); }

export function t(s) {
  s = canonical(s);
  if (lang === 'en' || !dict) return s;
  if (!(s in dict)) {
    // Untranslated fallback: the whole string is English, so isolate it as ONE run. Isolating each
    // Latin run separately lets the bidi algorithm order the runs right-to-left and the sentence
    // reads backwards ("... is available 5.81.0 Version." instead of "Version 5.81.0 is available.").
    return RTL_LANGS.includes(lang) ? '\u2066' + s + '\u2069' : s;
  }
  return isolateLatin(dict[s]);
}
// Placeholders survive translation, and a composed value is isolated ONCE as a whole.
//
// Two adjacent isolates in a right-to-left paragraph order themselves right to left, so wrapping the
// parts of a composed value separately renders "3/5" as "5/3". The rule is therefore: substitute the
// raw values first, then run the isolation pass over the finished string, never over the pieces.
export function tf(key, vars) {
  key = canonical(key);
  const rtl = RTL_LANGS.includes(lang);
  const has = dict && (key in dict);
  let s = has ? dict[key] : key;
  for (const [k, v] of Object.entries(vars || {})) {
    // Tolerate isolate marks the pass may already have put inside the braces.
    const re = new RegExp('\\{[\\s\u2066\u2069]*' + k + '[\\s\u2066\u2069]*\\}', 'g');
    s = s.replace(re, () => String(v));
  }
  if (!rtl) return s;
  // Untranslated fallback is one English sentence: isolate it whole. A translated string gets the
  // normal per-run pass over the composed text, which keeps a composed number or token in one piece.
  return has ? isolateLatin(s) : '\u2066' + s + '\u2069';
}

// A composed value the app builds itself (two numbers, a separator, a unit: "1280 x 1024 @1x",
// "0.0 MB / 505017 MB", "100%") is one run, so it is isolated once as a whole. Running the per-run
// pass over it would isolate its numbers separately and an RTL paragraph would reorder them.
export function isolateValue(v) {
  const str = v == null ? '' : String(v);
  if (!RTL_LANGS.includes(lang) || !str) return str;
  return '\u2066' + str + '\u2069';
}

export function x(s) { return t(s); } // mark-translatable alias

// Load a JSON file from the app origin. Tries absolute, then relative paths,
// then XHR (some app wrappers serve assets in ways fetch() rejects).
async function loadJson(name) {
  const tries = ['/i18n/' + name, 'i18n/' + name, './i18n/' + name];
  for (const u of tries) {
    try {
      const r = await fetch(u);
      if (r.ok) {
        /* A 200 that is not a pack is not a pack. Stop here instead of asking the same origin twice more
           and falling through to XHR, and never hand a parsed web page back as strings. */
        const text = await r.text();
        let pack = null;
        try { pack = JSON.parse(text || '{}'); } catch { pack = null; }
        return pack && typeof pack === 'object' && !Array.isArray(pack) ? pack : null;
      }
      // A 404 is the server saying the file is not there. The three tries are the same path on one
      // origin, so the other two only ask the same question again - and since 2026-12-08 an unknown
      // path answers 404 JSON instead of the shell, so English (whose strings are the source and has
      // no pack) was asking six times per load for a file that does not exist.
      if (r.status === 404) return null;
    } catch {}
  }
  for (const u of tries) {
    try {
      const txt = await new Promise((res, rej) => {
        const x = new XMLHttpRequest(); x.open('GET', u);
        x.onload = () => (x.status === 200 || x.status === 0) && x.responseText ? res(x.responseText) : rej();
        x.onerror = rej; x.send();
      });
      return JSON.parse(txt);
    } catch {}
  }
  return null;
}

export async function loadLangIndex() {
  if (index) return index;
  const d = await loadJson('index.json');
  index = d && d.languages && d.languages.length > 2 ? d : { languages: LANG_CODES };
  return index;
}

export function langNames(code) {
  // The curated table first: Intl's own data answers with the English name for some languages, and a
  // picker that is half native and half English is worse than either. Intl is the fallback for a code
  // the table does not carry yet.
  if (ENDONYMS[code]) return ENDONYMS[code];
  try {
    const dn = new Intl.DisplayNames([code], { type: 'language' });
    return dn.of(code) || code;
  } catch { return code; }
}

// A language that cannot be loaded must never look like it worked. Before this, a failed pack was
// parsed from the app shell (HTTP 200, HTML), JSON.parse threw, and the app quietly continued in
// English - and overwrote the stored choice on the way, so a Welsh user who tried one broken
// language lost Welsh too. Now nothing changes on failure: the language already on screen stays,
// the stored choice stays, and the failure is reported to the user.
const langFails = [];
export function drainLangFails() { const a = langFails.slice(); langFails.length = 0; return a; }

// quiet: used when the app is only probing the device's own tags at first launch. A device set to
// en-US asks for en-us, which has no pack, and the old code reported that probe as a failure - the
// user was told "Language unavailable . American English" on a phone whose language is English. A
// probe is not a choice: it reports nothing and the next candidate is tried.
export async function setLang(code, persist = true, quiet = false) {
  /* A device set to en-US asks for en-us.json, which no corpus has: English is the page's inline default
     and has no pack of its own. Resolve every en-* form to "en" before deciding whether to fetch, so the
     ask is gone rather than answered with a 404. */
  if (typeof code === 'string' && /^en([-_].*)?$/i.test(code)) code = 'en';
  if (code !== 'en') {
    let d = await loadJson(code + '.json');
    if (d) { try { localStorage.setItem('omni.dict.' + code, JSON.stringify(d)); } catch {} }
    else { try { d = JSON.parse(localStorage.getItem('omni.dict.' + code) || 'null'); } catch { d = null; } }
    if (!d) {
      if (!quiet) {
        langFails.push(code);
        try { window.dispatchEvent(new CustomEvent('omni:langfail', { detail: { code } })); } catch {}
        document.dispatchEvent(new CustomEvent('omni:lang', { detail: { ok: false, code } }));
      }
      return false;
    }
    dict = d;
  } else dict = null;
  lang = code;
  const rtl = RTL_LANGS.includes(code);
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.documentElement.lang = code;
  if (persist) localStorage.setItem('omni.lang', code);
  /* The DATUM account button is a script from another host that paints its own labels from the same
     pack. It watches documentElement.lang, sees the change we just made, and fetches
     /i18n/<code>.json a second time for the bytes we already parsed. Publishing what we hold lets it
     reuse them instead of asking again; nothing on this page reads it except that script. */
  try { window.__cortexPack = dict; window.__cortexLang = lang; } catch {}
  document.dispatchEvent(new CustomEvent('omni:lang', { detail: { ok: true, code } }));
  return true;
}

export async function initI18n() {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get('lang');
  const saved = fromUrl || localStorage.getItem('omni.lang');
  if (saved) {
    // A stored choice wins, and keeps winning.
    // A stored choice wins, and keeps winning. If its pack cannot be loaded, setLang reports the
    // failure and leaves the choice in storage, so the next boot tries again instead of silently
    // replacing the user's language with English.
    if (saved !== 'en') await setLang(saved, !!fromUrl);
    else { document.documentElement.dir = 'ltr'; try { window.__cortexPack = null; window.__cortexLang = 'en'; } catch {} }
    return;
  }
  // No stored choice: the app's fixed default, English. The device is not read - no app picks its
  // language from the device (his rule, 2026-12-25). ?lang= is read above, and a pick in Settings is
  // the stored choice that wins over this default.
  lang = 'en';
  document.documentElement.dir = 'ltr';
  document.documentElement.lang = 'en';
  try { window.__cortexPack = null; window.__cortexLang = 'en'; } catch {}
}
