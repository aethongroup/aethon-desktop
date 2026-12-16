# IDENT offline: what runs on the device, and what does not

Measured 2026-12-16 on the published Android build `IDENT-Android-2.2.59.apk`
(2,517,495 bytes, sha256 `3c7e4ca5f5b22d4e49da65db4022813b8aae9e7f91d24b11b6a6d4701f7e915d`),
read out of the APK's own `assets/`, and driven on an emulator with the radio off.

Two claims live inside the product line "Automation, on your device", and on this build only the second
one is true.

## Running a workflow does not need the server

- The card carries `Run here` -> `window.sxRunHere(t, out)`, and beside it `Use on this device`, which
  builds a workflow locally as `id: 'local-' + ...` with no request.
- `assets/engine.js` carries the executor: `const SUPPORTED = new Set(['trigger.manual','set','logic.set',
  'text','math','condition','delay','log','logic.noop', ...])`.
- An approval step sets `r.status='waiting_approval'; r.pending=[n.id]` and the decision is taken in the
  page, which then writes `'Approved' + ' on this device.'`.
- The page says the same thing in its own words: a device run is one where "no payload, no approval
  decision and no output is uploaded".

## Creating a workflow does need the server

- `Use this template` is `api('POST','/api/templates/'+t.id+'/use',{})`. With no network it throws, and
  the catch is `alert(x.message)`.
- The Workflows list is a server read, so with no signal the first screen a person sees is the page's own
  error: "The server could not answer just now. Try again." (`errText` maps a failed fetch to that string).
- Consequently a person with no signal cannot get from a template to a runnable workflow at all, even
  though the run itself would have worked: the run control is on the card, and the card cannot be added.

## The gap, stated for a decision rather than fixed here

"Automation, on your device" reads to a person as both halves. On this build the half that is missing is
the first one they meet, and the screen they meet it on is an error rather than an explanation. What to do
about it - queue template use locally and sync later, say plainly that adding needs a connection while
running does not, or something else - is a product decision, not a proof-run change. This file records the
measurement so the decision starts from the bytes instead of from the claim.
