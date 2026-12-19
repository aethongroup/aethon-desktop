# Which providers exist, which are drawn, which are proven

One read of the shipped shared code on 15 Dec 2026 (`https://datumhq.pages.dev/datum-oauth.v1.js`,
17,755 bytes, sha256 begins `b627e044` (re-pinned to `72ad38ca` on 2026-12-19 after the eight-origin deploy; the value below is what was measured then) - the same value `tools/release/datum-oauth.pin.json` pins, so what
was read is what ships) plus one read of `datum-account.js` (45,957 bytes), and the labels each product
tree carries. No production request was repeated for this.

Three different questions, kept apart on purpose:

1. **Can the code render it** - the label or button exists in a shipped file.
2. **Is it drawn on that surface** - some code path actually puts it on screen.
3. **Is a session proven** - a real sign-in completed. Nothing in this repository establishes this for
   any provider, and the only device evidence is callback delivery with a synthetic code in the harness.

## The shared code draws no third-party provider at all

`datum-oauth.v1.js` names `datum`, `email`, `/api/auth/oauth/datum/authorize`, `/token`, `/userinfo`,
`/api/auth/me`, and the product origins it will return to. It contains **no** occurrence of google, github,
facebook, apple, chatgpt or openai. `datum-account.js` is the same: no provider names.

So the provider buttons are not the shared component's. Where they appear, a product drew them itself.

## Per surface

| surface | labels the tree carries | drawn? | what pressing it does | session proven |
|---|---|---|---|---|
| **CORTEX** desk (`cortex/desk-src/app/aethon-auth.js`) | Continue with email / Google / GitHub / OR | **yes** - three buttons at lines 102-103 | **all three are the same button.** Each carries `data-go="1"`, and the one click handler calls `A.signIn()`, which takes no argument. Pressing "Continue with Google" does not start a Google flow | no |
| **PRISM** desk (`prism/desk-src/app/index.html`) | same four strings, English and Arabic dictionaries | no draw path found in this tree | - | no |
| **LUCID** web (`lucid-web/i18n.js`, `native.js`) | same strings in the i18n pack | a comment in `native.js` records an earlier attempt: "Continue with Google" opened datumhq and asked it to return to `lucid://auth` | not established from this tree | no |
| **EON** app (`eon-android-src/www/eon.js`) | no provider labels; "Sign in with your DATUM account" only | - | - | no (callback delivery only, harness) |
| **FORGE** desk (`forge-desk-src/app`) | no provider labels | - | - | no |
| **IDENT** (`android/sentrix` app, `ident-web`, `ident-console`) | no shared handler and no account control anywhere in these trees | - | - | no; the in-app proof another lane holds (`74d964c`) does not name a provider |
| **NUR**, **ALHAYAT** | no handler, no account control in their trees | - | - | no |
| **FERRY** | not in this checkout | - | - | no |
| **ORION** | `orion-web` lives in `aethongroup/orion-web`; the phone wrapper is out of scope | - | - | no |

## What this means

- **A provider is offered nowhere by the shared code.** The only sign-in the shared code performs is
  DATUM's own.
- **One surface draws Google and GitHub and cannot use them:** CORTEX's desk app. That is the shape to
  fix first if a provider button is to exist at all - either wire it to that provider's supported flow
  (`PROVIDERS.md`: browser out, verified callback back) or stop drawing it.
- **The other trees carry the labels without a draw path** in this checkout. That is a gap in this tree,
  not proof the product does not draw them: the strings are in the i18n packs, which are generated for
  surfaces that may live elsewhere.

## Checkout gaps, marked as gaps

- **FERRY** is not in this checkout. An earlier repo audit placed it on the ferry branch, which is not
  fetched here, so "absent" would be wrong; it is unread.
- **IDENT's Android app is `android/sentrix`** in this tree - plain Android, no Capacitor, its own
  `assets/index.html`, and neither the handler nor the account control. Its sign-in, whatever it is, is
  not the shared one.
- **FORGE's callback page** and **ORION's web** are served from other repositories.

No provider or sign-in change was made in this pass.

## The return leg: what the callback actually looks like, 15 Dec 2026

Added after the first direct build was read for its own behaviour rather than its claims.

- **A real provider answers the authorize request with a 302** to the registered redirect. Google,
  GitHub and Facebook all do. So what the app receives is a navigation to `https://<product>/auth`, and
  the app has to be able to serve that path itself.
- **A Capacitor app cannot serve it unless it ships a file there.** The web surface is rewritten by the
  edge (`_redirects`); inside the APK there is no edge, so `/auth` had no page and the navigation was
  caught instead.
- **Catching it and calling into the current document does not work**, because the current document is
  the provider's page on another host, where `window.DatumOAuth` does not exist. The guard made that a
  silent no-op that still returned `true`.
- **`WebResourceResponse` refuses a 3xx**, so a harness cannot synthesise the 302 shape; a stub that
  answers with a 200 redirect page is a different thing from what production sends.

The fix, in this order: the app ships `/auth/index.html`, and the component loads that page at the app's
own origin with the provider's query intact. The build refuses an APK that does not carry the page
(`assets/public/auth/index.html`, containing the `__datumOAuthAuto` opt-in).

Still **not verified** for any surface: a real provider completing a real exchange. That needs a real
sign-in, which needs the account holder's password.
