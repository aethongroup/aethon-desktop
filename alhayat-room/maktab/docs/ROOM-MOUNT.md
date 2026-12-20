# MAKTAB as the room's chat (المكتب) — mount contract

Owner of the inbox: this lane. Owner of the mount, the routes and the publish: the room lane.
Nothing here needs a separate Cloudflare account, Worker or Pages project.

## 1. How it mounts

One iframe. The room serves the inbox's static files at some path (call it `MAKTAB_BASE`, e.g. `/maktab`) and puts the app in the section that replaces the chat tab:

```html
<iframe
  src="/maktab/?embed=1&lang=ar&theme=dark"
  title="المكتب"
  style="width:100%;height:100%;border:0;display:block"></iframe>
```

- `embed=1` removes the app's own rail and title bar, so the section shows only the inbox (orbit, counters, thread).
- `lang` and `theme` are optional. They force a language (`ar`, `en`, … 98 codes in `web/langs.mjs`) and a theme (`dark`, `light`) without relying on storage, which matters because storage is not shared across origins.
- The iframe must get a real height (a flex/grid cell with `min-height:0`, or an explicit height). The app is `height:100dvh` inside the frame.
- The room must allow framing this origin: no `X-Frame-Options: DENY`, and if a CSP is set, `frame-ancestors` must include the room's origin. The app itself sends no frame-blocking headers.
- The app survives third-party-frame storage denial: every `localStorage` access is guarded, so it boots even when the frame is cross-origin.

Why an iframe and not an embedded module: the app owns ~90 CSS rules and a variable set (`--bg`, `--panel`, `--accent`, …) that would collide with the room's own theme. The frame keeps one owner per surface, and the section is a full-bleed surface anyway.

Demo of the mount inside a room-like shell: `docs/host-demo.html` (screenshot `shots/orbit/host-mount-ar.png`).

## 2. Static assets to serve (from `web/`)

| URL | File | Type |
| --- | --- | --- |
| `/index.html` | `web/index.html` | `text/html; charset=utf-8` |
| `/styles.css` | `web/styles.css` | `text/css; charset=utf-8` |
| `/app.js` | `web/app.js` | `text/javascript; charset=utf-8` |
| `/i18n.js` | `web/i18n.js` | `text/javascript; charset=utf-8` |
| `/version.js` | `web/version.js` | `text/javascript; charset=utf-8` |
| `/langs.mjs` | `web/langs.mjs` | `text/javascript; charset=utf-8` |
| `/locales.mjs` | `web/locales.mjs` | `text/javascript; charset=utf-8` |
| `/assets/mark.svg` | `assets/mark.svg` | `image/svg+xml` |
| `/assets/emoji.css` | `web/assets/emoji.css` | `text/css; charset=utf-8` |

Boot path: `index.html` → `/app.js` (ES module) → imports `i18n.js`, `version.js`, then fetches `/api/bootstrap` and `/api/conversations`, renders, and opens `EventSource('/api/stream')`.

All asset URLs are root-absolute. If the room serves them under a prefix, either mount at the root of a subdomain (`maktab.<room-host>`) or rewrite the five `<link>`/`<script>` paths in `index.html` and the two fetches in `app.js` (`/api` base is the only other absolute path). Easiest: give the inbox its own hostname and keep paths absolute.

`worker/build.mjs` already inlines these files into `worker/static.mjs`, so the Worker can serve them from the bundle. Re-run `node worker/build.mjs && node build-worker.mjs` after any `web/` change.

## 3. API surface the app calls

Base: `/api` on the same origin as the assets. JSON in and out; no auth header today (see §5).

| Method + path | Purpose |
| --- | --- |
| `GET /api/bootstrap` | users, settings, business hours/open state, counters (all, unassigned, open, pending, solved, ai, unread) |
| `GET /api/conversations?filter=&channel=&q=&me=` | conversation list |
| `GET /api/conversations/:id` | one conversation with its messages, contact, assignee |
| `POST /api/conversations/:id/messages` | send a reply; stored and delivered on the conversation's own channel, response carries `sent` |
| `POST /api/conversations/:id/assign` | assign to a staff user |
| `POST /api/conversations/:id/status` | open / pending / solved |
| `POST /api/conversations/:id/suggest` | AI draft for the last inbound message |
| `GET /api/stream` | SSE: `message`, `conversation` events |
| `GET /api/channels` | channel connection state |
| `GET /api/orders` | products, stock, orders |
| `GET /api/automations`, `GET /api/analytics?days=`, `GET /api/settings` | automation rules, load/analytics, settings |
| `POST /api/inbound` | inject an inbound message (used by tests and by the Meta webhook path) |
| `GET|POST /webhook` | Meta verification handshake + inbound delivery |
| `POST /api/demo/traffic` | demo traffic generator (turn off in production) |

`GET /api/stream` must not be buffered or compressed by the host pipeline: it is a live SSE stream with a `text/event-stream` content type and `cache-control: no-store`. If the host cannot stream, the UI still works (it reloads on user actions); only live push degrades.

## 4. Data: D1 schema and seed

- `worker/schema.sql` — tables: `users` (with `name_ar`), `contacts` (with `name_ar`), `conversations`, `messages`, `products`, `orders`, `rules`, `settings`.
- `worker/seed.sql` — demo data: 5 staff, 13 conversations across WhatsApp / Messenger / Instagram, messages, products, orders. Generated by `node worker/dump.mjs` from `server/db.mjs`, so it always matches the schema.
- Bindings the Worker expects: `DB` (D1), `AI` (Workers AI, for the automatic replies). Cron `*/4 * * * *` drives the out-of-hours reply sweep.

If the room's Worker already owns a D1 database, mount the inbox tables in it (names above are plain, no prefix). If the room prefers separate storage, give the inbox a second D1 binding and point `env.DB` at it.

## 5. Secrets and auth

Meta credentials, all as Worker secrets (`wrangler secret put …` or the dashboard equivalent):

| Secret | Used for |
| --- | --- |
| `META_VERIFY_TOKEN` | webhook verification handshake |
| `META_WHATSAPP_TOKEN` | sending on WhatsApp |
| `META_PHONE_NUMBER_ID` | WhatsApp sender id |
| `META_PAGE_TOKEN` | sending on Messenger |
| `META_PAGE_ID` | Messenger page id |
| `META_IG_TOKEN` | sending on Instagram |
| `META_IG_ID` | Instagram account id |

The app has no login of its own: it assumes the host has already authenticated the person.

**Identity header (implemented and tested).** The room's Worker sends the authenticated staff identity as `x-room-user` on `/api/*` requests. The value may be a `users.id` (`u2`) or an email (`mariam@maktab.app`); the inbox resolves it to the staff row and attributes the reply to that person. Missing or unknown header falls back to `u1` (admin). Verified: email → `u2`, id → `u4`, none → `u1`.

Until the room sends the header, replies are attributed to `u1`. No login screen is needed inside the frame: the room renders the section only for admin/teacher.

Who may see the section (admin / teacher only) is the room's gate, not the inbox's: the room decides whether the iframe is rendered at all.

## 6. Channels

One list, one inbox. Every conversation carries its channel (`whatsapp`, `messenger`, `instagram`) and the UI marks it on the row and in the thread. Replies go out on that same channel through `server/channels/meta.mjs` (webhook in, send out). Until real Meta credentials exist, the adapter reports `connected: false` and sends are recorded, not delivered; the inbound webhook path is already tested end to end (`worker/test-webhook.mjs`: `webhook: true`).

## 7. Languages

98 languages, English first, Arabic hand-written (RTL, Arabic names, Latin digits inside Arabic text, bidi-isolated numbers). `?lang=xx` forces one; otherwise the browser language is used. Adding a language means adding it to `web/langs.mjs` and its strings to `web/locales.mjs`.

## 8. What is verified now

- `node worker/test.mjs` — serves the app and the API from the bundled Worker, 200s, no console errors.
- `node worker/test-webhook.mjs` — Meta handshake + inbound message → conversation → auto reply, `webhook: true`, 13 conversations.
- Visual checks at phone width (390), 360px, and desktop (1366) in Arabic and English, light and dark: `shots/orbit/`.
- Mount inside a foreign shell: `shots/orbit/host-mount-ar.png`.

## 9. Retired

`deploy.mjs` (standalone Cloudflare deploy) is not used any more: no separate Worker, no Pages project, no Cloudflare token. The code stays for reference; the room's pipeline publishes instead.
