# What each provider actually supports in an Android app

Read before wiring a provider into a sign-in button. The rule the component follows: never try to make a
provider accept an embedded WebView. If the provider wants a browser, give it a browser and take the
answer back through a verified app callback.

| provider | embedded WebView | supported native flow | what we do |
|---|---|---|---|
| **DATUM** (ours) | yes - it is our page | authorization code + PKCE S256, redirect_uri an exact registered string | the `SigninReturn` component keeps it inside the app |
| **Google** | **no.** Google flags WebView OAuth in Play Console and refuses the request in the page | browser-based: Custom Tabs (or the Google Sign-In SDK), app redirect, PKCE + `state` | Custom Tabs, app callback; not the component |
| **Facebook** | **no.** Embedded-WebView login was withdrawn on 5 Oct 2021 | Facebook Login SDK (native), or a browser flow | the SDK, or Custom Tabs |
| **GitHub** | works, but the browser is the documented route | authorization code grant, or the Device Authorization Grant for apps without a browser | browser flow preferred; device flow where there is no browser |
| **ChatGPT** ("Sign in with ChatGPT") | unmeasured - mobile guidance not retrieved | OIDC + authorization code with PKCE; quickstart names mobile apps, availability is a limited trial / selected partners | only if we are accepted into it |

Sources, read 15 Dec 2026:

- Google, "Remediation for OAuth via WebView": https://support.google.com/faqs/answer/12284343 - WebView OAuth
  is "not recommended", negatively affects security and usability, and the Play Console reports where it
  happens. Google's installed-app documentation describes the browser-based flows:
  https://developers.google.com/identity/protocols/oauth2/native-app
- Facebook, "Deprecating support for FB Login authentication on Android embedded browsers":
  https://developers.facebook.com/blog/post/2021/06/28/deprecating-support-fb-login-authentication-android-embedded-browsers/
  - no longer supported from 5 Oct 2021; the SDK README says the same and points at native login.
- GitHub, "Authorizing OAuth apps": https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
  - authorization code grant, plus the Device Authorization Grant "for apps that don't have access to a web
  browser".
- OpenAI, "Sign in with ChatGPT" quickstart: https://developers.openai.com/siwc/quickstart - identity-provider
  sign-in using OIDC and authorization code with PKCE, offered to websites, mobile apps and plugins;
  "currently available to selected commercial partners" / a limited trial.
- RFC 8252, OAuth 2.0 for Native Apps: https://www.rfc-editor.org/rfc/rfc8252 - the browser-based rule the
  above follow.

**What this means for the component:** `SigninReturn` covers the DATUM form only, and its own README says so
("It does not handle the Google or GitHub sign-in buttons"). A product that lists Google or Facebook needs a
second path - Custom Tabs out, verified callback back - and that path keeps the session by taking the answer
through an app redirect, not by keeping the page inside the app.
