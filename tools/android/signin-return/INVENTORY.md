# Per-product sign-in inventory

Read from this checkout on 15 Dec 2026, plus the callback and origin registry that
`tools/release/datum-oauth-single-source.mjs` already carries. **Nothing here is a measurement of a
sign-in working**; it is what each product ships and which flow that shape can support. The one device
proof so far is callback delivery in the component's own harness (`README.md`), not a product sign-in.

Two facts decide every row:

- **Where the page runs.** A bundled app (Capacitor, web tree inside the APK) loses the session when the
  callback lands on another origin, so it needs the component. A WebView that loads the real hosted site
  has the callback on its own origin and does not have that failure - it has the other one, whether the
  provider will render in a WebView at all.
- **Where the provider buttons come from.** They are not in the product trees. The shared handler
  `https://datumhq.pages.dev/datum-oauth.v1.js` draws them, and the callback pages in the trees mention
  only `datum` (16-21 times each, zero mentions of google, github, facebook or chatgpt). So "which
  providers are listed" is one list for every product, and it lives in the datumhq repo, not here.

| product | platform in this tree | origin | callback | sign-in entry | handler loaded | account control | shape | supported flow |
|---|---|---|---|---|---|---|---|---|
| **IDENT** | `ident-web`, `ident-console` (no app, no auth page) | not in this tree | not in this tree | none found | no | no | unknown here | unmeasured in this checkout |
| **PRISM** | desk app (`prism/desk-src/app`), `prism-android-src` (WebView, no bundled tree) | `prism-axd.pages.dev` | `/auth` (`auth.html`) | `auth.html`, `drive-auth.js` | in `auth.html` | `index.html` | hosted page, browser-capable | DATUM works in the page; Google/GitHub/Facebook need the browser, see `PROVIDERS.md` |
| **LUCID** | `lucid-web` + `lucid-android-src` (Capacitor, bundled) | `lucid-aethon.pages.dev` | `/auth` via `_redirects` | `index.html` + `native.js` | yes | yes | bundled | component adopted; device proof of delivery only |
| **EON** | `eon-android-src/www` (served) + `eon-web` (reconstruction, not served) | `aethon-eon.pages.dev` | `/auth` (`auth/index.html`) | `www/index.html` | yes, since `8d3c23d2` | yes | bundled (Capacitor) | component adopted; device proof of delivery only |
| **CORTEX** | site (`cortex/site-src/public`), desk (`cortex/desk-src/app`), `cortex-android-src` (WebView) | `cortex-datum.pages.dev` | `/auth.html` | `auth.html`, `auth-main.js` | yes | yes | hosted + desktop loopback | desktop completes on a `127.0.0.1` loopback return; browser providers need the browser |
| **FORGE** | `forge-desk-src/app` (source only), `forge-android-src` (WebView); the site's auth page lives in `aethongroup/forge` | `aethonforge.pages.dev` | `/auth` (served from the other repo) | `auth.html` | yes | no | hosted | unmeasured: its callback page is in another repository |
| **FERRY** | none in this tree | - | - | - | - | - | unknown | unmeasured |
| **NUR** | `nur-android-src`, `nur-desktop` | - | - | none found | no | no | WebView shell | unmeasured |
| **ALHAYAT** | `alhayat-android-src`, `alhayat-desktop` | `alhayat-789.pages.dev` | - | none found | no | no | WebView loading a hosted site | unmeasured |
| **ORION** | `orion-web` in `aethongroup/orion-web`; `orion-android-src` **excluded** | `orion-2t5.pages.dev` | `/auth/` | not in this tree | - | - | web/desktop only | phone wrapper out of scope: ORION OS is computer-only (user, 14 Dec 10:21 Cairo) |

## What this checkout cannot answer

- **IDENT's app.** `ident-web` and `ident-console` carry no auth page and load neither the handler nor the
  account control. Whatever completes IDENT's sign-in is not in this repository, so its shape is
  unmeasured here - the one thing known about it comes from another lane, which proved the flow in-app
  (`74d964c`) without saying which providers complete.
- **FERRY.** No source tree at all.
- **FORGE's callback page.** Served from `aethongroup/forge`; this tree holds the desk app only.
- **The provider list itself.** It lives in `datumhq`. Until it is read there, every row's "which
  providers are offered" is the same unknown, not a per-product difference.

## The one conclusion the rows support

The bundled apps (LUCID, EON) are the ones that lost the session and the ones the component fixes. The
hosted ones (PRISM, CORTEX, FORGE, ALHAYAT) keep the callback on their own origin and need a browser
decision per provider instead - and per `PROVIDERS.md`, Google and Facebook refuse an embedded WebView
outright, so those products need Custom Tabs out and a verified callback back, not this component.
