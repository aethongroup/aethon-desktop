/* Serbian Latin to Cyrillic, for values in the sr pack that were written in the wrong script.
 *
 * The sr pack is Cyrillic (569 values, 17 ASCII). A handful of values are Serbian in Latin letters, which
 * is correct Serbian in the wrong alphabet for this pack. The fix is the alphabet, not the words, so it is
 * a transliteration and not a translation: no model is involved anywhere in this path.
 *
 * The table is Gaj's Latin alphabet to Serbian Cyrillic, digraphs first so lj/nj/dž are one letter.
 * Two things are left in Latin on purpose: {placeholders}, because the app substitutes into them, and
 * brand names, because the product rule keeps them Latin in every locale. A hyphenated word that starts
 * with a brand keeps its case ending in Latin too ("Google-a"), which is ordinary Serbian practice.
 *
 *   node tools/release/sr-transliterate.mjs --table     print the mapping
 *   node tools/release/sr-transliterate.mjs "Uvoz"      transliterate one string
 */

export const DIGRAPHS = [
  ['Lj', 'Љ'], ['lj', 'љ'], ['NJ', 'Њ'], ['Nj', 'Њ'], ['nj', 'њ'],
  ['DŽ', 'Џ'], ['Dž', 'Џ'], ['dž', 'џ'],
];

export const LETTERS = [
  ['A', 'А'], ['a', 'а'], ['B', 'Б'], ['b', 'б'], ['C', 'Ц'], ['c', 'ц'], ['Č', 'Ч'], ['č', 'ч'],
  ['Ć', 'Ћ'], ['ć', 'ћ'], ['D', 'Д'], ['d', 'д'], ['Đ', 'Ђ'], ['đ', 'ђ'], ['E', 'Е'], ['e', 'е'],
  ['F', 'Ф'], ['f', 'ф'], ['G', 'Г'], ['g', 'г'], ['H', 'Х'], ['h', 'х'], ['I', 'И'], ['i', 'и'],
  ['J', 'Ј'], ['j', 'ј'], ['K', 'К'], ['k', 'к'], ['L', 'Л'], ['l', 'л'], ['M', 'М'], ['m', 'м'],
  ['N', 'Н'], ['n', 'н'], ['O', 'О'], ['o', 'о'], ['P', 'П'], ['p', 'п'], ['R', 'Р'], ['r', 'р'],
  ['S', 'С'], ['s', 'с'], ['Š', 'Ш'], ['š', 'ш'], ['T', 'Т'], ['t', 'т'], ['U', 'У'], ['u', 'у'],
  ['V', 'В'], ['v', 'в'], ['Z', 'З'], ['z', 'з'], ['Ž', 'Ж'], ['ž', 'ж'],
];

/* Names that stay Latin, matching tools/release/prism-i18n-value-rules.mjs. */
export const KEEP_LATIN = [
  'datum', 'prism', 'lucid', 'forge', 'eon', 'stash', 'sentrix', 'ident', 'nur', 'cortex', 'orion',
  'aethon', 'github', 'google', 'cloudflare', 'whatsapp', 'telegram', 'youtube', 'apple', 'android',
  'windows', 'linux', 'chrome', 'safari', 'firefox', 'figma', 'notion', 'slack', 'zoom', 'discord',
  'spotify', 'instagram', 'facebook', 'twitch', 'tiktok', 'iphone', 'ipad', 'webgpu', 'webgl',
];

const DIGRAPH = new Map(DIGRAPHS);
const SINGLE = new Map(LETTERS);

export function transliterateWord(word) {
  const lower = word.toLowerCase().replace(/[^a-zčćđšž]/g, '');
  if (KEEP_LATIN.includes(lower)) return word;           // a brand name stays Latin
  if (KEEP_LATIN.some((b) => lower.startsWith(b) && word.includes('-'))) return word; // brand + case ending
  let out = '';
  for (let i = 0; i < word.length; i++) {
    const two = word.slice(i, i + 2);
    if (DIGRAPH.has(two)) { out += DIGRAPH.get(two); i++; continue; }
    const one = word[i];
    out += SINGLE.has(one) ? SINGLE.get(one) : one;
  }
  return out;
}

/** Transliterate a whole value: {placeholders} and brand names stay as they are. */
export function transliterateValue(value) {
  return value.replace(/\{[^{}]*\}|[A-Za-zČĆĐŠŽčćđšž]+(?:-[A-Za-zČĆĐŠŽčćđšž]+)*/g, (m) => (m.startsWith('{') ? m : transliterateWord(m)));
}

if (process.argv[1] && process.argv[1].endsWith('sr-transliterate.mjs')) {
  const args = process.argv.slice(2);
  if (args.includes('--table')) {
    console.log('digraphs: ' + DIGRAPHS.map(([a, b]) => `${a}->${b}`).join(' '));
    console.log('letters:  ' + LETTERS.map(([a, b]) => `${a}->${b}`).join(' '));
    console.log('kept Latin: ' + KEEP_LATIN.join(' '));
  } else if (args.length) {
    console.log(transliterateValue(args[0]));
  }
}
