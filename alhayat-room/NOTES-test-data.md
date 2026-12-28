# Known test data in the live room

Written 2026-12-20, when the groups routes were first verified against the Worker that serves them.

Three accounts and one group exist in the live room's Durable Object storage because verifying the delivery
rule needs a member and a non-member, and the only honest way to check it was against the host rather than a
harness:

- `zz-verify-a`, `zz-verify-b`, `zz-verify-c` - accounts, PIN set at verification time, no progress.
- group `g1`, titled "zz verify group" - owned by `zz-verify-a`, members `zz-verify-a` and `zz-verify-b`,
  holding one message ("zz verify message").

They are inert: a student who is not a member sees an empty group list, gets `{"ok":false,"groups":[]}` from
`/group/msgs` and a 403 from `/send`, which is what the check proved. They are left in place deliberately.
The room has no delete route, and adding one so the room looks tidier would put a new surface on a product
about to be used by a class. If they ever need to go, they go with a deliberate one-off against the object's
storage, not with a route.

## Added 2026-12-28: the proof fixture

- `zz-test-fixture` - an account, role student, created through the app's own create route on 2026-12-28 at
  03:51 EET so the room's two remaining proofs could be measured on a real session instead of a probe: the
  hibernation proof (a socket held across an eviction, a message crossing it) and the header measurement at
  1280 and 390. It is a FIXTURE and it is named like one. It owns no group and has joined no class room, and
  it must never join a real one: the room's own roster allows an account made through the app to post, so the
  rule that keeps this one out of a class is the rule that it is only ever used on an empty room or one it
  creates for itself. Nothing about it appears in anything the owner is shown.

The measurements it made, for whoever reads this next: /ping reported one socket before and after seventy-five
seconds of silence while the instance id moved from iybilw6w to t3twf2pf, and a ping sent after the idle was
answered with a pong in 30 ms - so the socket outlived the instance. The relay was proved in both directions
with iceTransportPolicy 'relay' against the worker's own minted TURN credentials: relay/relay pairs, udp, and
7,209 bytes in at one end and 7,202 at the other.

- 2026-12-28 03:58 — docs-only commit, to prove the deploy trigger ignores it: no page change, no version bump, no deploy expected.

## How to look at a signed-in screen without using the fixture (added 2026-12-28)

The fixture above must never join a real room, and a read-only look is still joining. The way in that leaves nothing
behind is the app's own path, and it is three commands:

1. create: `POST /room/hayat/account` with `{"name":"zz-look-1","pin":"<6 digits>","mode":"create"}` - answers
   `{ok:true, created:true, token, name, role}`.
2. use: sign in as that name and PIN (the page's own form, or the token), take what you came for, and write nothing.
3. delete: `POST /room/hayat/account/self-delete` with `{"token":"<the token from step 1>","confirm":"<the name>"}` -
   answers `200 {"ok":true,"deleted":true,"at":<ms>}`. A login afterwards answers `{"ok":false,"error":"no_account"}`.

The route reads the target from the token, so it can only delete its own caller, and the confirmation is the account's
own name typed back. It reports no note count: the answer carries ok, deleted and at. Measured 2026-12-28 on the live
room at alhayat-web-1.5.334 - the account was created, used for a read of the code screen, and deleted, and the room
was left exactly as it was found.
