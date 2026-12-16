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

## The shell is not the defect, and the rebuild is withdrawn (measured 23:32, run 49909592836)

The 22:58 reading was that with the radio off the console renders only its header and its language list,
with no tab row and nothing pressable, which would have meant rebuilding the shell to paint offline. That
reading was wrong, and the watch run is what settled it.

Sampling the page every 200ms from first attach, on a fresh install with the radio off from before the
install, the page had **15 pressable controls at +1.78s**: Connect, Light / dark, the language picker,
Workflows, Templates, Nodes, Dashboard, Runs, Approvals, Data, Audit, Create with AI. The timeline records a
line only when something changes, and there was one line, at +1.78s, and nothing after it for 90 seconds -
so the tab row was never built and torn down, and never replaced. It was there the whole time.

What was missing was the reading, not the shell. Both the readiness check and every refusal quoted
`document.body.innerText`, and these controls carry their labels in `aria-label`, which innerText does not
include. The page's text really was `IDENT console Connect English عربي Afrikaans ...`; the page's DOM had
the whole tab row. The four COULD-NOT-RUN verdicts of the 21:52 run were the harness failing to see controls
that were on the screen.

So: **no offline shell rebuild.** Readiness now asks the controls rather than the text, and a refusal names
the controls it saw beside the text it read, so the next disagreement between the two is visible in the
report instead of being decided in favour of the text.
