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
