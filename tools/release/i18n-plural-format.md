# Count strings and plural forms: the format, the selector, and what the gate refuses

One file, so the three runtimes cannot each read the spec differently. Approved by main on 2026-12-11;
implementation of the cells is a product-lane task, and this is the contract it implements.

## The problem it solves

A plural is one phrase in several states, and the states belong to the language. Arabic distinguishes six
cardinal categories, Russian four, German two, Japanese one. A pack that carries one form is not "less
complete": it says the wrong thing for the numbers that are not the form it carries. Measured today in this
tree: LUCID cs-CZ carries `{n} chatů` for `{n} chats`, which is the genitive plural, so "1 chatů" and
"3 chatů" are both wrong; ar-EG carries `{n} محادثة`, singular, wrong for 3 to 10. German `{n} Chats` and
Japanese `{n} 件のチャット` are right as they stand, because those languages and that noun take one form.

## First caution: count the family the reader actually reads

A form is only worth counting in the key family the running code asks for. ORION's counted-noun selector is
`cph(n, fam)`, and it reads `plf_<family>_<category>`, falling back to `plf_<family>_other` then
`plf_<family>_one`. Exactly one pack supplies that family: `ar.json`, 98 keys over 14 families and 7 bands.
The other 96 packs carry `pl_cores_*`, `pl_f_items_*`, `pl_n_chars_*` and `pl_ws_windows_*`, a different
prefix the page never asks for.

A measurement taken over that other prefix reads 168 cells and is wrong in the way that matters most: filling
it would move the debt numbers without changing a rendered string. Measured over `plf_`, which is what a
reader sees, the same rule gives 2,954 cells across 96 of 97 locales, plus 70 paired-dual `two_p` cells.
620 of those cells can be supplied by reusing a value that already exists under one of the four legacy
prefixes, 155 in each of cores, items, chars and windows, and 645 of the 664 legacy values are real
translations rather than English copies. Nothing else in the packs can be aliased: the other ten families
have no legacy form.

So before counting forms, read the selector. A count over a key family nothing reads is a count that agrees
with itself.

The same mistake runs the other way. `plf_strings_*` is a family the selector can read and no call site
names, so its 211 cells cannot change a rendered string and the population a fill can move is 2,743 cells
over 13 families, not 2,954 over 14. Count the families from the call sites, for the same reason you read
the selector before counting the forms.

## Second caution: a cell is a phrase, and it needs an empty slot

A cell is a whole counted phrase, not a noun: `{n} Kerne`, `3 cores`, `نواة واحدة`. The selector
substitutes it into the slot where the number was, so it can only land in a slot the sentence leaves
empty. A form cannot be added to a pack whose sentence already carries the noun, because the reader then
gets the noun twice and loses the number.

The English source is already in that shape. Its frames leave the slot empty:

    items_here_folders_and_files   "{v1} here: {v2} and {v3}."
    has_words_characters_and_lines '"{v1}" has {v2}, {v3} and {v4}.'
    lucid_monitor                  "System Monitor is open: {v1}, {v2} of uptime, {v3} running."
    lucid_files_one                "Files is in {v1} with {v3}: {v2}"
    arc_created                    "Wrote {p} with {n}"

English gets its nouns from the fallback table (one file / {n} files, and so on), and `ar.json` is the
only pack that writes its sentences the same way. The other 96 packs were translated as sentences with the
noun written in, so today every count in them renders one fixed form - `ru` reads "1 языков", `de` "1
Kerne", `pl` "1 rdzeni", `mt` "1 cores". That is a wrong form, not a missing noun.

Filling or aliasing a cell into one of those sentences does not fix the form, it breaks the sentence.
Rendered from the packs with the page's own selector, before and after a legacy-prefix fallback:

    de  "Systemmonitor ist offen: 1 Kerne"    ->  "Systemmonitor ist offen: Kern Kerne"
    ru  "Системный монитор открыт: 1 ядер"     ->  "... ядро ядер"
    pl  "1 rdzeni"                             ->  "rdzeń rdzeni"
    it  "1 core"                               ->  "core core"
    cy  "1 craidd"                             ->  "craidd craidd"
    sr  "1 jezgara"                            ->  "jezgara jezgara"
    de  third slot "2 läuft"                   ->  "Fenster läuft"

So the order of work is fixed: the sentence drops the noun first, then the cell can carry it. That is
per-language work - Russian puts the counted noun before the number in `items_here_folders_and_files`
("Элементов здесь: {v1}"), Welsh mutates a noun after a numeral, Arabic already reads correctly - and it
belongs in the same native pass as the cells it unblocks.

Count the keys from the call sites, not from the map. The map has 18 entries; 16 of them are rendered
through the plural path. Two are inert, and they are the two a reader of the map would count:

  - `languages` is rendered with `t('languages').replace('{n}', numF(...))` in the language picker, so its
    family is never consulted and its sentence keeps its noun. Correct as it stands.
  - `lng_total` has no call site at all: the picker renders `lng_total2` and `lng_cover`. The string is
    dead, and so is its map entry.

So a rewrite or a fill driven by the map's 18 would touch one string that needs nothing and one that
renders nowhere. Driven by the 16 that reach a call site, it touches exactly the sentences that can be
wrong.

One more thing to check before relying on an alias: 14 of the 97 packs carry no legacy values at all
(bn es fr fy haw ht ig ku la lb mg mt my zh-TW), so a legacy-prefix fallback changes nothing in them, and
Spanish and French are among the 14.

## The format

Packs stay flat maps of one key to one string. A count string keeps its existing key, and the key's value is
the **`other`** form. Each additional form is a second entry whose key is the base key plus a suffix:

```
"{n} chats"        -> "{n} Chats"      the other form, and the fallback for every category
"{n} chats_one"    -> "{n} Chat"
"{n} chats_two"    -> ...
"{n} chats_few"    -> ...
"{n} chats_many"   -> ...
"{n} chats_zero"   -> ...
```

Rules:

1. The base key is the `other` form and must always exist and be filled. It is what an unfilled language
   uses, so a language with no forms yet degrades to exactly today's behaviour rather than to a blank.
2. A suffix entry exists only for a category the language actually distinguishes. Never write an empty or
   copied suffix to "complete" a set: an absent suffix is the signal that the language does not need it.
3. Every form carries the same placeholder set as the base, `{n}` included. A form that drops `{n}` is a
   bug, not a translation choice, and the prover refuses it (`why: 'placeholder'`).
4. No ICU syntax in a key. `{n, plural, ...}` in the source changes the key, which orphans every existing
   translation of that string: PRISM 4 keys x 97 packs = 388 cells, LUCID 3 x 100 = 300, ORION 6 x 97 = 582.
   The suffix format is additive and orphans nothing.

## The selector

```js
// tools/release/i18n_plural_forms.mjs: selectForm(pack, baseKey, locale, n)
const PR = Intl.PluralRules;
const cat = new PR(locale, { type: 'cardinal' }).select(Number(n));   // 'zero'|'one'|'two'|'few'|'many'|'other'
const value = (cat !== 'other' && pack[baseKey + '_' + cat]) || pack[baseKey];
```

`Intl.PluralRules` with `type: 'cardinal'`, never a hand-written list of categories per language, and never
`ordinal` (that is a different question: "3rd", not "3 items").

`tools/release/cldr-plurals-cardinal.json` is a **cache** of that call, not a source of truth. `Intl.PluralRules`
is authoritative at runtime; the card exists so a gate or a build can work without a runtime, and any
disagreement between the two is the card's defect. Regenerate it with
`node tools/release/i18n_plural_forms.mjs --write-card --codes <list>` and compare it with `--check-card`, which
runs in the pre-push runner as `i18n-plural-card`. Measured 2026-12-11, the first comparison found seven
disagreements: ht and la missing entirely, vi listed with a `one` category Intl does not give it, and three
languages whose `many` is compact notation. The card is now 330 languages generated from node v22.23.5 (ICU
77.1) and the check is green. Note for
readers of that file: `many` for Italian, Spanish, Portuguese and French is compact notation ("1 milione")
only, so those languages behave as two categories in a count string, and the gate treats them that way.

`selectForm` is the executable form of this section and `node tools/release/i18n_plural_forms.mjs --selftest`
proves it: the suffix wins where it exists, a missing category falls back to the base, a one-category language
never looks for a suffix, and no value at all returns `null` so the caller falls back to English.

## Worked example per runtime

Each one is a small diff to the lookup function that runtime already has. The rule is the same three steps in
all three: pick the category, look for the suffixed key, fall back to the base key, then to English.

### LUCID web (`lucid-web/app.js`, `const t = (k, vars) => { ... }`)

```js
const t = (k, vars, n) => {
  const dict = DICT[S.lang] || {};
  const pick = (map, key) => {
    const cat = n == null ? 'other' : new Intl.PluralRules(S.lang, { type: 'cardinal' }).select(Number(n));
    return (cat !== 'other' && map[key + '_' + cat]) || map[key];
  };
  const d = pick(dict, k);
  if (d) return fillVars(d, vars);
  const en = DICT.en[k] || k;
  return fillVars(pick(packOf(S.lang), en) || en, vars);
};
```

Call site today: `t('{n} chats', { n: n })` keeps working unchanged, because `n` is already in `vars`. A call
site that wants the right form passes the same number as the third argument: `t('{n} chats', { n: n }, n)`.
Where a count is composed as number + label (`estTokens(v) + ' ' + t('tokens')`), nothing changes: that is the
label-and-number shape and it needs no plural machinery.

### PRISM desk (`prism/desk-src/app/index.html`, the lookup that ends `return bidiNum((I18N[LANG] && I18N[LANG][k]) || en || k);`)

```js
const tr = (k, n) => {
  const cat = n == null ? 'other' : new Intl.PluralRules(LANG, { type: 'cardinal' }).select(Number(n));
  const pack = I18N[LANG] || {};
  const v = (cat !== 'other' && pack[k + '_' + cat]) || pack[k] || I18N.en[k] || k;
  return bidiNum(v);
};
```

PRISM's four count strings are all "N things happened" confirmations, so their call sites already have the
number in hand.

### ORION web (`index.html`, `function T(en,ar){ return (typeof tr==='function') ? tr(en,ar) : en }`)

```js
function T(en, ar, n) {
  const loc = currentLangCode();                       // the code whose lang/<code>.json pack is loaded
  const cat = n == null ? 'other' : new Intl.PluralRules(loc, { type: 'cardinal' }).select(Number(n));
  const key = (cat !== 'other' && PACK[en + '_' + cat]) ? en + '_' + cat : en;   // PACK is that lang pack
  return (typeof tr === 'function') ? tr(key, ar) : en;
}
```

ORION already ships four form sets (`pl_cores`, `pl_f_items`, `pl_n_chars`, `pl_ws_windows`) keyed `_one`,
`_other`, `_zero`. Those are the same format with three of six categories, so ORION needs `_two`, `_few` and
`_many` added rather than a new mechanism.

## What the gate refuses, and what it does not

`node tools/release/i18n_plural_forms.mjs --dir <packs> --en <source> --all`

Refuses:

- a locale whose forms of one phrase are all identical while its language distinguishes three or more
  categories (that is a form set that never got filled: ORION `sr pl_cores_one` is `jezgara` where the
  Serbian singular is `jezgro`);
- a source form set keyed `one/other/zero` shipped to a tree whose locales need categories it has no key for
  (17 ORION locales, `ar` first: two, few, many);
- a source ICU template that carries fewer categories than the tree's languages need;
- a locale that drops an ICU plural for a language with more than one category.

Does not refuse, deliberately:

- **two-category languages carrying one form.** German says "ein Zeichen" and "zwei Zeichen", "ein Fenster"
  and "zwei Fenster"; an invariant noun takes one form and a check that refused it would be red on correct
  work. Three or more categories is the line.
- **Italian, Spanish, Portuguese, French with one form** for the same reason: their `many` is compact
  notation only.
- **literal count sentences** ("0 tokens", "3 files"): translating each as written is correct. Their defect is
  that the source has no template at all, which is a source fix, and the gate reports it as a source count
  string rather than as a pack failure.

## Filling

Never one cell at a time. `tools/release/i18n_route_fill.mjs` asks `fillRefusal` per cell before any request
is built: a member of a form set, or a bare `{n}` template for a language with three or more categories, keeps
its English, is counted, and the run prints the list. The forms themselves are machine-filled through the
prover, and the cells in three-or-more-category languages get a native check on a stratified sample before
anyone calls them fixed. Cells only a speaker can settle wait in
`tools/release/i18n_native_review_queue.json`, not in a hand edit.

## The rule for new copy

Counts are a label and a number, never a number inside a sentence, unless the string is already in this
format. `Files: 3` and `3 tokens` beside a label need no plural engine and cannot be wrong; `3 files` needs
one. A new string with a count inside it is a review comment, not a translation task.
