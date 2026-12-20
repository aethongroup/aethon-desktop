> **This copy is a read-only mirror.** The source of the `datum-tr` worker is
> `aethongroup/majlis/datum-tr/index.js`, and it is deployed from there by
> `aethongroup/majlis/.github/workflows/datum-tr-deploy.yml` (or `node datum-tr/deploy.mjs`). The live script
> carries `/spend`, the per-call attempt rows, the pool breaker and the per-product share; this copy does not,
> so deploying it would be a rollback. Do not edit or deploy the file here - change the source and let its
> workflow run. Declared 20 Dec 2026.

# Translation worker

One endpoint for every product's build step, so no product calls a public translation service and no
product ships whatever a public service happens to answer.

Live at `https://datum-tr.aethongroup.workers.dev` (Cloudflare account 958e5017e0e74e6858938ea978382ae9,
script `datum-tr`, Workers AI binding `AI`, free tier, no card).

Two routes on one worker: `/translate` on `@cf/meta/m2m100-1.2b`, a translation model, and
`/translate-instruct` on an instruct model that can be told what a UI label is and gated by
back-translation. The benchmark below is why both exist and what each one is good for.

## Call shape

```
POST /translate
{"source": "en", "target": "ar", "strings": ["Settings", "Save changes"]}
```

```json
{"source":"en","target":"ar","model":"@cf/meta/m2m100-1.2b","requested":2,"translated":2,
 "results":[{"in":"Settings","out":"الإعدادات"},
            {"in":"Save changes","out":"حفظ التغييرات"}]}
```

A string that fails a quality guard comes back with `"out": null` and the reason:

```json
{"in":"Save changes","out":null,"rejected":"untranslated_fragment"}
```

Callers fall back to English on `out: null`. That is the point: an honest English string beats a
dictionary dump, phonetic notation, or half a sentence left in English.

`GET /health` returns the model, the limits and whether the route is up.

## Instruct route

```
POST /translate-instruct
{"source": "en", "target": "my", "strings": ["Open in browser"], "model": "llama"}
```

`model` takes an alias (`llama`, `qwen`, `scout`) or a full `@cf/` id; the default is `llama`.
Each result carries `in`, `out`, `raw` (what the model said before the guards), `back` (its
back-translation) and `rejected`. `out: null` still means "keep your current text".

| Alias | Model |
|---|---|
| `llama` | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |
| `qwen` | `@cf/qwen/qwen2.5-coder-32b-instruct` |
| `scout` | `@cf/meta/llama-4-scout-17b-16e-instruct` |

This is the route products are meant to call. `/translate` on m2m100 stays only so the benchmark
can still run against it.

The instruct route runs at temperature 0, so the same string answers the same way on every build,
and the cache key carries the guard version, the model id and the token budget: a string translated
by one model is never served as another model's answer, and a run that ran out of budget is not
reused by a call that asked for more. Changing the model on purpose means bumping the key.

Instruct calls are dearer than m2m100 on the free tier, so the pool inside the worker is 2, not 4.
The ids first wired here (`llama-3.1-8b-instruct-fp8`, `qwen3-30b-a3b-fp8`) were retired on
2026-11-20; check `/health` for what is actually bound.

## Two optional passes, both measurable

`repair` (default on) gives a string the guards rejected as `untranslated_fragment` one extra call
that shows the model its own answer and asks it to translate the words it left in English. The
result is kept only if it passes the same guards as a first attempt, and the item comes back with
`repaired: true`.

`label_prompt` (default on) switches the system prompt for strings of three content words or fewer
to one that names the job (toggle state, button label, menu item, field name).

Both are in the cache key, so `{"repair": false}` and `{"label_prompt": false}` measure the before
and after in one run without a cached answer masking the difference. On the Lao twenty-string
sample neither moved the accept count (4 of 20 with both off, 3 of 20 with both on): the repair pass
converted three fragments that then failed elsewhere, and the binding refusal was back-translation
drift on style names.

## Benchmark

`bench/bench.py` scores both routes against the two sets the CORTEX work produced: thirteen Greek
labels and twelve Burmese strings from the live worklist, with the pass rule and the `must_not`
failures written into the data files. Run it with `python3 bench/bench.py` from this directory.

One run, temperature 0.1, current guard:

| Model | Greek (13) | reference-exact | Burmese (12) |
|---|---|---|---|
| `@cf/meta/m2m100-1.2b` | 4 | 2 | 1 |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | 9 | 3 | 7 |
| `@cf/qwen/qwen2.5-coder-32b-instruct` | 10 | 4 | 1 |
| `@cf/meta/llama-4-scout-17b-16e-instruct` | 10 | 4 | 5 |

m2m100's Greek failures are the ones that started this: `Squircle` -> Σκάρδαλο, `Synthwave` ->
Σύνδεσμος, `OFF` -> ΕΞΩ, `Trash` -> Τραμπ, `Settings` -> Ρυθμίσεις with the round trip returning
"Regulations". On Burmese it left Digital, Civilization, Arena, Default, storage and "Add to home"
in Latin on 11 of 12. Llama 3.3 put whole sentences in Myanmar script with only brand names in
Latin; Qwen 2.5 coder mixes Devanagari and Thai glyphs into Burmese words and is not usable there.

The same model moves by about two items between runs at temperature 0.1 (llama 3.3 scored 7, 9 and
9 on Greek across three runs), so read the table as a band, not a score.

## Limits

- 200 strings per request, 2000 characters per string.
- Concurrency inside the worker is 4, so a batch of 12 UI strings takes about two seconds cold.
- Answers are cached for 30 days, keyed by source, target, the string, and the guard version. A
  stricter guard bumps the guard version, which is why tightening the rules replaces old answers
  instead of being masked by them for a month.

## Guards, and why each one exists

| Reason | Rejected when |
|---|---|
| `identical` | the answer is the input, in a language that should differ |
| `ipa` | the answer carries IPA characters |
| `phonetic` | the answer carries a bracketed phonetic transcription |
| `empty`, `no_letters`, `mostly_punctuation` | the answer is not words |
| `multiline`, `synonym_list` | the answer is a dictionary dump rather than one string |
| `wrong_script` | the target language writes in another script and the answer is not in it |
| `untranslated_fragment` | a non-Latin target keeps an English word straight from the input, as in "Save 変更" |
| `too_long` | the answer is many times the input, which means a dump rather than a translation |
| `back_translation_drift` | instruct route only: the answer, translated back to the source language, no longer means the input. A label of three content words or fewer has to come back whole, a sentence may be reworded by half |
| `back_translation_failed` | instruct route only: the round trip itself returned nothing |
| `model_error` | Workers AI itself failed; the caller falls back to English |

Brand names (DATUM, AETHON, PRISM, FORGE, CORTEX, LUCID, EON, SENTRIX, OMNIVERSE, REDLINE, ORION) are
allowed to stay in Latin script.

## What this does not do

Short single words are m2m100's weakest case. `Trash` and `Delete` come back identical in German,
French and Spanish and are rejected, which means those two strings stay English rather than being
wrong. The instruct route does much better there (9 of 13 Greek labels against 4) but is not adopted
by any product yet.

Two limits, in plain words, because whoever adopts this next needs both:

- **Blind to a transliteration.** A one-word round trip cannot tell a loanword from a wrong sense.
  `Squircle` -> Σκουέρικλ comes back as "Squirrel" and passes. For a neologism a transliteration is
  arguably correct localization, so this stays; it also means the guard will not catch a
  transliteration that a native speaker would consider wrong.
- **Conservative about a reworded sentence.** When the round trip rephrases a correct answer it is
  refused: "The Next Digital Civilization." came back as "The upcoming digital culture" and the
  string stayed English. An honest English fallback beats a wrong translation, so this stays too.

Both mean the coverage number is lower than the model's real quality. A gap is not a defect.

## Guards and scripts that needed fixing

- There was no Myanmar entry in the script table, so a Burmese target had no script guard at all and
  an all-Latin answer passed every check. Added `my`, `km`, `lo`, `si`, `ka`, `hy`, `am`.
- The punctuation-ratio guard mis-fired on Burmese, because stacked combining marks count as visible
  characters but not as letters: `Aurora (default)` was rejected as `mostly_punctuation`. That test
  now runs only for targets without a script check of their own.
- An embedding was tried as the sense test and dropped: on single words `bge-m3` rates "Discard" for
  Trash (0.52) below "outside" for OFF (0.63), so cosine cannot separate a synonym from a wrong
  sense at label length. Word overlap with a shared-prefix stem rule does.

## Deploying

```
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/958e5017e0e74e6858938ea978382ae9/workers/scripts/datum-tr" \
  -H "Authorization: Bearer $CF_TOKEN" \
  -F 'metadata=@meta.json;type=application/json' \
  -F 'worker.js=@worker.js;type=application/javascript+module'
```

`meta.json` is `{"main_module":"worker.js","compatibility_date":"2026-01-01","bindings":[{"type":"ai","name":"AI"},{"type":"analytics_engine","name":"TR_ANALYTICS","dataset":"tr_requests"}]}`. The analytics binding is what names this worker's callers: one datapoint per request, sampled one in five on the routes, with the caller's address in the last blob.
The workers.dev route must be enabled once per script: `POST /accounts/<id>/workers/scripts/datum-tr/subdomain`
with `{"enabled":true,"previews_enabled":false}`.
