# CORTEX state — conditions, not notes

A condition here is something the product may not claim until it has been observed. It is written as a condition
so that the next person cannot read it as advice.

## Settings sync: the endpoint has not been round-tripped

**The condition.** `ROUND_TRIP_OBSERVED` in `src/state-sync.js` stays `false`, and no surface says "synced", until
two devices have been through one document on the live endpoint with one of them told to merge. Until then the
panel may say the feature is on and that settings will follow. That is what it says.

**Why it is a condition and not a note.** Two facts are unproven, and both are the kind that a green test cannot
settle:
- the endpoint is landed on `site-datum`'s branch `state-endpoint-d1` and is **not deployed**;
- the endpoint resolves identity from the session, and the client sends a bearer token. Whether the deployed site
  accepts the cloud session's token as the session the endpoint resolves is exactly what the round trip settles.

If the round trip shows the token is not the session, that is a fact to design against — a different credential
path or a cookie-scoped call — rather than a surprise to discover after the indicator exists.

**A conflict is a question with two answers.** The panel may raise it only with both answers present and working:
taking the account's document, or keeping this device's and recording it as the newer one. A conflict state with
no answer is not a state this product may show; if the answers cannot work, the panel says the account's settings
were not applied and says nothing else.

**Where the endpoint is named.** `STATE_ENDPOINT` in `src/apps/cloud-sync.js`, one constant, so a change of host is
one line and not a search.

## What the document may contain

The settings document carries **preferences only**: 21 keys, each a small scalar, listed in `SETTINGS_KEYS` with the
reason beside it. The other 31 keys the store uses are held out in `HELD_KEYS`, each with its reason. A test reads
the store's keys out of the tree, so a key added later fails the test rather than quietly never syncing — and a key
moved into the allowlist has to be moved deliberately, in front of that test.

Content sync — notes, todos, files, worlds — is a separate switch with its own sentence and its own design. It is
never the same dot as settings, and nothing in this release turns it on.
