# SigninReturn: keep a web sign-in inside a Capacitor app

Shared component. Written for LUCID, intended for every Capacitor app we ship (CORTEX, EON, PRISM,
FORGE). It is one Java file and one line of wiring, and it exists because the same bug is waiting in
each of them.

## The bug it fixes

A sign-in page on another host does not load inside the WebView. Capacitor's `Bridge.launchIntent`
opens an external `ACTION_VIEW` intent for any navigation whose host is neither the app's own nor in
`server.allowNavigation`. So the user leaves the app, signs in inside the system browser, the provider
redirects to the app's registered web callback, and the browser keeps the code and the token. The app
is never signed in, and nothing in the app's own logs says why.

Measured on LUCID 1.9.95, Capacitor Android 6.2.4: `BridgeWebViewClient.shouldOverrideUrlLoading`
hands every URL to `Bridge.launchIntent`, and `launchIntent` starts an external intent unless the host
matches the app URL or `appAllowNavigationMask`.

## The two halves

1. **`server.allowNavigation`** in `capacitor.config.json` lists the provider's host, so the sign-in
   page loads inside the WebView. Nothing in this component does that.
2. **The app ships the callback page**, and **this plugin** sends the provider's redirect to it. The
   registered redirect is a web URL; the app is a bundled tree with no edge behind it, so that path has
   no file unless the app puts one there. `lucid-android-src/www/auth/index.html` is that file (the
   app-only page: the live site rewrites /auth to the shell instead, and an APK has no edge): it loads the pinned
   handler, which reads `code`/`state` from its own query, compares `state`, exchanges the code with the
   PKCE verifier it stored on the same origin, and stores the token. The plugin blocks the navigation
   and loads that page at the app's own origin with the query intact.

This is the shape a real provider produces. Google, GitHub and Facebook all answer the authorize
request with a 302 to the registered redirect, so what arrives is a navigation to the app's own
address, and the page - not an injected call - is what spends the code.

No second registered redirect URI is needed. The `redirect_uri` string in both legs stays the one the
provider registered.

## Adopting it

1. Copy `SigninReturnPlugin.java` into the app module, keeping the package `com.aethon.capacitor.signin`.
2. In `capacitor.config.json`, add the provider's host to `server.allowNavigation`.
3. In `MainActivity.onCreate`, before `super.onCreate`, configure the redirect and register the plugin:

   ```java
   SigninReturnPlugin.configure("lucid-aethon.pages.dev", "/auth");
   registerPlugin(SigninReturnPlugin.class);
   ```

4. Ship the callback page in the app's web tree at `/auth/index.html`: a page that sets
   `window.__datumOAuthAuto = true` before loading the pinned handler and renders three states -
   working, finished, failed. `lucid-android-src/www/auth/index.html` is the reference. It is app-only: declare it in the
   product's `android.extra` and `android.mirror.allow` in `tools/release/products.json`, which is how
   the payload stages a file the app carries and the site does not. Without it the app falls
   back to injecting into whatever document is showing, which is the branch that loses codes.

5. The page's handler must accept `(code, state)` and compare `state` against the value it stored when
   it started the flow, refusing a mismatch. On LUCID that is `window.DatumOAuth.finishCode(code, state)`
   in the pinned shared handler, the same entry the desktop shell calls from its `lucid://` return.

## What it deliberately does not do

- It does not load the *provider's* callback address as a page: the provider's host is not the app's
  origin, so a page loaded there would store the session where the app cannot read it. The address is
  blocked; the code travels in the query of the app's own page instead.
- It does not inject into whatever document happens to be showing. That was the old shape, and in a
  real sign-in the document is the provider's own page, where the handler does not exist: the guarded
  call is a silent no-op that still reports success. LUCID 1.10.52 shipped with that and lost every
  code. The branch remains only for an app whose bundle carries no callback page.
- It does not skip the `state` check. A navigation carrying someone else's code is refused by the page
  rather than exchanged.
- It does not handle the Google or GitHub sign-in buttons. Those leave the app for
  `accounts.google.com` / `github.com` and would need their own entry in `allowNavigation` and their own
  return path; the DATUM form posts to the provider host and works with this.

## Not yet proven

No APK has been built from this component, so it has not been driven on a device. The first app to take
it must run the flow on the emulator and record: the sign-in page drawn inside the app, the navigation
blocked, `finishCode` called, and the account control showing the signed-in email after the app
returns to `/`.

## Adoption status

**EON - source and test coverage only. Not a working sign-in.** Commit `8d3c23d25` adds the component,
the two `allowNavigation` entries, the `configure` + `registerPlugin` pair before `super.onCreate`, the
pinned handler load on the app page, and `tests/eon-signin-return.mjs` (34 checks: the interception
decision over a table of callback URLs, the injected call carrying the code and state intact, and a lock
that fails if the Java stops matching the modelled rule). It does not compile the Java, does not run on
a device, and signs nobody in. Real-provider exchange stays unverified until measured with a password.

**LUCID** carries the same component. This line used to say LUCID "was driven on a stub-provider
harness"; no such harness existed in the tree, and the sentence is withdrawn. `PROVIDER-STATUS.md`
next to this file said the same thing the whole time: the only device evidence was callback delivery
with a synthetic code, and no session is proven for any surface.

On 15 Dec 2026 the injection branch was found to be unreachable in a real sign-in: the provider's page
is the current document when the redirect fires, `window.DatumOAuth` does not exist there, and the
guard turned the call into a no-op that still returned `true`. LUCID now ships `lucid-android-src/www/auth/index.html`
and the component sends the callback there; the build asserts from the APK's own bytes that the page is
in the bundle and asks the handler to finish. The direct build refuses to publish without it.

The stub-provider gate now exists: `tools/device/signin_stub/` (a local provider, an isolated
`com.aethon.lucidprobe` build of the real web tree and the pinned shared handler, and a run script
that asserts the account control shows the test session's email). It proves the app's half and prints
the provider exchange as not covered. The return leg against a real provider is still **not verified**.

The fourth step above (the page must load the handler, or `window.DatumOAuth` is absent and the guard
makes the interception a silent no-op) is not optional and is not in "Adopting it" above: EON shipped
without it and would have blocked the callback for nothing.

**Scope: DATUM only, and not every product.** ORION is out of the Android sign-in rollout entirely: the
user said on 14 Dec 2026 at 10:21 Cairo that ORION OS is computer-only. Its Android phone wrapper is not
to be changed or published, so it takes no part in this component. Desktop ORION and EON Android are
unaffected.

**The provider list stays as it is** pending the per-provider availability review in `PROVIDERS.md`. A
provider that is listed but cannot complete is not a working sign-in, and none of them is counted as one.

**Device proof.** `tools/device/signin_return_harness.sh` builds an isolated harness APK (its own
applicationId, `com.aethon.signinprobe`) from a throwaway copy of the Android project with a fixture page
and a probe activity, and `.github/workflows/signin-return-gate.yml` drives it on the emulator harness:
a fixed fixture callback (`fixture.invalid/auth`, synthetic code and state), no provider contacted, and
the gate passes only if the fixture handler received the code. It proves callback delivery in a packaged
Capacitor app. It does not prove a real account session.

## Device proof: what ran and what it showed

Run **49500051756** (`Sign-in return gate`, head `a9f3c3e6`, 2026-12-15 08:42:39Z-08:46:40Z, conclusion
success). Emulator booted at 08:45:59Z; the guest's logcat carried

    12-15 08:46:26.504  2563  2703 I signin-probe: SIGNIN-DELIVERED code=SYNTH-CODE-1 state=SYNTH-STATE-1

and the gate printed `PASS: the callback was delivered to the handler in the app, with the navigation
blocked`. The retry action was skipped: the first attempt passed.

**What that is:** in a packaged Capacitor app, on an emulator, Capacitor's own dispatch asked the
registered component before it decided where the navigation went, the component blocked the load, and the
page's handler received the code and state. The values were the fixture's synthetic ones.

**What that is not:** a real account session. No provider was contacted, no real code was redeemed, no
token exists, and nothing here says a provider will complete a sign-in. The first run, 49499277582, is not
evidence of anything: it stopped at the emulator action's harness guard before a device booted.

**No second identical run is needed.** If the component or its wiring changes, the gate runs again; a
repeat of a green run answers nothing new.

**The app's half, with no credential at all.** `tools/device/signin_stub/` answers DATUM's three OAuth
URLs from a local stub, keeps the app's own origin so the handler's client table resolves LUCID's real
row, serves the pinned shared bytes, and reads the shared account control for the test session's email.
Its planted faults (no token, a mismatched state) must fail, and a run that cannot measure exits 3. It
does not touch a provider, a credential or production auth.
