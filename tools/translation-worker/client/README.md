# translation-worker client

Thin client that fills product language packs from the `datum-tr` worker
(`https://datum-tr.aethongroup.workers.dev`). One file, no dependencies.

```
node client/translate-packs.mjs --packs <lang dir> [options]
```

| option | meaning |
| --- | --- |
| `--packs` | directory of `<locale>.json` packs (flat `key: string` maps) |
| `--en` | English source pack, default `<packs>/en.json` |
| `--keys` | only these keys, comma separated; default every key with an English string |
| `--locales` | only these locales; default every pack in the directory |
| `--memory` | directory of the memory builder's output, default `../memory/out` |
| `--route` | `instruct` (default, llama) or `m2m` (m2m100) |
| `--model` | instruct alias: `llama`, `qwen`, `scout` |
| `--batch` | strings per request, capped at the worker's 200 |
| `--dry` | read, translate, report, write nothing |
| `--report` | also write the JSON report to this path |
| `--allow-unnamed` | send locales the worker's name table does not name (off by default) |

## What it guarantees

- **A pack is filled, never overwritten.** An existing non-empty value is never replaced. Only keys
  that are missing or empty are written.
- **No key is collapsed.** Keys are carried one by one; two keys that share an English string are
  both translated and both written, and the memory is consulted per key.
- **Placeholders survive.** `{v1}`, `{{name}}`, `%s`, `%1$s` are shielded as `@@0@@` before the
  request and restored after it. A reply that loses, duplicates or renumbers a token is refused.
- **The reply is split on the request's own line count.** A batch of N strings must come back as N
  results; anything else is refused rather than shifted onto the wrong key.
- **Refused, not guessed.** A reply that is empty, identical to the English, drops a brand name, or
  comes back in the wrong script for the locale is refused and counted by reason.
- **Locales the worker cannot name are left alone.** The worker builds its prompt from a language
  name table (`LANG_NAMES` in `../worker.js`). A locale outside it is reported as
  `unsupported_by_worker` instead of being filled with a guess. A regional pack (`zh-CN`) is sent as
  its base language when that base is named.

## Memory first

`memory/build.py` builds `memory/out/<locale>.json` from the product corpora
(`{ locale, strings: { english: { t, refused? } }, glossary }`). The client reads that shape and
fills any key the memory answers cleanly **without a request**, then sends only what is left. A
memory entry that the guards refuse is not used.

## Self-test

```
node client/selftest.mjs
```

Runs the real client against a local mock worker: memory-before-request, fill-only write, placeholder
restore, identical and brand-loss refusals, and the request count. Nine checks, no network, no
neurons.

## Cost

Every request costs Workers AI neurons against the account's daily free allocation (10,000). When it
is spent the worker answers `rejected: "model_error"` with `4006: you have used up your daily free
allocation`. The client records that per locale as `worker:model_error(...)` and stops that locale;
it does not retry in a loop. The allocation resets at 00:00 UTC.
