# Translation notes: judgement calls that must not be "corrected"

Strings where the literal word does not fit and the shorter form was chosen on purpose.
If a later pass changes these back, the wallpaper caption check (`wallfit.mjs`) fails at
320 with a 92% margin, because the wider word breaks mid-word inside an 85px card.

- hy (Armenian), "Nebula" and "Deep nebula": Նեբուլա / Խորը նեբուլա.
  The native word միգամածություն measures 100px against a 71px budget and cannot fit.
  Transliteration is deliberate.
- haw (Hawaiian), "City night" and "City neon": Pō kaona / Kaona neon.
  kūlanakauhale (city) is a single 80px word with no shorter native form; kaona (town)
  is the near-synonym chosen so the caption fits.
- mg (Malagasy), "Mountains dusk" and "Mountains ice": Havoana takariva / Havoana ranomandry.
  tendrombohitra (mountain) is 87px; havoana (highland) is the near-synonym chosen to fit.
- ru (Russian), "Low poly violet": Лоу-поли лиловый, not фиолетовый.
  фиолетовый alone is 78px and would break again; лиловый is the same hue family and fits.

Register decisions that are also deliberate, so a later pass does not "fix" them:
- de is du throughout; nl is je throughout; it is tu; hu is informal.
- fr is vous throughout; ru, uk and id are formal throughout.
  The register gate in `langcheck.py` fails if any of these flips.

## Caption fit at 320: the CJK exemption was wrong (v5.113)
- `wallfit.mjs` used to skip any caption containing CJK, Thai, Lao or Myanmar characters, on the theory that breaking between characters is normal typography there. It is, in running text. But a 9-character caption in a 71px thumbnail still lands on two lines, and on the 360 ja screenshot "ラグーンのメッシュ" did exactly that while its neighbours sat on one line. The rule is one line per caption in every language, so the exemption is gone and the whole value is measured for all 98 languages.
- That exposed 31 captions in 7 languages that could not fit: ja 10, my 8, th 5, km 3, lo 3, zh-CN 1, zh-TW 1. All shortened; 0 remain. Verified on screen at 360.
- ja lost the "X のメッシュ" pattern because no 7-9 character caption fits 71px: the gradient names are now bare nouns (夜明け, ラグーン, 蘭, 残り火, ミント, 夜). Do not "restore" the メッシュ suffix. Low poly became ローポリ青 / ローポリバラ / ローポリ紫, hex grid 六角グリッド, synthwave シンセ.
- th "Match night pitch" was also a mistranslation of "Match" as a verb (ตรงกับ = "corresponds to"); now สนามกลางคืน.
- km, lo, my and th shortenings are machine-assisted shorthand, not hand-written prose: they are labels of 2-4 words, chosen to fit, and a native reader should sanity-check them.

## A floating control over scrolling content needs a scrim, not spacing (v5.114)
- The ja Settings screen showed what looked like a stray apostrophe before "Windows 版をダウンロード". The string was correct: it was the floating back chevron (40px circle at x=10, z 6) with the download pill scrolled up behind it, its text at y=-13. The zh-CN screen hid it only because its pill was 8px further left, so the circle covered the start of the word instead of leaving one stroke beside it.
- Rule: a floating control over scrolling content needs a scrim or a solid backdrop under it. Never a spacing tweak that happens to work at one scroll position, because content keeps scrolling.
- Implementation: `body[data-ui="phone"] .window.sheet::before`, 54px tall (the same height as `.w-body`'s top padding), panel colour to transparent, `z-index: 5` under the titlebar's 6. One rule covers every phone sheet, since every app opens as a sheet there, not just Settings.

## Latin and CJK take a space (v5.117)
- Rule: in a CJK locale, a Latin run and a CJK character always have a space between them, in both directions. The packages list had "CORTEX ノート" with the space and "CORTEX天気" / "CORTEXプレーヤー" without, which reads as careless in a list people scan.
- Exempt on purpose: numeric-unit tokens where the convention is no space (3D, 4K, 5G, MP3), full-width Latin, and anything inside a URL. The matcher skips a Latin run immediately preceded by a digit for exactly that reason.
- 53 strings fixed (ja 23, zh-CN 15, zh-TW 15). Gate: cjkspace.py, exits 1 on any junction without a space; planted "CORTEX天気" back, it fired; restored, 0.
