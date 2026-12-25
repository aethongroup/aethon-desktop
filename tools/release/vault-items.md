# Vault items the fleet reads

Why this file exists: on 2026-12-24 a retired credential was left in a vault item as a pointer, a lane read
the pointer as a token, GitHub answered `401 Bad credentials`, and the lane reported a broken credential. The
item could not say what it was, because a vault login carries only a username, a password and an authenticator
key - there is no notes field, no flag and no pointer type. Two rules follow, and this file is where the second
one is written down.

A lane working from a shell reads `GitHub token (instinct land lane)`; which credential each lane reads, and the line that proves it, is in `tools/release/lane-credentials.md`.

## Rule 1: a retired credential is replaced by something that says what it is

An empty item and a 401 both point at the wrong problem. The name is the field every reader sees before it uses
the credential, so the truth goes in the name:

    GitHub PAT (AETHON CI agent) - RETIRED 2026-12-24: use RELEASE_TOKEN

The username repeats it in one line, and the password field carries the pointer text rather than a value: the
live credential is the Actions secret `RELEASE_TOKEN` on `aethongroup/aethon-desktop`, the fine-grained token
"AETHON CI agent 2026-12 rotation", owner `aethongroup`, expiring Friday 2027-12-24. The procedure that replaces
it is `tools/release/rotation-release-token.md`.

## Rule 2: a reader that fails writes its name here

Nothing records which lane reads which vault item. A vault read is not logged anywhere the fleet can query, so
the inventory of readers cannot be completed from the repository, from memory, or from the vault itself: a
reader becomes visible only by failing. This table is where that failure is written down, so that after three
failures the item says who reads it without anyone having to be found and asked.

| item | read by | when | what happened |
| --- | --- | --- | --- |
| `GitHub PAT (AETHON CI agent) - RETIRED 2026-12-24: use RELEASE_TOKEN` | quota lane | 2026-12-24 | read the pointer as a token, got `401 Bad credentials` from GitHub, and reported a broken credential instead of a retired one |

## What this file cannot do

It will go stale, and it is not an inventory. It records the failures somebody wrote down, which is better than
a series of discoveries and worse than knowing. A real inventory needs the vault to record reads; it does not
today.

## Items currently carrying a pointer rather than a credential

- `GitHub PAT (AETHON CI agent) - RETIRED 2026-12-24: use RELEASE_TOKEN` - the classic PAT is gone from the
  account (GitHub's classic-token page reports none) and its value was never stored anywhere else. Nothing is
  lost by not having it; something is lost every time a lane tries to use it.
