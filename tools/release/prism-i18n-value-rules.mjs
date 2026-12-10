/* What counts as a translated value.
 *
 * A back-translation test alone cannot answer it. A value that keeps the English words and appends a
 * target-language tail back-translates to something close enough to the source to score as a pass: in a
 * 60-pair Kannada sample, 26 of the 28 regenerated values that passed the meaning test were half English
 * ("Ripple ಬಳಕೆದಾರರು" for "Ripple users"). The meaning test cannot see the defect, so a judged value must
 * also be written in the target language. Brand and product names are the only Latin allowed.
 *
 * The rule: in a locale that is not written in Latin script, a value carrying a Latin word of three or
 * more letters that is not a brand or technical identifier is a fail. Short Latin runs ("9:16", "AI") and
 * brand names ("PRISM", "LUCID") do not trip it. In a Latin-script locale the rule says nothing: those
 * languages are written in these letters and the meaning test is the whole judgment there.
 *
 * Node: `node tools/release/prism-i18n-value-rules.mjs --self-test` proves the three cases.
 */

/* Product, company and technical names that stay Latin in every locale, as the brand rule requires. */
export const BRANDS = new Set([
  'prism', 'datum', 'lucid', 'forge', 'eon', 'stash', 'sentrix', 'ident', 'nur', 'cortex', 'orion',
  'aethon', 'instinct', 'github', 'cloudflare', 'whatsapp', 'telegram', 'youtube', 'google', 'apple',
  'android', 'windows', 'linux', 'webgpu', 'webgl', 'srt', 'png', 'jpg', 'jpeg', 'mp4', 'mov', 'pdf',
  'json', 'html', 'css', 'url', 'api', 'cpu', 'gpu', 'svg', 'csv', 'id', 'ios', 'macos', 'pro', 'max',
  'plus', 'lite', 'studio', 'beta', 'app',
  /* LUCID's product name. "Code Canvas" is a name and stays Latin in every pack, so an English
     "Code Canvas" in a pack is the invariant holding, not an English gap to fill. */
  'canvas',
  /* file formats and protocols a reader sees as themselves in every language */
  'gif', 'webm', 'mp4', 'mp3', 'wav', 'avi', 'hevc', 'h264', 'aac', 'zip', 'txt', 'https', 'http', 'rtmp',
  /* keys on a keyboard */
  'shift', 'ctrl', 'alt', 'cmd', 'esc', 'tab',
  /* other product names the app names in its copy */
  'drive', 'twitch', 'tiktok', 'instagram', 'facebook', 'chrome', 'safari', 'firefox', 'figma', 'notion',
  'slack', 'zoom', 'discord', 'spotify', 'iphone', 'ipad', 'usb', 'wifi', 'bluetooth', 'obs',
  /* the tail of the registered DATUM wordmark ("A PRODUCT OF DATUM Technology Group") */
  'technology', 'group',
]);

/* Locales written in Latin letters. Everything not listed here is held to the no-kept-English rule. */
const LATIN_SCRIPT = new Set([
  'af', 'az', 'bs', 'ca', 'ceb', 'cs', 'cy', 'da', 'de', 'en', 'eo', 'es', 'et', 'eu', 'fi', 'fil', 'fo',
  'fr', 'fy', 'ga', 'gd', 'gl', 'ha', 'haw', 'hr', 'ht', 'hu', 'id', 'ig', 'is', 'it', 'jv', 'la', 'lb',
  'lt', 'lv', 'mg', 'mi', 'ms', 'mt', 'nb', 'nl', 'nn', 'no', 'ny', 'pl', 'pt', 'rm', 'ro', 'rw', 'sk',
  'sl', 'sm', 'sn', 'so', 'sq', 'st', 'su', 'sv', 'sw', 'tl', 'tn', 'tr', 'ts', 'tk', 'uz', 'vi', 'wo',
  'xh', 'yo', 'zu',
]);

export const isLatinScript = (code) => LATIN_SCRIPT.has(String(code).toLowerCase().replace(/_/g, '-'));

/** The Latin words a value keeps that it should have translated. Empty when the value is clean. */
export function keptSourceWords(code, value) {
  if (isLatinScript(code) || typeof value !== 'string') return [];
  const out = [];
  /* {placeholders} are not words: a translated value keeps them in Latin on purpose. */
  const words = value.replace(/\{[^{}]*\}/g, ' ');
  for (const m of words.matchAll(/[A-Za-z][A-Za-z'’]{2,}/g)) {
    if (!BRANDS.has(m[0].toLowerCase())) out.push(m[0]);
  }
  return out;
}

/** True when the value is a fail under this rule: it keeps source-language words it should have translated. */
export const keepsSourceEnglish = (code, value) => keptSourceWords(code, value).length > 0;

/* Planted-fault proof, run by --self-test and by tools/ci/lint-i18n-value-rules.py. */
const CASES = [
  ['half-English value goes red', 'kn', 'Ripple ಬಳಕೆದಾರರು', true],
  ['clean Kannada value stays green', 'kn', 'ಏರಿಳಿತ ಬಳಕೆದಾರರು', false],
  ['brand name does not trip it', 'kn', 'PRISM ಬಳಕೆದಾರರು', false],
  ['brand with a tail stays green', 'kn', 'LUCID DATUM ಬಳಕೆದಾರರು', false],
  ['brand plus kept English goes red', 'kn', 'PRISM users', true],
  ['a Latin-script locale is not judged by this rule', 'de', 'Ripple Benutzer', false],
  ['short Latin runs do not trip it', 'kn', '9:16 ಅನುಪಾತ', false],
  ['a placeholder is not a kept word', 'kn', 'ನಿಮ್ಮಲ್ಲಿ {cur} ಇದೆ', false],
  ['a kept word beside a placeholder goes red', 'kn', 'ನಿಮ್ಮಲ್ಲಿ {cur} users ಇದೆ', true],
];

if (process.argv[1] && process.argv[1].endsWith('prism-i18n-value-rules.mjs') && process.argv.includes('--self-test')) {
  let bad = 0;
  for (const [name, code, value, want] of CASES) {
    const got = keepsSourceEnglish(code, value);
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${JSON.stringify(value)} -> ${got ? 'red' : 'green'} (wanted ${want ? 'red' : 'green'})`);
  }
  console.log(bad ? `${bad} of ${CASES.length} cases wrong` : `all ${CASES.length} cases as intended`);
  process.exit(bad ? 1 : 0);
}
