# Test identities

One page, so a test account nobody can find does not become a test account that does not exist.

## LUCID - `lucid-qa-test@datum-qa.invalid`

Created 2026-12-13 to prove that a person can sign in from inside the installed app. It is a machine
credential on an account we created on our own system, not one of the owner's secrets.

**Where it lives**

| where | what | for |
| --- | --- | --- |
| Vault entry **"LUCID QA test identity"** (login, sites `datumhq.pages.dev`, `lucid-aethon.pages.dev`, agent entry) | username + password | the agent signing in by hand, and the record of the credential |
| GitHub repo secret **`LUCID_QA_ACCOUNT`** (pending) | the same username and password | the emulator run, which cannot read the vault |

The address is deliberately unroutable (`.invalid`): a password reset on it cannot reach a person, by
construction. That is the point of it, not an oversight.

**How it was made.** `POST https://datumhq.pages.dev/api/auth/signup` with `{"email","password"}`, then
`POST /api/auth/login` with the same pair, which answered `ok:true` and a token. The account client the
site loads is `https://datumhq.pages.dev/datum-account.js`; the API is `/api/auth/`. `GET /api/auth/me`
answers `{"ok":false,"error":"no_session"}` when signed out.

**A finding, recorded here because it is where we found it.** `/api/auth/signup` does not verify the
mailbox: it answered `ok:true` and issued a token for `probe@example.invalid`, an address that cannot
exist. So anyone can register any address, including one belonging to someone else, and the reset path
for that address is then whatever the owner of the real mailbox does. That is a decision for the account
system's owner, not for this file.

**How to rotate.** Create a new identity and update both rows above:

1. Write a new password to a file with a program, never by hand: `python3 -c` printing nothing.
2. `POST /api/auth/signup` with a fresh address and that password; confirm `POST /api/auth/login` answers
   `ok:true`.
3. Set the repo secret from the same file, then save it to the vault with `tools vault create
   --password-path <file>` (the vault reads and deletes the file, so the plaintext exists only in transit).
4. Update the two rows here. Do not keep the old account: there is no delete endpoint today, so name the
   old address here as retired rather than leaving it unmentioned.
