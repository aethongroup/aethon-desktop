# FORGE API, reconstructed from the live deployment

Source for the Pages Functions that aethonforge.pages.dev serves and that exist in no repository.
Everything here was measured against the live host on 2026-12-09; nothing is guessed silently, and
each route says what it could not reproduce.

Layout: `functions/` is a normal Pages Functions tree (drop it beside the static build),
`public/` holds only the site's own 404.html so a local run can answer 404 with the real page.

Routes and what the live host does:

| route | method | live | this tree |
|---|---|---|---|
| /api/health | GET | 200 `{"ok":true,"service":"forge","build":"v147"}` | same shape, build read from /sw.js |
| /api/health | POST | 405 empty | 405 empty |
| /api/health | HEAD | 404 (static page) | see notes |
| /api/ai-status | GET | 200 `{"ok":true,"backends":3}` | count of configured provider keys |
| /api/ai-status | POST | 405 empty | 405 empty |
| /api/ai-status | OPTIONS | 204 empty | 204 empty |
| /api/ai,chat,code,forge,translate | POST | 400 `{"error":"bad"}` on an empty body | same, then 501 for a well-formed body |
| /api/* anything else | GET | 404 (site page) | 404 (site page) |
| /api/* anything else | POST | 405 empty | 405 empty |
| /api/* anything else | OPTIONS | 204 empty | 204 empty |
| /api/auth/* | GET | 404 | 404 (not reconstructed: the app proxies it elsewhere) |

Env vars the live deployment carries (names only): COHERE_API_KEY, GEMINI_API_KEY, GROQ_API_KEY.
