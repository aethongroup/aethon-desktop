# FORGE /api: live vs reconstruction

Measured 2026-12-09 11:01 UTC. Live: aethonforge.pages.dev. Reconstruction: the same tree under `wrangler pages dev`, three dummy provider keys set so `/api/ai-status` counts 3.

| method | path | body | live | reconstruction | same |
|---|---|---|---|---|---|
| GET | `/api/health` | - | 200 · application/json; charset=utf-8 · 44 B | 200 · application/json; charset=utf-8 · 44 B | yes |
| POST | `/api/health` | `{}` | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| PUT | `/api/health` | - | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| OPTIONS | `/api/health` | - | 204 · (none) · 0 B | 204 · (none) · 0 B | yes |
| HEAD | `/api/health` | - | 404 · text/html; charset=utf-8 · 0 B | 404 · text/html; charset=utf-8 · 0 B | yes |
| GET | `/api/ai-status` | - | 200 · application/json · 24 B | 200 · application/json · 24 B | yes |
| POST | `/api/ai-status` | `{}` | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| DELETE | `/api/ai-status` | - | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| OPTIONS | `/api/ai-status` | - | 204 · (none) · 0 B | 204 · (none) · 0 B | yes |
| HEAD | `/api/ai-status` | - | 404 · text/html; charset=utf-8 · 0 B | 404 · text/html; charset=utf-8 · 0 B | yes |
| GET | `/api/zzz-nonexistent` | - | 404 · text/html; charset=utf-8 · 2382 B | 404 · text/html; charset=utf-8 · 2382 B | yes |
| POST | `/api/zzz-nonexistent` | `{}` | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| PUT | `/api/zzz-nonexistent` | - | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| OPTIONS | `/api/zzz-nonexistent` | - | 204 · (none) · 0 B | 204 · (none) · 0 B | yes |
| GET | `/api/auth/providers` | - | 404 · text/html; charset=utf-8 · 2382 B | 404 · text/html; charset=utf-8 · 2382 B | yes |
| POST | `/api/auth/providers` | `{}` | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| PUT | `/api/auth/providers` | - | 405 · (none) · 0 B | 405 · (none) · 0 B | yes |
| POST | `/api/ai` | `{}` | 400 · application/json · 15 B | 400 · application/json · 15 B | yes |
| POST | `/api/chat` | `{}` | 400 · application/json · 15 B | 400 · application/json · 15 B | yes |
| POST | `/api/code` | `{}` | 400 · application/json · 15 B | 400 · application/json · 15 B | yes |
| POST | `/api/forge` | `{}` | 429 · application/json · 16 B | 400 · application/json · 15 B | no () |
| POST | `/api/translate` | `{}` | 400 · application/json · 15 B | 400 · application/json · 15 B | yes |
| GET | `/api/chat` | - | 404 · text/html; charset=utf-8 · 2382 B | 404 · text/html; charset=utf-8 · 2382 B | yes |

**23 rows, 1 difference.** Every row compared on status, content-type, body bytes, and the headers cache-control, vary, access-control-allow-origin, referrer-policy, x-content-type-options.

## Measured but not replayed

`POST /api/translate` with a well-formed body (`{"from":"en","to":"ar","strings":["hi"]}`) was sent once by mistake during probing. The live host answered **200, application/json, 22 bytes**: a real translation, not a rejection. The app reads `j.t` from that response. This tree answers 501 instead, and the row was not repeated because each call spends provider quota.

`POST /api/forge` answered **429, application/json, 16 bytes (`{"error":"rate"}`)** once during a burst of probes, then went back to 400 on an empty body. So the live route has a rate limiter whose window, threshold and keying are not observable. The app already knows the code: it special-cases `error:"rate"`.

## What is not reconstructed, route by route

| route | observable | missing | what this tree does with a good body |
|---|---|---|---|
| `/api/ai` | rejects an empty body, 400 `{"error":"bad"}`; app reads `j.hero` | provider, prompt, hero schema | 501 `{"error":"not_reconstructed","route":"ai","unknown":[…]}` |
| `/api/chat` | same rejection; app reads `j.actions` (applies at most 8) | model, prompt, how ops are chosen | 501, same shape |
| `/api/code` | same rejection; app special-cases `error:"quota"` | model, prompt, edit format, quota accounting | 501, same shape |
| `/api/forge` | same rejection plus a 429 rate limiter; app special-cases `"rate"` and `"quota"` | provider routing, prompt, generation schema, rate/quota policy | 501, same shape |
| `/api/translate` | empty body 400; a good body returns `{"t":[…]}` | engine, batch size, 429 policy | 501, same shape |

## Recovered by measurement, not from the deployment

- `public/_headers`: the live project sends `access-control-allow-origin: *`, `referrer-policy: no-referrer`, `x-content-type-options: nosniff` on static responses, `cache-control: no-cache` on `/`, `public, max-age=86400` on `/icons/*`, `no-store` on misses. That file is not in the deployment file map and is not served, so it cannot be recovered; the one here reproduces those responses.
- Env var names, from the deployment object: `COHERE_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`. `/api/ai-status` counts the configured ones, which is why it says 3.
