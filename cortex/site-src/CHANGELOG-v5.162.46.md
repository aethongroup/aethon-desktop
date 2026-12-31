# v5.162.46 — settings follow the account, and the panel does not say "synced"

## What shipped

The first release of settings sync. The transport is the shared client the review lane proved; what this tree
adds is the decision about what travels, and the sentence the panel is allowed to say.

- **`src/datum-state-client.mjs`** is the client, copied in byte for byte (sha256
  `7d0e82ff34db6d92d486918a4fbda7b06375cbcca43629fa6673ddb506198d5b`). It is not edited here.
- **`src/state-sync.js`** is CORTEX's half: the allowlist, the shape check on the way in, the size budget, and the
  state a panel may paint. Of the store's 52 keys, **21 are in the document** and **31 are held out with a reason
  written beside each**. Every held key is a picture, content the person made, a history that grows, a credential,
  or a fact about one device rather than about the person.
- **The document is refused locally if it is too large.** The endpoint caps a document at 32KB and refuses rather
  than truncating; this checks the encoded bytes against 31KB and answers `document-too-large` before the network
  is touched, so a person gets a name instead of a status code.
- **The panel line, at the indicator.** "Settings follow the account. Files and notes stay on the device." in
  English, and in the Arabic pack in the register he asked for: «الإعدادات بتتبع الحساب، والملفات والملاحظات بتفضل
  على الجهاز». One line, above the button, not a footnote. The site's packs are generated from the desk tree's,
  so the Arabic string is added there and copied, which is why the site copy is not the file that was edited.
- **A conflict is a question with two answers.** «الإعدادات اللي على الجهاز أقدم من اللي على الحساب. تاخد إعدادات
  الحساب؟» with «هات من الحساب» and «سيب اللي عندي». Taking the account applies its document here and records it as
  the base at the version the account holds; keeping this device writes this device's document at the version the
  account reported, so this device's state becomes the newer one, and records it as the base. Both answers record
  what won, which is what stops the same question returning on the next sync - a "conflict" state with no answer
  is a panel that raises a question nobody can answer, and that is worse than saying the account's settings were
  not applied.
- **No "synced" until the round trip is seen.** `ROUND_TRIP_OBSERVED` is `false` and a test holds it there. Until
  two devices have been through one document on the live endpoint, with one of them told to merge, the panel may
  say the feature is on and that settings will follow, and nothing more. The word does not appear in any state the
  panel can paint.
- **`getCloudAccessToken()`** is one read-only accessor on `cloud-sync.js`, so the settings sync can ask who is
  signed in without owning the session.

## Tests

The suite is green: **56 test scripts, 0 failures.**

- `scripts/test-v5162-46-state-client.mjs` is the review lane's 25 cases, with one line changed: its import
  specifier, because it now lives in `scripts/` and the client lives in `src/`. The client file itself is
  byte-identical.
- `scripts/test-v5162-46-state-sync.mjs` is new, 13 groups. It reads the 52 keys **out of the tree** rather than
  from a list, so a key added tomorrow fails here instead of quietly never syncing. It holds: every key
  classified exactly once; no key on both sides; every held key carries a reason; no content, image or credential
  in the document; only allowlisted keys collected, and never a default written over another device's choice;
  the size budget; the shape check refusing a wrong-shaped value rather than writing it; and the panel never
  using the word "synced" in any state.
- The answers are held the same way: taking the account leaves the account value on the device and the question
  does not come back; keeping this device writes its document at the account's version, bumps it, and records the
  new base; an answer that is not one of the two writes nothing.
- Four faults were planted and caught: `notes` in the allowlist fails "in both lists"; `ROUND_TRIP_OBSERVED = true`
  fails "the round trip has not been observed"; a device answer that forgets to record its base fails "the device
  answer records the version its write produced"; and an account answer that applies the device's own values fails
  "the account value is on the device".

## What is not proved here

- **No round trip has been observed.** The endpoint is on `site-datum`'s branch `state-endpoint-d1`, not deployed;
  `STATE_ENDPOINT` names `https://datumhq.pages.dev/api/state` and that host has not answered this client yet. The
  panel says so in its own words: the feature is on, the settings will follow.
- **The host and the credential are one assumption.** The endpoint resolves identity from the session, and the
  client sends a bearer token. Whether the deployed site accepts the cloud session's token as that session is the
  first thing the round trip settles, and nothing here claims otherwise.
- **The other 103 packs do not carry the sentence yet.** `t()` falls back to English for them, which is what it
  does for any missing key. The Arabic pack carries it because that is the language this was asked for.

## Numbering

5.162.46, after 5.162.45 (the plural rule). The desk tree is synced from this build as always; its own version line
is unchanged.
