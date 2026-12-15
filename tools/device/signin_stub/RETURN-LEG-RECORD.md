# LUCID sign-in: the return leg, and the readings that were wrong

Internal record. Not for the user, not a release note. Written 15 December 2026 after five device runs
in one afternoon.

## What is established

- The shared handler is fetched at runtime, not built into any APK: `index.html` loads
  `https://datumhq.pages.dev/datum-oauth.v1.js?v=b627e044`, and the copy the probe packages is
  byte-identical to that pin (sha256 `b627e04408004f2032c58954cc482ab483131ae865c8f2a5ee2d26ed3bd719e3`).
  So every build runs the same handler code.
- The site serves `/auth`: a 200 rewrite to the app shell (`_redirects`), not a 301, so the query string
  survives and `redirect_uri` still matches the registered string.
- The handler auto-runs: with `?code` in the URL it calls `finish(got)`, stores the token and replaces
  the address with the stored next path.
- `finishCode` guards, in order: `no_code`, `no_verifier`, `state_mismatch`, `unknown_origin`, then the
  token exchange. A promise serialises as `{}`, so a probe that logs the call and not its answer records
  nothing about any of them.

## The readings that were wrong, and why

Every one of these was a confident statement drawn from a harness that was not measuring the thing it
named.

1. "finishCode returned {}" (run 49551930451). The probe logged the call, and a promise serialises as
   `{}`. It said nothing about the exchange. Fixed by reading the resolved answer back through the watch
   loop.
2. "No production request was made" (runs up to 49554881390). A sentence asserted because nothing had
   been seen. The exchange had gone to the real provider and come back `invalid_grant`. Fixed by
   counting requests to other hosts and printing the count.
3. "the count is 0" (run 49563784070). The counter excluded the provider host wholesale, so the one
   request that mattered was invisible. Fixed by counting the provider host's unhandled paths.
4. "the callback page is missing" (run 49557276946). The probe builds its tree from `lucid-web`, and the
   callback page is placed by the release build from the app's own `www`. Fixed by placing it the same
   way, and the check that caught it stayed.
5. "the handler was never called" (runs through 49567127026). The page's own account control opens the
   shared auth modal (`auth-modal.v1.js`, then `/api/auth/providers`) instead of calling `start()`, and
   both went to the real provider. So the stub was never the provider for the calls that mattered, and
   the screen those runs showed was the real sign-in page, not LUCID's.

That is three separate occasions on one afternoon where a second writer of one fact - a promise, a
counter, a modal - produced a reading that looked like evidence and was not.

6. "error: network" (run 49570644660). The exchange had reached the stub with a matching verifier and
   then failed because the stub sent no Access-Control-Allow-Origin header. The handler's vocabulary has
   one word for every fetch failure, so a missing header and a dead connection read the same. When a
   handler collapses distinct causes into one error name, the harness inherits the blindness: it can see
   that something failed and not what, and a reader will supply the wrong cause. The fix here was the
   header; the lesson is that an error name is part of the instrument.

7. "PASS: the screen changed after the tap" (device run 49593684123, the sign-in gate on 1.10.61). The
   before-frame was the splash: the app had not drawn its home screen when the tree was read and the tap
   was placed. So the row compared a splash against the sign-in sheet and would have passed whatever the
   tap did - the failure this gate's own comment has warned about since 1.10.24. The same run printed
   "NOT FOUND IN THE ACCESSIBILITY TREE: falling back to the header's right end at 90dp and tapping
   853,236", then PASSed: its own line said it guessed, so the PASS contradicted it. And the search that
   said "not found" grepped `text=` only, while the control's name is an aria-label, which a WebView
   publishes as `content-desc`. The control may well have been named the whole time; the gate never
   looked, and it did not keep the tree it read, so nobody could check.

### What the tree actually said

Run 49597129951, with the gate reading the tree after the app settled, answers the question run
49593684123 raised. The account control is there:

    <node text="Sign in" resource-id="datumAccountBtn" class="android.widget.Button"
          package="com.aethon.lucid" content-desc="" clickable="true" enabled="true"
          bounds="[779,189][931,283]" />

So the control carries its name as the drawn word, in the tree, and `content-desc` is empty: on this
WebView the accessible name comes from the text, not from an aria-label. The earlier run found nothing
because its dump was taken while the app was still on its splash, when the header did not exist yet - not
because the control is unnamed. The label was never missing.

That run then refused to tap: "the node labelled Sign in came back without usable bounds", which was
true, and was my bug - the reader printed the bounds bare and the gate parsed for quotes. Exit 3, no tap
at 0,0, which is the guard working. The self-test now asserts the whole line and the tap arithmetic
(855,236 on a 152x94 control), and a real capture from 1.10.61 is one of its fixtures.

## The rule that follows

A probe names its own subject before it draws a verdict: which leg it exercised, with which parts
replaced by the stub, and which parts of the real path it did not touch. And a line of the form "no
request reached X" comes from a positive observation - a counter that ran, a proxy that recorded zero -
never from having seen nothing. A guard must also be seen to stay quiet when nothing is wrong, not only
to fire when something is.

## What is proved now

Run 49590736937, 15 December, is green: "gate: the sign-in return leg (stub provider) passed". The pass
case shows the authorize leg, the token request with pkce_match true, userinfo answering
lucid-probe@signin.test, the handler answering {"ok":true,...,"email":"lucid-probe@signin.test"}, the
account control rendering the signed-in state with that address, and egress 0. Both planted faults were
caught by their own signatures, each with egress 0.

It is green because four things changed, each one a defect this record names: the callback page is in the
probe tree, the whole sign-in surface is stubbed (handler, modal, provider list, favicon, userinfo, the
preflight), the stub answers `ok` in its userinfo body, and each case clears the app so it cannot inherit
the previous case's session.

## What is still unmeasured

Whether a person opening LUCID and signing in gets through. The modal that took over in the script runs
is the thing a person actually touches, and no run has yet exercised it with the provider stubbed, nor
the same document without stubs with the counter on. Two runs, two verdicts, never merged.
