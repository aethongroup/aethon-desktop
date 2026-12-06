# Translation worker

One endpoint for every product's build step, so no product calls a public translation service and no
product ships whatever a public service happens to answer.

Live at `https://datum-tr.aethongroup.workers.dev` (Cloudflare account 958e5017e0e74e6858938ea978382ae9,
script `datum-tr`, Workers AI binding `AI`, model `@cf/meta/m2m100-1.2b`, free tier, no card).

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
| `model_error` | Workers AI itself failed; the caller falls back to English |

Brand names (DATUM, AETHON, PRISM, FORGE, CORTEX, LUCID, EON, SENTRIX, OMNIVERSE, REDLINE, ORION) are
allowed to stay in Latin script.

## What this does not do

Short single words are the model's weakest case. `Trash` and `Delete` come back identical in German,
French and Spanish and are rejected, which means those two strings stay English rather than being
wrong. Full sentences translate reliably. If a product needs full coverage of short UI strings, the
honest fix is a small reviewed override file per language, not loosening the guards.

## Deploying

```
curl -X PUT "https://api.cloudflare.com/client/v4/accounts/958e5017e0e74e6858938ea978382ae9/workers/scripts/datum-tr" \
  -H "Authorization: Bearer $CF_TOKEN" \
  -F 'metadata=@meta.json;type=application/json' \
  -F 'worker.js=@worker.js;type=application/javascript+module'
```

`meta.json` is `{"main_module":"worker.js","compatibility_date":"2026-01-01","bindings":[{"type":"ai","name":"AI"}]}`.
The workers.dev route must be enabled once per script: `POST /accounts/<id>/workers/scripts/datum-tr/subdomain`
with `{"enabled":true,"previews_enabled":false}`.
